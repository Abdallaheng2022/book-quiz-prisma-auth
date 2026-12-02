// =====================================================================
// File: src/infrastructure/prisma-book.repository.ts
// LAYER: INFRASTRUCTURE
// EN: The REAL repository: implements IBookRepository with Prisma and
//     PostgreSQL. ALL database code of the app lives in this one file.
//     To switch database or ORM later, we write another class that
//     implements the same interface; the service doesn't change.
// AR: الطبقة: البنية التحتية (Infrastructure)
//     المستودع الحقيقي: يطبّق IBookRepository باستخدام Prisma و PostgreSQL.
//     كل كود قاعدة البيانات في التطبيق موجود في هذا الملف وحده.
//     لتغيير قاعدة البيانات أو الـ ORM لاحقاً، نكتب صنفاً آخر يطبّق نفس
//     الواجهة؛ والخدمة لا تتغير.
// =====================================================================

// EN: Prisma's types: the client type and the error class (for P2025).
// AR: أنواع Prisma: نوع العميل وصنف الأخطاء (للرمز P2025).
import { Prisma, type PrismaClient } from "../generated/prisma/client.js";

// EN: The DOMAIN contract and entity this class must follow.
// AR: عقد النطاق والكيان اللذان يجب أن يتبعهما هذا الصنف.
import type { Book, BookChanges, NewBook } from "../domain/book.js";
import type { IBookRepository } from "../domain/book.repository.js";

// ---------------------------------------------------------------------
// EN: SELECT only the 5 domain fields. The table also has created_at and
//     updated_at, but they are storage details, not part of a Book.
// AR: نختار حقول النطاق الخمسة فقط. الجدول فيه created_at و updated_at
//     أيضاً، لكنها تفاصيل تخزين، وليست جزءاً من الكتاب.
// ---------------------------------------------------------------------
const bookFields = {
  id: true,
  title: true,
  author: true,
  genre: true,
  available: true,
} as const;

// ---------------------------------------------------------------------
// EN: true if Prisma says "the record to update/delete wasn't found" (P2025).
// AR: تُرجع true إذا قال Prisma "السجل المطلوب تحديثه أو حذفه غير موجود" (P2025).
// ---------------------------------------------------------------------
function isNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

// EN: "implements IBookRepository" = TypeScript checks this class follows
//     the contract exactly (same method names, inputs and outputs).
// AR: ‏"implements IBookRepository" = يتحقق TypeScript أن الصنف يتبع العقد
//     تماماً (نفس أسماء الدوال ومدخلاتها ومخرجاتها).
export class PrismaBookRepository implements IBookRepository {
  // EN: The Prisma Client is INJECTED (given from outside, in container.ts).
  // AR: عميل Prisma يُحقن (يُعطى من الخارج، في container.ts).
  constructor(private readonly prisma: PrismaClient) {}

  // EN: SELECT ... FROM books ORDER BY created_at ASC
  async findAll(): Promise<Book[]> {
    return this.prisma.book.findMany({ select: bookFields, orderBy: { createdAt: "asc" } });
  }

  // EN: SELECT ... FROM books WHERE id = ?   (null if not found)
  // AR: يُرجع null إذا لم يوجد.
  async findById(id: string): Promise<Book | null> {
    return this.prisma.book.findUnique({ where: { id }, select: bookFields });
  }

  // EN: INSERT INTO books ... RETURNING ...   (the id comes from @default(uuid()))
  // AR: المعرّف يأتي من ‎@default(uuid())‎ في المخطط.
  async create(data: NewBook): Promise<Book> {
    return this.prisma.book.create({ data, select: bookFields });
  }

  // EN: UPDATE books SET ... WHERE id = ?   (null if not found)
  async update(id: string, changes: BookChanges): Promise<Book | null> {
    try {
      return await this.prisma.book.update({ where: { id }, data: changes, select: bookFields });
    } catch (error) {
      // EN: P2025 → null, so the API answers 404. Other errors go up.
      // AR: ‏P2025 ← null، فيرد الـ API بـ 404. والأخطاء الأخرى تصعد للأعلى.
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  // EN: DELETE FROM books WHERE id = ?   (false if not found)
  async delete(id: string): Promise<boolean> {
    try {
      await this.prisma.book.delete({ where: { id } });
      return true;
    } catch (error) {
      if (isNotFound(error)) return false;
      throw error;
    }
  }
}
