# شرح واجب الجلسة 6: نقل الـ API إلى PostgreSQL باستخدام Prisma

> **الجلسة 7 (المصادقة والأدوار والأمان):** الشرح في [`docs/session-7/README.md`](docs/session-7/README.md)، ومراجعة هذا الواجب وإصلاحاته في [`docs/session-7/01-session-6-review.md`](docs/session-7/01-session-6-review.md).

هذا الملف يشرح كل خطوة في الواجب بالترتيب، ولماذا قمت بها.
المصطلحات التقنية مكتوبة بالإنجليزية كما تراها في الكود، وشرحها في القاموس في آخر الملف.

**نقطة البداية:** الـ API الذي بنيناه في الجلسة 4، بطبقاته الثلاث (Routes ← Controllers ← Services) والتحقق بـ Zod، وكان يحفظ الكتب في مصفوفة داخل الذاكرة تضيع عند إعادة التشغيل.

**ما تغيّر في هذا الواجب:**
1. أصبحت الكتب تُحفظ في PostgreSQL عبر Prisma.
2. أعدنا تنظيم الكود حسب **نمط المستودع (Repository Pattern)** و**مبدأ عكس الاعتماد (Dependency Inversion)** و**البنية البصلية (Onion Architecture)** كما في الشرائح 28 إلى 31.

## 1. ماذا يطلب الواجب، وأين نفذناه

| المطلوب | أين |
|---|---|
| 1. تعريف مخطط Prisma وتنفيذ الترحيل | `prisma/schema.prisma` و `prisma/migrations/` |
| 2. استبدال التخزين في الذاكرة بـ PostgreSQL | `src/infrastructure/prisma-book.repository.ts` و `src/infrastructure/prisma.ts` |
| 3. تنفيذ كل عمليات CRUD بـ Prisma | الدوال الخمس في `PrismaBookRepository` |
| 4. الحفاظ على عقد الـ API والتحقق | لم نغيّر المسارات ولا Zod ولا شكل الأخطاء |
| 5. اختبار كل نقاط النهاية والتأكد من بقاء البيانات | قسم 6 في README، والقسم 10 هنا |
| 6. توثيق استخدام الذكاء الاصطناعي والتحقق | قسم 7 في README |

## 2. ما هو Prisma، ولماذا نستخدمه؟

**Prisma** هو **ORM**: أداة تجعلنا نتعامل مع قاعدة البيانات بكود TypeScript بدلاً من كتابة SQL بأيدينا.

```ts
// بدلاً من:  SELECT * FROM books WHERE id = '...';
await prisma.book.findUnique({ where: { id } });
```

الفائدة: المحرر يكمل الأسماء تلقائياً، و TypeScript يكتشف الأخطاء قبل التشغيل، مثل كتابة `titel` بدلاً من `title`.

**خطوات العمل الأربع:**

```
نعرّف (schema.prisma) ← نرحّل (migrate) ← نولّد (generate) ← نستعلم (prisma.book...)
```

## 3. التثبيت والإعداد

```bash
npm install @prisma/client @prisma/adapter-pg pg
npm install -D prisma @types/pg
```

- **prisma**: أداة سطر الأوامر (migrate و generate و seed).
- **@prisma/client**: المكتبة التي نستعلم بها داخل الكود.
- **@prisma/adapter-pg** و **pg**: الطريقة التي يتصل بها Prisma 7 بقاعدة PostgreSQL.

**ملاحظة:** الأمر `npm install prisma` ثبّت نسخة تجريبية (8.0.0-rc) لا تطابق نسخة العميل (7.10.1). ثبّتُّ الاثنين على **7.10.1** حتى يتطابقا. يجب أن تكون نسختا `prisma` و `@prisma/client` متطابقتين دائماً.

**الملفات الجديدة:**

