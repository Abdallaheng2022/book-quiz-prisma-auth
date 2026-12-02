// =====================================================================
// File: src/presentation/auth.routes.ts  (Presentation layer)
// EN: /api/auth routes. register/login/refresh/logout are PUBLIC
//     (you can't need a token to get a token). /me needs a valid token.
// AR: مسارات ‎/api/auth‎. التسجيل والدخول والتجديد والخروج عامة
//     (لا يمكن أن نطلب توكناً للحصول على توكن). ‏/me يحتاج توكناً صالحاً.
// =====================================================================

import { Router, type RequestHandler } from "express";

import type { AuthController } from "./auth.controller.js";

export function createAuthRouter(
  controller: AuthController,
  authenticate: RequestHandler,
  credentialLimiter: RequestHandler,
): Router {
  const router = Router();

  // EN: Stricter rate limit on endpoints that check passwords (brute force).
  // AR: حد طلبات أشد على النقاط التي تفحص كلمات المرور (ضد التخمين).
  router.post("/register", credentialLimiter, controller.register);
  router.post("/login", credentialLimiter, controller.login);

  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);
  router.get("/me", authenticate, controller.me);

  return router;
}
