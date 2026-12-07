# 02 — Data Flow

> **Status:** Active (Health Check, Core JWT Authentication & Full Job Applications CRUD Implemented)

---

## 1. End-to-End Request & Data Lifecycle

```mermaid
sequenceDiagram
    participant Client
    participant ValidationPipe
    participant AuthController
    participant AuthService
    participant PrismaService
    participant PostgreSQL

    Client->>ValidationPipe: POST /api/auth/register { fullName, email, password }
    ValidationPipe->>AuthController: Validated & transformed RegisterDto
    AuthController->>AuthService: register(dto)
    AuthService->>PrismaService: user.findUnique({ email: normalized })
    PrismaService->>PostgreSQL: SELECT id FROM users WHERE email = $1
    PostgreSQL-->>AuthService: null (not found)
    AuthService->>AuthService: bcrypt.hash(password, 12)
    AuthService->>PrismaService: user.create({ email, fullName, passwordHash })
    PrismaService->>PostgreSQL: INSERT INTO users (...) RETURNING id, email, fullName, createdAt
    PostgreSQL-->>AuthService: SafeUserProfile (no passwordHash)
    AuthService->>AuthService: jwtService.signAsync({ sub: user.id, email })
    AuthService-->>Client: HTTP 201 { user, accessToken }
```

---

## 2. Core Data Flows

### 2.1 Health Check (`GET /health`)
- **Entry Point:** `HealthController.check()` (excluded from `/api` global prefix).
- **Processing:** `HealthService.check()` executes `SELECT 1` through `PrismaService`.
- **Output:** HTTP `200` `{ "status": "ok", "database": "up" }`.
- **Error Path:** Any DB error is caught and sanitized into HTTP `503` `{ "status": "error", "database": "down" }`.

### 2.2 User Registration (`POST /api/auth/register`)
- **Entry Point:** `AuthController.register(@Body() dto: RegisterDto)`.
- **Input Validation (`ValidationPipe` + `RegisterDto`):**
  - Rejects unexpected fields (`forbidNonWhitelisted: true`).
  - Trims `fullName` (required, 1–100 chars) and `email` (valid email, <=254 chars).
  - Enforces `password` length >= 8 chars and <= 72 UTF-8 bytes (bcrypt input limit).
- **Processing (`AuthService.register`):**
  1. Normalizes email via `trim().toLowerCase()`.
  2. Checks for duplicate email (`409 Conflict` if already registered).
  3. Hashes password with `bcryptjs` (`12` salt rounds).
  4. Persists `User` via `PrismaService` using explicit `select` excluding `passwordHash`.
  5. Signs JWT access token `{ sub: user.id, email: user.email }` using validated `JWT_SECRET` and `JWT_EXPIRES_IN`.
- **Output:** HTTP `201 Created` `{ user: { id, email, fullName, createdAt }, accessToken }`.
- **Error Handling Path:**
  - Invalid/extra fields -> HTTP `400 Bad Request`.
  - Duplicate email (pre-check or Prisma `P2002`) -> HTTP `409 Conflict` (`"Email is already registered"`).
  - Unexpected DB error -> HTTP `500 Internal Server Error` (`"Unable to complete registration"`, zero sensitive details leaked).

### 2.3 User Login (`POST /api/auth/login`)
- **Entry Point:** `AuthController.login(@Body() dto: LoginDto)`.
- **Input Validation (`ValidationPipe` + `LoginDto`):**
  - Rejects unexpected fields (`forbidNonWhitelisted: true`).
  - Trims `email` (valid email, <=254 chars) and requires non-empty `password` (<=72 UTF-8 bytes).
- **Processing (`AuthService.login`):**
  1. Normalizes email via `trim().toLowerCase()`.
  2. Looks up user by normalized email via `PrismaService` (selecting `passwordHash` internally for verification only).
  3. If user is not found, throws `401 Unauthorized` (`"Invalid email or password"`).
  4. Compares submitted password with stored `passwordHash` using `bcryptjs.compare()`.
  5. If password does not match, throws the exact same `401 Unauthorized` (`"Invalid email or password"`) to prevent account enumeration.
  6. Signs JWT access token `{ sub: user.id, email: user.email }` using the validated JWT configuration.
- **Output:** HTTP `200 OK` `{ user: { id, email, fullName, createdAt }, accessToken }` (never includes `passwordHash` or submitted password).
- **Error Handling Path:**
  - Invalid/extra fields -> HTTP `400 Bad Request`.
  - Missing user or wrong password -> uniform HTTP `401 Unauthorized` (`"Invalid email or password"`).
  - Unexpected DB error -> HTTP `500 Internal Server Error` (`"Unable to complete login"`, zero sensitive details leaked).

