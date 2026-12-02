// =====================================================================
// File: src/infrastructure/prisma-refresh-token.repository.ts  (Infrastructure)
// EN: Implements IRefreshTokenRepository with Prisma.
// AR: يطبّق IRefreshTokenRepository باستخدام Prisma.
// =====================================================================

import type { PrismaClient } from "../generated/prisma/client.js";
import type {
  IRefreshTokenRepository,
  NewRefreshToken,
  StoredRefreshToken,
} from "../domain/refresh-token.repository.js";

export class PrismaRefreshTokenRepository implements IRefreshTokenRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(data: NewRefreshToken): Promise<void> {
    await this.prisma.refreshToken.create({ data });
  }

  async findByHash(tokenHash: string): Promise<StoredRefreshToken | null> {
    return this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        expiresAt: true,
        revokedAt: true,
        user: { select: { id: true, email: true, role: true } },
      },
    });
  }

  // EN: $transaction = both steps happen together or not at all.
  //     The WHERE "revokedAt IS NULL" makes the revoke ATOMIC: if two requests
  //     race with the same token, only one updates the row (count = 1).
  // AR: ‏$transaction = الخطوتان تحدثان معاً أو لا تحدثان أبداً.
  //     شرط "revokedAt IS NULL" يجعل الإلغاء ذرّياً: إذا تسابق طلبان بنفس التوكن،
  //     طلب واحد فقط يعدّل الصف (count = 1).
  async rotate(oldId: string, next: NewRefreshToken): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.refreshToken.updateMany({
        where: { id: oldId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (count !== 1) return false;
      await tx.refreshToken.create({ data: next });
      return true;
    });
  }

  async revokeByHash(tokenHash: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}
