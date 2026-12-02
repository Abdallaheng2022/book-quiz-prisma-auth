// =====================================================================
// File: src/config/env.ts
// EN: Loads settings from the ".env" file and VALIDATES them before the
//     server starts ("fail early" = stop immediately if config is wrong).
// AR: يقرأ الإعدادات من ملف ".env" ويتحقق من صحتها قبل تشغيل السيرفر
//     ("الفشل المبكر" = نوقف التشغيل فوراً إذا كانت الإعدادات خاطئة).
// =====================================================================

// EN: Reads the ".env" file and puts its values into process.env.
// AR: يقرأ ملف ".env" ويضع قيمه داخل process.env.
import "dotenv/config";

// EN: Import Zod, the library we use to validate data at runtime.
// AR: نستورد مكتبة Zod التي نستخدمها للتحقق من البيانات أثناء التشغيل.
import { z } from "zod";

// EN: A schema = a set of rules describing what valid settings look like.
// AR: المخطط (Schema) = مجموعة قواعد تصف شكل الإعدادات الصحيحة.
const envSchema = z.object({
  // EN: PORT: convert text to number, must be an integer 1-65535, default 3000.
  // AR: PORT: نحوّل النص إلى رقم، ويجب أن يكون عدداً صحيحاً بين 1 و 65535، والافتراضي 3000.
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),

  // EN: DATABASE_URL: required; must start with postgresql:// or postgres://
  // AR: ‏DATABASE_URL: إجباري؛ ويجب أن يبدأ بـ postgresql:// أو postgres://
  DATABASE_URL: z
    .string({ error: "DATABASE_URL is required (see .env.example)" })
    .regex(/^postgres(ql)?:\/\//, "DATABASE_URL must start with postgresql://"),

  // ---------------- Session 7: authentication | الجلسة 7: المصادقة ----------------

  // EN: Secret used to SIGN access tokens. Whoever knows it can create a token
  //     for any user, so: at least 32 characters, only in .env, never in Git.
  // AR: السر المستخدم لتوقيع الـ access tokens. من يعرفه يستطيع إنشاء توكن لأي
  //     مستخدم، لذلك: 32 حرفاً على الأقل، وفي .env فقط، ولا يُرفع على Git أبداً.
  JWT_ACCESS_SECRET: z
    .string({ error: "JWT_ACCESS_SECRET is required (see .env.example)" })
    .min(32, "JWT_ACCESS_SECRET must be at least 32 characters long"),

  // EN: Access token lifetime in seconds (default 15 minutes).
  // AR: عمر الـ access token بالثواني (الافتراضي 15 دقيقة).
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),

  // EN: Refresh token lifetime in days (default 7).
  // AR: عمر الـ refresh token بالأيام (الافتراضي 7).
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),

  // EN: bcrypt cost factor. 10-15 allowed; 12 is a good default.
  // AR: معامل كلفة bcrypt. المسموح من 10 إلى 15، و 12 قيمة افتراضية جيدة.
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),

  // EN: Rate limiting: window length, failed login/register attempts, all API requests.
  // AR: حد الطلبات: طول النافذة الزمنية، محاولات الدخول/التسجيل الفاشلة، كل طلبات الـ API.
  RATE_LIMIT_WINDOW_MINUTES: z.coerce.number().int().positive().default(15),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  API_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
});

// EN: Check process.env against the rules without throwing an exception.
// AR: نفحص process.env مقابل القواعد بدون رمي استثناء (خطأ).
const result = envSchema.safeParse(process.env);

// EN: If the settings are invalid...
// AR: إذا كانت الإعدادات غير صحيحة...
if (!result.success) {
  // EN: ...print a clear message explaining what is wrong...
  // AR: ...نطبع رسالة واضحة تشرح الخطأ...
  // EN: z.prettifyError turns Zod errors into readable text.
  // AR: z.prettifyError يحوّل أخطاء Zod إلى نص سهل القراءة.
  console.error("❌ Invalid environment configuration:\n" + z.prettifyError(result.error));
  // EN: ...and stop the program (exit code 1 = failure).
  // AR: ...ونوقف البرنامج (رمز الخروج 1 = فشل).
  process.exit(1);
}

// EN: Export the validated, correctly-typed settings for other files.
// AR: نصدّر الإعدادات الصحيحة (بأنواعها الصحيحة) لتستخدمها الملفات الأخرى.
export const env = result.data;
