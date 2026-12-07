# 03 — Modules & Component Internals

> **Status:** Active (Core Infrastructure & Health Module Implemented)

---

## 1. Module Map

| Module Name | Path | Responsibility | Key Dependencies | Status |
| :--- | :--- | :--- | :--- | :--- |
| `PrismaModule` | `apps/api/src/prisma/` | Global NestJS module managing PostgreSQL lifecycle (`$connect` / `$disconnect`) via `PrismaService`. | `@prisma/client`, `@nestjs/common` | Implemented |
| `HealthModule` | `apps/api/src/modules/health/` | Exposes `GET /health` to verify API liveness and PostgreSQL connectivity safely. | `PrismaService`, `@nestjs/common` | Implemented |
| `AuthModule` | `apps/api/src/modules/auth/` | Handles user registration (`POST /api/auth/register`), login (`POST /api/auth/login`), JWT guard (`JwtAuthGuard`), `@CurrentUser()`, and protected profile (`GET /api/auth/me`). Exports `JwtAuthGuard` and `JwtModule` for downstream modules. | `PrismaModule`, `@nestjs/jwt`, `bcryptjs`, `class-validator`, `auth.config.ts` | Implemented |
| `ApplicationsModule` | `apps/api/src/modules/applications/` | Manages full user-scoped Job Application CRUD (`POST`, `GET`, `GET/:id`, `PATCH/:id`, `DELETE/:id`) protected by `JwtAuthGuard` and `ParseUUIDPipe`. | `PrismaModule`, `AuthModule`, `class-validator`, `class-transformer` | Implemented |

---

## 2. Module Specifications

### 2.1 `PrismaModule`
- **Location**: `apps/api/src/prisma/prisma.module.ts`, `apps/api/src/prisma/prisma.service.ts`
- **Purpose**: Provides a single shared `PrismaService` instance across the NestJS application for PostgreSQL queries.
- **Internal Working**:
  - `PrismaService` extends `PrismaClient` and implements NestJS `OnModuleInit` (`await this.$connect()`) and `OnModuleDestroy` (`await this.$disconnect()`).
  - Decorated with `@Global()` in `PrismaModule` so feature modules can inject `PrismaService` without re-importing `PrismaModule`.
- **Dependencies**: `@prisma/client`, `@nestjs/common`.

### 2.2 `HealthModule`
- **Location**:
  - `apps/api/src/modules/health/health.module.ts`
  - `apps/api/src/modules/health/health.controller.ts`
  - `apps/api/src/modules/health/health.service.ts`
- **Purpose**: Provides a lightweight health check endpoint (`GET /health`) for local development, monitoring, and deployment readiness checks.
- **Internal Working**:
  1. `main.ts` sets the global API prefix to `api` while excluding `health` (`app.setGlobalPrefix('api', { exclude: ['health'] })`), so the endpoint is served directly at `GET /health`.
  2. `HealthController.check()` delegates to `HealthService.check()`.
  3. `HealthService.check()` runs `await this.prisma.$queryRaw\`SELECT 1\`` using the injected `PrismaService`.
  4. On success, returns `{ "status": "ok", "database": "up" }` with HTTP `200`.
  5. On failure, catches the error without exposing raw error messages, stack traces, or credentials, and throws `ServiceUnavailableException({ status: 'error', database: 'down' })` (HTTP `503`).
- **Public Interface**:
  - `GET /health` -> `200 OK` (`{ "status": "ok", "database": "up" }`) or `503 Service Unavailable` (`{ "status": "error", "database": "down" }`).
- **Dependencies**: `PrismaService`, `@nestjs/common`.
- **Edge Cases & Failure Modes**: Any PostgreSQL connectivity, authentication, or query error is caught and sanitized into a uniform HTTP `503` payload.

### 2.3 `AuthModule` (Implemented)
- **Location**:
  - `apps/api/src/modules/auth/auth.module.ts`
  - `apps/api/src/modules/auth/auth.controller.ts`
  - `apps/api/src/modules/auth/auth.service.ts`
  - `apps/api/src/modules/auth/dto/register.dto.ts`
  - `apps/api/src/modules/auth/dto/login.dto.ts`
  - `apps/api/src/modules/auth/guards/jwt-auth.guard.ts`
  - `apps/api/src/common/decorators/current-user.decorator.ts`
  - `apps/api/src/config/auth.config.ts`
