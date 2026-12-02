// =====================================================================
// File: tests/rbac.test.ts
// EN: Role-based access control on /api/books:
//       anonymous → 401 everywhere
//       USER      → can READ, gets 403 on create/update/delete
//       ADMIN     → can do everything
// AR: التحكم بالوصول حسب الدور على ‎/api/books‎:
//       مجهول ← 401 في كل مكان
//       ‏USER ← يستطيع القراءة، ويحصل على 403 عند الإنشاء/التعديل/الحذف
//       ‏ADMIN ← يستطيع كل شيء
// =====================================================================

import { test, after, describe } from "node:test";
import assert from "node:assert/strict";

import { startTestApp } from "./helpers.js";

const ctx = await startTestApp();
after(() => ctx.close());

const BOOK = { title: "Dune", author: "Frank Herbert", genre: "Novel" };

// EN: One book created by the ADMIN, used as the target below.
// AR: كتاب واحد ينشئه الـ ADMIN، ونستخدمه كهدف في الاختبارات التالية.
const created = await (await ctx.send("POST", "/api/books", BOOK, ctx.adminToken)).json();
const bookUrl = `/api/books/${created.id}`;

describe("anonymous (no token) → 401 on every book endpoint", () => {
  for (const [method, path, body] of [
    ["GET", "/api/books", undefined],
    ["GET", bookUrl, undefined],
    ["POST", "/api/books", BOOK],
    ["PATCH", bookUrl, { available: false }],
    ["DELETE", bookUrl, undefined],
  ] as const) {
    test(`${method} ${path === bookUrl ? "/api/books/:id" : path}`, async () => {
      const res = await ctx.send(method, path, body);
      assert.equal(res.status, 401);
      assert.equal((await res.json()).error.message, "Authentication required");
    });
  }
});

describe("USER", () => {
  test("can list and read books", async () => {
    assert.equal((await ctx.send("GET", "/api/books", undefined, ctx.memberToken)).status, 200);
    const one = await ctx.send("GET", bookUrl, undefined, ctx.memberToken);
    assert.equal(one.status, 200);
    assert.deepEqual(await one.json(), created);
  });

  for (const [method, path, body] of [
    ["POST", "/api/books", BOOK],
    ["PATCH", bookUrl, { available: false }],
    ["DELETE", bookUrl, undefined],
  ] as const) {
    test(`gets 403 on ${method}`, async () => {
      const res = await ctx.send(method, path, body, ctx.memberToken);
      assert.equal(res.status, 403);
      assert.equal((await res.json()).error.message, "You do not have permission to perform this action");
    });
  }

  test("the 403 attempts changed nothing", async () => {
    const list = await (await ctx.send("GET", "/api/books", undefined, ctx.adminToken)).json();
    assert.equal(list.length, 1);
    assert.deepEqual(list[0], created);
  });

  test("403 is checked before validation (a USER learns nothing about the data rules)", async () => {
    const res = await ctx.send("POST", "/api/books", { title: " " }, ctx.memberToken);
    assert.equal(res.status, 403);
  });
});

describe("ADMIN", () => {
  test("can create, update and delete", async () => {
    const made = await ctx.send("POST", "/api/books", { ...BOOK, title: "Emma" }, ctx.adminToken);
    assert.equal(made.status, 201);
    const { id } = await made.json();
    const patched = await ctx.send("PATCH", `/api/books/${id}`, { available: false }, ctx.adminToken);
    assert.equal(patched.status, 200);
    assert.equal((await patched.json()).available, false);
    assert.equal((await ctx.send("DELETE", `/api/books/${id}`, undefined, ctx.adminToken)).status, 204);
  });

  test("the role comes from the signed token, so a USER can't become ADMIN by editing it", async () => {
    // EN: Change "role":"USER" → "ADMIN" inside the payload, keep the old signature.
    // AR: نغيّر "role":"USER" إلى "ADMIN" داخل المحتوى، ونبقي التوقيع القديم.
    const [header, payload, signature] = ctx.memberToken.split(".");
    const claims = JSON.parse(Buffer.from(payload!, "base64url").toString());
    claims.role = "ADMIN";
    const tampered = [header, Buffer.from(JSON.stringify(claims)).toString("base64url"), signature].join(".");
    const res = await ctx.send("DELETE", bookUrl, undefined, tampered);
    assert.equal(res.status, 401);
  });
});
