// =====================================================================
// File: src/application/auth.service.ts  (Application layer)
// EN: All the authentication RULES: register, login, refresh, logout, me.
//     Depends only on interfaces (repositories + ports), so the tests can
//     run it with in-memory repositories and no database.
// AR: كل "قواعد" المصادقة: التسجيل، الدخول، التجديد، الخروج، والمستخدم الحالي.
//     تعتمد فقط على واجهات (المستودعات + المنافذ)، لذلك تعمل الاختبارات
//     بمستودعات في الذاكرة وبدون قاعدة بيانات.
// =====================================================================

import { EmailAlreadyExistsError, type User } from "../domain/user.js";
import type { IUserRepository } from "../domain/user.repository.js";
import type { IRefreshTokenRepository } from "../domain/refresh-token.repository.js";
import type { IPasswordHasher, ITokenService } from "./auth.ports.js";

// EN: Why authentication failed. The controller turns each reason into
//     an HTTP status; this layer doesn't know about HTTP.
// AR: سبب فشل المصادقة. الـ Controller يحوّل كل سبب إلى رمز HTTP؛
//     هذه الطبقة لا تعرف شيئاً عن HTTP.
export type AuthErrorReason =
  | "EMAIL_TAKEN"
  | "INVALID_CREDENTIALS"
  | "INVALID_REFRESH_TOKEN"
  | "USER_NOT_FOUND";

export class AuthError extends Error {
  constructor(public readonly reason: AuthErrorReason) {
    super(reason);
    this.name = "AuthError";
  }
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthTokens {
  tokenType: "Bearer";
  accessToken: string;
  expiresIn: number; // EN: seconds | AR: بالثواني
  refreshToken: string;
}

export interface IAuthService {
  register(input: RegisterInput): Promise<User>;
  login(input: LoginInput): Promise<{ user: User } & AuthTokens>;
  refresh(refreshToken: string): Promise<AuthTokens>;
  logout(refreshToken: string): Promise<void>;
  getCurrentUser(userId: string): Promise<User>;
}

export class AuthService implements IAuthService {
  constructor(
    private readonly users: IUserRepository,
    private readonly refreshTokens: IRefreshTokenRepository,
    private readonly hasher: IPasswordHasher,
    private readonly tokens: ITokenService,
  ) {}

  // ------------------------------------------------------------------
  // EN: REGISTER: hash the password, save the user as USER.
  //     The role is NOT part of the input: a client can never pick ADMIN.
  // AR: التسجيل: نجزّئ كلمة المرور ونحفظ المستخدم بدور USER.
  //     الدور ليس جزءاً من المدخلات: العميل لا يستطيع أبداً اختيار ADMIN.
  // ------------------------------------------------------------------
  async register({ name, email, password }: RegisterInput): Promise<User> {
    const passwordHash = await this.hasher.hash(password);
    try {
      return await this.users.create({ name, email, passwordHash, role: "USER" });
    } catch (error) {
      if (error instanceof EmailAlreadyExistsError) throw new AuthError("EMAIL_TAKEN");
      throw error;
    }
  }

  // ------------------------------------------------------------------
  // EN: LOGIN: same error AND similar time for "unknown email" and "wrong
  //     password", so attackers can't discover which emails are registered.
  // AR: الدخول: نفس الخطأ ونفس الزمن تقريباً لـ "بريد غير موجود" و"كلمة مرور
  //     خاطئة"، حتى لا يكتشف المهاجم أي البريدات مسجّلة.
  // ------------------------------------------------------------------
  async login({ email, password }: LoginInput) {
    const user = await this.users.findByEmail(email);

    // EN: Always run bcrypt (against a dummy hash if the user doesn't exist).
    // AR: نشغّل bcrypt دائماً (مع بصمة وهمية إذا لم يوجد المستخدم).
    const matches = await this.hasher.verify(password, user?.passwordHash ?? this.hasher.dummyHash);
    if (!user || !matches) throw new AuthError("INVALID_CREDENTIALS");

    const { passwordHash: _hidden, ...publicUser } = user;
    return { user: publicUser, ...(await this.issueTokens(publicUser)) };
  }

  // ------------------------------------------------------------------
  // EN: REFRESH with ROTATION: each refresh token works ONCE.
  // AR: التجديد مع "التدوير": كل refresh token يعمل مرة واحدة فقط.
  // ------------------------------------------------------------------
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const stored = await this.refreshTokens.findByHash(this.tokens.hashRefreshToken(refreshToken));
    if (!stored) throw new AuthError("INVALID_REFRESH_TOKEN");

    // EN: REUSE DETECTION: a revoked token used again means two parties have it
    //     (probably stolen). Revoke ALL sessions of that user.
    // AR: كشف إعادة الاستخدام: توكن ملغى يُستخدم مرة أخرى يعني أن طرفين يملكانه
    //     (غالباً مسروق). نلغي كل جلسات هذا المستخدم.
    if (stored.revokedAt) {
      await this.refreshTokens.revokeAllForUser(stored.userId);
      throw new AuthError("INVALID_REFRESH_TOKEN");
    }
    if (stored.expiresAt <= new Date()) throw new AuthError("INVALID_REFRESH_TOKEN");

    const next = this.tokens.generateRefreshToken();
    const rotated = await this.refreshTokens.rotate(stored.id, {
      userId: stored.userId,
      tokenHash: this.tokens.hashRefreshToken(next),
      expiresAt: this.refreshExpiry(),
    });
    // EN: false = another request rotated this token a moment ago.
    // AR: ‏false = طلب آخر قام بتدوير هذا التوكن قبل لحظة.
    if (!rotated) throw new AuthError("INVALID_REFRESH_TOKEN");

    return this.buildTokens(stored.user, next);
  }

  // EN: LOGOUT: revoke this session only. Always succeeds (idempotent).
  // AR: الخروج: نلغي هذه الجلسة فقط. ينجح دائماً (idempotent).
  async logout(refreshToken: string): Promise<void> {
    await this.refreshTokens.revokeByHash(this.tokens.hashRefreshToken(refreshToken));
  }

  async getCurrentUser(userId: string): Promise<User> {
    const user = await this.users.findById(userId);
    if (!user) throw new AuthError("USER_NOT_FOUND");
    return user;
  }

  // ------------------------------------------------------------------
  // EN: Helpers | AR: دوال مساعدة
  // ------------------------------------------------------------------
  private async issueTokens(user: User): Promise<AuthTokens> {
    const refreshToken = this.tokens.generateRefreshToken();
    await this.refreshTokens.create({
      userId: user.id,
      tokenHash: this.tokens.hashRefreshToken(refreshToken),
      expiresAt: this.refreshExpiry(),
    });
    return this.buildTokens(user, refreshToken);
  }

  private buildTokens(user: { id: string; email: string; role: User["role"] }, refreshToken: string): AuthTokens {
    return {
      tokenType: "Bearer",
      accessToken: this.tokens.signAccessToken({ userId: user.id, email: user.email, role: user.role }),
      expiresIn: this.tokens.accessTokenTtlSeconds,
      refreshToken,
    };
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + this.tokens.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
  }
}