| الملف | مهمته |
|---|---|
| `.env` | فيه `DATABASE_URL`، أي رابط الاتصال بالقاعدة. **لا يُرفع على Git.** |
| `prisma.config.ts` | إعدادات أداة Prisma: مكان المخطط، ومجلد الترحيلات، وأمر البيانات الأولية، والرابط. |
| `prisma/schema.prisma` | تعريف النموذج `Book`. |
| `prisma/migrations/` | ملفات SQL لكل تغيير في القاعدة. **تُرفع على Git.** |
| `prisma/seed.ts` | يضيف كتابين تجريبيين. |
| `src/infrastructure/prisma.ts` | ينشئ عميل Prisma **مرة واحدة** للتطبيق كله. |
| `src/generated/prisma/` | العميل المولَّد. لا يُرفع على Git، ويُعاد إنشاؤه تلقائياً بعد `npm install`. |

**شكل رابط الاتصال:**

```
postgresql://المستخدم:كلمة_المرور@localhost:5432/book_api?schema=public
```

## 4. المخطط `prisma/schema.prisma`

```prisma
model Book {
  id        String   @id @default(uuid())
  title     String
  author    String
  genre     String
  available Boolean  @default(true)
  createdAt DateTime @default(now()) @map("created_at")
  updatedAt DateTime @updatedAt      @map("updated_at")
  @@map("books")
}
```

| الكتابة | معناها |
|---|---|
| `model Book` | نموذج واحد = جدول واحد. |
| `@id` | المفتاح الأساسي. |
| `@default(uuid())` | Prisma ينشئ معرّف UUID نصياً، **تماماً مثل `randomUUID()` سابقاً**. لذلك بقي `id` نصاً ولم يتغير عقد الـ API. |
| `@default(true)` | قيمة افتراضية. |
| `@updatedAt` | Prisma يحدّث الوقت تلقائياً عند كل تعديل. |
| `@map("created_at")` | الاسم في الكود `createdAt`، أما في قاعدة البيانات فهو `created_at`. |
| `@@map("books")` | اسم الجدول الحقيقي `books`. |

**لماذا لم نستخدم معرّفاً رقمياً (1، 2، 3) مثل واجب الجلسة 5؟** لأن الـ API كان يُرجع المعرّف نصاً بصيغة UUID، والواجب يطلب **الحفاظ على عقد الـ API**. لو غيّرناه إلى رقم لتعطل أي تطبيق يستخدم الـ API.

## 5. الترحيل (Migration)

الترحيل هو ملف SQL يحفظ كل تغيير في بنية القاعدة، بالترتيب ومع التاريخ، مثل Git لقاعدة البيانات.

```bash
npx prisma migrate dev --name init
```

هذا الأمر يقارن المخطط بقاعدة البيانات، ثم ينشئ ملف SQL داخل `prisma/migrations/`، وينفذه، ويسجّله في جدول اسمه `_prisma_migrations`.

**ما حدث في بيئة العمل:** الأمر `prisma migrate` يحتاج برنامجاً اسمه **schema engine** يُحمَّل من موقع Prisma، وهذا الموقع كان محجوباً في البيئة التي عملتُ فيها. لذلك كتبتُ ملف الترحيل `20261125140000_init/migration.sql` بنفس صيغة Prisma تماماً، ونفذته بـ `psql`، ثم تأكدت أن الجدول يطابق المخطط.

**عندك يعمل التحميل تلقائياً.** شغّل `npx prisma migrate dev` مرة واحدة، وسيطبق نفس الملف عبر Prisma ويسجّله.

**قاعدة مهمة:** تعديل `schema.prisma` وحده **لا يغيّر** قاعدة البيانات. بعد أي تعديل:
1. `npx prisma migrate dev --name وصف_التغيير` لتحديث القاعدة.
2. `npx prisma generate` لتحديث العميل. **في Prisma 7 لا ينفذه `migrate dev` تلقائياً** كما كان في النسخ القديمة، فلا تنسَه.

## 6. العميل المشترك `src/infrastructure/prisma.ts`

```ts
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });
export const prisma = new PrismaClient({ adapter });
```

**لماذا مرة واحدة فقط؟** كل عميل جديد يفتح مجموعة اتصالات خاصة به بقاعدة البيانات. لو أنشأنا عميلاً في كل طلب، لامتلأت القاعدة بالاتصالات وتوقفت عن الرد.

