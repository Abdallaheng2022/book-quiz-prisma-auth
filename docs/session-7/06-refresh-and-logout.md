# 6) تجديد التوكن (Refresh + Rotation) وتسجيل الخروج

## دورة حياة التوكن (الشريحة 28)

```
login → accessToken (15 د) + refreshToken (7 أيام)
   … طلبات عادية بالـ accessToken …
بعد 15 دقيقة → 401 "Invalid or expired access token"
   → POST /api/auth/refresh { refreshToken } → زوج جديد
logout → POST /api/auth/logout { refreshToken } → 204
```

## Rotation: كل refresh token يعمل مرة واحدة

**بدون تدوير:** نفس الـ refresh token يعمل 7 أيام. لو سُرق، يستخدمه المهاجم أسبوعاً كاملاً دون أن نعرف.

**مع التدوير:** عند كل تجديد نلغي القديم ونصدر جديداً.

### اكتشاف إعادة الاستخدام (Reuse Detection)

```
1. المستخدم يدخل               → RT1
2. المهاجم يسرق RT1
3. المستخدم يجدد               → RT1 ملغى، والمستخدم معه RT2
4. المهاجم يجرّب RT1            → ⚠️ RT1 موجود لكنه ملغى!
```

توكن **ملغى** يُستخدم مرة أخرى يعني أن **شخصين** يملكانه. لا نعرف أيهما الحقيقي، فنلغي **كل** جلسات المستخدم. الاثنان يضطران للدخول بكلمة المرور، والمهاجم لا يملكها.

## الكود: `AuthService.refresh`

```ts
const stored = await this.refreshTokens.findByHash(this.tokens.hashRefreshToken(refreshToken));
if (!stored) throw new AuthError("INVALID_REFRESH_TOKEN");                 // ① غير موجود

if (stored.revokedAt) {                                                     // ② إعادة استخدام!
  await this.refreshTokens.revokeAllForUser(stored.userId);
  throw new AuthError("INVALID_REFRESH_TOKEN");
}
if (stored.expiresAt <= new Date()) throw new AuthError("INVALID_REFRESH_TOKEN"); // ③ منتهٍ

const next = this.tokens.generateRefreshToken();                            // ④ التدوير
const rotated = await this.refreshTokens.rotate(stored.id, { … tokenHash: hash(next) … });
if (!rotated) throw new AuthError("INVALID_REFRESH_TOKEN");
```

كل حالات الفشل تعطي **نفس الرسالة**، فلا نخبر المهاجم بالسبب.

## الخطوة ④: التدوير الذرّي (`PrismaRefreshTokenRepository.rotate`)

```ts
return this.prisma.$transaction(async (tx) => {
  const { count } = await tx.refreshToken.updateMany({
    where: { id: oldId, revokedAt: null },      // ← الشرط المهم
    data: { revokedAt: new Date() },
  });
  if (count !== 1) return false;
  await tx.refreshToken.create({ data: next });
  return true;
});
```

**المشكلة:** لو أُرسل طلبان بنفس التوكن في نفس اللحظة، يمرّ كلاهما من الفحص ② لأن `revokedAt` ما زال `null` عند القراءة. فيحصل كلاهما على زوج جديد!

**الحل:** الشرط `revokedAt: null` **داخل جملة UPDATE نفسها**. PostgreSQL ينفذ `UPDATE … WHERE id = X AND revoked_at IS NULL` بشكل ذرّي: طلب واحد فقط يجد الصف (`count = 1`)، والآخر يجد `0` فيُرفض. و `$transaction` يضمن أن الإلغاء والإنشاء يحدثان معاً أو لا يحدثان.

**اختبار:** `two concurrent refreshes with the same token: only one succeeds` ← النتيجة `[200, 401]`.

**لاحظ البنية:** الذرّية من مسؤولية المستودع (البنية التحتية)، لأنها تفصيل في قاعدة البيانات. لذلك أضفنا إلى العقد `IRefreshTokenRepository` دالة `rotate` واحدة، بدلاً من دالتين منفصلتين تتركان فجوة بينهما.

## الخروج: `AuthService.logout`

```ts
await this.refreshTokens.revokeByHash(this.tokens.hashRefreshToken(refreshToken));
// → 204 دائماً
```

| القرار | لماذا |
|---|---|
| **Idempotent**: خروج مكرر أو بتوكن غير موجود = 204 | الهدف "أن تنتهي الجلسة"، وهي منتهية فعلاً. ورسالة "توكن غير موجود" قد تفيد مهاجماً |
| نلغي ولا نحذف | ليعمل اكتشاف إعادة الاستخدام |
| جلسة واحدة فقط | الخروج من اللابتوب لا يُخرج الهاتف |

## ⚠️ سؤال الشريحة 36: هل يُبطل الخروج الـ access token فوراً؟

**لا.** الـ access token يُتحقق منه بالتوقيع فقط، بدون قاعدة بيانات، فلا يمكن "سحبه". يبقى صالحاً حتى ينتهي (15 دقيقة كحد أقصى). **لهذا** جعلنا عمره قصيراً.

في Postman طلب اسمه `Access token still works until it expires (by design, 200)` يوضح ذلك عملياً. على العميل أن يحذف الـ access token من ذاكرته عند الخروج.

للإلغاء الفوري (مثلاً حساب مخترق): عمود `tokenVersion` في `users` يُقارَن في `authenticate` (استعلام لكل طلب)، أو قائمة سوداء في Redis (الجلسة 8).

## الاختبارات

- `rotation: new pair works, old refresh token stops working`
- `reuse of an old token revokes ALL sessions of the user`
- `two concurrent refreshes with the same token: only one succeeds`
- `expired refresh token → 401`
- `logout revokes the session; logging out again is still 204`
- `logout on one device keeps the other device logged in`

وفي Postman المجلد **3. Refresh & logout**.
