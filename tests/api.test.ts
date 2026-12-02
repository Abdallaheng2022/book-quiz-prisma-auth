// =====================================================================
// File: tests/api.test.ts
// EN: API tests: the FULL Express app (routes, controller, Zod, error
//     handler, and since Session 7 auth) running with the IN-MEMORY repository. Same HTTP contract
//     as with PostgreSQL, but no database needed.
//     The wiring below is the same as container.ts, with ONE class swapped.
// AR: اختبارات الـ API: تطبيق Express الكامل (المسارات والمتحكم و Zod
//     ومعالج الأخطاء) يعمل مع مستودع الذاكرة. نفس عقد HTTP كما مع
//     PostgreSQL، لكن بدون قاعدة بيانات.
//     الربط هنا مثل container.ts تماماً، مع تبديل صنف واحد فقط.
// =====================================================================

import { test, after } from "node:test";
import assert from "node:assert/strict";

import { startTestApp } from "./helpers.js";

// EN: Session 7: the app now needs auth, so it's built by tests/helpers.ts
//     (same in-memory wiring as before + an ADMIN and a USER account).
//     These book tests run as ADMIN, because writing books is ADMIN-only.
// AR: الجلسة 7: التطبيق يحتاج الآن مصادقة، لذلك يبنيه tests/helpers.ts
//     (نفس الربط في الذاكرة كما سابقاً + حساب ADMIN وحساب USER).
//     اختبارات الكتب هذه تعمل كـ ADMIN، لأن الكتابة على الكتب للـ ADMIN فقط.
const ctx = await startTestApp();
const base = `${ctx.root}/api/books`;
after(() => ctx.close());

// EN: Small helper to send JSON requests (with the ADMIN's token).
// AR: دالة مساعدة صغيرة لإرسال طلبات JSON (مع توكن الـ ADMIN).
const send = (method: string, url: string, body?: unknown) =>
  fetch(url, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${ctx.adminToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

test("full CRUD flow keeps the API contract", async () => {
  // EN: CREATE → 201 with exactly the 5 fields.
  // AR: إنشاء ← 201 مع الحقول الخمسة بالضبط.
  const created = await send("POST", base, { title: "Dune", author: "Frank Herbert", genre: "Novel" });
  assert.equal(created.status, 201);
  const book = await created.json();
  assert.deepEqual(Object.keys(book).sort(), ["author", "available", "genre", "id", "title"]);
  assert.equal(book.available, true);

  // EN: READ list and one.
  // AR: قراءة القائمة وكتاب واحد.
  assert.equal((await (await send("GET", base)).json()).length, 1);
  assert.equal((await send("GET", `${base}/${book.id}`)).status, 200);

  // EN: UPDATE one field.
  // AR: تحديث حقل واحد.
  const updated = await send("PATCH", `${base}/${book.id}`, { available: false });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).available, false);

  // EN: DELETE → 204, then GET → 404.
  // AR: حذف ← 204، ثم قراءة ← 404.
  assert.equal((await send("DELETE", `${base}/${book.id}`)).status, 204);
  assert.equal((await send("GET", `${base}/${book.id}`)).status, 404);
});

test("validation and errors are unchanged", async () => {
  // EN: Empty title → 400 with Zod details.
  // AR: عنوان فارغ ← 400 مع تفاصيل Zod.
  const bad = await send("POST", base, { title: " ", author: "a", genre: "b" });
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.message, "Invalid book data");

  // EN: Unknown field, empty PATCH, missing id.
  // AR: حقل غير معروف، وتحديث فارغ، ومعرّف غير موجود.
  assert.equal((await send("POST", base, { id: "x", title: "a", author: "b", genre: "c" })).status, 400);
  assert.equal((await send("PATCH", `${base}/nope`, {})).status, 400);
  assert.equal((await send("PATCH", `${base}/nope`, { title: "x" })).status, 404);
  assert.equal((await send("DELETE", `${base}/nope`)).status, 404);
});
