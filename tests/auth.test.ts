// =====================================================================
// File: tests/auth.test.ts
// EN: Authentication flows: register, login, tokens, refresh, logout,
//     middleware errors, rate limiting. In-memory, no database.
// AR: مسارات المصادقة: التسجيل، الدخول، التوكنات، التجديد، الخروج،
//     أخطاء الـ middleware، وحد الطلبات. في الذاكرة، بدون قاعدة بيانات.
// =====================================================================

import { test, after, describe } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import { MEMBER, TEST_SECRET, startTestApp } from "./helpers.js";

const ctx = await startTestApp();
after(() => ctx.close());

const NEW_USER = { name: "Sara", email: "sara@library.test", password: "Reader2026" };

describe("register", () => {
  test("creates a USER and never returns the password or its hash", async () => {
    const res = await ctx.send("POST", "/api/auth/register", { ...NEW_USER, email: "  Sara@Library.TEST " });
    assert.equal(res.status, 201);
    const body = await res.json();
    assert.deepEqual(Object.keys(body).sort(), ["email", "id", "name", "role"]);
    assert.equal(body.email, "sara@library.test"); // EN: trimmed + lowercased | AR: بدون مسافات وبأحرف صغيرة
    assert.equal(body.role, "USER");
    assert.doesNotMatch(JSON.stringify(body), /password/i);
  });

  test("stores a bcrypt hash, and the same password gives different hashes (salt)", async () => {
    await ctx.send("POST", "/api/auth/register", { ...NEW_USER, email: "twin@library.test" });
    const a = await ctx.users.findByEmail("sara@library.test");
    const b = await ctx.users.findByEmail("twin@library.test");
    assert.match(a!.passwordHash, /^\$2[aby]\$\d{2}\$.{53}$/);
    assert.notEqual(a!.passwordHash, NEW_USER.password);
    assert.notEqual(a!.passwordHash, b!.passwordHash);
  });

  test("a client cannot choose its role (role: ADMIN is rejected)", async () => {
    const res = await ctx.send("POST", "/api/auth/register", { ...NEW_USER, email: "hacker@library.test", role: "ADMIN" });
    assert.equal(res.status, 400);
    assert.equal(await ctx.users.findByEmail("hacker@library.test"), null);
  });

  test("duplicate email → 409 (case-insensitive)", async () => {
    const res = await ctx.send("POST", "/api/auth/register", { ...NEW_USER, email: "SARA@library.test" });
    assert.equal(res.status, 409);
    assert.equal((await res.json()).error.message, "Email is already registered");
  });

  for (const [override, message] of [
    [{ email: "not-an-email" }, "Email must be a valid email address"],
    [{ password: "short1" }, "Password must be at least 8 characters long"],
    [{ password: "onlyletters" }, "Password must contain at least one letter and one number"],
    [{ password: "a1".repeat(37) }, "Password must be at most 72 bytes long"],
    [{ name: "   " }, "Name is required"],
  ] as const) {
    test(`invalid input → 400: ${message}`, async () => {
      const res = await ctx.send("POST", "/api/auth/register", { ...NEW_USER, email: "x@library.test", ...override });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.error.message, message);
      // EN: The rejected password is never echoed back in the error details.
      // AR: كلمة المرور المرفوضة لا تُعاد أبداً في تفاصيل الخطأ.
      if ("password" in override) assert.doesNotMatch(JSON.stringify(body), new RegExp(override.password));
    });
  }
});

