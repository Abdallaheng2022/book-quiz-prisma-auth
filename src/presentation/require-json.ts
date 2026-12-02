// =====================================================================
// File: src/presentation/require-json.ts  (Presentation layer)
// EN: Moved here from book.controller.ts in Session 7 so the book AND auth
//     controllers share the same check (same messages as before).
// AR: نُقل إلى هنا من book.controller.ts في الجلسة 7 حتى يستخدم متحكما الكتب
//     والمصادقة نفس الفحص (بنفس الرسائل السابقة).
// =====================================================================

import type { Request } from "express";

import { HttpError } from "../errors/HttpError.js";

// ---------------------------------------------------------------------
// EN: Helper: make sure the client actually sent a JSON object.
//     If Postman's body is "Text", "form-data" or empty, express.json()
//     skips it and req.body is undefined. We explain how to fix it.
// AR: دالة مساعدة: نتأكد أن العميل أرسل كائن JSON فعلاً.
//     إذا كان الـ Body في Postman من نوع "Text" أو "form-data" أو فارغاً،
//     يتجاهله express.json() ويصبح req.body غير معرّف. نشرح طريقة الإصلاح.
// ---------------------------------------------------------------------
export function requireJsonObject(req: Request): void {
  // EN: Content-Type must be application/json.
  // AR: يجب أن يكون Content-Type هو application/json.
  if (!req.is("application/json")) {
    throw new HttpError(400, "Body must be JSON. In Postman: Body → raw → JSON (Content-Type: application/json)");
  }
  // EN: The JSON must be an object { ... }, not an array or a plain value.
  // AR: يجب أن يكون JSON كائناً { ... }، وليس مصفوفة أو قيمة مفردة.
  if (typeof req.body !== "object" || req.body === null || Array.isArray(req.body)) {
    throw new HttpError(400, 'Body must be a JSON object, e.g. { "title": "..." }');
  }
}
