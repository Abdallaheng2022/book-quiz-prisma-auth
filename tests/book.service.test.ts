// =====================================================================
// File: tests/book.service.test.ts
// EN: UNIT TESTS for BookService. The service receives the IN-MEMORY
//     repository instead of Prisma, so these tests need no database.
//     This works only because BookService depends on the IBookRepository
//     interface (Dependency Inversion).
//     Run:  npm test
// AR: اختبارات الوحدة للخدمة BookService. الخدمة تستقبل مستودع الذاكرة
//     بدلاً من Prisma، فلا تحتاج هذه الاختبارات قاعدة بيانات.
//     هذا ممكن فقط لأن BookService يعتمد على الواجهة IBookRepository
//     (مبدأ عكس الاعتماد).
//     التشغيل:  npm test
// =====================================================================

// EN: Node.js built-in test runner and assertions (nothing to install).
// AR: أداة الاختبار والتحقق المدمجة في Node.js (لا تحتاج تثبيتاً).
import { test } from "node:test";
import assert from "node:assert/strict";

import { BookService } from "../src/application/book.service.js";
import { InMemoryBookRepository } from "../src/infrastructure/in-memory-book.repository.js";

// EN: Helper: a fresh service with one book in it, for every test.
// AR: دالة مساعدة: خدمة جديدة فيها كتاب واحد، لكل اختبار.
function makeService() {
  const repository = new InMemoryBookRepository([
    { id: "b1", title: "Clean Code", author: "Robert C. Martin", genre: "Programming", available: true },
  ]);
  return new BookService(repository);
}

test("getAll returns all books", async () => {
  const books = await makeService().getAll();
  assert.equal(books.length, 1);
  assert.equal(books[0]?.title, "Clean Code");
});

test("create adds a book with a new UUID id", async () => {
  const service = makeService();
  const book = await service.create({ title: "Dune", author: "Frank Herbert", genre: "Novel", available: true });
  assert.match(book.id, /^[0-9a-f-]{36}$/);
  assert.equal((await service.getAll()).length, 2);
});

test("getById returns the book, or null when it doesn't exist", async () => {
  const service = makeService();
  assert.equal((await service.getById("b1"))?.author, "Robert C. Martin");
  assert.equal(await service.getById("missing"), null);
});

test("update changes only the given fields", async () => {
  const service = makeService();
  const book = await service.update("b1", { available: false });
  assert.deepEqual(book, {
    id: "b1", title: "Clean Code", author: "Robert C. Martin", genre: "Programming", available: false,
  });
});

test("update returns null for a missing id", async () => {
  assert.equal(await makeService().update("missing", { title: "x" }), null);
});

test("delete removes the book; a second delete returns false", async () => {
  const service = makeService();
  assert.equal(await service.delete("b1"), true);
  assert.equal(await service.getById("b1"), null);
  assert.equal(await service.delete("b1"), false);
});
