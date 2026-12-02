// =====================================================================
// File: src/infrastructure/jwt-token.service.ts  (Infrastructure)
// EN: Implements ITokenService.
//     - Access token  = signed JWT (HS256), short-lived (15 min).
//     - Refresh token = 256 random bits (not a JWT), stored as a SHA-256 hash.
// AR: يطبّق ITokenService.
//     - الـ Access token = ‏JWT موقّع (HS256) قصير العمر (15 دقيقة).
//     - الـ Refresh token = ‏256 بت عشوائية (ليس JWT)، ويُخزَّن كبصمة SHA-256.
// =====================================================================

import { createHash, randomBytes } from "node:crypto";
import jwt from "jsonwebtoken";

import type { AccessTokenPayload, ITokenService } from "../application/auth.ports.js";
import { ROLES, type Role } from "../domain/user.js";

export interface JwtTokenServiceOptions {
  secret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
}

// EN: Who issued the token and for whom. Checked on every verify.
// AR: من أصدر التوكن ولمن. يُفحص عند كل تحقق.
const ISSUER = "book-quiz-api";
const AUDIENCE = "book-quiz-api";

export class JwtTokenService implements ITokenService {
  readonly accessTokenTtlSeconds: number;
  readonly refreshTokenTtlDays: number;

  constructor(private readonly options: JwtTokenServiceOptions) {
    this.accessTokenTtlSeconds = options.accessTokenTtlSeconds;
    this.refreshTokenTtlDays = options.refreshTokenTtlDays;
  }

  // EN: The payload is only Base64-encoded, NOT encrypted: anyone can read it.
  //     So we put no secrets in it: just the id (sub), email and role.
  // AR: محتوى التوكن مُرمَّز Base64 فقط وليس مشفّراً: أي أحد يستطيع قراءته.
  //     لذلك لا نضع فيه أسراراً: فقط المعرّف (sub) والبريد والدور.
  signAccessToken({ userId, email, role }: AccessTokenPayload): string {
    return jwt.sign({ email, role, type: "access" }, this.options.secret, {
      algorithm: "HS256",
      subject: userId,
      expiresIn: this.options.accessTokenTtlSeconds,
      issuer: ISSUER,
      audience: AUDIENCE,
    });
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    // EN: algorithms: ["HS256"] blocks the "alg: none" (unsigned token) attack.
    //     jwt.verify also checks the signature, exp, iss and aud.
    // AR: ‏algorithms: ["HS256"] يمنع هجوم "alg: none" (توكن بدون توقيع).
    //     و jwt.verify يفحص أيضاً التوقيع و exp و iss و aud.
    const payload = jwt.verify(token, this.options.secret, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    });

    if (
      typeof payload === "string" ||
      payload.type !== "access" ||
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      !ROLES.includes(payload.role as Role)
    ) {
      throw new Error("Malformed access token payload");
    }
    return { userId: payload.sub, email: payload.email, role: payload.role as Role };
  }

  generateRefreshToken(): string {
    return randomBytes(32).toString("base64url");
  }

  // EN: SHA-256 (fast) is fine here: the token is random, so it can't be guessed.
  //     Passwords are different: humans choose them, so they need slow bcrypt.
  // AR: ‏SHA-256 (سريع) مناسب هنا: التوكن عشوائي فلا يمكن تخمينه.
  //     كلمات المرور مختلفة: يختارها البشر، لذلك تحتاج bcrypt البطيء.
  hashRefreshToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}
