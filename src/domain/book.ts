// =====================================================================
// File: src/domain/book.ts
// LAYER: DOMAIN (the center of the onion)
// EN: The Book ENTITY = what a book IS in our business. It imports
//     nothing: no Express, no Prisma, no Zod. Every other layer depends
//     on it, and it depends on no one.
// AR: الطبقة: النطاق (Domain)، مركز البصلة.
//     كيان الكتاب (Entity) = ما هو الكتاب في منطق عملنا. لا يستورد شيئاً:
//     لا Express ولا Prisma ولا Zod. كل الطبقات تعتمد عليه، وهو لا يعتمد على أحد.
// =====================================================================

export interface Book {
  // EN: Unique id (a UUID string).
  // AR: معرّف فريد (نص بصيغة UUID).
  id: string;
  title: string;
  author: string;
  genre: string;
  // EN: true = ready to be used in quizzes.
  // AR: ‏true = جاهز للاستخدام في المسابقات.
  available: boolean;
}

// EN: Data needed to create a book: everything except the id
//     (the storage creates the id).
// AR: البيانات اللازمة لإنشاء كتاب: كل شيء ما عدا المعرّف
//     (مكان التخزين هو من يُنشئ المعرّف).
export type NewBook = Omit<Book, "id">;

// EN: Data for a partial update: any of the fields, all optional.
// AR: بيانات التحديث الجزئي: أي حقل من الحقول، وكلها اختيارية.
export type BookChanges = Partial<NewBook>;
