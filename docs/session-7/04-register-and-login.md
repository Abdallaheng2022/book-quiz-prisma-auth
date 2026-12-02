# 4) التسجيل وتسجيل الدخول

## الفكرة

- **التسجيل:** `name, email, password` ← تحقق ← bcrypt ← حفظ بدور `USER` ← **201** + بيانات عامة.
- **الدخول:** `email, password` ← تحقق ← مقارنة bcrypt ← **200** + توكنات.

نفس طبقات الكتب: **Route ← Controller (Zod) ← Service ← Repository ← Prisma**.

## 1. التحقق: `src/presentation/auth.schema.ts`

```ts
const email = z.string().trim().toLowerCase()
  .pipe(z.email("Email must be a valid email address").max(254, "Email is too long"));

export const registerSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100, "Name is too long"),
  email,
  password: newPassword,   // 8 أحرف على الأقل، 72 بايت كحد أقصى، حرف ورقم
}).strict();
```

| النقطة | لماذا |
|---|---|
| `trim().toLowerCase()` للبريد | `" Ali@Mail.COM "` و `ali@mail.com` = نفس الحساب |
| لا `trim()` لكلمة المرور | المسافة حرف مشروع فيها |
| `.strict()` | يرفض أي حقل غير معروف، **ومنه `role`**. هكذا لا يستطيع أحد أن يسجّل نفسه ADMIN |
| `/\p{L}/u` للحرف | يقبل الحروف العربية أيضاً، وليس الإنجليزية فقط |
| قواعد القوة في التسجيل فقط | `loginSchema` يطلب فقط أن تكون الكلمة غير فارغة. لو شدّدنا القواعد لاحقاً، لن نمنع المستخدمين القدامى من الدخول |

رسالة الخطأ هي **أول مشكلة** من Zod، فيرى المستخدم السبب بالضبط، مثل `"Password must be at least 8 characters long"`.

## 2. التسجيل: `AuthService.register`

```ts
async register({ name, email, password }) {
  const passwordHash = await this.hasher.hash(password);
  try {
    return await this.users.create({ name, email, passwordHash, role: "USER" });
  } catch (error) {
    if (error instanceof EmailAlreadyExistsError) throw new AuthError("EMAIL_TAKEN");
    throw error;
  }
}
```

- **`role: "USER"` مكتوب في الخدمة نفسها**، ولا يأتي من المدخلات أبداً.
- **لماذا نلتقط الخطأ بدلاً من "افحص هل البريد موجود ثم أضف"؟** لأن هذا فيه سباق (race condition): طلبان متزامنان كلاهما يجد "غير موجود" ثم كلاهما يضيف. القيد `@unique` في القاعدة هو الضمان الحقيقي. `PrismaUserRepository` يحوّل خطأ Prisma ‏`P2002` إلى خطأ نطاق `EmailAlreadyExistsError`.
- التسجيل **لا يُرجع توكنات**: يسجّل المستخدم الدخول بعده. هكذا تبقى الخطوتان منفصلتين وواضحتين.

## 3. الدخول: `AuthService.login`

```ts
async login({ email, password }) {
  const user = await this.users.findByEmail(email);
  const matches = await this.hasher.verify(password, user?.passwordHash ?? this.hasher.dummyHash);
  if (!user || !matches) throw new AuthError("INVALID_CREDENTIALS");
  const { passwordHash: _hidden, ...publicUser } = user;
  return { user: publicUser, ...(await this.issueTokens(publicUser)) };
}
```

**رسالة واحدة لكل الحالات:** `Invalid email or password`. لو قلنا "البريد غير موجود" مرة و"كلمة المرور خاطئة" مرة، لأعطينا المهاجم قائمة بالحسابات الموجودة. (الشريحة 33: لا تكشف تفاصيل أمنية في رسائل الخطأ.)

## 4. من سبب الخطأ إلى رمز HTTP: `auth.controller.ts`

طبقة التطبيق لا تعرف HTTP. ترمي `AuthError` بـ **سبب**، والـ Controller يترجمه في مكان واحد:

```ts
const AUTH_ERRORS = {
  EMAIL_TAKEN:           [409, "Email is already registered"],
  INVALID_CREDENTIALS:   [401, "Invalid email or password"],
  INVALID_REFRESH_TOKEN: [401, "Invalid or expired refresh token"],
  USER_NOT_FOUND:        [401, "User no longer exists"],
};
```

هذا نفس الأسلوب الموجود في الكتب: الخدمة تُرجع `null` والـ Controller يقرر `404`.

> 💡 **عن 409:** رسالة "البريد مسجّل" تكشف أن البريد موجود. هذا مقبول في أغلب التطبيقات لأن المستخدم يحتاج أن يعرفه، لكنه سبب إضافي لوضع rate limit على `/register` أيضاً.

## الردود

| الحالة | الرمز | الرسالة |
|---|---|---|
| تسجيل ناجح | 201 | `{ id, email, name, role: "USER" }` |
| بريد مكرر | 409 | `Email is already registered` |
| `role` في الطلب | 400 | (حقل غير معروف) |
| بيانات غير صالحة | 400 | أول رسالة من Zod |
| دخول ناجح | 200 | `{ user, tokenType, accessToken, expiresIn, refreshToken }` |
| بيانات دخول خاطئة | 401 | `Invalid email or password` |
| محاولات فاشلة كثيرة | 429 | `Too many attempts, please try again later` |

## الاختبارات

`tests/auth.test.ts`، قسما `register` و `login`: ‏12 اختباراً. وفي Postman المجلد **0. Auth: register & login**.
