# 8) التحكم بالوصول حسب الدور (RBAC): `authorize`

## الفكرة

**RBAC** (الشريحة 41): نعطي الصلاحيات **للأدوار**، ثم نعطي كل مستخدم دوراً. لا نكتب "أحمد يستطيع الحذف"، بل "ADMIN يستطيع الحذف" و"أحمد ADMIN".

```
authenticate → authorize → controller        (الشريحة 43)
   من أنت؟       مسموح لك؟     نفّذ
```

| الرمز | المعنى |
|---|---|
| **401 Unauthorized** | لا نعرف من أنت (لا توكن، أو توكن غير صالح) |
| **403 Forbidden** | نعرفك، لكن دورك لا يسمح |

## الكود: `src/middleware/authorize.ts`

```ts
export function authorize(...allowedRoles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {                                        // شبكة أمان
      next(new HttpError(401, "Authentication required"));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new HttpError(403, "You do not have permission to perform this action"));
      return;
    }
    next();
  };
}
```

**شبكة الأمان:** إذا نسي أحدهم `authenticate` قبل `authorize`، يصبح `req.user` غير موجود، فنرفض (**Fail closed**). القاعدة: عند الشك، ارفض.

## التطبيق على الكتب: `src/presentation/book.routes.ts`

```ts
router.get("/",       authorize("USER", "ADMIN"), controller.getAll);
router.get("/:id",    authorize("USER", "ADMIN"), controller.getById);
router.post("/",      authorize("ADMIN"),         controller.create);
router.patch("/:id",  authorize("ADMIN"),         controller.update);
router.delete("/:id", authorize("ADMIN"),         controller.delete);
```

**لماذا `authorize("USER", "ADMIN")` على القراءة، مع أن `authenticate` يكفي اليوم؟** لأنه يجعل الصلاحية **مكتوبة وواضحة** لكل مسار. لو أضفنا دوراً ثالثاً لاحقاً (مثل `GUEST`)، لن يحصل على القراءة تلقائياً دون قرار واعٍ.

## من أين يأتي الدور؟

من **التوكن الموقّع** (`role` داخل الـ JWT)، وليس من الطلب. لا يوجد أي مكان يمكن للعميل أن يكتب فيه دوره:
- التسجيل يرفض حقل `role` ‏(`.strict()`).
- تعديل الدور داخل التوكن يكسر التوقيع ← 401.

**اختبار:** `the role comes from the signed token, so a USER can't become ADMIN by editing it`: نغيّر `"role":"USER"` إلى `"ADMIN"` داخل التوكن ونحاول الحذف، فنحصل على **401**.

## الترتيب يحمي المعلومات

`authorize` يعمل **قبل** Zod في الـ Controller. فلو أرسل USER كتاباً بعنوان فارغ، يحصل على **403** وليس 400، فلا يتعلم شيئاً عن قواعد البيانات المقبولة. اختبار: `403 is checked before validation`.

## OWASP: ‏Broken Access Control

هو الخطر **رقم 1** في OWASP Top 10 (الشريحة 45). أمثلته: مستخدم عادي يصل إلى وظيفة مدير، أو يعدّل مورداً لا يملكه. حمايتنا:
1. `authenticate` على الموجّه كله (لا مسار منسي).
2. `authorize` صريح على كل مسار.
3. الدور من توكن موقّع فقط.
4. اختبار لكل خانة في مصفوفة الصلاحيات.

## الملكية (Ownership)

RBAC يحدد **أي فعل** يُسمح به، والملكية تحدد **أي مورد** يمكن أن يستهدفه هذا الفعل (الشريحة 44). الكتب هنا فهرس مشترك بلا مالك، لذلك لا يوجد فحص ملكية. لو أضفنا مثلاً "استعارات"، فسيكون الفحص هكذا:

```ts
if (req.user.role !== "ADMIN" && loan.userId !== req.user.id) throw new HttpError(404, "Loan not found");
```

نرد بـ **404** وليس 403، حتى لا نكشف أن المورد موجود أصلاً.

## الاختبارات: `tests/rbac.test.ts` ‏(13)

| الفئة | الاختبارات |
|---|---|
| زائر | 401 على GET list و GET one و POST و PATCH و DELETE |
| USER | القراءة 200 (مرتان)، و 403 على POST و PATCH و DELETE، ثم التأكد أن شيئاً لم يتغير، و 403 قبل التحقق |
| ADMIN | إنشاء ثم تعديل ثم حذف، وتوكن معدّل الدور يعطي 401 |

**اختبار الطفرات (Mutation):** حذفنا `authorize("ADMIN")` من مسار الحذف عمداً، **ففشل اختباران**. وحذفنا `authenticate` من `app.ts`، **ففشلت 7 اختبارات**. هذا يثبت أن الاختبارات تحرس الحماية فعلاً، وليست ناجحة بالصدفة.
