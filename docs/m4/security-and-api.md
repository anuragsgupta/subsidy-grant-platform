# Security, roles and API

## Authentication

| Client | How | Where |
|---|---|---|
| Users (all portals) | `POST /api/v1/auth/login` → JWT (HS256, 30 min). Send `Authorization: Bearer <token>`. | every `/api/v1/**` path except auth/register/login |
| External systems | `X-API-Key: <key>` | only `/api/v1/integration/**` (read-only) |

- Self sign-up (`POST /api/v1/auth/register`) creates a BENEFICIARY. Password: 8–72 chars with at least one letter and one digit.
- Lockout: after `auth.maxFailedLogins` (default 5) wrong passwords the account is locked for `auth.lockMinutes` (default 15). Both are `system_setting` rows.
- Deactivated users cannot log in, and existing tokens stop working within 60 s (`UserStatusCache`).
- Passwords: BCrypt (strength 12). JWT secret, PII keys and DB credentials only come from env vars.
- Responses: `401 UNAUTHENTICATED` without/invalid credentials, `403 ACCESS_DENIED` (or a more specific code such as `REGION_SCOPE_VIOLATION`) for the wrong role/scope, always as JSON.
- CORS: only origins in `CORS_ALLOWED_ORIGINS` (comma-separated). Headers: Spring Security defaults (`X-Content-Type-Options`, `X-Frame-Options: DENY`, no-cache, HSTS on HTTPS) plus `Referrer-Policy: no-referrer`.

### API keys

Keys live in `api_client` as a SHA-256 hex digest; the plaintext is never stored. To create one, generate a long
random key and insert its digest (there is no admin UI for this yet):

```sql
INSERT INTO api_client (name, key_hash)
VALUES ('TREASURY', encode(sha256(convert_to('<the-random-key>', 'UTF8')), 'hex'));
-- revoke: UPDATE api_client SET active = false WHERE name = 'TREASURY';
```

Integration endpoints (no beneficiary PII is returned):

| Method | Path | Returns |
|---|---|---|
| GET | `/api/v1/integration/schemes?page=&size=` | OPEN schemes |
| GET | `/api/v1/integration/applications/{referenceNo}/status` | status, approved amount, decision time, tranche statuses |

## Roles and permissions

Role checks are done in controllers (`CurrentActor.requireRole`, `@PreAuthorize` on user creation) and in services
(`ApplicationAccessService.requireRole/requireScope/requireView`). Officers are limited to their assigned regions;
beneficiaries to their own records. "scoped" = only within the caller's regions/assignment/ownership.

| Capability | BENEFICIARY | FIELD_OFFICER | DISTRICT_OFFICER | FINANCE_APPROVER | ADMIN |
|---|---|---|---|---|---|
| Own profile, documents, eligibility (`/beneficiaries/me*`) | yes | | | | |
| List beneficiaries (region-scoped) / view | own | scoped | scoped | scoped | all; edit/delete |
| Browse schemes, criteria | yes | yes | yes | yes | yes |
| Create/update/delete schemes, criteria, status | | | | | yes |
| Milestone (tranche) plan | | | | read | read/write |
| Create / edit / submit / delete draft application | own | | | | yes |
| View applications, history | own | assigned | scoped | scoped | all |
| Assign field officer, resume budget hold | | | | | yes |
| Escalate | | | scoped | scoped | yes |
| File field report (site verification + photos) | | assigned | | | |
| District decision approve / reject / return | | | scoped | | no (INV-05) |
| Finance decision approve / reject | | | | scoped | no (INV-05) |
| Submit compliance evidence | own | | | | |
| Verify / reject evidence | | | scoped | | |
| Compliance flags list | | | scoped | | yes |
| Extend / suspend / terminate flag | | | scoped | | |
| Run overdue job manually | | | | | yes |
| Disbursement list | | | scoped | scoped | yes |
| Release tranche, confirm payment | | | | scoped (not the milestone verifier) | |
| Analytics: utilization, regional | | | | yes | yes |
| Analytics: compliance | | | yes | | yes |
| Analytics: pipeline, turnaround, demand-vs-budget | | | | | yes |
| Users, roles, regions, settings management | | | | | yes |
| Audit log (`GET /audit`) | | | | | yes |
| Notifications | own | own | own + role | own + role | own + role |

