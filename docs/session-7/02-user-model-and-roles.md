# 2) نموذج المستخدم والأدوار (User + Role)

## الفكرة

نحتاج في قاعدة البيانات:
1. **المستخدمين**: من هم، وما بصمة كلمة مرورهم، وما **دورهم** (USER أو ADMIN).
2. **جلسات الدخول**: صف لكل جهاز سجّل الدخول، حتى نستطيع إنهاءه عند الخروج.

## الكود: `prisma/schema.prisma`

```prisma
enum Role {
  USER
  ADMIN
}

model User {
  id            String         @id @default(uuid())
  email         String         @unique
  name          String
  passwordHash  String         @map("password_hash")
  role          Role           @default(USER)
  createdAt     DateTime       @default(now()) @map("created_at")
  updatedAt     DateTime       @updatedAt      @map("updated_at")
  refreshTokens RefreshToken[]
  @@map("users")
}

model RefreshToken {
  id        String    @id @default(uuid())
  tokenHash String    @unique @map("token_hash")
  userId    String    @map("user_id")
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  expiresAt DateTime  @map("expires_at")
  revokedAt DateTime? @map("revoked_at")
  createdAt DateTime  @default(now()) @map("created_at")
  @@index([userId])
  @@map("refresh_tokens")
}
```

حافظنا على نفس أسلوب الجلسة 6: أسماء الجداول بأحرف صغيرة وجمع (`users`)، والأعمدة بـ `snake_case` عبر `@map`.

## شرح القرارات

| القرار | لماذا |
|---|---|
| `enum Role` | قاعدة البيانات **نفسها** ترفض أي قيمة غير `USER` أو `ADMIN`. لو كان العمود `String` لأمكن حفظ `"admin "` أو `"SUPERUSER"` بالخطأ |
| `role @default(USER)` | كل حساب جديد يبدأ بأقل صلاحية (**مبدأ أقل الصلاحيات**) |
| `email @unique` | فهرس فريد في PostgreSQL. حتى لو وصل طلبا تسجيل في نفس اللحظة، القاعدة تمنع التكرار |
| `passwordHash` وليس `password` | الاسم يوضّح أننا **لا** نخزّن كلمة المرور |
| جدول `refresh_tokens` منفصل | المستخدم قد يدخل من لابتوب وهاتف، ولكل جهاز جلسة. الخروج من جهاز لا يُخرج الآخر |
| `revokedAt` بدل الحذف | نحتفظ بالجلسات المنتهية لنكتشف إعادة استخدام توكن مسروق (الملف 06) |
| `onDelete: Cascade` | حذف المستخدم يحذف جلساته تلقائياً |

## من أين يأتي أول ADMIN؟

**لا أحد يستطيع التسجيل كـ ADMIN عبر الـ API.** قاعدة Zod للتسجيل `.strict()`، فإرسال `"role": "ADMIN"` يعطي `400`. (الشريحة 20: "user cannot define its role".)

أول ADMIN يأتي من `prisma/seed.ts`، الذي يقرأ `ADMIN_EMAIL` و `ADMIN_PASSWORD` من `.env`:

```bash
npm run db:seed
# 👤 Created ADMIN admin@library.local.
npm run db:seed        # مرة ثانية
# 👤 admin@library.local already exists: role set to ADMIN (password unchanged).
```

السكربت آمن للتكرار: لا ينشئ حساباً مكرراً، ولا يغيّر كلمة مرور موجودة.

لترقية مستخدم موجود يدوياً:

```sql
UPDATE users SET role = 'ADMIN' WHERE email = 'someone@example.com';
```

## في طبقة النطاق (Domain)

`src/domain/user.ts` يعرّف الكيان بدون Prisma:

```ts
export const ROLES = ["USER", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export interface User { id: string; email: string; name: string; role: Role; }        // ما يُرسل للعميل
export interface UserWithPassword extends User { passwordHash: string; }              // للدخول فقط
```

فصلنا النوعين حتى يمنع **TypeScript نفسه** إرجاع `passwordHash` بالخطأ: الدوال التي ترد على العميل تُرجع `User`، و `User` ليس فيه حقل `passwordHash`.

## الترحيل

`prisma/migrations/20261130120000_add_auth/migration.sql`: ينشئ `Role` و `users` و `refresh_tokens` والفهارس والمفتاح الأجنبي. **يضيف فقط**، ولا يلمس جدول `books`، فالكتب الموجودة تبقى.

## كيف تحققنا

```
$ psql -c '\d users'
 role | "Role" | not null | 'USER'::"Role"
 "users_email_key" UNIQUE, btree (email)

$ psql -c 'select email, role, left(password_hash,7) from users'
 admin@library.local | ADMIN | $2b$12$
```

اختبار: `a client cannot choose its role (role: ADMIN is rejected)`.
