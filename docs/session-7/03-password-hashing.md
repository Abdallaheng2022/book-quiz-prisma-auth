# 3) تخزين كلمات المرور بأمان (bcrypt)

## الفكرة

**التشفير (Encryption)** يمكن عكسه بمفتاح. **التجزئة (Hashing)** لا يمكن عكسها.

نحن لا نحتاج أبداً أن نعرف كلمة المرور الأصلية، بل نحتاج فقط أن **نتحقق** منها. لذلك نخزّن **hash**. لو سُرقت قاعدة البيانات، يحصل المهاجم على بصمات، وليس على كلمات مرور. (الشريحة 14: "شفّر ما تحتاج استرجاعه، وجزّئ كلمات المرور التي تحتاج فقط التحقق منها".)

## لماذا bcrypt وليس SHA-256؟

| | SHA-256 | bcrypt |
|---|---|---|
| السرعة | سريع جداً: مليارات المحاولات في الثانية على GPU | **بطيء عمداً**: ~0.28 ثانية للمحاولة (cost 12) |
| الملح (Salt) | تضيفه بنفسك | مدمج تلقائياً |

كلمات المرور التي يختارها البشر قصيرة ومتوقعة، **والبطء هو الحماية**. الشريحة 13 تقول ذلك صراحة: استخدم Argon2id أو bcrypt.

## الملح (Salt)

قيمة عشوائية جديدة **لكل كلمة مرور**. النتيجة: مستخدمان بنفس كلمة المرور لهما بصمتان مختلفتان، وجداول البصمات الجاهزة (Rainbow Tables) تصبح بلا فائدة.

```
$2b$12$LB0Sf/pfUkgrj.Pncfax3O5Jm1vQ8...
 │   │  └── salt (22) ──┘└─ hash (31) ─┘
 │   └── الكلفة 12 = 2^12 جولة
 └── إصدار الخوارزمية
```

### سؤال الشريحة 17: لماذا لا نولّد ملحاً جديداً عند الدخول؟

لأن الملح **محفوظ داخل البصمة نفسها**. `bcrypt.compare` يقرأ الملح والكلفة من البصمة المخزّنة، ثم يجزّئ كلمة المرور المُدخلة بنفس الملح، ويقارن. لو ولّدنا ملحاً جديداً لاختلفت النتيجة دائماً، ولما نجح أي دخول.

## الكود: `src/infrastructure/bcrypt-password-hasher.ts`

```ts
export class BcryptPasswordHasher implements IPasswordHasher {
  readonly dummyHash: string;
  constructor(private readonly rounds: number) {
    this.dummyHash = bcrypt.hashSync(randomUUID(), rounds);
  }
  hash(plain: string)                 { return bcrypt.hash(plain, this.rounds); }
  verify(plain: string, hash: string) { return bcrypt.compare(plain, hash); }
}
```

**لاحظ البنية:** هذا الصنف في طبقة **البنية التحتية**، ويطبّق الواجهة `IPasswordHasher` المعرّفة في طبقة **التطبيق** (`auth.ports.ts`). الخدمة `AuthService` لا تعرف أن bcrypt موجود أصلاً. للانتقال إلى Argon2id نكتب صنفاً جديداً ونغيّر سطراً واحداً في `container.ts`، وهذا نفس مبدأ عكس الاعتماد من الجلسة 6.

## الكلفة (`BCRYPT_SALT_ROUNDS`)

- من `.env`، والافتراضي **12**. التحقق في `env.ts` يقبل من 10 إلى 15 فقط.
- كل +1 **يضاعف** الوقت.
- الاختبارات تستخدم 4 (الحد الأدنى) لتكون سريعة.

## `dummyHash`: منع كشف البريدات بالتوقيت

لو كان الكود:

```ts
if (!user) throw 401;                // سريع: 2ms
if (!await bcrypt.compare(...)) ...  // بطيء: 280ms
```

لاستطاع المهاجم أن يعرف من زمن الرد أي البريدات مسجّلة. الحل: نشغّل bcrypt **دائماً**:

```ts
const matches = await this.hasher.verify(password, user?.passwordHash ?? this.hasher.dummyHash);
```

**القياس الفعلي على السيرفر:**

```
wrong-password=[401 0.282s]   unknown-email=[401 0.288s]
wrong-password=[401 0.277s]   unknown-email=[401 0.278s]
```

## حد الـ 72 بايت

bcrypt يستخدم أول **72 بايت** فقط ويتجاهل الباقي بصمت. لذلك نرفض الأطول بدلاً من قصّه دون علم المستخدم. ننتبه إلى أن الحد **بالبايت**: الحرف العربي = 2 بايت.

## قواعد أخرى من الشرائح 20 و 21

| القاعدة | كيف طبّقناها |
|---|---|
| لا تحفظ كلمة المرور في السجلات | `logger.ts` يطبع الطريقة والرابط فقط. **تحققنا:** `grep` على سجل السيرفر بعد تشغيل Postman كاملاً: صفر نتائج لـ "password" |
| لا تُرجع البصمة في الرد | قائمة سماح `publicFields` في المستودع + نوع `User` بدون `passwordHash` |
| لا تُرجع كلمة المرور في أخطاء التحقق | Zod 4 لا يضع القيمة المدخلة في تفاصيل الخطأ. اختبار يتأكد من ذلك |
| HTTPS | إلزامي في الإنتاج (انظر الملف 09) |
| عدد محاولات الدخول | Rate limit (الملف 09) |

## الاختبارات

- `stores a bcrypt hash, and the same password gives different hashes (salt)`
- `invalid input → 400: Password must be at most 72 bytes long`
- `wrong password and unknown email give the SAME 401 message`