Separation of duties: one user may act at only one verification level per application, and the officer who verified a
milestone cannot release its tranche.

## API overview

Base path `/api/v1`, JSON, envelope `ApiResponse {success, message, errorCode, data, fieldErrors, timestamp, correlationId}`, lists as
`PagedResponse {content, currentPage, pageSize, totalElements, totalPages, last}`. Full, generated reference:
Swagger UI at `/swagger-ui.html`, OpenAPI JSON at `/v3/api-docs` (security schemes `bearerAuth` and `apiKey`).

| Area | Paths |
|---|---|
| Auth | `/auth/register`, `/auth/login`, `/auth/me` |
| Users & config | `/users`, `/roles`, `/regions`, `/settings` |
| Beneficiaries | `/beneficiaries`, `/beneficiaries/me`, `/beneficiaries/{id}/documents` |
| Schemes | `/schemes`, `/schemes/{id}/criteria`, `/schemes/{id}/milestone-plan` |
| Applications | `/applications`, `/applications/queue`, `/applications/{id}/{submit,history,eligibility,assign,resume,escalate}` |
| Verification | `/applications/{id}/field-report`, `/field-reports`, `/decision`, `/verification-steps` |
| Disbursement | `/applications/{id}/disbursement`, `/disbursements`, `/disbursements/tranches/{id}/{release,payment-confirmation}` |
| Compliance | `/applications/{id}/compliance-milestones`, `/compliance/milestones`, `/compliance/flags`, `/compliance/jobs/run-overdue` |
| Analytics | `/analytics/{utilization,pipeline,turnaround,compliance,regional,demand-vs-budget}` |
| Other | `/notifications`, `/files/{id}/content`, `/audit`, `/integration/**` |

## Audit logging

`audit_log` is append-only (DB trigger + revoked UPDATE/DELETE). Rows carry actor id/role/type (`USER`, `SYSTEM`,
`API_CLIENT`), action, entity type/id, application reference, old/new values (JSON, changed fields only),
remark, correlation id and IP. `email`/`phone` in values are masked by `PiiMaskingUtil`; national id and bank account
are never written. Admins query it with `GET /api/v1/audit?referenceNo=&entityType=&entityId=&actorId=&from=&to=`.

| Area | Actions |
|---|---|
| Auth & admin | `LOGIN_SUCCESS`, `LOGIN_FAILURE`, user/role/region/setting changes, milestone plan changes |
| Application workflow | `APPLICATION_<ACTION>` for every status change: `SUBMIT`, `FIELD_REPORT`, `DISTRICT_APPROVE/REJECT/RETURN`, `SECOND_DISTRICT_*`, `FINANCE_APPROVE/REJECT`, `BUDGET_HOLD`, `RESUME`, `ESCALATE`, `REASSIGN`, `TERMINATE`, `CLOSE`, ... |
| Disbursement | `DISBURSEMENT_SCHEDULED`, `TRANCHE_RELEASED`, `TRANCHE_PAID` (entity `DISBURSEMENT_TRANCHE`, old/new status, amount, treasury reference) |
| Compliance | `MILESTONE_VERIFIED`, `MILESTONE_REJECTED`, `COMPLIANCE_FLAG_OPENED` (system job), `COMPLIANCE_FLAG_EXTENDED/SUSPENDED/TERMINATED` (terminate records cancelled tranches and released budget) |

Note: when a final approval lands in `BUDGET_HOLD`, the audit row is `APPLICATION_BUDGET_HOLD`; the officer's
decision itself is in `verification_step`.
