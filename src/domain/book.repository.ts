// =====================================================================
// File: src/domain/book.repository.ts
// LAYER: DOMAIN
// EN: The REPOSITORY INTERFACE = a CONTRACT that says WHAT data
//     operations exist, not HOW they are done.
//     - BookService depends on this interface (an abstraction)...
//     - ...and PrismaBookRepository / InMemoryBookRepository implement it.
//     This is the DEPENDENCY INVERSION PRINCIPLE: business logic doesn't
//     depend on the database; the database code depends on our contract.
// AR: الطبقة: النطاق (Domain)
//     واجهة المستودع (Repository Interface) = عقد يحدد ما هي عمليات
//     البيانات الموجودة، وليس كيف تُنفَّذ.
//     - ‏BookService يعتمد على هذه الواجهة (تجريد)...
//     - ...و PrismaBookRepository و InMemoryBookRepository يطبّقانها.
//     هذا هو مبدأ عكس الاعتماد (Dependency Inversion): منطق العمل لا يعتمد
//     على قاعدة البيانات، بل كود قاعدة البيانات هو من يعتمد على عقدنا.
// =====================================================================

// EN: "import type": only types, nothing runs. The domain stays independent.
// AR: ‏"import type": أنواع فقط، لا شيء يعمل. فيبقى النطاق مستقلاً.
import type { Book, BookChanges, NewBook } from "./book.js";

// EN: "I" prefix = Interface (same naming as ITicketRepository in the slides).
// AR: البادئة "I" تعني Interface (نفس تسمية ITicketRepository في الشرائح).
export interface IBookRepository {
  // EN: All books, oldest first.
  // AR: كل الكتب، الأقدم أولاً.
  findAll(): Promise<Book[]>;

  // EN: One book, or null if the id doesn't exist.
  // AR: كتاب واحد، أو null إذا لم يوجد المعرّف.
  findById(id: string): Promise<Book | null>;

  // EN: Save a new book and return it with its new id.
  // AR: حفظ كتاب جديد وإرجاعه مع معرّفه الجديد.
  create(data: NewBook): Promise<Book>;

  // EN: Change some fields. Returns null if the id doesn't exist.
  // AR: تغيير بعض الحقول. يُرجع null إذا لم يوجد المعرّف.
  update(id: string, changes: BookChanges): Promise<Book | null>;

  // EN: Remove a book. Returns false if the id doesn't exist.
  // AR: حذف كتاب. يُرجع false إذا لم يوجد المعرّف.
  delete(id: string): Promise<boolean>;
}