describe("login", () => {
  test("returns the user + a 15-min access token + a refresh token", async () => {
    const res = await ctx.send("POST", "/api/auth/login", { email: MEMBER.email, password: MEMBER.password });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.tokenType, "Bearer");
    assert.equal(body.expiresIn, 900);
    assert.equal(body.user.role, "USER");
    assert.doesNotMatch(JSON.stringify(body), /passwordHash/);

    const claims = jwt.verify(body.accessToken, TEST_SECRET) as jwt.JwtPayload;
    assert.equal(claims.sub, body.user.id);
    assert.equal(claims.role, "USER");
    assert.equal(claims.exp! - claims.iat!, 900);
  });

  test("only the SHA-256 hash of the refresh token is stored", async () => {
    const { refreshToken } = await ctx.login(MEMBER.email, MEMBER.password);
    const stored = ctx.refreshTokens.rows.at(-1)!;
    assert.match(stored.tokenHash, /^[0-9a-f]{64}$/);
    assert.notEqual(stored.tokenHash, refreshToken);
  });

  test("wrong password and unknown email give the SAME 401 message", async () => {
    const wrong = await ctx.send("POST", "/api/auth/login", { email: MEMBER.email, password: "Wrong12345" });
    const unknown = await ctx.send("POST", "/api/auth/login", { email: "ghost@library.test", password: "Wrong12345" });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.deepEqual(await wrong.json(), await unknown.json());
  });
});

describe("authenticate middleware", () => {
  test("GET /api/auth/me works with a valid token", async () => {
    const res = await ctx.send("GET", "/api/auth/me", undefined, ctx.memberToken);
    assert.equal(res.status, 200);
    assert.equal((await res.json()).email, MEMBER.email);
  });

  const sign = (claims: object, options: jwt.SignOptions, secret = TEST_SECRET) =>
    jwt.sign({ type: "access", email: MEMBER.email, role: "ADMIN", ...claims }, secret, {
      subject: "someone",
      issuer: "book-quiz-api",
      audience: "book-quiz-api",
      ...options,
    });

  for (const [label, header, message] of [
    ["no header", undefined, "Authentication required"],
    ["wrong scheme", "Basic abc", "Authentication required"],
    ["garbage token", "Bearer not.a.jwt", "Invalid or expired access token"],
    ["expired token", `Bearer ${sign({}, { expiresIn: -10 })}`, "Invalid or expired access token"],
    ["forged (other secret)", `Bearer ${sign({}, {}, "x".repeat(40))}`, "Invalid or expired access token"],
    ["wrong issuer", `Bearer ${sign({}, { issuer: "evil" })}`, "Invalid or expired access token"],
    ["unknown role", `Bearer ${sign({ role: "SUPERUSER" }, {})}`, "Invalid or expired access token"],
  ] as const) {
    test(`rejects ${label} with 401`, async () => {
      const res = await fetch(`${ctx.root}/api/books`, { headers: header ? { Authorization: header } : {} });
      assert.equal(res.status, 401);
      assert.equal((await res.json()).error.message, message);
      assert.match(res.headers.get("www-authenticate") ?? "", /^Bearer/);
    });
  }

  test("rejects an unsigned token (alg: none) even if it claims ADMIN", async () => {
    const unsigned = jwt.sign(
      { type: "access", sub: "x", email: "x@x.x", role: "ADMIN", iss: "book-quiz-api", aud: "book-quiz-api" },
      "",
      { algorithm: "none" },
    );
    const res = await ctx.send("POST", "/api/books", { title: "t", author: "a", genre: "g" }, unsigned);
    assert.equal(res.status, 401);
  });

  test("rejects a refresh token used as an access token", async () => {
    const { refreshToken } = await ctx.login(MEMBER.email, MEMBER.password);
    const res = await ctx.send("GET", "/api/books", undefined, refreshToken);
    assert.equal(res.status, 401);
  });
});

