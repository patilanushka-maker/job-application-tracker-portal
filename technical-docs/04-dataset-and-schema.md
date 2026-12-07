# 04 — Dataset & Data Schema

> **Status:** Active (Initial PostgreSQL / Prisma Schema Designed)

---

## 1. Datasets Used

*No ML or external analytics datasets are used at this stage. This section will be populated if datasets are introduced later.*

| Dataset Name | Source | Size / Records | Format | Purpose | License / Notes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| *TBD* | — | — | — | — | — |

---

## 2. Database Schema & Data Models (PostgreSQL + Prisma)

### 2.1 Scope & Design Decisions
- **Included Models:** `User`, `JobApplication`.
- **Deferred Models:** `Task` is deferred because its fields and workflow requirements are not yet documented. `Interview`, `Company`, `Contact`, `Document`, and `Note` are explicitly excluded from this simplified stage to keep the schema clean and beginner-friendly.
- **Database Engine:** PostgreSQL via Prisma ORM (`apps/api/prisma/schema.prisma`).
- **Primary Keys:** Native PostgreSQL `UUID` (`@id @default(uuid()) @db.Uuid`).
- **Sensitive Data Protection:** `User.passwordHash` stores only hashed passwords (never plain text) and must never be returned in API responses when authentication is implemented.

### 2.2 Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ JobApplication : "owns"

    User {
        uuid id PK
        string email UK
        string passwordHash
        string fullName
        datetime createdAt
        datetime updatedAt
    }

    JobApplication {
        uuid id PK
        uuid userId FK
        string companyName
        string jobTitle
        string location
        WorkMode workMode
        string jobUrl
        string salaryRange
        ApplicationStatus status
        datetime appliedDate
        string notes
        datetime createdAt
        datetime updatedAt
    }
```

### 2.3 Enums

#### `ApplicationStatus` (Canonical Application Stages)
| Value | Meaning |
| :--- | :--- |
| `SAVED` | Default stage; job saved/bookmarked before applying. |
| `APPLIED` | Application submitted. |
| `OA` | Online Assessment stage. |
| `SCREEN` | Recruiter or initial phone screening. |
| `TECH` | Technical interview round(s). |
| `HM` | Hiring Manager interview round. |
| `OFFER` | Job offer received. |
| `REJECT` | Application rejected. |
| `WITHDRAWN` | Candidate withdrew the application. |
| `ACCEPTED` | Candidate accepted the offer. |

#### `WorkMode` (Optional)
| Value | Meaning |
| :--- | :--- |
| `ONSITE` | In-office role. |
| `HYBRID` | Mix of in-office and remote work. |
| `REMOTE` | Fully remote role. |

### 2.4 Model Definitions

#### `User` (table: `users`)
Stores registered user accounts.

| Field | Prisma Type | DB Type / Attributes | Constraints & Notes |
| :--- | :--- | :--- | :--- |
| `id` | `String` | `@id @default(uuid()) @db.Uuid` | Primary key (UUID). |
| `email` | `String` | `@unique` | Unique login identifier. |
| `passwordHash` | `String` | Non-null | Stores hashed password only; never expose in API responses. |
| `fullName` | `String` | Non-null | User's display name. |
| `createdAt` | `DateTime` | `@default(now())` | Record creation timestamp. |
| `updatedAt` | `DateTime` | `@updatedAt` | Auto-updated modification timestamp. |
| `applications` | `JobApplication[]` | Relation | One-to-many relationship to user's job applications. |

#### `JobApplication` (table: `job_applications`)
Stores individual job applications owned by a `User`.

| Field | Prisma Type | DB Type / Attributes | Constraints & Notes |
| :--- | :--- | :--- | :--- |
| `id` | `String` | `@id @default(uuid()) @db.Uuid` | Primary key (UUID). |
| `userId` | `String` | `@db.Uuid` | Foreign key -> `users.id` (`onDelete: Cascade`). Every application belongs to a user. |
| `companyName` | `String` | Non-null | Name of the company. |
| `jobTitle` | `String` | Non-null | Role/position title. |
| `location` | `String?` | Nullable | Job location (e.g., city/country). |
| `workMode` | `WorkMode?` | Nullable Enum | Optional work arrangement (`ONSITE`, `HYBRID`, `REMOTE`). |
| `jobUrl` | `String?` | Nullable | Link to the job posting. |
| `salaryRange` | `String?` | Nullable | Optional compensation range text. |
| `status` | `ApplicationStatus` | `@default(SAVED)` | Canonical application stage. |
| `appliedDate` | `DateTime?` | Nullable | Date when the application was submitted. |
| `notes` | `String?` | Nullable | Free-form personal notes. |
| `createdAt` | `DateTime` | `@default(now())` | Record creation timestamp. |
| `updatedAt` | `DateTime` | `@updatedAt` | Auto-updated modification timestamp. |

### 2.5 Relationships & Indexes
- **Relationship (`User` 1 -> N `JobApplication`):** `JobApplication.userId` references `User.id` with `onDelete: Cascade` so deleting a user cleanly removes their owned applications and maintains referential integrity.
- **Indexes on `job_applications`:**
  - `@@index([userId, status])` — Speeds up filtering a user's applications by stage (e.g., Kanban board or status tabs).
  - `@@index([userId, createdAt])` — Speeds up listing a user's applications ordered by creation date.