## 7. البنية: المستودع وعكس الاعتماد والبنية البصلية

### 7.1 المشكلة بدون مستودع

لو كتبنا استعلامات Prisma داخل الخدمة مباشرة، تصبح الخدمة **مربوطة بإحكام (Tight Coupling)** بـ Prisma:

```
BookService ──▶ Prisma Client
```

النتيجة: لا يمكن اختبار الخدمة بدون قاعدة بيانات، ولو غيّرنا قاعدة البيانات أو الـ ORM لاضطررنا لتعديل منطق العمل نفسه.

### 7.2 الحل: واجهة بين الخدمة وقاعدة البيانات (الشريحة 29)

نضع **واجهة (Interface)** في المنتصف. الواجهة **عقد** يحدد ما هي العمليات الموجودة، ولا يحدد كيف تُنفَّذ:

```ts
// src/domain/book.repository.ts
export interface IBookRepository {
  findAll(): Promise<Book[]>;
  findById(id: string): Promise<Book | null>;
  create(data: NewBook): Promise<Book>;
  update(id: string, changes: BookChanges): Promise<Book | null>;
  delete(id: string): Promise<boolean>;
}
```

ثم الخدمة **تعتمد على الواجهة**، وليس على Prisma:

```ts
// src/application/book.service.ts
export class BookService implements IBookService {
  constructor(private readonly repository: IBookRepository) {}

  async getAll() {
    return this.repository.findAll();
  }
}
```

```
BookService ──▶ IBookRepository ◀── PrismaBookRepository
                    (الواجهة)       ◀── InMemoryBookRepository
```

**لماذا اسمه "عكس" الاعتماد؟** بدون الواجهة، منطق العمل يعتمد على كود قاعدة البيانات. بعد الواجهة انعكس الاتجاه: كود قاعدة البيانات هو من يعتمد على **عقدنا** ويطبّقه.

**الفوائد الثلاث في الشريحة 29:**

| الفائدة | كيف تظهر في مشروعنا |
|---|---|
| **تطبيقات قابلة للاستبدال** | عندنا تطبيقان لنفس الواجهة: `PrismaBookRepository` لقاعدة البيانات، و `InMemoryBookRepository` للذاكرة. الخدمة لا تعرف أيهما تستخدم. |
| **اختبار أسهل** | الاختبارات تعطي الخدمة مستودع الذاكرة، فتعمل في ثانية ونصف **بدون PostgreSQL**. |
| **ربط مرن (Loose Coupling)** | كل كود Prisma في ملف واحد فقط. تغيير قاعدة البيانات لا يمس الخدمة ولا الـ Controller. |

### 7.3 حقن الاعتماد (Dependency Injection)

لاحظ أن `BookService` **لا يُنشئ** المستودع بنفسه، بل يستقبله في الـ `constructor`. هذا اسمه **حقن الاعتماد**: الاعتماد يُعطى للصنف من الخارج.

`private readonly repository` في الـ `constructor` اختصار في TypeScript يعني: استقبل القيمة، واحفظها باسم `this.repository`، ولا تسمح بتغييرها.

### 7.4 جذر التركيب `src/container.ts`

مكان واحد فقط في التطبيق يُنشئ الأصناف الحقيقية ويربطها ببعض:

```ts
const bookRepository = new PrismaBookRepository(prisma);   // البنية التحتية
const bookService    = new BookService(bookRepository);    // التطبيق
export const bookController = new BookController(bookService); // العرض
```

**لتغيير قاعدة البيانات:** نكتب صنفاً جديداً يطبّق `IBookRepository`، ونغيّر **السطر الأول فقط**. الاختبارات تفعل ذلك تماماً، فتستخدم `InMemoryBookRepository` بدلاً من `PrismaBookRepository`.

### 7.5 البنية البصلية (الشريحتان 30 و 31)

الكود مقسّم إلى أربع طبقات، مثل طبقات البصلة. **القاعدة الذهبية: الاعتماد يتجه دائماً نحو الداخل.** الطبقات الداخلية لا تعرف شيئاً عن الخارجية.

