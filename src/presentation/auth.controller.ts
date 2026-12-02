// =====================================================================
// File: src/presentation/auth.controller.ts  (Presentation layer)
// EN: HTTP side of authentication: validate with Zod, call IAuthService,
//     and turn AuthError reasons into HTTP statuses.
// AR: جانب HTTP من المصادقة: نتحقق بـ Zod، ونستدعي IAuthService،
//     ونحوّل أسباب AuthError إلى رموز HTTP.
// =====================================================================

import type { Request, Response } from "express";
import type { z } from "zod";

import { AuthError, type AuthErrorReason, type IAuthService } from "../application/auth.service.js";
import { HttpError } from "../errors/HttpError.js";
import { loginSchema, refreshTokenSchema, registerSchema } from "./auth.schema.js";
import { requireJsonObject } from "./require-json.js";

// EN: One place that maps "why it failed" → "what HTTP says".
//     Messages are GENERIC on purpose: never tell an attacker which part was wrong.
// AR: مكان واحد يحوّل "سبب الفشل" ← "رد HTTP".
//     الرسائل عامة عمداً: لا نخبر المهاجم أبداً أي جزء كان خاطئاً.
const AUTH_ERRORS: Record<AuthErrorReason, [number, string]> = {
  EMAIL_TAKEN: [409, "Email is already registered"],
  INVALID_CREDENTIALS: [401, "Invalid email or password"],
  INVALID_REFRESH_TOKEN: [401, "Invalid or expired refresh token"],
  USER_NOT_FOUND: [401, "User no longer exists"],
};

function toHttpError(error: unknown): unknown {
  if (error instanceof AuthError) {
    const [status, message] = AUTH_ERRORS[error.reason];
    return new HttpError(status, message);
  }
  return error;
}

// EN: Parse the body with a schema, or answer 400 with Zod's issues (same style as books).
// AR: نحلل الـ Body بالقاعدة، أو نرد 400 مع تفاصيل Zod (بنفس أسلوب الكتب).
function parseBody<T extends z.ZodType>(req: Request, schema: T, message: string): z.infer<T> {
  requireJsonObject(req);
  const result = schema.safeParse(req.body);
  if (!result.success) {
    // EN: The first issue becomes the message, so Postman shows the exact reason.
    // AR: أول مشكلة تصبح هي الرسالة، حتى يُظهر Postman السبب بالضبط.
    throw new HttpError(400, result.error.issues[0]?.message ?? message, result.error.issues);
  }
  return result.data;
}

export class AuthController {
  constructor(private readonly service: IAuthService) {}

  // EN: POST /api/auth/register → 201 + public user (no tokens, no hash)
  // AR: ‏POST /api/auth/register ← 201 + المستخدم العام (بدون توكنات وبدون بصمة)
  register = async (req: Request, res: Response) => {
    const input = parseBody(req, registerSchema, "Invalid registration data");
    try {
      res.status(201).json(await this.service.register(input));
    } catch (error) {
      throw toHttpError(error);
    }
  };

  // EN: POST /api/auth/login → 200 + user + access & refresh tokens
  // AR: ‏POST /api/auth/login ← 200 + المستخدم + توكنات access و refresh
  login = async (req: Request, res: Response) => {
    const input = parseBody(req, loginSchema, "Invalid login data");
    try {
      res.json(await this.service.login(input));
    } catch (error) {
      throw toHttpError(error);
    }
  };

  // EN: POST /api/auth/refresh → 200 + NEW access & refresh tokens
  // AR: ‏POST /api/auth/refresh ← 200 + توكنات access و refresh جديدة
  refresh = async (req: Request, res: Response) => {
    const { refreshToken } = parseBody(req, refreshTokenSchema, "Invalid refresh request");
    try {
      res.json(await this.service.refresh(refreshToken));
    } catch (error) {
      throw toHttpError(error);
    }
  };

  // EN: POST /api/auth/logout → 204 (always, even for unknown tokens)
  // AR: ‏POST /api/auth/logout ← 204 (دائماً، حتى للتوكنات غير الموجودة)
  logout = async (req: Request, res: Response) => {
    const { refreshToken } = parseBody(req, refreshTokenSchema, "Invalid logout request");
    await this.service.logout(refreshToken);
    res.status(204).end();
  };

  // EN: GET /api/auth/me → the logged-in user (set by the authenticate middleware)
  // AR: ‏GET /api/auth/me ← المستخدم الحالي (يضعه الـ middleware ‏authenticate)
  me = async (req: Request, res: Response) => {
    if (!req.user) throw new HttpError(401, "Authentication required");
    try {
      res.json(await this.service.getCurrentUser(req.user.id));
    } catch (error) {
      throw toHttpError(error);
    }
  };
}
