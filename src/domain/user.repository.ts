// =====================================================================
// File: src/domain/user.repository.ts  (Domain layer)
// EN: The CONTRACT for storing users. Same idea as IBookRepository:
//     the application depends on this interface, Prisma implements it.
// AR: "العقد" الخاص بتخزين المستخدمين. نفس فكرة IBookRepository:
//     طبقة التطبيق تعتمد على هذه الواجهة، و Prisma هو من يطبّقها.
// =====================================================================

import type { NewUser, User, UserWithPassword } from "./user.js";

export interface IUserRepository {
  // EN: Includes the password hash: used only by login.
  // AR: يتضمن بصمة كلمة المرور: يُستخدم فقط عند الدخول.
  findByEmail(email: string): Promise<UserWithPassword | null>;
  findById(id: string): Promise<User | null>;
  // EN: Throws EmailAlreadyExistsError if the email is taken.
  // AR: يرمي EmailAlreadyExistsError إذا كان البريد مستخدماً.
  create(data: NewUser): Promise<User>;
}