describe("refresh + logout", () => {
  test("rotation: new pair works, old refresh token stops working", async () => {
    const first = await ctx.login(MEMBER.email, MEMBER.password);
    const res = await ctx.send("POST", "/api/auth/refresh", { refreshToken: first.refreshToken });
    assert.equal(res.status, 200);
    const next = await res.json();
    assert.notEqual(next.refreshToken, first.refreshToken);
    assert.equal((await ctx.send("GET", "/api/auth/me", undefined, next.accessToken)).status, 200);
    assert.equal((await ctx.send("POST", "/api/auth/refresh", { refreshToken: first.refreshToken })).status, 401);
  });

  test("reuse of an old token revokes ALL sessions of the user", async () => {
    const first = await ctx.login(MEMBER.email, MEMBER.password);
    const second = await (await ctx.send("POST", "/api/auth/refresh", { refreshToken: first.refreshToken })).json();
    await ctx.send("POST", "/api/auth/refresh", { refreshToken: first.refreshToken }); // EN: attacker | AR: المهاجم
    const legit = await ctx.send("POST", "/api/auth/refresh", { refreshToken: second.refreshToken });
    assert.equal(legit.status, 401);
  });

  test("two concurrent refreshes with the same token: only one succeeds", async () => {
    const { refreshToken } = await ctx.login(MEMBER.email, MEMBER.password);
    const statuses = await Promise.all([
      ctx.send("POST", "/api/auth/refresh", { refreshToken }),
      ctx.send("POST", "/api/auth/refresh", { refreshToken }),
    ]).then((all) => all.map((r) => r.status).sort());
    assert.deepEqual(statuses, [200, 401]);
  });

  test("expired refresh token → 401", async () => {
    const { refreshToken } = await ctx.login(MEMBER.email, MEMBER.password);
    ctx.refreshTokens.rows.at(-1)!.expiresAt = new Date(Date.now() - 1000);
    const res = await ctx.send("POST", "/api/auth/refresh", { refreshToken });
    assert.equal(res.status, 401);
    assert.equal((await res.json()).error.message, "Invalid or expired refresh token");
  });

  test("logout revokes the session; logging out again is still 204", async () => {
    const { refreshToken } = await ctx.login(MEMBER.email, MEMBER.password);
    assert.equal((await ctx.send("POST", "/api/auth/logout", { refreshToken })).status, 204);
    assert.equal((await ctx.send("POST", "/api/auth/refresh", { refreshToken })).status, 401);
    assert.equal((await ctx.send("POST", "/api/auth/logout", { refreshToken })).status, 204);
    assert.equal((await ctx.send("POST", "/api/auth/logout", { refreshToken: "unknown" })).status, 204);
  });

  test("logout on one device keeps the other device logged in", async () => {
    const laptop = await ctx.login(MEMBER.email, MEMBER.password);
    const phone = await ctx.login(MEMBER.email, MEMBER.password);
    await ctx.send("POST", "/api/auth/logout", { refreshToken: laptop.refreshToken });
    assert.equal((await ctx.send("POST", "/api/auth/refresh", { refreshToken: phone.refreshToken })).status, 200);
  });

  test("missing refreshToken → 400", async () => {
    assert.equal((await ctx.send("POST", "/api/auth/refresh", {})).status, 400);
  });
});

describe("security hardening", () => {
  test("Helmet security headers are set, X-Powered-By is hidden", async () => {
    const res = await fetch(`${ctx.root}/health`);
    assert.equal(res.headers.get("x-content-type-options"), "nosniff");
    assert.ok(res.headers.get("content-security-policy"));
    assert.equal(res.headers.get("x-powered-by"), null);
  });

  test("bodies bigger than 10 KB → 413", async () => {
    const res = await ctx.send("POST", "/api/auth/login", { email: MEMBER.email, password: "x".repeat(20_000) });
    assert.equal(res.status, 413);
  });

  test("rate limit: failed logins are blocked with 429, successful ones don't count", async () => {
    const limited = await startTestApp({ credentialMax: 3 });
    try {
      for (let i = 0; i < 5; i++) {
        const ok = await limited.send("POST", "/api/auth/login", { email: MEMBER.email, password: MEMBER.password });
        assert.equal(ok.status, 200);
      }
      const statuses: number[] = [];
      for (let i = 0; i < 4; i++) {
        statuses.push((await limited.send("POST", "/api/auth/login", { email: MEMBER.email, password: "Wrong12345" })).status);
      }
      assert.deepEqual(statuses, [401, 401, 401, 429]);
    } finally {
      await limited.close();
    }
  });
});
