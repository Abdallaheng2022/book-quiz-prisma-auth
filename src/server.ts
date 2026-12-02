// =====================================================================
// File: src/server.ts
// EN: Entry point: the file we run. It only STARTS the server.
//     (Keeping app.ts separate makes automated testing easy later.)
// AR: نقطة البداية: الملف الذي نشغّله. وظيفته فقط تشغيل السيرفر.
//     (فصل app.ts عنه يجعل الاختبار الآلي سهلاً لاحقاً.)
// =====================================================================

// EN: Validated settings (loading this file checks .env first).
// AR: الإعدادات المُتحقق منها (استيراد هذا الملف يفحص .env أولاً).
import { env } from "./config/env.js";

// EN: The function that builds the Express app.
// AR: الدالة التي تبني تطبيق Express.
import { createApp } from "./app.js";

// EN: The wired-up controller (Prisma repository → service → controller).
// AR: المتحكم بعد ربطه (مستودع Prisma ← الخدمة ← المتحكم).
import { appDependencies } from "./container.js";

// EN: The shared Prisma Client (to close the database connection on exit).
// AR: عميل Prisma المشترك (لإغلاق الاتصال بقاعدة البيانات عند الإيقاف).
import { prisma } from "./infrastructure/prisma.js";

// EN: Build the app with the real (PostgreSQL) setup.
// AR: نبني التطبيق مع الإعداد الحقيقي (PostgreSQL).
const app = createApp(appDependencies);

// EN: Start listening for HTTP requests on the chosen port.
// AR: نبدأ الاستماع لطلبات HTTP على المنفذ المحدد.
const server = app.listen(env.PORT, () => {
  // EN: This callback runs once the server is ready.
  // AR: هذه الدالة تعمل مرة واحدة عندما يصبح السيرفر جاهزاً.
  console.log(`📚 Book API running at http://localhost:${env.PORT}`);
});

// ---------------------------------------------------------------------
// EN: GRACEFUL SHUTDOWN: when you press Ctrl+C (SIGINT) or the host stops
//     the app (SIGTERM), stop accepting requests, then close the
//     database connections cleanly before exiting.
// AR: الإيقاف الآمن: عند الضغط على Ctrl+C ‏(SIGINT) أو عندما يوقف الخادم
//     التطبيق (SIGTERM)، نتوقف عن استقبال الطلبات، ثم نغلق اتصالات
//     قاعدة البيانات بشكل نظيف قبل الخروج.
// ---------------------------------------------------------------------
async function shutdown(signal: string) {
  console.log(`\n${signal} received — closing the server…`);
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

// EN: Register the same handler for both signals.
// AR: نسجّل نفس الدالة للإشارتين.
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
