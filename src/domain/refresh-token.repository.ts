// =====================================================================
// File: src/domain/refresh-token.repository.ts  (Domain layer)
// EN: The contract for login sessions (refresh tokens).
//     Only the HASH of a token is ever stored or searched.
// AR: العقد الخاص بجلسات الدخول (refresh tokens).
//     نخزّن ونبحث دائماً بـ "بصمة" التوكن فقط، وليس التوكن نفسه.
// =====================================================================

import type { Role } from "./user.js";

export interface StoredRefreshToken {
  id: string;
  userId: string;
  expiresAt: Date;
  revokedAt: Date | null;
  // EN: Needed to sign the next access token after a refresh.
  // AR: نحتاجها لتوقيع access token جديد بعد التجديد.
  user: { id: string; email: string; role: Role };
}

export interface NewRefreshToken {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

export interface IRefreshTokenRepository {
  create(data: NewRefreshToken): Promise<void>;
  findByHash(tokenHash: string): Promise<StoredRefreshToken | null>;

  // EN: ROTATION in one atomic step: revoke the old session ONLY IF it is still
  //     active, and create the new one. Returns false if the old one was
  //     already revoked (e.g. two requests used the same token at once).
  // AR: "التدوير" في خطوة ذرّية واحدة: نلغي الجلسة القديمة فقط إذا كانت ما زالت
  //     فعّالة، وننشئ الجديدة. يُرجع false إذا كانت القديمة ملغاة مسبقاً
  //     (مثلاً طلبان استخدما نفس التوكن في نفس اللحظة).
  rotate(oldId: string, next: NewRefreshToken): Promise<boolean>;

  // EN: Logout: revoke one session. Does nothing if it's unknown or already revoked.
  // AR: تسجيل الخروج: إلغاء جلسة واحدة. لا يفعل شيئاً إذا كانت غير موجودة أو ملغاة.
  revokeByHash(tokenHash: string): Promise<void>;

  // EN: Revoke every active session of a user (used when token theft is detected).
  // AR: إلغاء كل الجلسات الفعّالة لمستخدم (عند اكتشاف سرقة توكن).
  revokeAllForUser(userId: string): Promise<void>;
}
