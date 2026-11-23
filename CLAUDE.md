# Subsidy Grant Platform

Spring Boot 4.1 / Java 21 modular monolith (`backend/`, Flyway migrations, Supabase Postgres) + React/Vite/TS frontend (`frontend/`). Target: real API only. Demo-data services still exist until Phase 3 removes them.

## Token rules
- Graph first: use `code-review-graph` (`get_minimal_context_tool`, `query_graph_tool` callers_of/tests_for, `get_impact_radius_tool`) before reading files; then read line ranges, not whole files. Use Grep only for literal text.
- Delegate: `backend-explorer` (find/explain), `portal-builder` (one portal per run), `test-runner` (mvn/vitest, failures only).
- One portal per session; `/clear` between them.

## Roles and portals (Phase 3 target)
| Role (`UserRole`) | Route tree | Default landing | Does |
|---|---|---|---|
| BENEFICIARY | `/beneficiary` | `/beneficiary/dashboard` | register, profile/documents, eligibility score per scheme, apply, track, disbursements |
| FIELD_OFFICER | `/field` | `/field/dashboard` | assigned applications, site verification, evidence upload |
| DISTRICT_OFFICER | `/district` | `/district/dashboard` | review field reports, approve/reject/clarify, forward to finance |
| FINANCE_APPROVER | `/finance` | `/finance/dashboard` | budget check, disbursement schedule/release, payment confirmation |
| ADMIN | `/admin` | `/admin/dashboard` | schemes, eligibility criteria, users/roles, analytics, compliance flags, audit |

Each portal gets its own layout + sidebar. Landing map: `ROLE_DEFAULT_ROUTES` in `frontend/src/types/auth.ts`; router: `frontend/src/app/router.tsx`. Today routes are still one shared `AppShell` and beneficiary lands on `/portal/dashboard` (to be migrated to `/beneficiary`).

## Backend map (`backend/src/main/java/com/govgrants/subsidygrant/`)
auth, user, beneficiary, scheme, eligibility, application, verification, disbursement, compliance, analytics, audit, notification, storage. Migrations: `backend/src/main/resources/db/migration/`.

## Eligibility
Engine: `eligibility/service/EligibilityEvaluator`. Criteria live in `scheme_criterion` (attribute, operator, threshold, weight, mandatory). Attributes: AGE, ANNUAL_INCOME, LAND_HOLDING, GENDER, SOCIAL_CATEGORY, IS_DISABLED, BENEFICIARY_TYPE, REGION. Score = weighted share of passed criteria; a failed mandatory criterion fails the scheme.

## Commands
- Backend: `./start-backend.sh` (Java 21); tests `cd backend && ./mvnw -q test`
- Frontend: `cd frontend && npm run dev | build | lint | test`