| الطبقة | في الشريحة (التذاكر) | في مشروعنا | ما تستورده |
|---|---|---|---|
| **العرض (Presentation)**، خارجية | TicketController و TicketRoutes | `presentation/`: `BookController` والمسارات وقواعد Zod | طبقة التطبيق فقط |
| **التطبيق (Application)** | TicketService و ITicketService | `application/`: `BookService` و `IBookService` | طبقة النطاق فقط |
| **النطاق (Domain)**، المركز | ITicketRepository و Ticket | `domain/`: الكيان `Book` والواجهة `IBookRepository` | **لا شيء** |
| **البنية التحتية (Infrastructure)**، خارجية | Prisma Client و PrismaTicketRepository | `infrastructure/`: عميل Prisma والمستودعان | طبقة النطاق (لتطبيق العقد) |

**تحققت من الاتجاه** بعرض ما تستورده كل طبقة:
- **النطاق** لا يستورد إلا ملفاته.
- **التطبيق** يستورد من النطاق فقط.
- **البنية التحتية** تستورد عقد النطاق و Prisma.
- **العرض** يستورد واجهة الخدمة و Express و Zod، ولا يعرف Prisma أبداً.

**لماذا وضعنا قواعد Zod في طبقة العرض؟** لأن فحص مدخلات HTTP من مسؤولية طبقة الويب. الخدمة تستقبل بيانات نظيفة جاهزة.

### 7.6 المستودع الحقيقي: من المصفوفة إلى Prisma

كل كود قاعدة البيانات موجود في `src/infrastructure/prisma-book.repository.ts`:

| دالة الواجهة | قبل (المصفوفة) | بعد (Prisma) |
|---|---|---|
| `findAll()` | `return books` | `prisma.book.findMany({ orderBy: { createdAt: "asc" } })` |
| `findById(id)` | `books.find(...)` | `prisma.book.findUnique({ where: { id } })` |
| `create(data)` | `books.push(...)` | `prisma.book.create({ data })` |
| `update(id, changes)` | `Object.assign(book, data)` | `prisma.book.update({ where: { id }, data })` |
| `delete(id)` | `books.splice(...)` | `prisma.book.delete({ where: { id } })` |

**ثلاث أفكار مهمة في الكود:**

**أ) `async` و `await`:** قاعدة البيانات تحتاج وقتاً للرد، لذلك أصبحت كل الدوال `async`، والـ Controller يستخدم `await`. و Express 5 يلتقط أي خطأ داخل دالة `async` ويرسله إلى معالج الأخطاء تلقائياً.

**ب) خطأ P2025 يعني "السجل غير موجود":** عند تعديل أو حذف كتاب غير موجود، لا يُرجع Prisma قيمة `null`، بل يرمي خطأً رمزه **P2025**. نلتقطه في المستودع ونُرجع `null` أو `false`، فيرد الـ Controller بـ 404 كما كان سابقاً.

```ts
try {
  return await this.prisma.book.update({ where: { id }, data: changes, select: bookFields });
} catch (error) {
  if (isNotFound(error)) return null;   // P2025 ← 404
  throw error;                           // أي خطأ آخر ← معالج الأخطاء
}
```

**ج) `select: bookFields`:** الجدول فيه `created_at` و `updated_at`، لكنها تفاصيل تخزين وليست جزءاً من الكتاب. نختار الحقول الخمسة فقط، فيبقى شكل الرد كما هو تماماً.

### 7.7 الـ Controller أصبح صنفاً

```ts
export class BookController {
  constructor(private readonly service: IBookService) {}

  getAll = async (_req: Request, res: Response) => {
    res.json(await this.service.getAll());
  };
}
```

**لماذا كتبنا الدوال بشكل `getAll = async (...) => {...}` (دوال سهمية)؟** لأننا نمررها إلى Express هكذا: `router.get("/", controller.getAll)`. الدالة العادية تفقد `this` عند تمريرها، فيصبح `this.service` غير معرّف ويتعطل الطلب. الدالة السهمية تحتفظ بـ `this` دائماً.

