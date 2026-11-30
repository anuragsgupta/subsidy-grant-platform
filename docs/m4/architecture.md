# Architecture overview

- **Backend**: Spring Boot 4.1 / Java 21 modular monolith in `backend/`, package `com.govgrants.subsidygrant`.
  Modules: `auth`, `user`, `beneficiary`, `scheme`, `eligibility`, `application`, `verification`,
  `disbursement`, `compliance`, `analytics`, `audit`, `notification`, `storage`, `integration`, `common`.
  Each module follows `api` (controllers, DTOs) → `service` → `repository` → `domain`.
- **Database**: PostgreSQL (Supabase in dev/prod, `postgres:15` Testcontainers in tests). Flyway owns the schema
  (`backend/src/main/resources/db/migration`, forward-only; `ddl-auto: validate`).
- **Files**: `StoragePort` → Supabase Storage (S3 API), falls back to local disk (`STORAGE_LOCAL_DIR`).
- **Frontend**: React 19 + Vite + TypeScript in `frontend/`, one layout and route tree per role portal
  (`/beneficiary`, `/field`, `/district`, `/finance`, `/admin`), see `frontend/src/app/router.tsx`.
  All data comes from the REST API (`/api/v1`), via `frontend/src/services/api-client.ts`.

## Request flow

1. `CorrelationIdFilter` sets `X-Correlation-ID` (also in logs and audit rows).
2. Spring Security chain (`auth/config/SecurityConfig`): CORS → `ApiKeyAuthFilter` (integration paths only)
   → `JwtAuthFilter` (Bearer token, user must be active) → URL rules.
3. `JwtAuthFilter` stores an `ActorContext` (user id, role, region ids, correlation id, IP) on the request.
   Controllers read it with `CurrentActor.require/requireRole`; services check role, region scope and
   ownership through `ApplicationAccessService` / `BeneficiaryAccessService`.
4. Errors are rendered by `GlobalExceptionHandler` (and the security entry point / access-denied handler)
   as the `ApiResponse` envelope: `{"success":false,"errorCode":"...","message":"...","correlationId":"..."}`.

## Application lifecycle

`DRAFT → SUBMITTED → FIELD_PENDING → DISTRICT_REVIEW → (SECOND_REVIEW) → (FINANCE_REVIEW) → APPROVED → CLOSED`,
with `REJECTED`, `AUTO_REJECTED`, `BUDGET_HOLD`, `TERMINATED` side states. Every status change goes through
`ApplicationWorkflowService.transition`, which validates the transition table and writes status history + audit.
On approval, `DisbursementService` generates tranches and compliance milestones from the scheme's milestone plan.
Treasury runs in **MANUAL** mode: finance users release a tranche and then confirm payment with a treasury reference.
