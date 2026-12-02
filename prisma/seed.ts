// =====================================================================
// File: prisma/seed.ts
// EN: Adds the 2 sample books (the same ones the in-memory array had).
//     Run with:  npx prisma db seed   (or: npm run db:seed)
//     Safe to run many times: it only adds books when the table is empty.
// AR: يضيف الكتابين التجريبيين (نفس الكتابين اللذين كانا في المصفوفة).
//     التشغيل:  npx prisma db seed   (أو: npm run db:seed)
//     آمن للتشغيل عدة مرات: يضيف الكتب فقط إذا كان الجدول فارغاً.
// =====================================================================

import { prisma } from "../src/infrastructure/prisma.js";
import { env } from "../src/config/env.js";
import { BcryptPasswordHasher } from "../src/infrastructure/bcrypt-password-hasher.js";

// EN: How many books are already saved?
// AR: كم كتاباً محفوظاً بالفعل؟
const count = await prisma.book.count();

if (count === 0) {
  // EN: createMany = one INSERT with several rows.
  // AR: ‏createMany = أمر INSERT واحد بعدة صفوف.
  await prisma.book.createMany({
    data: [
      { title: "Clean Code", author: "Robert C. Martin", genre: "Programming" },
      { title: "مقدمة ابن خلدون", author: "ابن خلدون", genre: "History" },
    ],
  });
  console.log("🌱 Seeded 2 sample books.");
} else {
  console.log(`🌱 Skipped: the books table already has ${count} book(s).`);
}

// ---------------------------------------------------------------------
// EN: Session 7: create the FIRST ADMIN. Nobody can register as ADMIN through
//     the API (the role isn't accepted), so the first admin comes from here.
//     Set ADMIN_EMAIL and ADMIN_PASSWORD in .env. Safe to run many times:
//     an existing user with that email is promoted to ADMIN, the password is
//     NOT changed.
// AR: الجلسة 7: إنشاء أول ADMIN. لا أحد يستطيع التسجيل كـ ADMIN عبر الـ API
//     (الحقل role غير مقبول)، لذلك يأتي أول مدير من هنا.
//     ضع ADMIN_EMAIL و ADMIN_PASSWORD في .env. آمن للتشغيل عدة مرات:
//     إذا كان المستخدم موجوداً يُرقّى إلى ADMIN، ولا تتغير كلمة مروره.
// ---------------------------------------------------------------------
const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const adminPassword = process.env.ADMIN_PASSWORD;

if (!adminEmail || !adminPassword) {
  console.log("👤 Skipped admin: set ADMIN_EMAIL and ADMIN_PASSWORD in .env to create one.");
} else if (adminPassword.length < 8 || Buffer.byteLength(adminPassword, "utf8") > 72) {
  console.log("👤 Skipped admin: ADMIN_PASSWORD must be 8-72 bytes long.");
} else {
  const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (existing) {
    await prisma.user.update({ where: { id: existing.id }, data: { role: "ADMIN" } });
    console.log(`👤 ${adminEmail} already exists: role set to ADMIN (password unchanged).`);
  } else {
    const passwordHash = await new BcryptPasswordHasher(env.BCRYPT_SALT_ROUNDS).hash(adminPassword);
    await prisma.user.create({
      data: { email: adminEmail, name: process.env.ADMIN_NAME?.trim() || "Library Admin", passwordHash, role: "ADMIN" },
    });
    console.log(`👤 Created ADMIN ${adminEmail}.`);
  }
}

// EN: Close the database connection so the script can exit.
// AR: نغلق الاتصال بقاعدة البيانات حتى ينتهي السكربت.
await prisma.$disconnect();