## 8. ما الذي لم يتغير (عقد الـ API)

الروابط، والطرق، ورموز الحالة، و Zod، وشكل الأخطاء: كلها كما هي. **الدليل:** مجموعة Postman نفسها تعمل بدون أي تعديل، واختبار `tests/api.test.ts` يتحقق من الحقول الخمسة في الرد بالضبط.

**لماذا ما زلنا نحتاج Zod مع أن Prisma آمن من ناحية الأنواع؟** لأن أنواع Prisma تفحص **كودنا** أثناء الكتابة، أما Zod فيفحص **بيانات المستخدم** أثناء التشغيل. Prisma لا يعرف مثلاً أن العنوان المكوّن من مسافات فقط غير مقبول. هذا هو سؤال مراجعة الكود في الشريحة 37: **التخزين تغيّر، لكن عقد الـ API بقي كما هو.**

## 9. إضافات صغيرة

1. **التحقق من `DATABASE_URL` عند التشغيل:** إذا كان مفقوداً، يتوقف السيرفر برسالة واضحة.
2. **رمز 503 عند توقف قاعدة البيانات:** في الاختبار أوقفت PostgreSQL، فكان الرد `500` عاماً. بحثت عن رمز الخطأ فوجدته **P1001** ("لا يمكن الوصول لسيرفر القاعدة")، فأصبح معالج الأخطاء يرد بـ **503** مع رسالة "Database unavailable, please try again later". الرمز 503 يعني أن المشكلة مؤقتة، و 500 يعني خللاً في الكود.
3. **الإيقاف الآمن:** عند الضغط على `Ctrl + C`، نغلق اتصالات قاعدة البيانات قبل الخروج.
4. **البيانات الأولية:** `npx prisma db seed` يضيف الكتابين فقط إذا كان الجدول فارغاً، فلا يكررهما.

## 10. الاختبار

| الاختبار | النتيجة |
|---|---|
| `npm test`: ‏8 اختبارات بمستودع الذاكرة، حتى مع إيقاف PostgreSQL وبدون ملف `.env` | كلها نجحت ✅ |
| مجموعة Postman (15 طلباً و24 فحصاً) | كلها نجحت ✅ |
| شكل الرد: الحقول الخمسة فقط، والمعرّف UUID | ✅ |
| إضافة وتعديل كتاب ← يظهر في القاعدة بـ `psql` | ✅ |
| **بقاء البيانات:** إيقاف السيرفر ثم تشغيله ← الكتاب ما زال موجوداً بتعديله | ✅ |
| الحذف ← الصف اختفى من القاعدة | ✅ |
| معرّف ليس UUID مثل `/api/books/nope` ← 404 وليس 500 | ✅ |
| النص العربي وحذف المسافات يُحفظان بشكل صحيح | ✅ |
| إيقاف PostgreSQL ← 503، والسيرفر ما زال يعمل، وبعد تشغيلها ← 200 | ✅ |
| بيانات خاطئة والقاعدة متوقفة ← 400 (التحقق يعمل قبل الاتصال بالقاعدة) | ✅ |
| بدون `DATABASE_URL` ← السيرفر يرفض التشغيل برسالة واضحة | ✅ |
| `npx prisma db seed` مرتين ← كتابان فقط بدون تكرار | ✅ |
| البناء والتشغيل `npm run build` ثم `npm start` | ✅ |
| تثبيت جديد من الملف المضغوط: ‏`npm install` ثم الترحيل ثم البيانات الأولية ثم Postman | ✅ |

## 11. كيف تشغّله بنفسك

```bash
cd book-quiz-api
npm install
cp .env.example .env
```

**1. ضع كلمة مرور PostgreSQL في `.env`:**

```
DATABASE_URL="postgresql://postgres:كلمة_المرور@localhost:5432/book_api?schema=public"
```

على Linux، إذا لم تكن قد وضعت كلمة مرور للمستخدم `postgres` بعد (مشكلة `Peer authentication failed`):

```bash
sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'كلمة_المرور';"
```

**2. أنشئ القاعدة، ثم نفّذ الترحيل والبيانات الأولية:**

