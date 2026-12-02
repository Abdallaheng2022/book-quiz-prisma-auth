// =====================================================================
// File: prisma.config.ts
// EN: Settings for the Prisma CLI (migrate, generate, seed, studio).
// AR: إعدادات أداة Prisma في سطر الأوامر (migrate و generate و seed و studio).
// =====================================================================

// EN: Load .env so DATABASE_URL is available here.
// AR: نقرأ ملف .env حتى يكون DATABASE_URL متاحاً هنا.
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  // EN: Where the schema file is.
  // AR: مكان ملف المخطط.
  schema: "prisma/schema.prisma",
  migrations: {
    // EN: Where migration folders are saved (keep them in Git).
    // AR: مكان حفظ مجلدات الترحيل (تُرفع على Git).
    path: "prisma/migrations",
    // EN: Command used by "npx prisma db seed" to add sample books.
    // AR: الأمر الذي يستخدمه "npx prisma db seed" لإضافة كتب تجريبية.
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // EN: Read DATABASE_URL directly (NOT env("DATABASE_URL")): env() throws when the
    //     variable is missing, which broke "npm install" (postinstall runs
    //     "prisma generate") before .env existed. "generate" doesn't need a URL;
    //     migrate/seed still fail with a clear message if it's missing.
    // AR: نقرأ DATABASE_URL مباشرة (وليس env("DATABASE_URL")): لأن env() يرمي خطأ إذا كان
    //     المتغير غير موجود، وهذا كان يكسر "npm install" (لأن postinstall يشغّل
    //     "prisma generate") قبل إنشاء .env. الأمر "generate" لا يحتاج الرابط،
    //     أما migrate و seed فما زالا يتوقفان برسالة واضحة إذا كان مفقوداً.
    url: process.env["DATABASE_URL"],
  },
});
