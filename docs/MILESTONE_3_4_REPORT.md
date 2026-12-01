# Internship Project Report: Milestones 3 and 4

**Project:** Government Subsidy & Grant Disbursement Tracking System (GSDTS)
**Scope of this report:** Milestone 3 (Disbursement & Reporting) and Milestone 4 (Security, Integration & Deployment)
**Repository branch:** `feat/m4-security-integration` (Milestone 4 work, based on `main`)

| | |
|---|---|
| Intern | _<your name>_ |
| Organisation / Mentor | _<organisation>_ / _<mentor name>_ |
| Duration | _<start date> – <end date>_ |

---

## Table of contents

1. [Project summary](#1-project-summary)
2. [Technology stack](#2-technology-stack)
3. [System architecture](#3-system-architecture)
4. [Milestone 3: Disbursement & Reporting](#4-milestone-3-disbursement--reporting)
5. [Milestone 4: Security, Integration & Deployment](#5-milestone-4-security-integration--deployment)
6. [Testing and results](#6-testing-and-results)
7. [Challenges and how they were solved](#7-challenges-and-how-they-were-solved)
8. [Known limitations](#8-known-limitations)
9. [Learning outcomes](#9-learning-outcomes)
10. [Future work](#10-future-work)
11. [Conclusion](#11-conclusion)

---

## 1. Project summary

GSDTS is a web platform that manages the full life of a government subsidy: a beneficiary
registers and applies, a field officer verifies the site, a district officer approves, a finance
approver releases money in stages, and the beneficiary proves at each stage that the money was
used properly. Administrators manage schemes, eligibility rules, users and the audit trail.

Milestones 1 and 2 built the base (authentication, schemes, eligibility engine, applications and
verification). This report covers the last two milestones:

- **Milestone 3** turned an approved application into **staged payments** tied to **compliance
  milestones**, and added **fund utilization and regional analytics**.
- **Milestone 4** prepared the platform for **enterprise use**: role-based security, audit logging,
  an external REST integration, containerised deployment, CI and documentation.

## 2. Technology stack

| Layer | Technology |
|---|---|
| Backend | Java 21, Spring Boot 4.1, Spring Security (JWT), Spring Data JPA, Flyway |
| Database | PostgreSQL (hosted on Supabase) |
| File storage | Supabase Storage with local-disk fallback |
| Frontend | React 19, Vite, TypeScript |
| API docs | OpenAPI / Swagger UI |
| Testing | JUnit 5, Mockito, Spring MockMvc (backend); Vitest + Testing Library (frontend) |
| DevOps | Docker, docker-compose, GitHub Actions |

## 3. System architecture

The backend is a **modular monolith**: one deployable Spring Boot app split into feature modules
under `backend/src/main/java/com/govgrants/subsidygrant/`:

```
auth · user · beneficiary · scheme · eligibility · application · verification
disbursement · compliance · analytics · audit · notification · storage · integration
```

Each module follows `api` (controllers, DTOs) → `service` (business rules) → `repository` → `domain`.
The database schema is versioned with Flyway migrations in `backend/src/main/resources/db/migration/`.

The frontend has **one portal per role**, each with its own layout and sidebar:

| Role | Portal | Main work |
|---|---|---|
| BENEFICIARY | `/beneficiary` | profile, documents, eligibility score, apply, track, disbursements |
| FIELD_OFFICER | `/field` | assigned applications, site verification, evidence upload |
| DISTRICT_OFFICER | `/district` | review field reports, approve/reject, compliance review |
| FINANCE_APPROVER | `/finance` | approvals, disbursement schedule, release and payment, regional analytics |
| ADMIN | `/admin` | schemes, users, compliance flags, analytics, audit log |

**Application lifecycle (simplified):**

```
DRAFT → SUBMITTED → FIELD_VERIFIED → DISTRICT_APPROVED → FINANCE_APPROVED
      → tranches generated → RELEASED → PAID → compliance milestone verified → next tranche … → CLOSED
```

More detail: [docs/m4/architecture.md](m4/architecture.md).

---

## 4. Milestone 3: Disbursement & Reporting

**Objective:** enable staged disbursement tracking and analytics.

### 4.1 Tasks and what was built

| Task | Implementation |
|---|---|
| Disbursement plan configuration and milestone scheduling | Admins define a **milestone plan** per scheme (`/schemes/{id}/milestone-plan`). Each item has a sequence, name, tranche percentage and due days. The plan is locked once applications use it (`MILESTONE_PLAN_LOCKED`). On final approval, `DisbursementService` generates the tranches and compliance milestones from this plan. |
| Compliance tracking, reminder automation and non-compliance flagging | Beneficiaries upload evidence per milestone; district officers verify or reject it. A **nightly scheduled job** (`ComplianceService`, 01:00 IST, configurable via `compliance.overdue-cron`) marks overdue milestones, opens compliance flags and sends in-app reminders. Officers can **extend**, **suspend** or **terminate** a flag; terminating cancels remaining tranches and releases the budget. Admins can also run the job manually. |
| Fund utilization and regional analytics | `AnalyticsService` exposes utilization, pipeline, turnaround, compliance, regional and demand-vs-budget reports, shown as charts in the finance and admin portals. |
| Test disbursement dashboards and reporting | Unit tests for each service plus an end-to-end `DisbursementWorkflowIT`, and frontend tests for the finance, district, admin and beneficiary portal pages. |

### 4.2 Data model (migration `V202611230012__m3_disbursement_compliance.sql`)

| Table | Purpose | Status values |
|---|---|---|
| `disbursement_tranche` | One staged payment per application | `PENDING`, `RELEASED`, `PAID`, `CANCELLED` |
| `compliance_milestone` | Proof of utilisation due before the next tranche | `PENDING`, `SUBMITTED`, `VERIFIED`, `REJECTED`, `OVERDUE` |
| `compliance_flag` | Non-compliance record | type `OVERDUE/EXTENDED/SUSPENDED/TERMINATED`; status `OPEN/RESOLVED/SUSPENDED/TERMINATED` |
| `payment_record` | Payment confirmation with treasury reference | — |

Indexes were added for the common lookups (tranches by application, milestones by due date and status,
open flags by application, payments by application).

### 4.3 REST endpoints added

| Area | Endpoints |
|---|---|
| Disbursement | `GET /applications/{id}/disbursement`, `GET /disbursements`, `POST /disbursements/tranches/{id}/release`, `POST /disbursements/tranches/{id}/payment-confirmation` |
| Compliance | `GET /applications/{id}/compliance-milestones`, `GET /compliance/milestones`, `POST /compliance/milestones/{id}/evidence`, `POST /compliance/milestones/{id}/review`, `GET /compliance/flags`, `POST /compliance/flags/{id}/{extend,suspend,terminate}`, `POST /compliance/jobs/run-overdue` |
| Analytics | `GET /analytics/{utilization,pipeline,turnaround,compliance,regional,demand-vs-budget}` |

All paths are under `/api/v1`.

### 4.4 Frontend pages

- **Finance portal:** Dashboard, Approvals, Approval detail, Disbursements, Application schedule, Regional analytics, Notifications
- **District portal:** Compliance review (verify/reject evidence, manage flags)
- **Beneficiary portal:** Disbursements (tranche timeline and evidence upload)
- **Admin portal:** Analytics, Compliance

### 4.5 Key design decisions

- **Manual treasury mode.** There is no live bank/treasury API, so a finance user releases a tranche and
  then confirms payment with a treasury reference. This keeps the flow realistic without a fake integration.
- **Separation of duties.** The finance user who releases a tranche cannot be the officer who verified that
  milestone.
- **Next tranche gated on compliance.** A tranche can only be released after the previous milestone is verified.

### 4.6 Deliverables status

| Deliverable | Status |
|---|---|
| Staged disbursement scheduling system | ✅ Done |
| Compliance tracking and reminder module | ✅ Done |
| Fund utilization and regional analytics dashboard | ✅ Done |

---

## 5. Milestone 4: Security, Integration & Deployment

**Objective:** prepare the platform for enterprise use. The agreed scope was **basic-to-mid
security without a major refactor**: build on the existing security config and audit service,
no OAuth2, no secrets vault, no auth rewrite.

### 5.1 Work done (commits on `feat/m4-security-integration`)

| Commit | Summary |
|---|---|
| `4dcd9b6` | feat(security): admin-only scheme writes, disabled-login rejection, API-key integration surface |
| `5fb2129` | feat(audit): audit trail for disbursement and compliance actions |
| `822ddd1` | test(frontend): rewrite stale legacy page tests for the real API; clear lint errors |
| `f99630a` | perf(db): index `compliance_milestone.tranche_id` and `api_client.key_hash` |
| `08936d5` | docs: architecture, roles/permissions, API + auth, audit logging, deployment and tests |
| `081c053` | build: Dockerfiles, docker-compose and GitHub Actions CI |

### 5.2 Role-based security controls

- **Authentication:** `POST /api/v1/auth/login` returns a JWT (HS256, 30-minute expiry), sent as
  `Authorization: Bearer <token>`.
- **Authorization:** every endpoint is restricted to the right roles, and data is scoped by region
  (district/finance officers see only their region; beneficiaries see only their own records).
- **Gaps found and fixed:**
  - Creating, updating or deleting schemes and eligibility criteria was open to any logged-in user.
    It is now **admin-only**.
  - **Deactivated users could still log in.** They are now refused at login (`UserStatusCache` +
    `AuthService`).
- **Hardening:** CORS configuration and standard security headers.
- **Test:** `RoleAccessIT` checks that a missing token gets **401**, the wrong role gets **403** on
  sensitive endpoints, and the security headers are present.

Full permission matrix (5 roles × all capabilities): [docs/m4/security-and-api.md](m4/security-and-api.md#roles-and-permissions).

### 5.3 Audit logging for verification and disbursement

Verification decisions were already logged. Milestone 4 added:

| Area | Logged actions |
|---|---|
| Disbursement | `DISBURSEMENT_SCHEDULED`, `TRANCHE_RELEASED`, `TRANCHE_PAID` (old/new status, amount, treasury reference) |
| Compliance | `MILESTONE_VERIFIED`, `MILESTONE_REJECTED`, `COMPLIANCE_FLAG_OPENED` (system job), `COMPLIANCE_FLAG_EXTENDED/SUSPENDED/TERMINATED` |
| Existing | logins (success/failure), user/role/region/settings changes, milestone plan changes, every application status change |

Personal data (email, phone) is masked in audit entries (`PiiMaskingUtil`). The audit log is
append-only (`AuditImmutabilityIT`) and readable by admins at `GET /api/v1/audit` and in the admin portal.

### 5.4 REST API integrations

- **Swagger / OpenAPI** documents every endpoint, with JWT login built in.
- **External system access** with an `X-API-Key` header (`ApiKeyAuthFilter`). Keys are stored hashed
  in `api_client`. The key works **only** on two read-only endpoints:

| Method | Path | Returns |
|---|---|---|
| GET | `/api/v1/integration/schemes?page=&size=` | open schemes |
| GET | `/api/v1/integration/applications/{referenceNo}/status` | status, approved amount, decision time, tranche statuses (no personal data) |

### 5.5 Deployment, testing and optimisation

- `backend/Dockerfile`, `frontend/Dockerfile` and `docker-compose.yml` to run the whole stack.
- GitHub Actions CI (`.github/workflows/ci.yml`): backend tests, frontend lint, tests and build.
- Database indexes added in `V202612010015__m4_lookup_indexes.sql`.
- Fixed 8 failing frontend test files (they still expected demo data that was removed) and cleared
  39 lint errors.
- Fixed a verification integration test that was already failing on `main`.

### 5.6 Documentation

| Document | Contents |
|---|---|
| [docs/m4/architecture.md](m4/architecture.md) | modules, request flow, application lifecycle |
| [docs/m4/security-and-api.md](m4/security-and-api.md) | authentication, API keys, roles and permissions matrix, API overview, audit logging |
| [docs/m4/deployment-and-testing.md](m4/deployment-and-testing.md) | environment variables, running locally, Docker, running tests |

### 5.7 Deliverables status

| Deliverable | Status |
|---|---|
| Enterprise-ready disbursement tracking platform | ✅ Done |
| Security and access control framework | ✅ Done (basic-to-mid scope) |
| Integrated APIs | ✅ Done (Swagger + read-only API-key integration) |
| Final deployment and documentation | ✅ Done; CI runs on first push, frontend Docker image not yet built (see §8) |

---

## 6. Testing and results

Results from the last full run on the Milestone 4 branch:

| Check | Result |
|---|---|
| Backend unit tests | 78 passed, 0 failed |
| Backend integration tests | 29 passed, 0 failed (1 Supabase connection test skipped) |
| Frontend tests (Vitest) | 204 passed, 0 failed |
| Frontend lint | 0 errors (down from 39), 30 pre-existing warnings |
| Frontend production build | passes |
| Backend Docker image | built and checked |

Main test classes for these milestones:

- **Milestone 3:** `DisbursementServiceTest`, `ComplianceServiceTest`, `AnalyticsServiceTest`,
  `MilestonePlanServiceTest`, `DisbursementWorkflowIT` (full approve → release → pay → comply flow)
- **Milestone 4:** `RoleAccessIT`, `AuthControllerIT`, `AuditImmutabilityTest`, `AuditImmutabilityIT`,
  `VerificationWorkflowIT`

How to run:

```bash
# Backend (needs Java 21)
cd backend && JAVA_HOME=/usr/lib/jvm/java-21-openjdk ./mvnw -q test

# Frontend
cd frontend && npm run lint && npm run test && npm run build
```

## 7. Challenges and how they were solved

| Challenge | Solution |
|---|---|
| Machine default Java was 17, the project needs 21 | Run tests with `JAVA_HOME` pointing to Java 21; CI pins Java 21. |
| Frontend tests broke after demo data was removed | Rewrote the 8 stale test files to mock the real API. |
| No real treasury API available | Manual treasury mode with release + payment confirmation and a treasury reference. |
| Adding security without breaking existing flows | Kept the existing `SecurityConfig` and audit service; added rules and filters on top; covered with `RoleAccessIT`. |
| IDE Java plugin recompiling classes during test runs caused false failures | Close the IDE (or disable its Java plugin) while running integration tests. |
| Disk nearly full (99%) during Docker builds | Backend image built; frontend image build deferred until space is freed. |

## 8. Known limitations

- **Frontend Docker image not built yet** because the build machine ran out of disk space.
- **CI has not run yet**; it starts on the first push of the branch.
- **API keys** have no admin screen; they are created with SQL (documented). Calls to the
  integration endpoints are not written to the audit log.
- When a final approval goes into **budget hold**, the audit log records the budget hold rather
  than the officer's approval decision.
- A request from the **wrong role with invalid input** returns 400 instead of 403 (validation runs first).
- Security is intentionally **basic-to-mid**: no OAuth2/SSO, refresh tokens, secrets vault or rate limiting.

## 9. Learning outcomes

- Designing a **modular monolith** in Spring Boot with clear module boundaries.
- Modelling a **multi-stage financial workflow** (tranches, milestones, flags) with database constraints and state checks.
- Writing **scheduled jobs** and notification flows.
- Applying **role-based and region-scoped access control** with Spring Security and JWT.
- Building an **append-only audit trail** with PII masking.
- Versioning a database with **Flyway** and adding indexes for real query patterns.
- **Containerising** a full-stack app and setting up **CI** with GitHub Actions.
- Writing unit, integration and frontend component tests, and keeping them green across refactors.

## 10. Future work

- Admin screen to create, rotate and revoke API keys; audit integration calls.
- Real treasury / PFMS payment integration instead of manual mode.
- Email/SMS reminders in addition to in-app notifications.
- Refresh tokens, rate limiting and SSO for enterprise rollout.
- Exportable reports (CSV/PDF) from the analytics dashboards.

## 11. Conclusion

Both milestones are complete. Milestone 3 delivered staged disbursements linked to compliance
milestones, automated overdue tracking and flagging, and fund utilisation and regional analytics.
Milestone 4 closed real security gaps, extended the audit trail to every disbursement and compliance
action, added a safe read-only integration API, and packaged the system with Docker, CI and full
documentation, while keeping all backend and frontend tests passing.