```bash
createdb -h localhost -U postgres book_api
npx prisma migrate dev
npx prisma db seed
npm run dev
```

**3. شغّل الاختبارات (لا تحتاج قاعدة بيانات):**

```bash
npm test
```

يجب أن ترى `# pass 8` و `# fail 0`.

**4. تأكد:** افتح `http://localhost:3000/api/books`، ثم أضف كتاباً من Postman، وأوقف السيرفر بـ `Ctrl + C` وشغّله مرة أخرى. الكتاب يجب أن يبقى.

**لرؤية الجدول في المتصفح:** `npx prisma studio`.

**إذا ظهرت مشكلة:**

| ما يظهر لك | الحل |
|---|---|
| `DATABASE_URL is required` | أنشئ ملف `.env` من `.env.example`. |
| `P1001: Can't reach database server` | PostgreSQL متوقف. شغّله بـ `sudo systemctl start postgresql`. |
| `P1000: Authentication failed` | كلمة المرور في `DATABASE_URL` خاطئة. |
| `Database "book_api" does not exist` | نفّذ أمر `createdb` في الخطوة 2. |
| `The table "public.books" does not exist` | نسيت `npx prisma migrate dev`. |
| `Cannot find module '../generated/prisma/client.js'` | شغّل `npx prisma generate`. |
| رد بـ 503 من الـ API | قاعدة البيانات متوقفة. شغّلها، والـ API سيعود للعمل وحده. |

---

## قاموس المصطلحات

### الـ API والسيرفر

| المصطلح | الشرح |
|---|---|
| **API** | واجهة برمجة التطبيقات: مجموعة روابط تستدعيها البرامج الأخرى لجلب البيانات أو تعديلها. |
| **REST** | أسلوب لتصميم الـ API: المورد (مثل `books`) مع طريقة HTTP (مثل GET أو POST) يصفان العملية. |
| **Endpoint** | نقطة نهاية: طريقة واحدة مع رابط واحد، مثل `GET /api/books`. |
| **CRUD** | إنشاء، قراءة، تحديث، حذف: العمليات الأربع الأساسية على البيانات. |
| **HTTP Method** | فعل الطلب: GET للقراءة، POST للإنشاء، PATCH للتحديث الجزئي، DELETE للحذف. |
| **Status Code** | رقم في الرد يوضح ما حدث: 2xx نجاح، 4xx خطأ من العميل، 5xx خلل في السيرفر. |
| **200 / 201 / 204** | تم / تم الإنشاء / نجاح بدون محتوى. |
| **400 / 404 / 413 / 415 / 500** | طلب غير صالح / غير موجود / جسم كبير جداً / نوع بيانات غير مدعوم / خطأ داخلي في السيرفر. |
| **JSON** | صيغة نصية للبيانات: `{ "key": "value" }`. |
| **Request body** (`req.body`) | البيانات التي يرسلها العميل مع POST أو PATCH. |
| **URL params** (`req.params`) | الأجزاء المتغيرة في الرابط، مثل `:id`. |
| **Header** | معلومات إضافية مع الطلب، مثل `Content-Type` الذي يحدد نوع البيانات المرسلة. |
| **Node.js** | بيئة تشغّل JavaScript خارج المتصفح، على السيرفرات. |
| **Express** | إطار عمل صغير لـ Node.js يسهّل المسارات والوسطاء. يبني فوق Node ولا يستبدله. |
| **TypeScript** | JavaScript مع الأنواع؛ يكتشف الأخطاء أثناء كتابة الكود. |
| **Zod** | مكتبة تتحقق من البيانات أثناء تشغيل التطبيق، لأن مدخلات المستخدم غير موثوقة. |
| **Schema** | مجموعة قواعد تصف شكل البيانات الصحيحة. |
| **safeParse** | فحص من Zod يُرجع النتيجة (نجاح أو خطأ) بدلاً من رمي خطأ. |
| **Middleware** | وسيط: دالة تعمل بين الطلب والرد، وتستدعي `next()` للمتابعة. |
| **Router** | موجّه يجمع نقاط النهاية المرتبطة، مثل كل مسارات `/api/books`. |
| **Route / Controller / Service** | المسار = أين (خريطة الروابط). المتحكم = التعامل مع HTTP. الخدمة = منطق العمل والبيانات. |
| **Layered architecture** | البنية الطبقية: تقسيم الكود بحيث لكل طبقة مهمة واحدة. |
| **In-memory storage** | تخزين في الذاكرة: البيانات في متغير داخل RAM، وتضيع عند إعادة التشغيل. |
| **Centralized error handler** | معالج أخطاء مركزي: وسيط واحد بأربعة معاملات يُنسّق كل الأخطاء بنفس الشكل. |
| **Environment variables / .env** | متغيرات البيئة: إعدادات خارج الكود. `.env` خاص، و `.env.example` قالب آمن للرفع. |
| **UUID** | معرّف فريد عشوائي، مثل `e3d32682-7603-447e-889e-38d15fe9b4f1`. |
| **ESM** | نظام الوحدات الحديث `import/export`. لهذا تنتهي الاستيرادات في السيرفر بـ `.js`. |
| **Postman** | تطبيق لإرسال طلبات HTTP وفحص الردود يدوياً. |
| **Newman** | نسخة سطر الأوامر من Postman، تشغّل مجموعة الطلبات آلياً. |

