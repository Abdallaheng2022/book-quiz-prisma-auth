# 1) مراجعة متطلبات الجلسة 6 قبل البناء عليها

## الفكرة

واجب الجلسة 7 يقول: **"وسّع الـ API من الجلسة 6"**. البناء على أساس فيه أخطاء ينقل الأخطاء معه، لذلك راجعنا كل متطلب من الجلسة 6 وشغّلناه فعلياً على قاعدة بيانات جديدة **قبل** إضافة أي سطر من المصادقة.

## ما فحصناه وكيف

| متطلب الجلسة 6 | كيف تحققنا | النتيجة |
|---|---|---|
| تعريف مخطط Prisma وتنفيذ الترحيل | `prisma validate`، ثم تطبيق الترحيل على قاعدة جديدة، ثم `\d books` في `psql` | ✅ |
| استبدال الذاكرة بـ PostgreSQL | قراءة `container.ts` و `PrismaBookRepository` | ✅ |
| كل عمليات CRUD بـ Prisma | Postman عبر Newman: ‏15 طلباً و 24 فحصاً | ✅ |
| الحفاظ على عقد الـ API والتحقق | `npm test` ‏(8/8)، ومفاتيح الرد بالضبط `id,title,author,genre,available` | ✅ |
| الاختبار والتأكد من بقاء البيانات | أنشأنا كتاباً وعدّلناه ← أعدنا تشغيل السيرفر ← ما زال موجوداً، وظاهر في `psql` | ✅ |
| توثيق استخدام الذكاء الاصطناعي | قسم 6 في README | ✅ |

## المشاكل التي وجدناها وأصلحناها

### 1. `npm install` يفشل على نسخة جديدة من المشروع 🔴

**كيف اكتشفناها:** شغّلنا `npm ci` قبل إنشاء `.env`، تماماً بترتيب README (الخطوة 1 ثم الخطوة 2)، فظهر خطأ:

```
PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL.
```

**السبب:** في `package.json` يوجد `"postinstall": "prisma generate"`، وهذا يقرأ `prisma.config.ts`، الذي كان يستخدم `env("DATABASE_URL")`. الدالة `env()` **ترمي خطأ** إذا كان المتغير غير موجود، و `.env` لم يُنشأ بعد.

**الإصلاح:** في `prisma.config.ts`:

```ts
url: process.env["DATABASE_URL"],   // بدلاً من env("DATABASE_URL")
```

الأمر `generate` لا يحتاج رابط القاعدة أصلاً. أما `migrate` و `seed` فما زالا يتوقفان برسالة واضحة إذا كان الرابط مفقوداً. **تحققنا:** `prisma generate` بدون `.env` ينجح الآن.

### 2. كلمة مرور حقيقية في `.env.example` 🔴

الملف كان يحتوي:

```
DATABASE_URL="postgresql://postgres:171961@localhost:5432/book_api?schema=public"
```

`.env.example` **يُرفع على GitHub**، وتعليقه نفسه يقول "لا يحتوي أسراراً". استبدلناها بـ `YOUR_PASSWORD`.

> ⚠️ **مهم:** الكلمة ما زالت في تاريخ Git (commits السابقة). إذا كانت كلمة مرور حقيقية تستخدمها في أي مكان، **غيّرها** في PostgreSQL. حذفها من الملف لا يحذفها من التاريخ.

### 3. خطأ إملائي في أمر داخل README 🟡

`npx prisma genetate` ← `npx prisma generate`. من ينسخ الأمر كما هو سيحصل على خطأ.

### 4. ثلاث ثغرات "high" في `npm audit` 🟡

مصدرها مكتبة `effect` التي يستخدمها Prisma CLI (أداة تطوير فقط، لا تعمل داخل السيرفر). الحل المقترح من npm ‏(`audit fix --force`) يُرجع Prisma إلى الإصدار 6، وهذا يكسر المشروع. الحل الآمن هو `overrides` في `package.json`، وهو نفس الحل المستخدم في مشروع الدورة:

```json
"overrides": { "effect": "3.22.1" }
```

**النتيجة:** `found 0 vulnerabilities`.

## إثبات بقاء البيانات (Persistence)

```
POST  /api/books {"title":"Persist Me",...}   → 201
PATCH /api/books/<id> {"available":false}     → 200
(إيقاف السيرفر وتشغيله)
GET   /api/books/<id>  → {"title":"Persist Me",...,"available":false}   ✅

psql:  Clean Code      | t
       مقدمة ابن خلدون | t
       Persist Me      | f
```

## الدرس

> "يعمل على جهازي" ليس اختباراً. شغّل المشروع من الصفر **بنفس ترتيب README** كما سيفعل شخص آخر.
