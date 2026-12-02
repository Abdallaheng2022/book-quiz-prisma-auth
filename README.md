# 📚 Book API — Session 7: Authentication, Authorization & Security

A REST API for a book library (Express 5 + TypeScript + Zod + Prisma 7 + PostgreSQL).

- **Session 6:** data moved from an in-memory array to **PostgreSQL** with **Prisma**, organized with the **Repository Pattern**, **Dependency Inversion** and **Onion Architecture**. The API contract didn't change.
- **Session 7:** the API is now **secured**: registration and login, bcrypt password hashing, JWT **access + refresh tokens**, an authentication middleware, **USER / ADMIN roles** (RBAC), Helmet security headers and rate limiting.

📖 Detailed explanation in Arabic, one file per idea: [`docs/session-7/README.md`](docs/session-7/README.md) (Session 6: [`STEPS.md`](STEPS.md)).

---

## 1. How to run

**You need:** Node.js 20.19+ and PostgreSQL 14+ (with `psql`). Check with `node -v` and `psql --version`.

**Step 1: install packages** (this also generates the Prisma Client)

```bash
cd book-quiz-prisma
npm install
```

**Step 2: create `.env`**

```bash
cp .env.example .env          # Windows: copy .env.example .env
```

Open `.env` and set at least:

| Variable | What to put |
| --- | --- |
| `DATABASE_URL` | your PostgreSQL password instead of `YOUR_PASSWORD` |
| `JWT_ACCESS_SECRET` | a random secret, **at least 32 characters**: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | the first admin account (change the password!) |

> **Linux:** if the `postgres` user has no password yet (error `Peer authentication failed`), set one first:
> `sudo -u postgres psql -c "ALTER USER postgres PASSWORD 'YOUR_PASSWORD';"`

**Step 3: create the database, the tables and the first admin**

```bash
createdb -h localhost -U postgres book_api    # once
npx prisma migrate dev                        # applies both migrations: books + users/refresh_tokens
npx prisma generate                           # rebuild the Prisma Client (Prisma 7 doesn't do it after migrate)
npx prisma db seed                            # 2 sample books + the ADMIN from .env
```

> No `createdb` on Windows? Run `psql -U postgres -c "CREATE DATABASE book_api;"` or create it in pgAdmin.

**Step 4: start the API**

```bash
npm run dev
```

You should see `📚 Book API running at http://localhost:3000`. Every `/api/books` request now needs a token (see section 4).

**Step 5: test**

```bash
npm test          # 53 automated tests, no database and no .env needed → "# pass 53"
```

Then import `postman_collection.json` into Postman, check the collection variables `adminEmail` / `adminPassword` match your `.env`, and click **Run collection** (46 requests, 79 checks, all should pass).

### All scripts

| Command                       | What it does                                                                |
| ----------------------------- | --------------------------------------------------------------------------- |
| `npm run dev`                 | Start the API with auto-reload                                              |
| `npm test`                    | Run unit + API + auth + RBAC tests (in-memory, no database)                 |
| `npm run typecheck`           | Check TypeScript types without building                                     |
| `npm run build` / `npm start` | Compile to `dist/` / run the compiled app                                   |
| `npm run db:migrate`          | `prisma migrate dev`: apply migrations, or create one after a schema change |
| `npm run db:deploy`           | `prisma migrate deploy`: apply existing migrations (production)             |
| `npm run db:generate`         | `prisma generate`: rebuild the Prisma Client                                |
| `npm run db:seed`             | Add 2 sample books if the table is empty, and create/promote the ADMIN      |
| `npm run db:studio`           | Open Prisma Studio to view and edit the tables in the browser               |

### Common problems

