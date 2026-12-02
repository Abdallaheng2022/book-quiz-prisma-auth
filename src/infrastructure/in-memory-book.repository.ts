// =====================================================================
// File: src/infrastructure/in-memory-book.repository.ts
// LAYER: INFRASTRUCTURE
// EN: A SECOND implementation of the same IBookRepository: it keeps books
//     in an array (like the API did before Session 6).
//     Used by the unit tests, which then run fast and without PostgreSQL.
//     This shows the two benefits on slide 29:
//       - Replaceable implementations: swap Prisma ↔ memory, service unchanged.
//       - Easier testing: test the service without a database.
// AR: تطبيق ثانٍ لنفس الواجهة IBookRepository: يحفظ الكتب في مصفوفة
//     (كما كان الـ API يفعل قبل الجلسة 6).
//     تستخدمه اختبارات الوحدة، فتعمل بسرعة وبدون PostgreSQL.
//     هذا يوضح فائدتين في الشريحة 29:
//       - تطبيقات قابلة للاستبدال: نبدّل بين Prisma والذاكرة والخدمة لا تتغير.
//       - اختبار أسهل: نختبر الخدمة بدون قاعدة بيانات.
// =====================================================================

// EN: Built-in Node.js function that creates a UUID (same format as Prisma's uuid()).
// AR: دالة مدمجة في Node.js تُنشئ UUID (نفس صيغة uuid() في Prisma).
import { randomUUID } from "node:crypto";

import type { Book, BookChanges, NewBook } from "../domain/book.js";
import type { IBookRepository } from "../domain/book.repository.js";

export class InMemoryBookRepository implements IBookRepository {
  // EN: The storage: a private array. Optional starting books for tests.
  // AR: التخزين: مصفوفة خاصة. ويمكن إعطاؤها كتباً أولية للاختبارات.
  constructor(private readonly books: Book[] = []) {}

  async findAll(): Promise<Book[]> {
    // EN: Return copies, so callers can't change our stored objects by mistake.
    // AR: نُرجع نسخاً، حتى لا يغيّر المستدعي الكائنات المحفوظة عندنا بالخطأ.
    return this.books.map((book) => ({ ...book }));
  }

  async findById(id: string): Promise<Book | null> {
    const book = this.books.find((b) => b.id === id);
    return book ? { ...book } : null;
  }

  async create(data: NewBook): Promise<Book> {
    const book: Book = { id: randomUUID(), ...data };
    this.books.push(book);
    return { ...book };
  }

  async update(id: string, changes: BookChanges): Promise<Book | null> {
    const book = this.books.find((b) => b.id === id);
    if (!book) return null;
    Object.assign(book, changes);
    return { ...book };
  }

  async delete(id: string): Promise<boolean> {
    const index = this.books.findIndex((b) => b.id === id);
    if (index === -1) return false;
    this.books.splice(index, 1);
    return true;
  }
}