### Prisma

| المصطلح | الشرح |
|---|---|
| **ORM** | أداة تربط الكود بقاعدة البيانات، فنكتب TypeScript بدلاً من SQL. |
| **Prisma** | ORM حديث لـ Node.js و TypeScript، يولّد عميلاً آمناً من ناحية الأنواع. |
| **Prisma Schema** (`schema.prisma`) | ملف يعرّف النماذج (الجداول) وحقولها وعلاقاتها. |
| **Model** | نموذج: تعريف جدول واحد داخل مخطط Prisma. |
| **Attribute** (`@id` و `@default` و `@map`) | خصائص تضيف قواعد للحقل، مثل المفتاح الأساسي أو القيمة الافتراضية. |
| **Datasource** | تحديد نوع قاعدة البيانات المستخدمة (هنا PostgreSQL). |
| **Generator** | يحدد ما يولّده Prisma، وأين يضعه. |
| **Prisma Client** | المكتبة المولّدة التي نستعلم بها، مثل `prisma.book.findMany()`. |
| **prisma generate** | يولّد العميل من المخطط. يُعاد بعد كل تعديل على المخطط. |
| **Migration** | ترحيل: ملف SQL يسجّل تغييراً واحداً في بنية القاعدة، بالترتيب. |
| **prisma migrate dev** | ينشئ ترحيلاً جديداً من تعديلات المخطط وينفذه، للتطوير. |
| **prisma migrate deploy** | ينفذ الترحيلات الموجودة فقط، للإنتاج. |
| **`_prisma_migrations`** | جدول يسجّل فيه Prisma الترحيلات التي نُفذت. |
| **Model-first** | نكتب المخطط أولاً، ثم ننشئ القاعدة منه بالترحيلات. وهو أسلوبنا. |
| **Database-first** | القاعدة موجودة أولاً، ثم نقرأ بنيتها إلى المخطط بالأمر `prisma db pull`. |
| **Seed** | بيانات أولية تُضاف بالأمر `npx prisma db seed`. |
| **Prisma Studio** | صفحة ويب لتصفح الجداول وتعديلها، بالأمر `npx prisma studio`. |
| **Driver adapter** | الطريقة التي يتصل بها Prisma 7 بالقاعدة عبر مكتبة مثل `pg`. |
| **Connection string** (`DATABASE_URL`) | رابط الاتصال: المستخدم وكلمة المرور والمضيف والمنفذ واسم القاعدة. |
| **Connection pool** | مجموعة اتصالات مفتوحة يعيد التطبيق استخدامها، ولهذا ننشئ عميلاً واحداً فقط. |
| **findMany / findUnique / create / update / delete** | دوال Prisma للعرض والبحث والإنشاء والتعديل والحذف. |
| **where / data / select / orderBy** | `where` لتحديد السجل، و `data` للقيم الجديدة، و `select` للحقول المطلوبة، و `orderBy` للترتيب. |
| **P2025** | رمز خطأ Prisma: السجل المطلوب تعديله أو حذفه غير موجود. |
| **P1001** | رمز خطأ Prisma: لا يمكن الوصول إلى سيرفر قاعدة البيانات. |
| **503 Service Unavailable** | الخدمة غير متاحة مؤقتاً، أعد المحاولة لاحقاً. |
| **Persistence** | بقاء البيانات: لا تضيع عند إعادة تشغيل السيرفر. |
| **API contract** | عقد الـ API: الروابط والطرق وأشكال الطلبات والردود التي يعتمد عليها العملاء. |
| **Graceful shutdown** | الإيقاف الآمن: إنهاء الطلبات وإغلاق الاتصالات قبل الخروج. |