| Error                                                | Fix                                                                                                  |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `DATABASE_URL is required`                           | Create `.env` (step 2)                                                                               |
| `JWT_ACCESS_SECRET must be at least 32 characters`   | Put a long random secret in `.env` (step 2). The server refuses to start with a weak one.            |
| `P1000: Authentication failed`                       | Wrong password in `DATABASE_URL`                                                                     |
| `P1001: Can't reach database server`                 | Start PostgreSQL: `sudo systemctl start postgresql` (Linux) or start the service in Windows Services |
| `Database "book_api" does not exist`                 | Run `createdb` (step 3)                                                                              |
| `The table "public.users" does not exist`            | Run `npx prisma migrate dev`                                                                         |
| `Cannot find module '../generated/prisma/client.js'` | Run `npx prisma generate`                                                                            |
| `401 Authentication required`                        | Send `Authorization: Bearer <accessToken>` (login first)                                             |
| `401 Invalid or expired access token`                | The access token expired (15 min): call `POST /api/auth/refresh`                                     |
| `403 You do not have permission…`                    | You're a USER; creating, updating and deleting books is ADMIN-only                                   |
| `429 Too many attempts`                              | Too many failed logins from your IP; wait 15 min or restart the dev server                           |
| Postman "Login ADMIN" fails                          | Run `npm run db:seed`, and make `adminEmail`/`adminPassword` match `.env`                            |
| API answers `503`                                    | PostgreSQL stopped; start it, and the API recovers by itself                                         |

---

## 2. Architecture

The code is split into 4 layers. **Dependencies point inward**: inner layers never import outer ones.

| Layer               | Folder                | Contains                                                                                                                | Imports                           |
| ------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| **Presentation**    | `src/presentation/`   | `BookController`, `AuthController`, routes, Zod schemas                                                                 | Application only                  |
| **Application**     | `src/application/`    | `BookService`, `AuthService`, ports `IPasswordHasher` / `ITokenService`                                                 | Domain only                       |
| **Domain** (center) | `src/domain/`         | `Book`, `User`, `Role`, `IBookRepository`, `IUserRepository`, `IRefreshTokenRepository`                                 | Nothing                           |
| **Infrastructure**  | `src/infrastructure/` | Prisma client + Prisma repositories, in-memory repositories, `BcryptPasswordHasher`, `JwtTokenService`                  | Domain + application ports        |

`src/middleware/` holds the cross-cutting Express middleware: `logger`, `errorHandler`, **`authenticate`** and **`authorize`**.

**How a request flows (Session 7):**

```
Request → helmet → logger → express.json (10 KB max) → rate limit
        → authenticate (JWT → req.user) → authorize("ADMIN") → BookController (Zod)
        → BookService → IBookRepository → PrismaBookRepository → PostgreSQL
Any error → errorHandler → { "error": { "message": ... } }
```

**Dependency Inversion, again:** `AuthService` doesn't import bcrypt or jsonwebtoken. It depends on two interfaces (ports) defined in the application layer:

```ts
export class AuthService implements IAuthService {
  constructor(
    private readonly users: IUserRepository,
    private readonly refreshTokens: IRefreshTokenRepository,
    private readonly hasher: IPasswordHasher,   // implemented by BcryptPasswordHasher
    private readonly tokens: ITokenService,     // implemented by JwtTokenService
  ) {}
}
```

**Composition root (`src/container.ts`):** the only place that creates the real classes:

```ts
const authService = new AuthService(
  new PrismaUserRepository(prisma),
  new PrismaRefreshTokenRepository(prisma),
  new BcryptPasswordHasher(env.BCRYPT_SALT_ROUNDS),
  tokenService,
);
```

The tests (`tests/helpers.ts`) wire the same app with `InMemoryUserRepository` and `InMemoryRefreshTokenRepository`, so `npm test` needs no PostgreSQL.

### Files

