// =====================================================================
// File: src/infrastructure/prisma.ts
// LAYER: INFRASTRUCTURE (outer layer: external technology)
// AR: الطبقة: البنية التحتية (طبقة خارجية: تقنية خارجية)
// EN: Creates ONE shared Prisma Client for the whole app.
//     Every new client opens its own pool of database connections,
//     so we create it once here. Only the repository (and server.ts, to
//     disconnect) use it: the rest of the app never touches Prisma.
// AR: يُنشئ عميل Prisma واحداً مشتركاً للتطبيق كله.
//     كل عميل جديد يفتح مجموعة اتصالات خاصة به بقاعدة البيانات،
//     لذلك ننشئه مرة واحدة هنا. يستخدمه المستودع فقط (و server.ts لإغلاق
//     الاتصال): باقي التطبيق لا يتعامل مع Prisma أبداً.
// =====================================================================

// EN: Validated settings (DATABASE_URL is checked at startup).
// AR: الإعدادات المُتحقق منها (يُفحص DATABASE_URL عند التشغيل).
import { env } from "../config/env.js";

// EN: The DRIVER ADAPTER: Prisma 7 talks to PostgreSQL through the "pg" driver.
// AR: محوّل التشغيل: ‏Prisma 7 يتصل بـ PostgreSQL عبر مكتبة "pg".
import { PrismaPg } from "@prisma/adapter-pg";

// EN: The client GENERATED from prisma/schema.prisma by "npx prisma generate".
// AR: العميل الذي تم توليده من prisma/schema.prisma بالأمر "npx prisma generate".
import { PrismaClient } from "../generated/prisma/client.js";

// EN: Connect the adapter to our database URL.
// AR: نربط المحوّل برابط قاعدة البيانات.
const adapter = new PrismaPg({ connectionString: env.DATABASE_URL });

// EN: Export the single shared client.
// AR: نصدّر العميل المشترك الوحيد.
export const prisma = new PrismaClient({ adapter });
