# 10) الاختبار: الآلي و Postman والفحوصات اليدوية

## أ) الاختبارات الآلية: `npm test`

```
# tests 53
# pass 53
# fail 0
```

**بدون PostgreSQL وبدون `.env`.** كيف؟ بنفس فكرة الجلسة 6: `tests/helpers.ts` يربط التطبيق الكامل مع مستودعات **في الذاكرة**:

```ts
const users = new InMemoryUserRepository();
const refreshTokens = new InMemoryRefreshTokenRepository(users);
const hasher = new BcryptPasswordHasher(4);           // 4 = أسرع كلفة، للاختبار فقط
const tokenService = new JwtTokenService({ secret: TEST_SECRET, … });
const authService = new AuthService(users, refreshTokens, hasher, tokenService);
```

هذه هي فائدة عكس الاعتماد عملياً: `AuthService` نفسه، بدون أي تعديل، يعمل مع Prisma في التشغيل ومع الذاكرة في الاختبار.

| الملف | العدد | ماذا يختبر |
|---|---|---|
| `book.service.test.ts` | 6 | خدمة الكتب (الجلسة 6، لم تتغير) |
| `api.test.ts` | 2 | CRUD الكتب عبر HTTP، الآن بتوكن ADMIN (عقد الجلسة 6) |
| `auth.test.ts` | 32 | التسجيل، والبصمات، والدخول، وفحوص JWT، والتدوير، وإعادة الاستخدام، والتزامن، والخروج، و Helmet، و 413، و 429 |
| `rbac.test.ts` | 13 | مصفوفة الصلاحيات كاملة |

### اختبار الطفرات (Mutation Testing)

نجاح كل الاختبارات من أول مرة قد يعني أنها لا تختبر شيئاً. لذلك **كسرنا الحماية عمداً** وراقبنا:

| ما كسرناه | النتيجة |
|---|---|
| حذف `authorize("ADMIN")` من DELETE | ❌ فشل اختباران ← الاختبارات تحرسه |
| حذف `authenticate` من `/api/books` | ❌ فشل 7 اختبارات ← الاختبارات تحرسه |
| السماح بـ `alg: "none"` | ✅ لم يفشل شيء ← المكتبة نفسها تحمي (الملف 05) |

ثم أرجعنا الكود، فعادت النتيجة **53/53**.

## ب) Postman: ‏`postman_collection.json`

46 طلباً و **79 فحصاً تلقائياً** في 4 مجلدات:

| المجلد | الطلبات | ماذا يثبت |
|---|---|---|
| **0. Auth: register & login** | 10 | تسجيل USER، ورفض `role: ADMIN`، و 409، و 400، ودخول خاطئ بنفس الرسالة، ودخول USER و ADMIN، و `/me` |
| **1. Books CRUD as ADMIN** | 14 | **طلبات الجلسة 6 الأصلية كما هي** (1 إلى 5 و ERR)، الآن بتوكن ADMIN ← العقد لم يتغير |
| **2. Roles: USER vs ADMIN** | 12 | بدون توكن 401، وتوكن غير صالح 401، و USER يقرأ 200، و USER يكتب 403، والكتاب لم يتغير، و ADMIN يحذف 204 |
| **3. Refresh & logout** | 10 | التدوير، وإعادة استخدام القديم 401، وإلغاء الكل، والخروج 204، والتجديد بعد الخروج 401، والـ access token يبقى صالحاً |

### التشغيل

1. `npm run db:seed` مع `ADMIN_EMAIL` و `ADMIN_PASSWORD` في `.env`.
2. Postman ← **Import** ← `postman_collection.json`.
3. في متغيرات المجموعة (Variables): اجعل `adminEmail` و `adminPassword` مطابقين لـ `.env`.
4. `npm run dev`، ثم **Run collection**.

### أفكار Postman المستخدمة

- **Bearer على مستوى المجموعة** = `{{adminAccessToken}}`. الطلبات التي تحتاج توكن USER أو بلا توكن تتجاوزه (`No Auth` أو `{{userAccessToken}}`).
- **حفظ التوكنات تلقائياً** بعد الدخول والتجديد:
  ```js
  pm.collectionVariables.set("userAccessToken", b.accessToken);
  ```
- **بريد جديد في كل تشغيل** (pre-request): `reader.${Date.now()}@library.test`، فيمكن تشغيل المجموعة مرات متتالية.

### النتيجة الفعلية (Newman، مرتان متتاليتان على PostgreSQL)

```
│   requests │  46 │  0 │
│ assertions │  79 │  0 │
```

> إذا شغّلتها أكثر من 4 مرات خلال 15 دقيقة ستحصل على 429 في طلبات الأخطاء، لأن كل تشغيل فيه 5 محاولات فاشلة مقصودة. أعد تشغيل السيرفر لتصفير العداد، أو ارفع `AUTH_RATE_LIMIT_MAX` في `.env` أثناء التطوير.

## ج) فحوصات يدوية على السيرفر الحقيقي

| الفحص | النتيجة |
|---|---|
| `users`: البصمة تبدأ بـ `$2b$12$`، والأدوار: 1 ADMIN و 2 USER | ✅ |
| `refresh_tokens`: البصمة 64 حرف hex، وكل الجلسات ملغاة في نهاية Postman | ✅ ‏(8 من 8) |
| بقاء البيانات: كتاب أنشأه ADMIN ← إعادة تشغيل ← موجود، ونفس التوكن ما زال يعمل | ✅ |
| زمن "كلمة مرور خاطئة" مقابل "بريد غير موجود" | ✅ ‏0.28 ثانية لكليهما |
| سجل السيرفر بعد Postman كاملاً: هل فيه كلمات مرور؟ | ✅ صفر |
| السيرفر بسر قصير أو بدون سر | ✅ يرفض البدء |
| `npm run build` + `node dist/server.js` ← `/api/books` بدون توكن | ✅ ‏401 |
| استيرادات كل طبقة تتجه إلى الداخل فقط | ✅ |

## د) تجارب تفهم بها الموضوع بنفسك

1. انسخ `userAccessToken` من متغيرات Postman والصقه في jwt.io. سترى `role` و `exp` دون أي سر.
2. غيّر حرفاً في وسط التوكن وأرسل `USER can list books`: ستحصل على 401.
3. ضع `ACCESS_TOKEN_TTL_SECONDS=30` في `.env`، وأعد التشغيل، وسجّل الدخول، وانتظر 30 ثانية: ستحصل على 401. ثم نفّذ **Refresh** وأعد المحاولة.
4. رقِّ الـ USER إلى ADMIN بـ SQL، ثم جرّب الحذف بتوكنه القديم: ما زال 403 حتى يسجّل الدخول من جديد أو يجدد التوكن، لأن الدور محفوظ داخل التوكن (الملف 05).