```
book-quiz-prisma/
├── prisma/
│   ├── schema.prisma          # Book, User, RefreshToken, enum Role
│   ├── migrations/            # 1) init (books)  2) add_auth (users, refresh_tokens, Role)
│   └── seed.ts                # 2 sample books + the first ADMIN
├── prisma.config.ts           # Prisma CLI settings: schema, migrations, seed, DATABASE_URL
├── src/
│   ├── domain/                # book.ts, user.ts, *.repository.ts (interfaces)
│   ├── application/           # book.service.ts, auth.service.ts, auth.ports.ts
│   ├── infrastructure/        # prisma.ts, prisma-*.repository.ts, in-memory-*, bcrypt-password-hasher.ts, jwt-token.service.ts
│   ├── presentation/          # book.*, auth.controller.ts, auth.routes.ts, auth.schema.ts, require-json.ts
│   ├── middleware/            # logger.ts, errorHandler.ts, authenticate.ts, authorize.ts
│   ├── types/express.d.ts     # adds req.user to Express' Request type
│   ├── config/env.ts          # validates PORT, DATABASE_URL, JWT_ACCESS_SECRET… at startup
│   ├── errors/HttpError.ts    # an error with an HTTP status
│   ├── container.ts           # wires repositories → services → controllers
│   ├── app.ts                 # createApp(deps): security middleware + routes
│   └── server.ts              # starts the server; closes the DB on Ctrl+C
├── tests/                     # npm test (helpers.ts, api, book.service, auth, rbac)
├── docs/session-7/            # Arabic explanation, one file per idea
├── postman_collection.json
└── .env.example               # template for .env (no secrets)
```

---

## 3. Database (Prisma)

```prisma
enum Role { USER  ADMIN }

model User {
  id            String   @id @default(uuid())
  email         String   @unique
  name          String
  passwordHash  String   @map("password_hash")      // bcrypt hash, never the password
  role          Role     @default(USER)
  createdAt     DateTime @default(now()) @map("created_at")
  updatedAt     DateTime @updatedAt      @map("updated_at")
  refreshTokens RefreshToken[]
  @@map("users")
}

model RefreshToken {
  id        String    @id @default(uuid())
  tokenHash String    @unique @map("token_hash")    // SHA-256 of the token, never the token
  userId    String    @map("user_id")
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  expiresAt DateTime  @map("expires_at")
  revokedAt DateTime? @map("revoked_at")            // null = active session
  createdAt DateTime  @default(now()) @map("created_at")
  @@index([userId])
  @@map("refresh_tokens")
}
```

The `Book` model and the `books` table are unchanged from Session 6. The second migration, `20261130120000_add_auth`, only **adds** tables, so existing books are kept.

---

## 4. API

### Authentication (`/api/auth`)

| Method | URL                  | Body                         | Success                       | Errors        |
| ------ | -------------------- | ---------------------------- | ----------------------------- | ------------- |
| POST   | `/api/auth/register` | `name`, `email`, `password`  | 201 + `{ id, email, name, role }` | 400, 409, 429 |
| POST   | `/api/auth/login`    | `email`, `password`          | 200 + user + tokens           | 400, 401, 429 |
| POST   | `/api/auth/refresh`  | `refreshToken`               | 200 + **new** tokens          | 400, 401      |
| POST   | `/api/auth/logout`   | `refreshToken`               | 204 (always)                  | 400           |
| GET    | `/api/auth/me`       | – (Bearer token)             | 200 + current user            | 401           |

Login response:

```json
{
  "user": { "id": "…", "email": "reader@library.test", "name": "Reader", "role": "USER" },
  "tokenType": "Bearer",
  "accessToken": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9…",
  "expiresIn": 900,
  "refreshToken": "q3v1Yk…"
}
```

Send the access token on every protected request: `Authorization: Bearer <accessToken>`.

**Rules:**
- Passwords: 8–72 bytes, at least one letter and one number. Emails are trimmed and lowercased.
- Registration **never** accepts `role`: everybody starts as `USER` (sending `role` → 400). The first ADMIN comes from `npm run db:seed`.
- Wrong password and unknown email give the **same** 401 message and take about the same time.
- Access token: JWT (HS256), **15 minutes**. Refresh token: random, **7 days**, stored only as a SHA-256 hash.
- Refresh **rotates** the refresh token (each one works once). Reusing an old one revokes **all** of the user's sessions.
- Logout revokes one session (one device). The access token stays valid until it expires (max 15 min).

### Books (`/api/books`): same contract as Session 6, now protected