### 2.4 Protected Current-User Profile (`GET /api/auth/me`)
- **Entry Point:** `AuthController.me(@CurrentUser() user)` protected by `@UseGuards(JwtAuthGuard)`.
- **Authentication (`JwtAuthGuard`):**
  1. Extracts JWT from `Authorization: Bearer <token>`.
  2. Verifies signature and expiration via `JwtService.verifyAsync()` using the validated `JWT_SECRET` (rejects unsigned, tampered, expired, or wrong-secret tokens).
  3. Validates that `payload.sub` is a valid UUID and attaches `request.user = { userId: payload.sub }`.
  4. Never trusts client-supplied user IDs in query params, body, or custom headers.
- **Processing (`AuthService.getCurrentUser`):**
  1. Queries PostgreSQL via `PrismaService` using `where: { id: userId }` and explicit `select: { id, email, fullName, createdAt }` (never selects `passwordHash`).
  2. If the user no longer exists, throws `401 Unauthorized`.
- **Output:** HTTP `200 OK` `{ "user": { "id", "email", "fullName", "createdAt" } }`.
- **Error Handling Path:**
  - Missing/malformed header, invalid/expired/wrong-signature token, invalid `sub`, or deleted user -> uniform HTTP `401 Unauthorized` (`"Unauthorized"`).
  - Unexpected DB error -> HTTP `500 Internal Server Error` (`"Unable to retrieve user profile"`, zero sensitive details leaked).

### 2.5 Create Job Application (`POST /api/applications`)
- **Entry Point:** `ApplicationsController.create(@CurrentUser() user, @Body() dto: CreateApplicationDto)` protected by `@UseGuards(JwtAuthGuard)`.
- **Input Validation (`ValidationPipe` + `CreateApplicationDto`):**
  - Validates required `companyName` & `jobTitle` (trimmed, non-empty, <=150 chars), optional `location`, `workMode` (`WorkMode`), HTTP/HTTPS `jobUrl`, `salaryRange`, `status` (`ApplicationStatus`), ISO 8601 `appliedDate`, and `notes`.
  - Rejects unexpected properties including client-supplied `userId`, `id`, `createdAt`, `updatedAt` (`HTTP 400`).
- **Processing (`ApplicationsService.create`):**
  1. Assigns `userId` strictly from verified JWT identity (`@CurrentUser().userId`).
  2. Converts optional `appliedDate` ISO string to a JavaScript `Date`.
  3. Omits undefined optional fields (allowing Prisma's `@default(SAVED)` for omitted `status`).
  4. Inserts the record into PostgreSQL via `PrismaService.jobApplication.create`.
- **Output:** HTTP `201 Created` `{ "application": { ... } }`.
- **Error Handling Path:** Unauthenticated -> `401`; invalid/extra fields -> `400`; unexpected DB error -> sanitized `500`.

### 2.6 List Job Applications (`GET /api/applications`)
- **Entry Point:** `ApplicationsController.findAll(@CurrentUser() user)` protected by `@UseGuards(JwtAuthGuard)`.
- **Processing (`ApplicationsService.findAll`):**
  - Queries `PrismaService.jobApplication.findMany({ where: { userId }, orderBy: { createdAt: 'desc' } })`, returning only applications owned by the authenticated user (uses `job_applications_userId_createdAt_idx`).
- **Output:** HTTP `200 OK` `{ "applications": [ ... ] }` (empty array if none exist).
- **Error Handling Path:** Unauthenticated -> `401`; unexpected DB error -> sanitized `500`.

### 2.7 Get, Update & Delete Job Application by ID (`GET` / `PATCH` / `DELETE /api/applications/:id`)
- **Entry Points:** `ApplicationsController.findOne`, `update`, and `remove`, protected by `@UseGuards(JwtAuthGuard)`, with `:id` validated by `ParseUUIDPipe` and `userId` sourced exclusively from `@CurrentUser()`.
- **Get One (`GET /api/applications/:id`):**
  - `findFirst({ where: { id, userId } })` -> `200 OK` `{ "application": { ... } }`, or `404 Not Found` (`"Application not found"`) if nonexistent or owned by another user.
- **Update (`PATCH /api/applications/:id`):**
  - Validates body via `UpdateApplicationDto` (rejects empty `{}` and unknown/system fields with `400`).
  - Verifies ownership via `findFirst({ where: { id, userId }, select: { id: true } })` (`404` if missing/unowned), converts optional `appliedDate` to `Date`, updates only supplied validated fields -> `200 OK` `{ "application": { ... } }`.
- **Delete (`DELETE /api/applications/:id`):**
  - Atomic ownership-scoped `deleteMany({ where: { id, userId } })`: if `count === 0` throws `404 Not Found` (`"Application not found"`); otherwise returns `200 OK` `{ "deleted": true, "id": "..." }`.
- **Error Handling Path:** Unauthenticated -> `401`; invalid UUID or invalid PATCH body -> `400`; nonexistent or other-user record -> uniform `404`; unexpected DB error -> sanitized `500`.

---

## 3. State Management & Synchronization

*To be documented once frontend authentication state and application tracking flows are implemented.*
