# 9) الحماية الإضافية: Helmet و Rate Limiting وغيرها

## 1. Helmet: ترويسات الأمان (الشريحة 60)

```ts
app.use(helmet());
```

سطر واحد يضيف ترويسات يفهمها المتصفح، منها:

| الترويسة | ما تمنعه |
|---|---|
| `X-Content-Type-Options: nosniff` | أن يخمّن المتصفح نوع الملف فينفّذ JSON كسكربت |
| `Content-Security-Policy` | تحميل سكربتات من مصادر غير موثوقة (يحدّ من XSS) |
| `Strict-Transport-Security` | الرجوع إلى HTTP بعد استخدام HTTPS |
| `X-Frame-Options` / `frame-ancestors` | وضع صفحاتك داخل iframe (Clickjacking) |
| حذف `X-Powered-By` | إخبار المهاجم أن السيرفر Express |

**اختبار:** `Helmet security headers are set, X-Powered-By is hidden`.

## 2. حد الطلبات (Rate Limiting) (الشرائح 61 و 62)

حدّان في `app.ts`:

| الحد | على | القيمة الافتراضية | لماذا |
|---|---|---|---|
| عام | كل `/api` | 300 طلب لكل IP كل 15 دقيقة | يحدّ من الإغراق (DoS) والسحب الآلي |
| **مشدّد** | `/register` و `/login` | **20 محاولة فاشلة** لكل IP كل 15 دقيقة | يحدّ من تخمين كلمات المرور |

```ts
const credentialLimiter = rateLimit({
  windowMs, limit: credentialMax,
  skipSuccessfulRequests: true,   // ← الدخول الناجح لا يُحسب
  standardHeaders: "draft-8",
});
```

**سؤال الشريحة 64: لماذا حد أشد على الدخول؟** لأن كل محاولة دخول هي تخمين لكلمة مرور، و bcrypt مكلف للسيرفر أيضاً (~0.28 ثانية من المعالج لكل محاولة).

**لماذا `skipSuccessfulRequests`؟** حتى لا يُحظر المستخدم الحقيقي لمجرد أنه سجّل الدخول عدة مرات. تُحسب المحاولات الفاشلة فقط (رد ≥ 400).

**الرمز 429 Too Many Requests** مع ترويسات `RateLimit` و `RateLimit-Policy` تخبر العميل متى يحاول مرة أخرى.

**اختبار:** `rate limit: failed logins are blocked with 429, successful ones don't count`، بحد 3: خمس محاولات ناجحة تمر، ثم `[401, 401, 401, 429]`.

> ⚠️ **حدود هذا الحل:** العدّاد في ذاكرة السيرفر. يُصفَّر عند إعادة التشغيل، ولا يُشارك بين عدة نسخ من السيرفر. في الإنتاج نستخدم Redis كمخزن مشترك (الجلسة 8). وإذا كان السيرفر خلف proxy أو load balancer، يجب `app.set("trust proxy", 1)`، وإلا سيرى كل الطلبات قادمة من IP واحد.

## 3. حد حجم الطلب

```ts
app.use(express.json({ limit: "10kb" }));
```

يمنع إرسال body ضخم يستهلك الذاكرة، ويرد بـ **413**. اختبار: `bodies bigger than 10 KB → 413`.

## 4. التحقق من الإعدادات عند التشغيل

`env.ts` يرفض البدء إذا كان `JWT_ACCESS_SECRET` مفقوداً أو أقصر من 32 حرفاً، أو كانت كلفة bcrypt خارج 10 إلى 15.

## 5. الأسرار خارج Git

- `.env` في `.gitignore`.
- `.env.example` بدون أي قيمة حقيقية. أصلحنا كلمة المرور التي كانت فيه (الملف 01).
- `ADMIN_PASSWORD` في `.env.example` هي `ChangeMe123`: **غيّرها**.

## 6. باقي تهديدات الشرائح 46 إلى 54

| التهديد | الوضع في مشروعنا |
|---|---|
| **SQL Injection** | Prisma يرسل دائماً استعلامات بمعاملات (parameterized)، فلا يُدمج إدخال المستخدم في نص SQL. لا نستخدم `$queryRawUnsafe` |
| **XSS** | الـ API يرد بـ JSON فقط (لا HTML)، و Helmet يضيف `nosniff` و CSP. الحماية الأساسية من XSS تكون في الواجهة (escape عند العرض) |
| **CSRF** | لا نستخدم cookies للمصادقة؛ التوكن في ترويسة `Authorization`، والمتصفح لا يرسلها تلقائياً. لو نقلنا الـ refresh token إلى cookie، نحتاج `SameSite=Strict` وحماية CSRF |
| **CORS** | لم نفعّله: لا توجد واجهة متصفح على نطاق آخر. بدون ترويسات CORS، المتصفح يمنع المواقع الأخرى من قراءة ردودنا (الوضع الأكثر أماناً). عند إضافة واجهة: `cors({ origin: ["https://library.example"] })`، ولا تستخدم `*` مع بيانات اعتماد |

## 7. HTTPS

إلزامي في الإنتاج. بدونه، التوكن وكلمة المرور يُقرآن من الشبكة. محلياً نستخدم HTTP لأنه `localhost`.