| Method | URL              | Body                                                                          | Who          | Success        | Errors             |
| ------ | ---------------- | ----------------------------------------------------------------------------- | ------------ | -------------- | ------------------ |
| GET    | `/api/books`     | –                                                                             | USER, ADMIN  | 200 + list     | 401                |
| GET    | `/api/books/:id` | –                                                                             | USER, ADMIN  | 200 + book     | 401, 404           |
| POST   | `/api/books`     | `title`, `author`, `genre` (required), `available` (optional, default `true`) | **ADMIN**    | 201 + new book | 400, 401, 403      |
| PATCH  | `/api/books/:id` | any of the 4 fields, at least one                                             | **ADMIN**    | 200 + book     | 400, 401, 403, 404 |
| DELETE | `/api/books/:id` | –                                                                             | **ADMIN**    | 204            | 401, 403, 404      |

The request bodies, validation, response shape (`id, title, author, genre, available`) and error format are exactly as in Session 6.

**Errors** always look like `{ "error": { "message": "..." } }`:

| Status    | When                                                                                    |
| --------- | --------------------------------------------------------------------------------------- |
| 400       | Invalid data, broken JSON, body not JSON, empty PATCH, unknown field (e.g. `role`)       |
| **401**   | No token, or the token is invalid/expired/forged; wrong login; bad refresh token        |
| **403**   | Logged in, but the role isn't allowed (USER trying to write books)                      |
| 404       | Book or route not found                                                                 |
| 409       | Email already registered                                                                |
| 413 / 415 | Body too large (> 10 KB) / unsupported encoding                                         |
| **429**   | Too many requests or failed login attempts                                              |
| 503       | PostgreSQL unreachable                                                                  |
| 500       | Unexpected bug (details are logged, not sent)                                           |

### Security measures

| Threat (OWASP)                     | Protection                                                                                     |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| Stolen database                    | bcrypt (cost 12, salted) for passwords; SHA-256 for refresh tokens                              |
| Broken access control              | `authenticate` on the whole `/api/books` router + `authorize("ADMIN")` on writes               |
| Privilege escalation at register   | `.strict()` Zod schema: `role` is rejected                                                     |
| Forged / tampered / unsigned JWT   | signature + `exp` + `iss` + `aud` + `type` checked, algorithm pinned to HS256, role validated  |
| Brute force                        | 20 failed login/register attempts per IP per 15 min; 300 API requests per IP per 15 min        |
| User enumeration                   | same 401 message and similar timing for unknown email / wrong password                         |
| Stolen refresh token               | rotation + reuse detection (revokes all sessions); atomic rotation against races               |
| Missing security headers           | Helmet (`nosniff`, CSP, HSTS, frame protection…); `X-Powered-By` removed                       |
| Large payloads                     | JSON body limit 10 KB → 413                                                                    |
| Weak/leaked secret                 | server refuses to start if `JWT_ACCESS_SECRET` < 32 chars; `.env` is git-ignored               |
| SQL injection                      | Prisma always uses parameterized queries                                                       |
| Passwords in logs                  | the logger prints only method + URL, never bodies                                              |

---

## 5. Tests and results

**`npm test`** (no database, no `.env`): **53 tests** using the in-memory repositories.

| File | Tests | What |
| --- | --- | --- |
| `tests/book.service.test.ts` | 6 | `BookService` unit tests (Session 6) |
| `tests/api.test.ts` | 2 | Book CRUD + validation through HTTP, now as ADMIN (Session 6 contract) |
| `tests/auth.test.ts` | 32 | register, hashing, login, JWT checks (expired, forged, `alg: none`, wrong issuer…), refresh rotation, reuse detection, concurrent refresh, logout, Helmet, 413, rate limit |
| `tests/rbac.test.ts` | 13 | anonymous → 401, USER → read OK / write 403, ADMIN → full access, tampered role → 401 |

**Postman** (`postman_collection.json`): 46 requests, 79 checks, in 4 folders: auth setup → Session 6 book CRUD as ADMIN (the original 14 requests) → USER vs ADMIN → refresh & logout.

