// =====================================================================
// File: src/application/book.service.ts
// LAYER: APPLICATION
// EN: The SERVICE holds the business use-cases (list, get, add, change,
//     remove a book). It talks ONLY to IBookRepository, the interface.
//     It never imports Prisma, so it doesn't know (or care) whether books
//     live in PostgreSQL, in memory, or anywhere else.
// AR: الطبقة: التطبيق (Application)
//     الخدمة تحتوي حالات الاستخدام في منطق العمل (عرض كتاب وإضافته
//     وتعديله وحذفه). تتعامل فقط مع الواجهة IBookRepository.
//     لا تستورد Prisma أبداً، فلا تعرف (ولا يهمها) هل الكتب محفوظة في
//     PostgreSQL أم في الذاكرة أم في أي مكان آخر.
// =====================================================================

// EN: Only DOMAIN imports (inner layer) — dependencies point inward.
// AR: نستورد من النطاق فقط (الطبقة الداخلية) — الاعتماد يتجه للداخل.
import type { Book, BookChanges, NewBook } from "../domain/book.js";
import type { IBookRepository } from "../domain/book.repository.js";

// ---------------------------------------------------------------------
// EN: IBookService (optional on slide 31): the contract of the service.
//     The controller depends on this interface, not on the class.
// AR: ‏IBookService (اختيارية في الشريحة 31): عقد الخدمة.
//     الـ Controller يعتمد على هذه الواجهة، وليس على الصنف نفسه.
// ---------------------------------------------------------------------
export interface IBookService {
  getAll(): Promise<Book[]>;
  getById(id: string): Promise<Book | null>;
  create(data: NewBook): Promise<Book>;
  update(id: string, changes: BookChanges): Promise<Book | null>;
  delete(id: string): Promise<boolean>;
}

// ---------------------------------------------------------------------
// EN: The service class. "implements IBookService" = TypeScript checks
//     that every method of the contract exists here.
// AR: صنف الخدمة. ‏"implements IBookService" = يتحقق TypeScript أن كل
//     دوال العقد موجودة هنا.
// ---------------------------------------------------------------------
export class BookService implements IBookService {
  // EN: DEPENDENCY INJECTION: the repository is GIVEN to the service from
  //     outside (in src/container.ts). "private" saves it as this.repository.
  // AR: حقن الاعتماد (Dependency Injection): المستودع يُعطى للخدمة من الخارج
  //     (في src/container.ts). ‏"private" يحفظه باسم this.repository.
  constructor(private readonly repository: IBookRepository) {}

  // EN: List all books.
  // AR: عرض كل الكتب.
  async getAll(): Promise<Book[]> {
    return this.repository.findAll();
  }

  // EN: One book, or null (the controller turns null into 404).
  // AR: كتاب واحد، أو null (والـ Controller يحوّل null إلى 404).
  async getById(id: string): Promise<Book | null> {
    return this.repository.findById(id);
  }

  // EN: Add a book (the data was already validated by Zod).
  // AR: إضافة كتاب (البيانات تم التحقق منها بـ Zod مسبقاً).
  async create(data: NewBook): Promise<Book> {
    return this.repository.create(data);
  }

  // EN: Change some fields of a book.
  // AR: تعديل بعض حقول كتاب.
  async update(id: string, changes: BookChanges): Promise<Book | null> {
    return this.repository.update(id, changes);
  }

  // EN: Remove a book.
  // AR: حذف كتاب.
  async delete(id: string): Promise<boolean> {
    return this.repository.delete(id);
  }
}
