# Job Application Tracker Portal

A full-stack web application that helps job seekers organize, track, and manage their job applications from initial bookmark through final offer acceptance. Built as a TypeScript monorepo with a Next.js frontend, a NestJS REST API, and a PostgreSQL database managed with Prisma ORM.

---

## Overview

Managing dozens of job applications across spreadsheets and emails makes it easy to lose track of application stages, links, salary expectations, and interview notes. Job Application Tracker Portal provides a focused, secure workspace where each user maintains a private, structured pipeline of every role they apply to.

### Key Capabilities

- **Account Authentication:** Secure user registration, login, session persistence, and logout using bcrypt password hashing and HttpOnly session cookies.
- **Job Application Pipeline:** Create, view, update, and delete job applications with company name, role title, location, work mode, job posting URL, salary range, applied date, status stage, and personal notes.
- **Canonical Application Stages:** Tracks every role across 10 clearly defined stages: `SAVED`, `APPLIED`, `OA`, `SCREEN`, `TECH`, `HM`, `OFFER`, `REJECT`, `WITHDRAWN`, and `ACCEPTED`.
- **Per-User Data Isolation:** Every database query is strictly scoped to the authenticated user. Users can never read, modify, or delete another user's records.
- **Responsive Interface:** Clean desktop table and mobile card layouts built with Tailwind CSS, complete with loading states, inline validation, empty states, and permanent-delete confirmation dialogs.

---

## System Architecture

```text
Browser (Next.js UI on :3000)
   |
   | Same-origin requests with HttpOnly session cookie
   v
Next.js Route Handlers (apps/web/src/app/api/*)
   |  - Strips accessToken from auth responses and stores JWT in HttpOnly cookie
   |  - Enforces same-origin CSRF checks on state-changing requests
   |  - Attaches Authorization: Bearer <token> server-side
   v
NestJS REST API (apps/api on :4000)
   |  - Global ValidationPipe (whitelist + forbidNonWhitelisted + transform)
   |  - JwtAuthGuard + @CurrentUser() identity extraction
   |  - User-scoped Prisma queries
   v
PostgreSQL 17 Database (job_tracker_db via Prisma ORM)
```

---

## Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| Frontend | Next.js 15 (App Router), React 19, TypeScript | UI screens, client routing, and server-side API proxy Route Handlers |
| Styling | Tailwind CSS 3 | Responsive utility-first styling |
| Backend | NestJS 10, TypeScript | Modular REST API, DTO validation, and JWT authentication |
| Database & ORM | PostgreSQL 17, Prisma 6 | Relational storage, schema migrations, and type-safe queries |
| Security | bcryptjs, @nestjs/jwt, HttpOnly Cookies | Password hashing (12 rounds), JWT signing, and XSS/CSRF protection |
| Testing | Node.js built-in test runner (`node:test`) | Automated unit, HTTP, validation, and security tests (82 tests total) |
| Workspace Tooling | npm Workspaces | Unified dependency management across `apps/web` and `apps/api` |

---

## Project Structure

```text
Job Application Tracker Portal/
├── apps/
│   ├── web/                           # Next.js 15 frontend + Route Handler proxy
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── api/               # Server-side Route Handlers (auth & applications proxy)
│   │   │   │   ├── applications/      # /applications/new, /applications/[id], /applications/[id]/edit
│   │   │   │   ├── dashboard/         # /dashboard
│   │   │   │   ├── login/             # /login
│   │   │   │   └── register/          # /register
│   │   │   ├── components/            # Navbar, ProtectedRoute, StatusBadge, ApplicationForm, ConfirmDeleteModal
│   │   │   ├── hooks/                 # AuthProvider and useAuth()
│   │   │   ├── lib/                   # API client, server proxy, form validators, status labels
│   │   │   └── types/                 # Shared frontend TypeScript interfaces and enums
│   │   ├── test/                      # 28 frontend automated tests
│   │   └── .env.example               # Server-only API_URL and APP_ORIGIN template
│   │
│   └── api/                           # NestJS 10 backend + Prisma ORM
│       ├── prisma/
│       │   ├── schema.prisma          # User and JobApplication models and enums
│       │   └── migrations/            # Versioned PostgreSQL migrations
│       ├── src/
│       │   ├── common/decorators/     # @CurrentUser() decorator
│       │   ├── config/                # CWD-independent env loader and strict JWT_SECRET validator
│       │   ├── modules/
│       │   │   ├── auth/              # Register, Login, Me, JwtAuthGuard, DTOs
│       │   │   ├── applications/      # User-scoped CRUD endpoints and DTOs
│       │   │   └── health/            # GET /health database liveness check
│       │   └── prisma/                # Global PrismaModule and PrismaService
│       ├── test/                      # 54 backend automated tests
│       └── .env.example               # Backend environment variable template
│
├── Images/                            # Project screenshots linked in this README
├── technical-docs/                    # Architecture, data flow, modules, schema, validation, execution log
├── .editorconfig
├── .env.example
├── .gitignore
├── package.json
└── README.md
```

---

## Security Highlights