- **Purpose**: Registers and authenticates users securely with `bcryptjs`, issues and verifies JWT access tokens, protects routes via `JwtAuthGuard`, and resolves the authenticated user via `@CurrentUser()`.
- **Internal Working**:
  1. `JwtModule.registerAsync()` invokes `getAuthConfig()` at app startup (after `loadApiEnv()`), failing fast if `JWT_SECRET` is missing, placeholder, or weak (<32 bytes).
  2. `RegisterDto` and `LoginDto` validate incoming payloads (sharing `@MaxUtf8Bytes(72)` for bcrypt's 72-byte UTF-8 limit).
  3. `AuthService.register()` normalizes email, checks duplicates, hashes password with `bcryptjs` (12 salt rounds), inserts the user via `PrismaService` with explicit safe `select`, and returns `{ user, accessToken }`.
  4. `AuthService.login()` normalizes email, fetches `passwordHash` internally, verifies password with `bcryptjs.compare()`, rejects nonexistent users and wrong passwords with the same generic `401 Unauthorized` message, and returns `{ user, accessToken }` without `passwordHash`.
  5. `JwtAuthGuard` extracts `Authorization: Bearer <token>`, verifies signature/expiration with `JwtService.verifyAsync()`, checks UUID format on `payload.sub`, and attaches `request.user = { userId }`.
  6. `AuthService.getCurrentUser(userId)` fetches only `{ id, email, fullName, createdAt }` from PostgreSQL and returns `{ user }` (or `401` if user no longer exists).
- **Public Interface**:
  - `POST /api/auth/register` -> `201 Created` (`{ user, accessToken }`).
  - `POST /api/auth/login` -> `200 OK` (`{ user, accessToken }`).
  - `GET /api/auth/me` (protected by `JwtAuthGuard`) -> `200 OK` (`{ user }`).
- **Exports**: Exports `JwtAuthGuard` and `JwtModule` so future feature modules can protect their routes.
- **Edge Cases & Failure Modes**:
  - Duplicate email (pre-check or Prisma `P2002`) -> `409 Conflict`.
  - Nonexistent email or wrong password -> uniform `401 Unauthorized` (`"Invalid email or password"`).
  - Missing/malformed `Authorization` header, invalid/unsigned/expired/wrong-secret JWT, invalid `sub`, or deleted user -> uniform `401 Unauthorized` (`"Unauthorized"`).
  - Invalid payload / >72 UTF-8 byte password / unexpected fields -> `400 Bad Request`.
  - Unexpected DB errors -> sanitized `500 Internal Server Error` with zero credential leakage.

### 2.4 `ApplicationsModule` (Implemented)
- **Location**:
  - `apps/api/src/modules/applications/applications.module.ts`
  - `apps/api/src/modules/applications/applications.controller.ts`
  - `apps/api/src/modules/applications/applications.service.ts`
  - `apps/api/src/modules/applications/dto/create-application.dto.ts`
  - `apps/api/src/modules/applications/dto/update-application.dto.ts`
- **Purpose**: Provides full user-scoped job application CRUD endpoints protected by `JwtAuthGuard`.
- **Internal Working**:
  1. `ApplicationsController` applies `@UseGuards(JwtAuthGuard)` at the controller level, validates `:id` parameters with `ParseUUIDPipe`, and reads `userId` strictly from `@CurrentUser()`.
  2. `ApplicationsService.create(userId, dto)` maps validated `CreateApplicationDto` fields, converts optional `appliedDate` ISO string to `Date`, omits undefined optional fields so Prisma defaults (`status: SAVED`) apply, and persists via `PrismaService`.
  3. `ApplicationsService.findAll(userId)` queries `where: { userId }` sorted by `createdAt: 'desc'`.
  4. `ApplicationsService.findOne(userId, id)` queries `findFirst({ where: { id, userId } })` and throws `404 Not Found` (`"Application not found"`) if missing or unowned.
  5. `ApplicationsService.update(userId, id, dto)` verifies ownership with `findFirst({ where: { id, userId } })`, converts optional `appliedDate` to `Date`, and updates only supplied validated fields (never `id`, `userId`, `createdAt`, `updatedAt`).
  6. `ApplicationsService.remove(userId, id)` executes atomic `deleteMany({ where: { id, userId } })`, throwing `404` when `count === 0` or returning `{ deleted: true, id }`.
- **Public Interface**:
  - `POST /api/applications` (protected) -> `201 Created` (`{ application }`).
  - `GET /api/applications` (protected) -> `200 OK` (`{ applications }`).
  - `GET /api/applications/:id` (protected) -> `200 OK` (`{ application }`) or `404`.
  - `PATCH /api/applications/:id` (protected) -> `200 OK` (`{ application }`) or `404`.
  - `DELETE /api/applications/:id` (protected) -> `200 OK` (`{ deleted: true, id }`) or `404`.
- **Edge Cases & Failure Modes**:
  - Missing/invalid JWT -> `401 Unauthorized`.
  - Invalid UUID `:id`, empty `{}` PATCH, invalid fields, or client-supplied `userId`/system fields -> `400 Bad Request`.
  - Nonexistent or another user's application -> uniform `404 Not Found` (`"Application not found"`).
  - Unexpected DB errors -> sanitized `500 Internal Server Error`.
