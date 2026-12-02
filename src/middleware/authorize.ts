// =====================================================================
// File: src/middleware/authorize.ts
// EN: AUTHORIZATION middleware (RBAC): "are you allowed to do this?"
//     Runs AFTER authenticate:  authenticate → authorize → controller
//     401 = we don't know who you are.   403 = we know, but you can't.
// AR: middleware التفويض (RBAC): "هل يُسمح لك بهذا؟"
//     يعمل بعد authenticate:  authenticate ← authorize ← controller
//     ‏401 = لا نعرف من أنت.   ‏403 = نعرفك، لكن غير مسموح لك.
// =====================================================================

import type { RequestHandler } from "express";

import type { Role } from "../domain/user.js";
import { HttpError } from "../errors/HttpError.js";

// EN: Usage: router.delete("/:id", authorize("ADMIN"), controller.delete)
// AR: الاستخدام: router.delete("/:id", authorize("ADMIN"), controller.delete)
export function authorize(...allowedRoles: Role[]): RequestHandler {
  return (req, _res, next) => {
    // EN: Safety net: if authenticate was forgotten on this route, fail closed.
    // AR: شبكة أمان: إذا نُسي authenticate على هذا المسار، نرفض (fail closed).
    if (!req.user) {
      next(new HttpError(401, "Authentication required"));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new HttpError(403, "You do not have permission to perform this action"));
      return;
    }
    next();
  };
}
