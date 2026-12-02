// =====================================================================
// File: src/presentation/book.controller.ts
// LAYER: PRESENTATION (outer layer: HTTP)
// EN: The CONTROLLER handles HTTP: reads the request, validates it with
//     Zod, calls the service, and sends the response with the right status.
//     It depends on IBookService (an interface), not on the class, and it
//     never touches Prisma or the database.
// AR: الطبقة: العرض (Presentation)، طبقة خارجية خاصة بـ HTTP.
//     المتحكم يتعامل مع HTTP: يقرأ الطلب، ويتحقق منه بـ Zod، ويستدعي
//     الخدمة، ويرسل الرد برمز الحالة الصحيح. يعتمد على الواجهة IBookService
//     وليس على الصنف، ولا يتعامل مع Prisma أو قاعدة البيانات أبداً.
// =====================================================================

import type { Request, Response } from "express";

// EN: The service CONTRACT (inner layer). | AR: عقد الخدمة (طبقة داخلية).
import type { IBookService } from "../application/book.service.js";

// EN: Zod rules for POST and PATCH.        | AR: قواعد Zod لطلبات POST و PATCH.
import { createBookSchema, updateBookSchema } from "./book.schema.js";

// EN: Error that carries an HTTP status.  | AR: خطأ يحمل رمز حالة HTTP.
import { HttpError } from "../errors/HttpError.js";

// EN: Shared check: the body must be a JSON object. | AR: فحص مشترك: يجب أن يكون الـ Body كائن JSON.
import { requireJsonObject } from "./require-json.js";

// EN: Type for routes that have ":id" in the URL, e.g. /api/books/:id
// AR: نوع للمسارات التي تحتوي ":id" في الرابط، مثل /api/books/:id
type IdParams = { id: string };


export class BookController {
  // EN: The service is INJECTED (given from outside, in container.ts).
  // AR: الخدمة تُحقن (تُعطى من الخارج، في container.ts).
  constructor(private readonly service: IBookService) {}

  // EN: Handlers are ARROW FUNCTIONS (= async (req, res) => ...) so that
  //     "this.service" still works when Express calls them.
  //     A normal method would lose "this" when passed to router.get().
  // AR: المعالجات دوال سهمية (‎= async (req, res) => ...‎) حتى يبقى
  //     "this.service" يعمل عندما يستدعيها Express.
  //     الدالة العادية تفقد "this" عند تمريرها إلى router.get().

  // -------------------------------------------------------------------
  // GET /api/books  → 200 OK + list of books
  // -------------------------------------------------------------------
  getAll = async (_req: Request, res: Response) => {
    res.json(await this.service.getAll());
  };

  // -------------------------------------------------------------------
  // GET /api/books/:id  → 200 OK, or 404 Not Found
  // -------------------------------------------------------------------
  getById = async (req: Request<IdParams>, res: Response) => {
    const book = await this.service.getById(req.params.id);
    // EN: null → throw 404; Express 5 sends it to errorHandler automatically.
    // AR: ‏null ← نرمي 404؛ و Express 5 يرسله إلى errorHandler تلقائياً.
    if (!book) throw new HttpError(404, "Book not found");
    res.json(book);
  };

  // -------------------------------------------------------------------
  // POST /api/books  → 201 Created, or 400 Bad Request
  // -------------------------------------------------------------------
  create = async (req: Request, res: Response) => {
    // EN: 1) Must be a JSON object.          | AR: 1) يجب أن يكون كائن JSON.
    requireJsonObject(req);
    // EN: 2) Check the fields with Zod.      | AR: 2) نفحص الحقول بـ Zod.
    const result = createBookSchema.safeParse(req.body);
    if (!result.success) throw new HttpError(400, "Invalid book data", result.error.issues);
    // EN: 3) Use the VALIDATED data (result.data), never raw req.body.
    // AR: 3) نستخدم البيانات المُتحقق منها (result.data)، وليس req.body الخام.
    const book = await this.service.create(result.data);
    res.status(201).json(book);
  };

  // -------------------------------------------------------------------
  // PATCH /api/books/:id  → 200 OK, 400 Bad Request, or 404 Not Found
  // -------------------------------------------------------------------
  update = async (req: Request<IdParams>, res: Response) => {
    requireJsonObject(req);
    const result = updateBookSchema.safeParse(req.body);
    if (!result.success) throw new HttpError(400, "Invalid book data", result.error.issues);
    // EN: Empty object {} → nothing to update → 400.
    // AR: كائن فارغ {} ← لا يوجد شيء لتحديثه ← 400.
    if (Object.keys(result.data).length === 0) {
      throw new HttpError(400, "Send at least one field to update");
    }
    const book = await this.service.update(req.params.id, result.data);
    if (!book) throw new HttpError(404, "Book not found");
    res.json(book);
  };

  // -------------------------------------------------------------------
  // DELETE /api/books/:id  → 204 No Content, or 404 Not Found
  // -------------------------------------------------------------------
  delete = async (req: Request<IdParams>, res: Response) => {
    const deleted = await this.service.delete(req.params.id);
    if (!deleted) throw new HttpError(404, "Book not found");
    // EN: 204 = success with an empty body.  | AR: ‏204 = نجاح بدون محتوى.
    res.status(204).end();
  };
}