- **No Browser Token Storage:** JWT access tokens are never stored in `localStorage` or `sessionStorage` and are never returned to browser JavaScript. Next.js Route Handlers store the token in an `HttpOnly`, `SameSite=Lax`, `Path=/` cookie (`Secure` in production).
- **CSRF Protection:** State-changing proxy requests (`POST`, `PATCH`, `DELETE`) verify `Sec-Fetch-Site` and `Origin`/`Referer` against a server-side trusted `APP_ORIGIN`, failing closed when origin headers are missing, malformed, or cross-origin.
- **Password Protection:** Passwords are hashed using `bcryptjs` with 12 salt rounds, validated against bcrypt's 72-byte UTF-8 input limit, and never returned in any API response.
- **Strict Configuration Validation:** The backend fails fast on startup if `JWT_SECRET` is missing, weak (under 32 bytes or low character diversity), or left as a placeholder value.
- **Strict Ownership Enforcement:** All application queries use the verified JWT `sub` UUID. Accessing or modifying another user's application returns the same generic `404 Not Found` response as a nonexistent ID.
- **Sanitized Error Responses:** Unexpected database or upstream 5xx errors return generic messages and never expose connection strings, stack traces, or credentials.

---

## API Reference

### Health

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| GET | `/health` | Public | Verifies API liveness and PostgreSQL connectivity |

### Authentication

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| POST | `/api/auth/register` | Public | Registers a new user and issues a session |
| POST | `/api/auth/login` | Public | Authenticates an existing user and issues a session |
| GET | `/api/auth/me` | Protected | Returns the authenticated user's safe profile |
| POST | `/api/auth/logout` | Next.js Proxy | Clears the HttpOnly session cookie |

### Job Applications

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| POST | `/api/applications` | Protected | Creates a new job application for the logged-in user |
| GET | `/api/applications` | Protected | Lists the logged-in user's applications (newest first) |
| GET | `/api/applications/:id` | Protected | Retrieves a single owned application by UUID |
| PATCH | `/api/applications/:id` | Protected | Updates one or more validated fields on an owned application |
| DELETE | `/api/applications/:id` | Protected | Permanently deletes an owned application |

---

## Database Schema

- **`users` (`User`):** `id` (UUID PK), `email` (unique), `passwordHash`, `fullName`, `createdAt`, `updatedAt`.
- **`job_applications` (`JobApplication`):** `id` (UUID PK), `userId` (UUID FK -> `users.id`, `ON DELETE CASCADE`), `companyName`, `jobTitle`, `location`, `workMode` (`ONSITE | HYBRID | REMOTE`), `jobUrl`, `salaryRange`, `status` (`SAVED | APPLIED | OA | SCREEN | TECH | HM | OFFER | REJECT | WITHDRAWN | ACCEPTED`, default `SAVED`), `appliedDate`, `notes`, `createdAt`, `updatedAt`.
- **Indexes:** Composite indexes on `(userId, status)` and `(userId, createdAt)` for fast per-user queries.

---

## Screenshots

Screenshots are stored in the [`Images/`](./Images/) folder.

### Application Output 1
![Application Screenshot 1](./Images/P1%20Out%20S1.jpg)

### Application Output 2
![Application Screenshot 2](./Images/P1%20Out%20S2.jpg)

### Application Output 3
![Application Screenshot 3](./Images/P1%20Out%20S3.jpg)

### Application Output 4
![Application Screenshot 4](./Images/P1%20Out%20S4.jpg)

---

## Local Setup

### Prerequisites

- Node.js 20+ (tested on Node.js 24)
- npm 10+
- PostgreSQL 17 running locally with a database named `job_tracker_db`

### 1. Install Dependencies

Run from the project root:

```bash
npm install
```

### 2. Configure Environment Variables

Never commit real `.env` or `.env.local` files.

**Backend (`apps/api/.env`):** Copy `apps/api/.env.example` to `apps/api/.env` and set your local values:

```env
PORT=4000
NODE_ENV=development
DATABASE_URL="postgresql://YOUR_USER:YOUR_PASSWORD@localhost:5432/job_tracker_db?schema=public"
JWT_SECRET=your-generated-64-char-hex-secret
JWT_EXPIRES_IN=1d
```

Generate a strong random `JWT_SECRET` locally:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

**Frontend (`apps/web/.env.local` - optional if using default local ports):** Copy `apps/web/.env.example` to `apps/web/.env.local` if your API or frontend runs on different ports:

```env
API_URL=http://localhost:4000
APP_ORIGIN=http://localhost:3000
```

### 3. Generate Prisma Client and Apply Migrations

```bash
npm run prisma:generate --workspace=apps/api
npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
```

### 4. Start the Application

Open two terminals from the project root:

```bash
# Terminal 1 - Backend API (http://localhost:4000)
npm run dev:api

# Terminal 2 - Frontend Web App (http://localhost:3000)
npm run dev:web
```

---

## Testing and Production Builds

All automated tests use mocked dependencies and do not write to your local PostgreSQL database.

```bash
# Run all 54 backend tests (includes NestJS build)
npm run test --workspace=apps/api

# Run all 28 frontend tests (Route Handler security + form validation + API client)
npm run test --workspace=apps/web

# Run production builds
npm run build:api
npm run build:web
```

---

## Technical Documentation

Detailed technical documentation covering system architecture, data flow, module internals, database schema, validation history, and chronological execution logs is maintained in [`technical-docs/README.md`](./technical-docs/README.md).
