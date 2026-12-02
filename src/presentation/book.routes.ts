// =====================================================================
// File: src/presentation/book.routes.ts
// LAYER: PRESENTATION
// EN: ROUTES = the URL map. Each line connects METHOD + PATH to a
//     controller handler. The controller is passed in, so this file
//     doesn't create anything itself.
// AR: الطبقة: العرض (Presentation)
//     المسارات = خريطة الروابط. كل سطر يربط الطريقة + المسار بمعالج في
//     الـ Controller. المتحكم يُمرَّر من الخارج، فهذا الملف لا يُنشئ شيئاً بنفسه.
// =====================================================================

import { Router } from "express";
import type { BookController } from "./book.controller.js";

// EN: Session 7: role check (RBAC). | AR: الجلسة 7: فحص الدور (RBAC).
import { authorize } from "../middleware/authorize.js";

// EN: Builds the router for a given controller.
// AR: يبني الموجّه (Router) للمتحكم المُعطى.
export function createBookRouter(controller: BookController): Router {
  const router = Router();

  // EN: Paths are relative: "/" becomes "/api/books" (prefix set in app.ts).
  // AR: المسارات نسبية: "/" تصبح "/api/books" (البادئة تُحدد في app.ts).
  // EN: Session 7: the whole router is behind "authenticate" (see app.ts).
  //     READ  = any logged-in user (USER or ADMIN).
  //     WRITE = ADMIN only. A USER gets 403 Forbidden.
  // AR: الجلسة 7: الموجّه كله خلف "authenticate" (انظر app.ts).
  //     القراءة = أي مستخدم مسجّل (USER أو ADMIN).
  //     الكتابة = ADMIN فقط. والـ USER يحصل على 403 Forbidden.
  router.get("/", authorize("USER", "ADMIN"), controller.getAll);       // EN: list    | AR: عرض الكل
  router.get("/:id", authorize("USER", "ADMIN"), controller.getById);   // EN: one     | AR: عرض واحد
  router.post("/", authorize("ADMIN"), controller.create);              // EN: create  | AR: إنشاء
  router.patch("/:id", authorize("ADMIN"), controller.update);          // EN: update  | AR: تحديث
  router.delete("/:id", authorize("ADMIN"), controller.delete);         // EN: delete  | AR: حذف

  return router;
}
