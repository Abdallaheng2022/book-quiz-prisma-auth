// =====================================================================
// File: src/application/auth.ports.ts  (Application layer)
// EN: "Ports" = interfaces the application NEEDS, implemented outside
//     (in infrastructure). AuthService never imports bcrypt or jsonwebtoken:
//     it only knows these two contracts (Dependency Inversion again).
// AR: "المنافذ" = واجهات تحتاجها طبقة التطبيق، وتُطبَّق في الخارج
//     (في البنية التحتية). ‏AuthService لا يستورد bcrypt ولا jsonwebtoken أبداً:
//     يعرف فقط هذين العقدين (عكس الاعتماد مرة أخرى).
// =====================================================================

import type { Role } from "../domain/user.js";

export interface IPasswordHasher {
  hash(plainPassword: string): Promise<string>;
  verify(plainPassword: string, passwordHash: string): Promise<boolean>;
  // EN: A valid hash of a random secret, used to keep login timing equal
  //     for unknown emails (see AuthService.login).
  // AR: بصمة صالحة لقيمة عشوائية، تُستخدم ليبقى زمن الدخول متساوياً
  //     للبريد غير الموجود (انظر AuthService.login).
  readonly dummyHash: string;
}

// EN: What the access token proves about the caller.
// AR: ما يثبته الـ access token عن صاحب الطلب.
export interface AccessTokenPayload {
  userId: string;
  email: string;
  role: Role;
}

export interface ITokenService {
  readonly accessTokenTtlSeconds: number;
  readonly refreshTokenTtlDays: number;
  signAccessToken(payload: AccessTokenPayload): string;
  // EN: Throws if the token is invalid, expired or forged.
  // AR: يرمي خطأ إذا كان التوكن غير صالح أو منتهياً أو مزوّراً.
  verifyAccessToken(token: string): AccessTokenPayload;
  generateRefreshToken(): string;
  hashRefreshToken(token: string): string;
}
