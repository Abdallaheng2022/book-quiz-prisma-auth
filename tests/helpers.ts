// =====================================================================
// File: tests/helpers.ts
// EN: Builds the FULL app for tests, wired like container.ts but with the
//     in-memory repositories (no PostgreSQL, no .env). Also creates one
//     ADMIN and one USER, and returns ready-to-use access tokens.
// AR: يبني التطبيق الكامل للاختبارات، مربوطاً مثل container.ts لكن مع
//     مستودعات الذاكرة (بدون PostgreSQL وبدون .env). وينشئ أيضاً ADMIN واحداً
//     و USER واحداً، ويُرجع توكنات جاهزة للاستخدام.
// =====================================================================

import type { AddressInfo } from "node:net";

import { createApp, type RateLimitOptions } from "../src/app.js";
import { BookService } from "../src/application/book.service.js";
import { AuthService } from "../src/application/auth.service.js";
import { BookController } from "../src/presentation/book.controller.js";
import { AuthController } from "../src/presentation/auth.controller.js";
import { InMemoryBookRepository } from "../src/infrastructure/in-memory-book.repository.js";
import {
  InMemoryRefreshTokenRepository,
  InMemoryUserRepository,
} from "../src/infrastructure/in-memory-auth.repositories.js";
import { BcryptPasswordHasher } from "../src/infrastructure/bcrypt-password-hasher.js";
import { JwtTokenService } from "../src/infrastructure/jwt-token.service.js";

export const TEST_SECRET = "test-only-secret-that-is-at-least-32-characters";

export const ADMIN = { name: "Admin", email: "admin@library.test", password: "Admin12345" };
export const MEMBER = { name: "Member", email: "member@library.test", password: "Member12345" };

export async function startTestApp(rateLimit: Partial<RateLimitOptions> = {}) {
  const users = new InMemoryUserRepository();
  const refreshTokens = new InMemoryRefreshTokenRepository(users);
  // EN: bcrypt cost 4 (the minimum) keeps the tests fast. Real app: 12.
  // AR: كلفة bcrypt ‏4 (الحد الأدنى) تجعل الاختبارات سريعة. التطبيق الحقيقي: 12.
  const hasher = new BcryptPasswordHasher(4);
  const tokenService = new JwtTokenService({ secret: TEST_SECRET, accessTokenTtlSeconds: 900, refreshTokenTtlDays: 7 });
  const authService = new AuthService(users, refreshTokens, hasher, tokenService);

  const app = createApp({
    bookController: new BookController(new BookService(new InMemoryBookRepository())),
    authController: new AuthController(authService),
    tokenService,
    rateLimit: { windowMs: 60_000, credentialMax: 1000, apiMax: 10_000, ...rateLimit },
  });

  const server = app.listen(0);
  const root = `http://localhost:${(server.address() as AddressInfo).port}`;

  // EN: The ADMIN is created directly in the repository (like the seed does),
  //     because the API never lets anyone register as ADMIN.
  // AR: الـ ADMIN يُنشأ مباشرة في المستودع (كما يفعل الـ seed)،
  //     لأن الـ API لا يسمح لأحد بالتسجيل كـ ADMIN أبداً.
  await users.create({ name: ADMIN.name, email: ADMIN.email, role: "ADMIN", passwordHash: await hasher.hash(ADMIN.password) });

  const send = async (method: string, path: string, body?: unknown, token?: string) =>
    fetch(`${root}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

  const login = async (email: string, password: string) => {
    const res = await send("POST", "/api/auth/login", { email, password });
    return (await res.json()) as { accessToken: string; refreshToken: string; user: { role: string } };
  };

  await send("POST", "/api/auth/register", MEMBER);
  const admin = await login(ADMIN.email, ADMIN.password);
  const member = await login(MEMBER.email, MEMBER.password);

  return {
    root,
    send,
    login,
    users,
    refreshTokens,
    adminToken: admin.accessToken,
    memberToken: member.accessToken,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}