---

### البنية (Architecture)

| المصطلح | الشرح |
|---|---|
| **Repository pattern** | نمط المستودع: فصل كود الوصول للبيانات عن منطق العمل في صنف خاص، مثل `PrismaBookRepository`. |
| **Interface** | واجهة: عقد يحدد أسماء الدوال ومدخلاتها ومخرجاتها، بدون تنفيذ. مثل `IBookRepository`. |
| **implements** | كلمة في TypeScript تعني أن الصنف يطبّق الواجهة، ويتحقق المترجم أن كل دوالها موجودة. |
| **Class / Instance** | الصنف قالب، والنسخة (Instance) كائن حقيقي يُنشأ منه بـ `new`. |
| **Dependency** | اعتماد: شيء يحتاجه الصنف ليعمل، مثل حاجة الخدمة إلى مستودع. |
| **Dependency Inversion Principle** | مبدأ عكس الاعتماد: اعتمد على التجريد (الواجهة) وليس على التنفيذ (Prisma). |
| **Dependency Injection** | حقن الاعتماد: إعطاء الصنف ما يحتاجه من الخارج عبر الـ `constructor`، بدلاً من أن يُنشئه بنفسه. |
| **Tight / Loose coupling** | ربط محكم: تغيير جزء يكسر الآخر. ربط مرن: الأجزاء مستقلة ويمكن استبدالها. |
| **Abstraction** | تجريد: وصف ما يفعله الشيء بدون تفاصيل كيف يفعله. |
| **Onion Architecture** | البنية البصلية: طبقات حول مركز، والاعتماد يتجه دائماً نحو الداخل. |
| **Domain layer** | طبقة النطاق، المركز: الكيانات وعقود المستودعات، ولا تعتمد على أي تقنية. |
| **Application layer** | طبقة التطبيق: الخدمات وحالات الاستخدام. |
| **Infrastructure layer** | طبقة البنية التحتية: التقنيات الخارجية مثل Prisma و PostgreSQL. |
| **Presentation layer** | طبقة العرض: ما يتعامل مع العميل، أي HTTP والمسارات والمتحكمات. |
| **Entity** | كيان: كائن من منطق العمل له هوية، مثل `Book`. |
| **Use case** | حالة استخدام: عملية يطلبها المستخدم، مثل "أضف كتاباً". |
| **Composition root** | جذر التركيب: المكان الوحيد الذي تُنشأ فيه الأصناف الحقيقية وتُربط، وهو `container.ts`. |
| **Arrow function** | دالة سهمية `() => {}`: تحتفظ بقيمة `this`، لذلك استخدمناها في الـ Controller. |
| **Unit test** | اختبار وحدة: يختبر جزءاً واحداً (مثل الخدمة) بمعزل عن الباقي. |
| **node:test** | أداة الاختبار المدمجة في Node.js، تعمل بالأمر `npm test` بدون تثبيت شيء. |
| **API versioning** | ترقيم إصدارات الـ API، مثل `/api/v1`، لإجراء تغييرات كبيرة بدون كسر العملاء الحاليين. ذُكر في الشريحة 32، ولم نستخدمه لأن العقد لم يتغير. |
