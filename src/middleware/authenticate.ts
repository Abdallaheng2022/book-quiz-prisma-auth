// =====================================================================
// File: src/middleware/authenticate.ts
// EN: AUTHENTICATION middleware: "who are you?"
//     Reads "Authorization: Bearer <accessToken>", verifies the JWT and puts
//     the user on req.user. It does NOT check permissions (that's authorize).
// AR: middleware المصادقة: "من أنت؟"
//     يقرأ "Authorization: Bearer <accessToken>"، ويتحقق من الـ JWT، ويضع
//     المستخدم في req.user. لا يفحص الصلاحيات (هذا دور authorize).
// =====================================================================

import type { RequestHandler } from "express";

import type { ITokenService } from "../application/auth.ports.js";
import { HttpError } from "../errors/HttpError.js";

// EN: A FACTORY: we inject the token service (Dependency Injection), so the
//     middleware doesn't know about jsonwebtoken or the secret.
// AR: "مصنع": نحقن خدمة التوكنات (حقن الاعتماد)، فلا يعرف الـ middleware
//     شيئاً عن jsonwebtoken أو عن السر.
export function createAuthenticate(tokens: ITokenService): RequestHandler {
  return (req, res, next) => {
    const header = req.headers.authorization;
    const [scheme, token, ...extra] = header?.trim().split(/\s+/) ?? [];

    // EN: 1) No header, or not exactly "Bearer <token>".
    // AR: ‏1) لا يوجد header، أو ليس بالشكل "Bearer <token>" بالضبط.
    if (!header || scheme?.toLowerCase() !== "bearer" || !token || extra.length > 0) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="book-quiz-api"');
      next(new HttpError(401, "Authentication required"));
      return;
    }

    // EN: 2) Verify signature + expiry + issuer + audience + type.
    //     Expired, forged or malformed: the SAME message (no hints for attackers).
    // AR: ‏2) نتحقق من التوقيع + الانتهاء + المُصدِر + الجمهور + النوع.
    //     منتهي أو مزوّر أو تالف: نفس الرسالة (بدون تلميحات للمهاجم).
    try {
      const payload = tokens.verifyAccessToken(token);
      req.user = { id: payload.userId, email: payload.email, role: payload.role };
      next();
    } catch {
      res.setHeader("WWW-Authenticate", 'Bearer error="invalid_token"');
      next(new HttpError(401, "Invalid or expired access token"));
    }
  };
}
