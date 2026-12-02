// =====================================================================
// File: src/container.ts
// EN: COMPOSITION ROOT = the ONE place where the concrete classes are
//     created and connected ("wired"). Every other file only knows
//     interfaces. To use another database, change ONE line here.
//
//       PrismaBookRepository ──▶ BookService ──▶ BookController
//         (infrastructure)       (application)    (presentation)
//
//     Session 7 adds the same chain for authentication:
//       PrismaUserRepository + PrismaRefreshTokenRepository
//       + BcryptPasswordHasher + JwtTokenService ──▶ AuthService ──▶ AuthController
//
// AR: جذر التركيب (Composition Root) = المكان الوحيد الذي تُنشأ فيه
//     الأصناف الحقيقية وتُربط ببعضها. باقي الملفات لا تعرف إلا الواجهات.
//     لاستخدام قاعدة بيانات أخرى، نغيّر سطراً واحداً هنا.
//     الجلسة 7 تضيف نفس السلسلة للمصادقة.
// =====================================================================

import { env } from "./config/env.js";
import type { AppDependencies } from "./app.js";
import { prisma } from "./infrastructure/prisma.js";
import { PrismaBookRepository } from "./infrastructure/prisma-book.repository.js";
import { PrismaUserRepository } from "./infrastructure/prisma-user.repository.js";
import { PrismaRefreshTokenRepository } from "./infrastructure/prisma-refresh-token.repository.js";
import { BcryptPasswordHasher } from "./infrastructure/bcrypt-password-hasher.js";
import { JwtTokenService } from "./infrastructure/jwt-token.service.js";
import { BookService } from "./application/book.service.js";
import { AuthService } from "./application/auth.service.js";
import { BookController } from "./presentation/book.controller.js";
import { AuthController } from "./presentation/auth.controller.js";

// EN: 1) Infrastructure: the repository that talks to PostgreSQL.
// AR: ‏1) البنية التحتية: المستودع الذي يتصل بـ PostgreSQL.
const bookRepository = new PrismaBookRepository(prisma);

// EN: 2) Application: the service receives the repository (dependency injection).
// AR: ‏2) التطبيق: الخدمة تستقبل المستودع (حقن الاعتماد).
const bookService = new BookService(bookRepository);

// EN: 3) Presentation: the controller receives the service.
// AR: ‏3) العرض: المتحكم يستقبل الخدمة.
const bookController = new BookController(bookService);

// EN: Session 7: authentication, wired the same way.
// AR: الجلسة 7: المصادقة، مربوطة بنفس الطريقة.
const tokenService = new JwtTokenService({
  secret: env.JWT_ACCESS_SECRET,
  accessTokenTtlSeconds: env.ACCESS_TOKEN_TTL_SECONDS,
  refreshTokenTtlDays: env.REFRESH_TOKEN_TTL_DAYS,
});
const authService = new AuthService(
  new PrismaUserRepository(prisma),
  new PrismaRefreshTokenRepository(prisma),
  new BcryptPasswordHasher(env.BCRYPT_SALT_ROUNDS),
  tokenService,
);
const authController = new AuthController(authService);

export const appDependencies: AppDependencies = {
  bookController,
  authController,
  tokenService,
  rateLimit: {
    windowMs: env.RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
    credentialMax: env.AUTH_RATE_LIMIT_MAX,
    apiMax: env.API_RATE_LIMIT_MAX,
  },
};
