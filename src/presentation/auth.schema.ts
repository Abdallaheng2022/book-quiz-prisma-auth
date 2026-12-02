// =====================================================================
// File: src/presentation/auth.schema.ts  (Presentation layer)
// EN: Zod rules for the auth endpoints. Like book.schema.ts, they are
//     .strict(): unknown fields are REJECTED. That is how a client is stopped
//     from sending { "role": "ADMIN" } at registration.
// AR: قواعد Zod لنقاط المصادقة. مثل book.schema.ts، هي ‎.strict()‎:
//     الحقول غير المعروفة تُرفض. وبهذا نمنع العميل من إرسال
//     { "role": "ADMIN" } عند التسجيل.
// =====================================================================

import { z } from "zod";

// EN: Trim + lowercase, so " Ali@Mail.COM " and "ali@mail.com" are the same account.
// AR: حذف المسافات + أحرف صغيرة، حتى يكون " Ali@Mail.COM " و "ali@mail.com" نفس الحساب.
const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Email must be a valid email address").max(254, "Email is too long"));

// EN: No trim on passwords: spaces are allowed characters.
//     Max 72 BYTES: bcrypt ignores anything after byte 72, so we reject it
//     instead of cutting it silently. (One Arabic letter = 2 bytes.)
// AR: لا نحذف المسافات من كلمة المرور: المسافة حرف مسموح.
//     الحد الأقصى 72 بايت: ‏bcrypt يتجاهل ما بعد البايت 72، فنرفضه بدلاً من قصّه
//     بصمت. (الحرف العربي = 2 بايت.)
const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters long")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "Password must be at most 72 bytes long")
  .refine((value) => /\p{L}/u.test(value) && /\d/.test(value), "Password must contain at least one letter and one number");

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, "Name is required").max(100, "Name is too long"),
    email,
    password: newPassword,
  })
  .strict();

// EN: Login doesn't re-check strength rules: it only compares.
// AR: الدخول لا يعيد فحص قواعد القوة: هو فقط يقارن.
export const loginSchema = z
  .object({
    email,
    password: z.string().min(1, "Password is required").max(1024, "Password is too long"),
  })
  .strict();

export const refreshTokenSchema = z
  .object({
    refreshToken: z.string().min(1, "refreshToken is required").max(200, "refreshToken is too long"),
  })
  .strict();
