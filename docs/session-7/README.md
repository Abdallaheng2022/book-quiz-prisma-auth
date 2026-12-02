# الجلسة 7: تأمين Library Book API — الفهرس والصورة الكاملة

هذا المجلد يشرح واجب الجلسة 7 **"Secure Your Library API"** فكرةً فكرة. كل ملف يجيب عن: **ما الفكرة؟ لماذا؟ أين الكود؟ كيف اختبرناها؟**

شرح الجلسة 6 (Prisma و PostgreSQL والبنية البصلية) موجود في [`STEPS.md`](../../STEPS.md).

## متطلبات الواجب، وأين نُفذت

| # | المطلوب (الشريحة 69) | الملف الشارح | الكود |
|---|---|---|---|
| 1 | تسجيل المستخدم وتسجيل الدخول | [04](04-register-and-login.md) | `auth.service.ts`، `auth.controller.ts` |
| 2 | تخزين كلمات المرور بأمان (hashing) | [03](03-password-hashing.md) | `bcrypt-password-hasher.ts` |
| 3 | JWT access و refresh tokens | [05](05-jwt-access-and-refresh-tokens.md)، [06](06-refresh-and-logout.md) | `jwt-token.service.ts`، `prisma-refresh-token.repository.ts` |
| 4 | middleware للمصادقة | [07](07-authenticate-middleware.md) | `middleware/authenticate.ts` |
| 5 | دورا USER و ADMIN | [02](02-user-model-and-roles.md) | `schema.prisma`، `domain/user.ts` |
| 6 | حماية النقاط بالصلاحيات حسب الدور | [08](08-rbac-authorize.md) | `middleware/authorize.ts`، `book.routes.ts` |
| 7 | اختبار مسارات المصادقة والتفويض | [10](10-testing.md) | `tests/auth.test.ts`، `tests/rbac.test.ts` |
| 8 | تحديث README و Postman | [10](10-testing.md) | `README.md`، `postman_collection.json` |
| + | مراجعة متطلبات الجلسة 6 | [01](01-session-6-review.md) | |
| + | الحماية الإضافية (Helmet، Rate limit) | [09](09-security-hardening.md) | `app.ts` |
| + | توثيق استخدام الذكاء الاصطناعي والتحقق | [11](11-ai-usage-and-verification.md) | |

## المصادقة مقابل التفويض

- **المصادقة (Authentication):** "من أنت؟" البريد وكلمة المرور ← توكن. ← `authenticate`
- **التفويض (Authorization):** "ماذا يُسمح لك أن تفعل؟" مثلاً: هل أنت ADMIN؟ ← `authorize`

```
الطلب ← authenticate ← authorize ← Controller
         (401 إن لم نعرفك)  (403 إن عرفناك لكن غير مسموح)
```

## مصفوفة الصلاحيات (Roles & Permissions Matrix)

حدّدناها **قبل** كتابة الكود، كما تقول الشريحة 42:

| النقطة | زائر (بدون توكن) | USER | ADMIN |
|---|---|---|---|
| `POST /api/auth/register` و `/login` و `/refresh` و `/logout` | ✅ | ✅ | ✅ |
| `GET /api/auth/me` | ❌ 401 | ✅ | ✅ |
| `GET /api/books` و `GET /api/books/:id` | ❌ 401 | ✅ | ✅ |
| `POST /api/books` | ❌ 401 | ❌ 403 | ✅ |
| `PATCH /api/books/:id` | ❌ 401 | ❌ 403 | ✅ |
| `DELETE /api/books/:id` | ❌ 401 | ❌ 403 | ✅ |

**لماذا القراءة تحتاج توكناً؟** الواجب يطلب "حماية النقاط"، فجعلنا كل `/api/books` خلف المصادقة. لو أردت فهرساً عاماً يراه أي زائر، احذف `authenticate` من سطر الكتب في `app.ts` وضعه على مسارات الكتابة فقط.

**وماذا عن الملكية (Ownership)؟** الكتب فهرس مشترك للمكتبة وليس لها "صاحب"، لذلك لا يوجد فحص ملكية هنا. هو مطلوب في مشروع التذاكر (كل مستخدم يرى تذاكره فقط)، وسيصبح مهماً هنا لو أضفنا مثلاً "استعاراتي" أو "نتائج اختباراتي".

## الرحلة كاملة

```
1) POST /api/auth/register {name,email,password}      → 201  (role = USER دائماً)
2) POST /api/auth/login    {email,password}           → 200  { accessToken (15 د), refreshToken (7 أيام) }
3) GET  /api/books         Authorization: Bearer …    → 200  (USER أو ADMIN)
   POST /api/books         Authorization: Bearer …    → 201 للـ ADMIN، 403 للـ USER
4) بعد 15 دقيقة: 401 → POST /api/auth/refresh {refreshToken} → زوج توكنات جديد
5) POST /api/auth/logout   {refreshToken}             → 204
```

## الملفات الجديدة والمعدّلة

```
prisma/schema.prisma                              ← + enum Role, User, RefreshToken
prisma/migrations/20261130120000_add_auth/        ← ترحيل جديد (لا يلمس جدول books)
prisma/seed.ts                                    ← + أول ADMIN من .env
prisma.config.ts                                  ← إصلاح npm install بدون .env (الجلسة 6)
src/domain/user.ts, user.repository.ts, refresh-token.repository.ts
src/application/auth.ports.ts, auth.service.ts
src/infrastructure/bcrypt-password-hasher.ts, jwt-token.service.ts,
                   prisma-user.repository.ts, prisma-refresh-token.repository.ts,
                   in-memory-auth.repositories.ts
src/presentation/auth.schema.ts, auth.controller.ts, auth.routes.ts, require-json.ts
src/presentation/book.routes.ts                   ← + authorize على كل مسار
src/middleware/authenticate.ts, authorize.ts
src/types/express.d.ts                            ← req.user
src/config/env.ts                                 ← + إعدادات المصادقة
src/app.ts, src/container.ts, src/server.ts       ← الربط
tests/helpers.ts, auth.test.ts, rbac.test.ts      ← + api.test.ts يعمل كـ ADMIN
postman_collection.json, README.md, .env.example
```

## المكتبات الجديدة

| المكتبة | لماذا |
|---|---|
| `bcryptjs` | تجزئة كلمات المرور. نسخة JavaScript خالصة، فلا تحتاج أدوات بناء على Windows |
| `jsonwebtoken` (+ `@types/jsonwebtoken`) | توقيع الـ JWT والتحقق منه |
| `helmet` | ترويسات الأمان |
| `express-rate-limit` | الحد من عدد الطلبات |
