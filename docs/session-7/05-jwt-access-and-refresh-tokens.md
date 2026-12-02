# 5) الـ JWT و Access Token و Refresh Token

## المشكلة: HTTP بلا ذاكرة (Stateless)

كل طلب مستقل، فكيف يعرف السيرفر أن الطلب الثاني من نفس الشخص الذي سجّل الدخول؟ لا نريد إرسال كلمة المرور مع كل طلب. الحل (الشريحة 23): بعد الدخول نعطي العميل **توكناً** يرسله مع كل طلب.

## لماذا توكنان؟

| | Access Token | Refresh Token |
|---|---|---|
| النوع | JWT موقّع | نص عشوائي (256 بت) |
| العمر | **15 دقيقة** | **7 أيام** |
| يُرسل إلى | كل طلب محمي (`Authorization: Bearer`) | `/refresh` و `/logout` فقط |
| التحقق | بالتوقيع فقط، **بدون قاعدة بيانات** | **بحث في قاعدة البيانات** |
| يمكن إلغاؤه فوراً؟ | ❌ ينتهي وحده | ✅ ‏`revokedAt` |

قِصر عمر الـ access token يحدّ من الضرر لو سُرق، والـ refresh token يحافظ على الجلسة دون إعادة إدخال كلمة المرور (الشريحة 27).

## بنية الـ JWT

```
eyJhbGciOiJIUzI1NiIs…      ← header   {"alg":"HS256","typ":"JWT"}
.eyJlbWFpbCI6Ii4uLiIsInJv…  ← payload  {"email","role","type":"access","sub","iat","exp","iss","aud"}
.Xk3s9…                     ← signature = HMAC-SHA256(header.payload, SECRET)
```

⚠️ **الـ payload مُرمَّز (Base64) وليس مشفّراً** (الشريحة 25). أي أحد يستطيع قراءته، جرّب لصق التوكن في jwt.io. لذلك لا نضع فيه أسراراً: فقط المعرّف والبريد والدور.

**التوقيع يحمي السلامة، لا السرّية** (الشريحة 26): لو غيّر أحد `"role":"USER"` إلى `"ADMIN"`، لن يطابق التوقيع. اختبار `a USER can't become ADMIN by editing it` يفعل هذا بالضبط ويحصل على 401.

## التوقيع: `src/infrastructure/jwt-token.service.ts`

```ts
signAccessToken({ userId, email, role }) {
  return jwt.sign({ email, role, type: "access" }, this.options.secret, {
    algorithm: "HS256",
    subject: userId,                               // sub
    expiresIn: this.options.accessTokenTtlSeconds, // exp (900)
    issuer: "book-quiz-api",                       // iss
    audience: "book-quiz-api",                     // aud
  });
}
```

**لماذا نضع `role` في التوكن؟** حتى يفحص `authorize` الدور دون استعلام قاعدة البيانات في كل طلب. **الثمن:** لو تغيّر دور شخص، يبقى التوكن القديم يحمل الدور القديم حتى ينتهي (15 دقيقة كحد أقصى).

## التحقق

```ts
const payload = jwt.verify(token, secret, {
  algorithms: ["HS256"], issuer: "book-quiz-api", audience: "book-quiz-api",
});
if (payload.type !== "access" || typeof payload.sub !== "string" || !ROLES.includes(payload.role)) throw …
```

| الفحص | يمنع |
|---|---|
| التوقيع | تزوير المحتوى، مثل تغيير الدور |
| `exp` | استخدام توكن منتهٍ |
| `iss` / `aud` | قبول توكن من خدمة أخرى تستخدم نفس السر بالخطأ |
| `algorithms: ["HS256"]` | هجوم `alg: none` (توكن بلا توقيع) |
| `type: "access"` | استخدام نوع آخر من التوكنات مكان الـ access token |
| `ROLES.includes(role)` | دور غير معروف مثل `"SUPERUSER"` |

> **ملاحظة صادقة من الاختبار:** جرّبنا عمداً إضافة `"none"` إلى `algorithms`، فلم يفشل الاختبار. السبب أن مكتبة `jsonwebtoken` نفسها ترفض التوكن غير الموقّع عندما يكون هناك سر. إذن تحديد الخوارزمية هو **طبقة حماية ثانية** وليس الوحيدة، ونبقيه لأنه يحمي لو تغيّرت المكتبة أو إعداداتها.

**سؤال الشريحة 35: هل نثق بالـ JWT بعد فك ترميزه؟** لا. `jwt.decode` يقرأ فقط. يجب `jwt.verify` للتوقيع والـ claims.

## الـ Refresh Token

```ts
generateRefreshToken() { return randomBytes(32).toString("base64url"); }
hashRefreshToken(t)    { return createHash("sha256").update(t).digest("hex"); }
```

- **لماذا ليس JWT؟** سنبحث عنه في القاعدة دائماً (هل أُلغي؟)، فلا فائدة من حمله بيانات.
- **لماذا نخزّن بصمته؟** لو تسرّبت القاعدة، لا يمكن استخدام البصمات لاستدعاء `/refresh`.
- **لماذا SHA-256 هنا وليس bcrypt؟** التوكن عشوائي بـ 256 بت فلا يمكن تخمينه، والبحث بفهرس `@unique` يحتاج بصمة **ثابتة** (bcrypt يعطي ناتجاً مختلفاً كل مرة بسبب الملح).

## السر `JWT_ACCESS_SECRET`

```ts
JWT_ACCESS_SECRET: z.string({ error: "JWT_ACCESS_SECRET is required (see .env.example)" })
  .min(32, "JWT_ACCESS_SECRET must be at least 32 characters long"),
```

من يعرف السر يستطيع إصدار توكن ADMIN لنفسه. لذلك:
- 32 حرفاً على الأقل، والسيرفر **يرفض البدء** بدونه (Fail fast). **تحققنا:**
  ```
  $ JWT_ACCESS_SECRET=short npx tsx src/server.ts
  ❌ Invalid environment configuration:
  ✖ JWT_ACCESS_SECRET must be at least 32 characters long
  ```
- في `.env` فقط، و `.env` في `.gitignore`.
- التوليد: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

## أين يخزّن العميل التوكنات؟ (الشريحة 29)

- **لا تستخدم `localStorage` أو `sessionStorage`**: أي سكربت XSS يقرأها.
- تطبيق موبايل: Keychain / Keystore.
- تطبيق ويب: الـ refresh token في cookie بخصائص `HttpOnly; Secure; SameSite=Strict`، والـ access token في الذاكرة فقط.
- نحن نرسل الـ refresh token في JSON body لأنه مناسب لـ Postman والموبايل. لتطبيق ويب، الأفضل نقله إلى cookie (مع حماية CSRF، الشريحة 50).

## الاختبارات

- `returns the user + a 15-min access token + a refresh token` (يتحقق أن `exp - iat = 900` وأن `role` في التوكن)
- `only the SHA-256 hash of the refresh token is stored`
- `rejects expired token / forged (other secret) / wrong issuer / unknown role`
- `rejects an unsigned token (alg: none) even if it claims ADMIN`
- `rejects a refresh token used as an access token`
