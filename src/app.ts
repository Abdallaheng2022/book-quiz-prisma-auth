// =====================================================================
// File: src/app.ts
// EN: Builds the Express application: registers middleware and routes
//     IN ORDER. (Order matters! Express runs them top to bottom.)
//     It RECEIVES its dependencies, so the same app can run with the real
//     Prisma setup (server.ts) or with an in-memory one (tests).
// AR: يبني تطبيق Express: يسجّل الوسطاء والمسارات بالترتيب.
//     (الترتيب مهم! Express ينفذها من الأعلى إلى الأسفل.)
//     يستقبل اعتمادياته من الخارج، فيمكن تشغيل نفس التطبيق مع Prisma
//     الحقيقي (server.ts) أو مع التخزين في الذاكرة (الاختبارات).
// =====================================================================

// EN: Import Express itself and the two security packages (Session 7).
// AR: نستورد Express نفسه وحزمتي الأمان (الجلسة 7).
import express, { type Express } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

// EN: Middleware, router builders, and types.
// AR: الوسطاء، ودوال بناء الموجّهات، والأنواع.
import { logger } from "./middleware/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { createAuthenticate } from "./middleware/authenticate.js";
import { createBookRouter } from "./presentation/book.routes.js";
import { createAuthRouter } from "./presentation/auth.routes.js";
import type { BookController } from "./presentation/book.controller.js";
import type { AuthController } from "./presentation/auth.controller.js";
import type { ITokenService } from "./application/auth.ports.js";

// EN: Rate-limit settings. Passed in (not read from .env here) so the tests
//     can use their own numbers without a .env file.
// AR: إعدادات حد الطلبات. تُمرَّر من الخارج (لا تُقرأ من .env هنا) حتى تستطيع
//     الاختبارات استخدام أرقامها الخاصة بدون ملف .env.
export interface RateLimitOptions {
  windowMs: number;
  // EN: Failed login/register attempts per IP per window.
  // AR: محاولات الدخول/التسجيل الفاشلة لكل IP في كل نافذة زمنية.
  credentialMax: number;
  // EN: All /api requests per IP per window.
  // AR: كل طلبات ‎/api‎ لكل IP في كل نافذة زمنية.
  apiMax: number;
}

export interface AppDependencies {
  bookController: BookController;
  authController: AuthController;
  tokenService: ITokenService;
  rateLimit: RateLimitOptions;
}

export function createApp(deps: AppDependencies): Express {
  // EN: Create the app object.
  // AR: ننشئ كائن التطبيق.
  const app = express();

  // EN: Don't advertise "X-Powered-By: Express" (helmet also removes it).
  // AR: لا نعلن "X-Powered-By: Express" (و helmet يحذفه أيضاً).
  app.disable("x-powered-by");

  // EN: 1) Security headers (Helmet): nosniff, frame protection, HSTS, CSP...
  // AR: ‏1) ترويسات الأمان (Helmet): ‏nosniff، حماية الإطارات، HSTS، ‏CSP...
  app.use(helmet());

  // EN: 2) Log every request (method + URL only: bodies, and so passwords, are never logged).
  // AR: ‏2) تسجيل كل طلب (الطريقة + الرابط فقط: لا نسجّل الـ body، وبالتالي لا نسجّل كلمات المرور).
  app.use(logger);

  // EN: 3) JSON body parser, max 10 KB (bigger bodies → 413).
  // AR: ‏3) قراءة JSON بحد أقصى 10 كيلوبايت (الأكبر ← 413).
  app.use(express.json({ limit: "10kb" }));

  // EN: 4) Health check: public, no rate limit.
  // AR: ‏4) فحص الصحة: عام، وبدون حد طلبات.
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // EN: 5) General rate limit for the whole API.
  // AR: ‏5) حد عام لعدد الطلبات على الـ API كله.
  const limitMessage = { error: { message: "Too many requests, please try again later" } };
  app.use(
    "/api",
    rateLimit({
      windowMs: deps.rateLimit.windowMs,
      limit: deps.rateLimit.apiMax,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      message: limitMessage,
    }),
  );

  // EN: Stricter limit for login/register. Only FAILED attempts count,
  //     so a real user who logs in normally is never blocked.
  // AR: حد أشد للدخول والتسجيل. تُحسب المحاولات الفاشلة فقط،
  //     فالمستخدم الحقيقي الذي يدخل بشكل طبيعي لا يُحظر أبداً.
  const credentialLimiter = rateLimit({
    windowMs: deps.rateLimit.windowMs,
    limit: deps.rateLimit.credentialMax,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: { message: "Too many attempts, please try again later" } },
  });

  const authenticate = createAuthenticate(deps.tokenService);

  // EN: 6) Public auth routes (+ /me, protected inside the router).
  // AR: ‏6) مسارات المصادقة العامة (+ ‎/me‎ المحمي داخل الموجّه).
  app.use("/api/auth", createAuthRouter(deps.authController, authenticate, credentialLimiter));

  // EN: 7) Books: EVERY route needs a valid token (authenticate), then each
  //     route checks the role (authorize, in book.routes.ts).
  //     Mounting authenticate here = new book routes are protected by default.
  // AR: ‏7) الكتب: كل مسار يحتاج توكناً صالحاً (authenticate)، ثم كل مسار
  //     يفحص الدور (authorize، في book.routes.ts).
  //     تركيب authenticate هنا = أي مسار كتب جديد يكون محمياً تلقائياً.
  app.use("/api/books", authenticate, createBookRouter(deps.bookController));

  // EN: 8) No route matched → 404 (must be AFTER all routes).
  // AR: ‏8) لم يطابق أي مسار ← 404 (يجب أن يكون بعد كل المسارات).
  app.use(notFoundHandler);

  // EN: 9) Central error handler — ALWAYS registered LAST.
  // AR: ‏9) معالج الأخطاء المركزي — يُسجل دائماً في النهاية.
  app.use(errorHandler);

  return app;
}
