// =====================================================================
// File: src/types/express.d.ts
// EN: Teach TypeScript that a request can carry the logged-in user
//     (set by the authenticate middleware). "Declaration merging".
// AR: نُعلّم TypeScript أن الطلب قد يحمل المستخدم المسجّل دخوله
//     (يضعه middleware ‏authenticate). يسمّى "دمج التعريفات".
// =====================================================================

import type { Role } from "../domain/user.js";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email: string; role: Role };
    }
  }
}

export {};