| Check                                                                                       | Result |
| ------------------------------------------------------------------------------------------- | ------ |
| `npm test`: 53/53, also with PostgreSQL stopped and no `.env`                               | ✅     |
| `npm run typecheck` and `npm run build` + `npm start`                                       | ✅     |
| Postman with Newman against PostgreSQL, **run twice in a row**: 46 requests, 79/79 checks   | ✅     |
| `users` table: `password_hash` starts with `$2b$12$`; `refresh_tokens.token_hash` is 64 hex chars | ✅     |
| Persistence: book created as ADMIN → server restarted → still there (same token still valid) | ✅     |
| Wrong password vs unknown email: both 401 in ~0.28 s                                        | ✅     |
| Server log contains no passwords                                                            | ✅     |
| `JWT_ACCESS_SECRET` missing or short → the server refuses to start                          | ✅     |
| Seed run twice → still 2 books and 1 ADMIN                                                  | ✅     |
| Mutation check: removing `authorize("ADMIN")` or `authenticate` makes the tests fail        | ✅     |
| Each layer's imports point only inward                                                      | ✅     |
| `npm audit`: 0 vulnerabilities                                                              | ✅     |

---

## 6. AI usage and verification

Built with **Claude (Anthropic)** as a coding assistant, then run and tested on PostgreSQL 16. Full details in Arabic: [`docs/session-7/11-ai-usage-and-verification.md`](docs/session-7/11-ai-usage-and-verification.md).

### Session 6

| Part         | What AI did                                                                                             | How it was verified                                                 |
| ------------ | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Prisma       | Schema, config, migration, seed, shared client                                                          | Table checked with `psql` (`\d books`); seed run twice              |
| Architecture | Domain / Application / Infrastructure / Presentation, repositories, service, controller, `container.ts` | Imports of each layer checked; `npm test` passes without a database |
| CRUD         | 5 repository methods with Prisma                                                                        | Postman 15/15, `psql` checks, restart test                          |
| Contract     | `select` on the 5 fields; P2025 → 404                                                                   | Response keys compared; missing ids → 404                           |

### Session 7

| Part | What AI did | How it was verified |
| --- | --- | --- |
| Session 6 review | Re-ran every Session 6 requirement on a fresh database | Found and fixed 4 problems (below) |
| Data model | `User`, `RefreshToken`, `enum Role`, migration `add_auth` | `prisma validate`; `\d users`, `\dT Role` in `psql`; Prisma queries run against it |
| Passwords | `BcryptPasswordHasher`, dummy hash for equal timing | Hash format and salt tests; timing measured on the live server |
| Tokens | `JwtTokenService`, refresh rotation + reuse detection, logout | 32 auth tests incl. forged/expired/unsigned tokens and concurrent refresh |
| RBAC | `authenticate` + `authorize` middleware, roles on book routes | 13 RBAC tests; Postman USER vs ADMIN folder |
| Hardening | Helmet, rate limits, 10 KB body limit, secret validation | Header and 429/413 tests; server started with a short secret |

**Problems found by review and testing, then fixed:**

- **Session 6:** `npm install` failed on a fresh clone: `postinstall` runs `prisma generate`, and `prisma.config.ts` used `env("DATABASE_URL")`, which throws before `.env` exists. It now reads `process.env.DATABASE_URL`.
- **Session 6:** `.env.example` contained a real-looking database password. Replaced with `YOUR_PASSWORD`. If that password is used anywhere, change it.
- **Session 6:** the README had the command `npx prisma genetate` (typo). Fixed.
- **Session 6:** `npm audit` reported 3 high vulnerabilities (Prisma CLI → `effect`). Fixed with an `overrides` entry pinning `effect@3.22.1`.
- **Session 7:** a mutation test showed that re-allowing `alg: none` did **not** make the tests fail: `jsonwebtoken` itself already refuses unsigned tokens when a secret is set. Pinning `algorithms: ["HS256"]` is kept as a second layer; the docs say so honestly.

**Note:** the environment where the AI worked couldn't download Prisma's schema-engine, which `prisma migrate dev` needs. Both migration files were written in Prisma's exact format, applied with `psql`, and checked against the schema; everything else (generate, validate, queries, seed) ran normally. When you run `npx prisma migrate dev` (step 3), it should apply them and report the database is in sync. If it suggests a new migration instead, accepting it is safe.
