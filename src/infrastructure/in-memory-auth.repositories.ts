// =====================================================================
// File: src/infrastructure/in-memory-auth.repositories.ts  (Infrastructure)
// EN: In-memory versions of the user and refresh-token repositories.
//     Used by the tests, exactly like InMemoryBookRepository, so "npm test"
//     needs no PostgreSQL. They follow the same contracts as the Prisma ones.
// AR: نسخ في الذاكرة من مستودعَي المستخدمين والـ refresh tokens.
//     تستخدمها الاختبارات، تماماً مثل InMemoryBookRepository، حتى لا يحتاج
//     "npm test" إلى PostgreSQL. وتتبع نفس العقود التي تتبعها نسخ Prisma.
// =====================================================================

import { randomUUID } from "node:crypto";

import { EmailAlreadyExistsError, type NewUser, type User, type UserWithPassword } from "../domain/user.js";
import type { IUserRepository } from "../domain/user.repository.js";
import type {
  IRefreshTokenRepository,
  NewRefreshToken,
  StoredRefreshToken,
} from "../domain/refresh-token.repository.js";

const toPublic = ({ passwordHash: _hidden, ...user }: UserWithPassword): User => ({ ...user });

export class InMemoryUserRepository implements IUserRepository {
  readonly users: UserWithPassword[] = [];

  async findByEmail(email: string): Promise<UserWithPassword | null> {
    const user = this.users.find((u) => u.email === email);
    return user ? { ...user } : null;
  }

  async findById(id: string): Promise<User | null> {
    const user = this.users.find((u) => u.id === id);
    return user ? toPublic(user) : null;
  }

  async create(data: NewUser): Promise<User> {
    if (this.users.some((u) => u.email === data.email)) throw new EmailAlreadyExistsError();
    const user: UserWithPassword = { id: randomUUID(), ...data };
    this.users.push(user);
    return toPublic(user);
  }
}

interface TokenRow extends NewRefreshToken {
  id: string;
  revokedAt: Date | null;
}

export class InMemoryRefreshTokenRepository implements IRefreshTokenRepository {
  readonly rows: TokenRow[] = [];

  constructor(private readonly users: InMemoryUserRepository) {}

  async create(data: NewRefreshToken): Promise<void> {
    this.rows.push({ id: randomUUID(), revokedAt: null, ...data });
  }

  async findByHash(tokenHash: string): Promise<StoredRefreshToken | null> {
    const row = this.rows.find((r) => r.tokenHash === tokenHash);
    const user = row && this.users.users.find((u) => u.id === row.userId);
    if (!row || !user) return null;
    return {
      id: row.id,
      userId: row.userId,
      expiresAt: row.expiresAt,
      revokedAt: row.revokedAt,
      user: { id: user.id, email: user.email, role: user.role },
    };
  }

  // EN: JavaScript runs this synchronously (no await between check and update),
  //     so it is atomic here too.
  // AR: ‏JavaScript ينفذ هذا بشكل متزامن (لا يوجد await بين الفحص والتعديل)،
  //     فهو ذرّي هنا أيضاً.
  async rotate(oldId: string, next: NewRefreshToken): Promise<boolean> {
    const row = this.rows.find((r) => r.id === oldId && r.revokedAt === null);
    if (!row) return false;
    row.revokedAt = new Date();
    this.rows.push({ id: randomUUID(), revokedAt: null, ...next });
    return true;
  }

  async revokeByHash(tokenHash: string): Promise<void> {
    for (const row of this.rows) {
      if (row.tokenHash === tokenHash && row.revokedAt === null) row.revokedAt = new Date();
    }
  }

  async revokeAllForUser(userId: string): Promise<void> {
    for (const row of this.rows) {
      if (row.userId === userId && row.revokedAt === null) row.revokedAt = new Date();
    }
  }
}
