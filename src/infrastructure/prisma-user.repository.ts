// =====================================================================
// File: src/infrastructure/prisma-user.repository.ts  (Infrastructure)
// EN: Implements IUserRepository with Prisma (PostgreSQL).
// AR: يطبّق IUserRepository باستخدام Prisma ‏(PostgreSQL).
// =====================================================================

import { Prisma, type PrismaClient } from "../generated/prisma/client.js";
import { EmailAlreadyExistsError, type NewUser, type User, type UserWithPassword } from "../domain/user.js";
import type { IUserRepository } from "../domain/user.repository.js";

// EN: ALLOW-LIST of public fields. passwordHash is never selected here,
//     so it can't leak into a response by accident.
// AR: "قائمة سماح" للحقول العامة. ‏passwordHash لا يُختار هنا أبداً،
//     فلا يمكن أن يتسرّب إلى أي رد بالخطأ.
const publicFields = { id: true, email: true, name: true, role: true } as const;

export class PrismaUserRepository implements IUserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findByEmail(email: string): Promise<UserWithPassword | null> {
    return this.prisma.user.findUnique({
      where: { email },
      select: { ...publicFields, passwordHash: true },
    });
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id }, select: publicFields });
  }

  async create(data: NewUser): Promise<User> {
    try {
      return await this.prisma.user.create({ data, select: publicFields });
    } catch (error) {
      // EN: P2002 = unique constraint failed (the email already exists).
      //     We rely on the database, not on "check first, then insert",
      //     which would fail if two requests arrive at the same moment.
      // AR: ‏P2002 = فشل قيد التفرد (البريد موجود). نعتمد على قاعدة البيانات
      //     وليس على "افحص أولاً ثم أضف"، لأنه يفشل إذا وصل طلبان في نفس اللحظة.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new EmailAlreadyExistsError();
      }
      throw error;
    }
  }
}
