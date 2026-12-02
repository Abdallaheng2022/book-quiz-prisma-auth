# 7) middleware المصادقة: `authenticate`

## الفكرة

**Middleware** دالة تعمل **قبل** الـ Controller. إما أن تمرّر الطلب (`next()`)، أو توقفه بخطأ (`next(error)`).

`authenticate` هو حارس البوابة: يقرأ التوكن ويتحقق منه، ثم يضع المستخدم في `req.user`. **لا يفحص الصلاحيات**؛ هذا دور `authorize` (الشريحة 36، السؤال 5).

فوائده (الشريحة 31): المصادقة في مكان واحد، و Controllers أنظف، والمنطق قابل لإعادة الاستخدام.

## الكود: `src/middleware/authenticate.ts`

```ts
export function createAuthenticate(tokens: ITokenService): RequestHandler {
  return (req, res, next) => {
    const header = req.headers.authorization;
    const [scheme, token, ...extra] = header?.trim().split(/\s+/) ?? [];

    // ① هل الشكل "Bearer <token>" بالضبط؟
    if (!header || scheme?.toLowerCase() !== "bearer" || !token || extra.length > 0) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="book-quiz-api"');
      next(new HttpError(401, "Authentication required"));
      return;
    }

    // ② هل التوكن صالح؟
    try {
      const payload = tokens.verifyAccessToken(token);
      req.user = { id: payload.userId, email: payload.email, role: payload.role };   // ③
      next();
    } catch {
      res.setHeader("WWW-Authenticate", 'Bearer error="invalid_token"');
      next(new HttpError(401, "Invalid or expired access token"));
    }
  };
}
```

## شرح القرارات

### لماذا "مصنع" (`createAuthenticate`) وليس دالة جاهزة؟

نحقن `ITokenService` من الخارج (**حقن الاعتماد**)، فلا يعرف الـ middleware شيئاً عن jsonwebtoken أو السر. في الاختبارات نعطيه خدمة بسر الاختبار، وفي التشغيل الحقيقي بسر `.env`. هذا نفس أسلوب `createApp(deps)`.

### رسالتان مختلفتان عن قصد

| الحالة | الرسالة | فائدتها للعميل |
|---|---|---|
| لم يرسل توكناً | `Authentication required` | "سجّل الدخول" |
| أرسل توكناً مرفوضاً | `Invalid or expired access token` | "جرّب `/refresh`" |

لكننا **لا نفرّق** بين منتهٍ ومزوّر وسر خاطئ؛ كلها نفس الرسالة (الشريحة 33).

### ترويسة `WWW-Authenticate`

معيار HTTP ‏(RFC 6750): كل رد `401` يخبر العميل بنوع المصادقة المطلوبة.

### `req.user` في TypeScript: `src/types/express.d.ts`

```ts
declare global {
  namespace Express {
    interface Request { user?: { id: string; email: string; role: Role } }
  }
}
```

هذا **دمج التعريفات (Declaration merging)**: نضيف حقلاً إلى نوع `Request` الخاص بـ Express. بدونه يقول TypeScript: `Property 'user' does not exist`.

## أين وضعناه: `src/app.ts`

```ts
app.use("/api/auth", createAuthRouter(deps.authController, authenticate, credentialLimiter));
app.use("/api/books", authenticate, createBookRouter(deps.bookController));
```

**لماذا على مستوى الموجّه كله، وليس على كل مسار؟** لو وضعناه على كل مسار، قد ينسى أحدهم إضافته عند إنشاء مسار كتب جديد، فيصبح مكشوفاً. هكذا **كل** مسار تحت `/api/books`، حالياً ومستقبلاً، محمي تلقائياً (**Secure by default**).

داخل `/api/auth` نحمي `/me` فقط، لأن الدخول والتسجيل يجب أن يكونا عامين: لا يمكن أن نطلب توكناً للحصول على توكن.

## ترتيب الـ middleware مهم

```
helmet → logger → express.json → rate limit → [authenticate → authorize → controller] → notFound → errorHandler
```

`errorHandler` في **النهاية** دائماً، ليلتقط `HttpError(401)` الذي يرسله `authenticate` عبر `next(error)`.

## الاختبارات

`tests/auth.test.ts` ← قسم `authenticate middleware`: ‏10 اختبارات: بدون header، ‏`Basic`، توكن عشوائي، منتهٍ، مزوّر، مُصدِر خاطئ، دور غير معروف، `alg: none`، refresh token مكان access token، وكلها تتحقق من `WWW-Authenticate`.

`tests/rbac.test.ts` ← `anonymous (no token) → 401 on every book endpoint`: الطرق الخمس.
