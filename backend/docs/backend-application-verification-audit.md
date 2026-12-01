# Application, Verification, and Audit Backend

## Purpose and scope

This backend area owns the grant application lifecycle, submission-time eligibility scoring and risk-tier classification, field officer routing and assignment, multi-level verification decisions (`FIELD`, `DISTRICT`, `SECOND_DISTRICT`, `FINANCE`), budget-hold parking and resumption, manual and scheduled escalations, status history, and the immutable audit trail.

It consumes beneficiary profiles, scheme criteria, region hierarchies, system settings, file storage, notifications, and budget checks/commits. Beyond emitting `ApplicationApprovedEvent` synchronously inside the approval transaction so downstream disbursement can initialize tranches atomically, payment execution and financial settlement are outside the scope of this document.

## Implementation status

### Implemented

- Draft creation, draft update/deletion, and submission (`POST /api/v1/applications`, `POST /api/v1/applications/{id}/submit`).
- Submission-time weighted eligibility evaluation via `EligibilityEvaluator`, persistence of per-criterion `eligibility_result` rows, mandatory-failure `AUTO_REJECTED` handling, and initial `RiskTier` assignment (`LOW`, `MEDIUM`, `HIGH`).
- Automatic district field-officer routing based on fewest `FIELD_PENDING` applications and oldest assignment timestamp, plus `ADMIN` manual assignment/reassignment and `ADMIN_PENDING` notifications when no field officer is available.
- Single-choke-point state machine enforced by `ApplicationTransitionPolicy` (`T00`–`T20`) and `ApplicationWorkflowService.transition(...)`.
- Multi-level verification workflow: field report submission with up to 5 image uploads (`FieldReport`, `FieldReportPhoto`), risk-tier non-decreasing recomputation (`RiskTierPolicy.escalateOnly`), district / second-district / finance decisions (`APPROVE`, `REJECT`, `RETURN`), separation of duties (`BR-SOD-1`), and `ADMIN` decision prohibition (`INV-05`).
- Budget pre-checks (`hasRemaining`) before `FINANCE_REVIEW`, budget commitment (`tryCommit`) on `APPROVED`, `BUDGET_HOLD` parking with `budgetHoldResumeStatus` tracking, and `ADMIN` resume (`POST /api/v1/applications/{id}/resume`).
- Manual escalation (`POST /api/v1/applications/{id}/escalate`) and hourly scheduled overdue escalation (`ApplicationEscalationScheduler`).
- Role-scoped listing, work queues, detail masking (hiding scores, risk tiers, internal comments, field officer IDs, escalation metadata, field reports, and verification steps from unauthorized roles), and filtered status history.
- Synchronous, same-transaction `audit_log` persistence with `PiiMaskingUtil` masking for `email`/`phone`, DB-enforced immutability trigger (`trg_audit_log_immutable`) plus `REVOKE UPDATE, DELETE, TRUNCATE` for `gsdts_app`, and `ADMIN`-only paginated audit querying (`GET /api/v1/audit`).

### Partial, unverified, or documented gaps

- **No ShedLock on `ApplicationEscalationScheduler`:** `public.shedlock` is created in `V202611070007__foundation_audit_schema.sql`, but `ApplicationEscalationScheduler` uses only Spring's `@Scheduled` without `@SchedulerLock`. Concurrent instances could scan overdue applications simultaneously (partially mitigated because `escalateOne` returns early if `escalatedAt != null`, though without atomic claim/locking).
- **Optional `AuditService` injection in `ApplicationWorkflowService`:** `ApplicationWorkflowService` injects `AuditService` via `@Autowired(required = false)` and skips audit logging if `auditService == null`. While Spring injects it in full application contexts, unit tests instantiating `ApplicationWorkflowService` without it will silently omit audit writes.
- **`assign` does not check for existing field reports in `FIELD_PENDING`:** `ApplicationService.assign` Javadoc notes *"FIELD_PENDING with no report in this cycle"*, but the method only checks that status is `SUBMITTED` or `FIELD_PENDING` and that the target user is an active `FIELD_OFFICER` in the application's district; it does not check `FieldReportRepository` before reassigning.
- **No `UPDATE`/`DELETE` trigger on `application_status_history`:** Unlike `audit_log`, `application_status_history` relies on `GRANT SELECT, INSERT` without a DB immutability trigger and defines `ON DELETE CASCADE` on `application_id` (allowing cascade deletion if a `DRAFT` application is deleted).
- **Unused `ApplicationEscalationResponse` DTO:** `ApplicationEscalationResponse` exists in `application/api/`, whereas `ApplicationController.escalate` returns `ApiResponse<ApplicationResponse>`.
- **Single escalation per pending state:** `escalateOne` skips any application with `escalatedAt != null` (reset only on a status transition), so overdue items cannot be re-escalated without a state change.
- **Uninspected controller read bindings:** `VerificationController.java` and `VerificationStepResponse.java` were not directly read during this review; while `POST /api/v1/applications/{id}/field-report` and `POST /api/v1/applications/{id}/decision` are confirmed in `VerificationWorkflowIT` and `WorkflowSupport`, and `VerificationService.fieldReports(...)` / `VerificationService.steps(...)` exist in the service layer, the exact HTTP paths/annotations on `VerificationController` for reading reports and steps are not directly verified from the controller source.
- **Test coverage scope:** Inspected tests cover state transitions (`ApplicationTransitionPolicyTest`), `audit_log` DB immutability (`AuditImmutabilityTest`, `AuditImmutabilityIT`), and core end-to-end verification paths (`VerificationWorkflowIT`), while `ApplicationEscalationScheduler`, `BUDGET_HOLD`/`resume`, `RETURN` cycles, and `AuditController` filter queries have no dedicated tests in those files.

## Components and responsibilities

| Component | Responsibility | Source location |
|---|---|---|
| `ApplicationController` | Application CRUD (drafts), submit, role-scoped list/queue/lookup, history, eligibility results, assign, resume, escalate. | `backend/src/main/java/com/govgrants/subsidygrant/application/api/ApplicationController.java` |
| `ApplicationService` | Submission orchestration, eligibility scoring, risk-tier computation, auto-routing, admin `assign`/`resume`, escalation, scoped views and field masking. | `backend/src/main/java/com/govgrants/subsidygrant/application/service/ApplicationService.java` |
| `ApplicationWorkflowService` | Mandatory-transaction status transition choke point; enforces transition policy, updates timestamps/remarks, writes `ApplicationStatusHistory` + `AuditLog`, publishes domain events. | `backend/src/main/java/com/govgrants/subsidygrant/application/service/ApplicationWorkflowService.java` |
| `ApplicationTransitionPolicy` | Declarative `T00`–`T20` transition table and `409 INVALID_STATUS_TRANSITION` enforcement. | `backend/src/main/java/com/govgrants/subsidygrant/application/service/ApplicationTransitionPolicy.java` |
| `ApplicationAccessService` | Role checks, beneficiary ownership, field-officer assignment checks, recursive region scope (`findDescendantIds`), and 404/403 enforcement. | `backend/src/main/java/com/govgrants/subsidygrant/application/service/ApplicationAccessService.java` |
| `ApplicationSpecifications` | Composable JPA Specifications for status, region, assigned officer, owner, scheme, beneficiary, and search term. | `backend/src/main/java/com/govgrants/subsidygrant/application/service/ApplicationSpecifications.java` |
| `ApplicationEscalationScheduler` | Scheduled trigger running `escalateOverdueApplications()` on `workflow.escalation-scan-ms` (default 1 hour). | `backend/src/main/java/com/govgrants/subsidygrant/application/service/ApplicationEscalationScheduler.java` |
| `ApplicationNotificationListener` | `AFTER_COMMIT` listener translating `ApplicationStatusChangedEvent` into in-app notifications. | `backend/src/main/java/com/govgrants/subsidygrant/application/service/ApplicationNotificationListener.java` |
| `Application`, `ApplicationStatus`, `ApplicationStatusHistory` | Application entity, 12-state lifecycle enum, and persisted transition/note history entity. | `entity/Application.java`, `enums/ApplicationStatus.java`, `application/domain/ApplicationStatusHistory.java` |
| `RiskTierPolicy` | Determines `HIGH` / `MEDIUM` / `LOW` risk tier from score, amount, and field finding, and enforces non-decreasing escalation (`escalateOnly`). | `backend/src/main/java/com/govgrants/subsidygrant/eligibility/service/RiskTierPolicy.java` |
| `VerificationService` | Field report recording with photo storage, multi-level decision validation/execution, SoD enforcement, and photo/report/step read authorization. | `backend/src/main/java/com/govgrants/subsidygrant/verification/service/VerificationService.java` |
| `FieldReport`, `FieldReportPhoto`, `VerificationStep`, `VerificationLevel`, `VerificationDecision` | Field visit records, attached image file links, review decision records, and level/decision enums. | `backend/src/main/java/com/govgrants/subsidygrant/verification/domain/` |
| `FieldPhotoAccessRule` | Delegates stored-file authorization for field report photos to `VerificationService.canViewPhoto`. | `backend/src/main/java/com/govgrants/subsidygrant/verification/service/FieldPhotoAccessRule.java` |
| `AuditController` | `ADMIN`-only `GET /api/v1/audit` endpoint with filter and pagination clamping. | `backend/src/main/java/com/govgrants/subsidygrant/audit/api/AuditController.java` |
| `AuditService`, `PiiMaskingUtil` | Same-transaction `record` / `recordSystem`, PII masking (`email`, `phone`), and dynamic JPA Specification querying. | `backend/src/main/java/com/govgrants/subsidygrant/audit/service/` |
| `AuditLog`, `AuditLogRepository` | Immutable `audit_log` entity (`updatable = false` on all columns) and specification repository. | `audit/domain/AuditLog.java`, `audit/repository/AuditLogRepository.java` |

## Application lifecycle and state transitions

`ApplicationStatus` defines 12 statuses:
- **Initial / pre-review:** `DRAFT`, `SUBMITTED`
- **Active review (`IN_REVIEW`):** `SUBMITTED`, `FIELD_PENDING`, `DISTRICT_REVIEW`, `SECOND_REVIEW`, `FINANCE_REVIEW`, `BUDGET_HOLD`
- **Approved (post-review, non-terminal in `ApplicationStatus.TERMINAL`):** `APPROVED`
- **Terminal (`TERMINAL`):** `AUTO_REJECTED`, `REJECTED`, `CLOSED`, `TERMINATED`

All status changes execute inside `ApplicationWorkflowService.transition(...)` (`Propagation.MANDATORY`), which validates `(from, to)` against `ApplicationTransitionPolicy`:

| ID | From | To | Policy Actor | Trigger / Notes |
|---|---|---|---|---|
| `T00` | `DRAFT` | `SUBMITTED` | `BENEFICIARY` | `ApplicationService.submit` (also allowed for `ADMIN` owner-override in service). |
| `T01` | `SUBMITTED` | `AUTO_REJECTED` | `SYSTEM` | Mandatory eligibility criterion failed during submission or first `ADMIN` assignment. |
| `T02` | `SUBMITTED` | `FIELD_PENDING` | `SYSTEM` | Auto-assigned by `pickFieldOfficer` (`AUTO_ASSIGN`) or assigned by `ADMIN` (`ASSIGN`). |
| `T03` | `FIELD_PENDING` | `DISTRICT_REVIEW` | `FIELD_OFFICER` | Assigned field officer submits `FieldReport` (`FIELD_REPORT`). |
| `T04` | `DISTRICT_REVIEW` | `FIELD_PENDING` | `DISTRICT_OFFICER` | `RETURN` decision at `DISTRICT` level. |
| `T05` | `DISTRICT_REVIEW` | `REJECTED` | `DISTRICT_OFFICER` | `REJECT` decision at `DISTRICT` level. |
| `T06` | `DISTRICT_REVIEW` | `SECOND_REVIEW` | `DISTRICT_OFFICER` | `APPROVE` decision at `DISTRICT` level when `riskTier` is `HIGH` (or null). |
| `T07` | `DISTRICT_REVIEW` | `FINANCE_REVIEW` | `DISTRICT_OFFICER` | `APPROVE` at `DISTRICT` level when `riskTier == MEDIUM` and district budget suffices. |
| `T08` | `DISTRICT_REVIEW` | `APPROVED` | `DISTRICT_OFFICER` | `APPROVE` at `DISTRICT` level when `riskTier == LOW` and budget commit succeeds. |
| `T09` | `DISTRICT_REVIEW` | `BUDGET_HOLD` | `SYSTEM` | `APPROVE` at `DISTRICT` level (`LOW`/`MEDIUM`) when budget check/commit fails. |
| `T10` | `SECOND_REVIEW` | `FINANCE_REVIEW` | `DISTRICT_OFFICER` | `APPROVE` at `SECOND_DISTRICT` level when district budget suffices. |
| `T11` | `SECOND_REVIEW` | `REJECTED` | `DISTRICT_OFFICER` | `REJECT` decision at `SECOND_DISTRICT` level. |
| `T12` | `SECOND_REVIEW` | `FIELD_PENDING` | `DISTRICT_OFFICER` | `RETURN` decision at `SECOND_DISTRICT` level. |
| `T13` | `SECOND_REVIEW` | `BUDGET_HOLD` | `SYSTEM` | `APPROVE` at `SECOND_DISTRICT` level when `budgetService.hasRemaining` returns false. |
| `T14` | `FINANCE_REVIEW` | `APPROVED` | `FINANCE_APPROVER` | `APPROVE` at `FINANCE` level when `budgetService.tryCommit` succeeds. |
| `T15` | `FINANCE_REVIEW` | `BUDGET_HOLD` | `SYSTEM` | `APPROVE` at `FINANCE` level when `budgetService.tryCommit` fails. |
| `T16` | `FINANCE_REVIEW` | `REJECTED` | `FINANCE_APPROVER` | `REJECT` decision at `FINANCE` level. |
| `T17` | `BUDGET_HOLD` | `FINANCE_REVIEW` | `ADMIN` | `ApplicationService.resume` when `budgetHoldResumeStatus == FINANCE_REVIEW`. |
| `T18` | `BUDGET_HOLD` | `APPROVED` | `ADMIN` | `ApplicationService.resume` when `budgetHoldResumeStatus == APPROVED` (or null defaults to `FINANCE_REVIEW`). |
| `T19` | `APPROVED` | `CLOSED` | `SYSTEM` | Allowed in policy (disbursement completion lifecycle). |
| `T20` | `APPROVED` | `TERMINATED` | `DISTRICT_OFFICER` | Allowed in policy (post-approval termination lifecycle). |

On every transition, `ApplicationWorkflowService.transition(...)`:
1. Calls `policy.require(from, target)` (throws `409 INVALID_STATUS_TRANSITION` if unlisted).
2. Updates `status`, clears `escalatedAt`, sets `pendingSince` (`null` for terminal states and `APPROVED`, otherwise `now`), updates `decisionComment`, `lastPublicRemark`, `actedBy`, `decidedAt` (for `APPROVED`, `REJECTED`, `AUTO_REJECTED`), and clears `budgetHoldResumeStatus` unless entering `BUDGET_HOLD`.
3. Persists `Application`, appends an `ApplicationStatusHistory` row, and calls `AuditService` (`APPLICATION_<action>`).
4. Publishes `ApplicationStatusChangedEvent` (consumed `AFTER_COMMIT` by `ApplicationNotificationListener`) and, when `target == APPROVED`, synchronously publishes `ApplicationApprovedEvent(app, actor)` inside the active transaction (`BR-BUD-6`) for disbursement tranche handoff.

## Submission, eligibility handoff, and routing

1. **Create (`POST /api/v1/applications`):** Restricted to `BENEFICIARY` (resolved from `ActorContext.userId()`; supplying a different `beneficiaryId` yields `403`) or `ADMIN` (must supply `beneficiaryId`). Validates scheme `OPEN` status, current IST date within `[startDate, endDate]`, `requestedAmount` within `[minGrantAmount, maxGrantAmount]`, no existing non-terminal application (`existsActiveSubmission`), and unique `referenceNo` (auto-generated as `GSDTS-<YEAR>-<6 digits>` if blank). Saves as `DRAFT` and, unless `submit == false`, immediately executes `submit(...)`.
2. **Submit (`POST /api/v1/applications/{id}/submit`):** Owner or `ADMIN` only (non-owners receive `404` to avoid existence leaks). Requires `DRAFT`, ensures `regionId` is populated from `beneficiary.regionCode`, sets `submittedAt`, and transitions `DRAFT -> SUBMITTED`.
3. **Eligibility handoff (`score`):** Loads `SchemeCriterion` rows ordered by `createdAt ASC`, evaluates `EligibilityEvaluator.attributesOf(beneficiary)`, sets `eligibilityScore`, and persists one `EligibilityResult` row per criterion.
   - If `outcome.autoRejected()` is true (any mandatory criterion failed), transitions `SUBMITTED -> AUTO_REJECTED` (`T01`) with failed mandatory descriptions as comment/public remark.
   - Otherwise, computes initial `RiskTier` via `RiskTierPolicy.determine(score, requestedAmount, settingsSnapshot)`:
     - `HIGH` if `score < risk.medium.minScore` or `amount > risk.medium.maxAmount` (or field finding is `MAJOR_MISMATCH`)
     - `MEDIUM` if `score < risk.low.minScore` or `amount > risk.low.maxAmount`
     - `LOW` otherwise
4. **Field-officer routing (`BR-ROUTE-1/2`):**
   - Queries `ApplicationRepository.pickFieldOfficer(regionId)` for an active `FIELD_OFFICER` bound to `regionId`, ordered by fewest `FIELD_PENDING` applications, then oldest `MAX(assigned_at)` (`NULLS FIRST`), then `u.id::text`.
   - If found, sets `assignedFieldOfficerId` and `assignedAt` and transitions `SUBMITTED -> FIELD_PENDING` (`T02`, action `AUTO_ASSIGN`).
   - If none is available (or `regionId` is null), leaves status `SUBMITTED`, records an `ASSIGNMENT_PENDING` history/audit note, and notifies `ADMIN`.
5. **Admin assignment (`POST /api/v1/applications/{id}/assign`):** `ADMIN` only, valid in `SUBMITTED` or `FIELD_PENDING`. Verifies target user is an active `FIELD_OFFICER` bound to the application's district (`422 INVALID_FIELD_OFFICER`). If the application was `SUBMITTED` without `eligibilityScore` (e.g., legacy rows), scores it first (and may `AUTO_REJECT`). Transitions `SUBMITTED -> FIELD_PENDING` (`ASSIGN`) or records a `REASSIGN` note and notifies the newly assigned officer.

## Verification levels, roles, and separation of duties

`VerificationLevel.forStatus(status)` maps waiting statuses to review levels:

| Status | `VerificationLevel` | Required Role | Scope Rule |
|---|---|---|---|
| `FIELD_PENDING` | `FIELD` | `FIELD_OFFICER` | Must equal `application.assignedFieldOfficerId`. |
| `DISTRICT_REVIEW` | `DISTRICT` | `DISTRICT_OFFICER` | `application.regionId` must be in actor's region or descendant regions. |
| `SECOND_REVIEW` | `SECOND_DISTRICT` | `DISTRICT_OFFICER` | `application.regionId` must be in actor's region or descendant regions. |
| `FINANCE_REVIEW` | `FINANCE` | `FINANCE_APPROVER` | `application.regionId` must be in actor's region or descendant regions (e.g., `STATE` covers child `DISTRICT`s). |

Additional role and visibility rules:
- **Admin restriction (`INV-05`):** `ADMIN` is explicitly blocked from calling `VerificationService.decide(...)` (`403 AccessDeniedException`).
- **Separation of Duties (`BR-SOD-1`):** `VerificationService.requireNotActedElsewhere` inspects all prior `VerificationStep` records and `FieldReport` existence for the caller on that application. A user who has already acted at any *other* level is rejected with `403 SeparationOfDutiesException`. Re-acting at the *same* level (e.g., after a `RETURN`) is permitted.
- **Role-based response masking (`REQ-APP-05`, `INV-01`, `INV-02`):**
  - `BENEFICIARY`: sees own applications only; `eligibilityScore`, `riskTier`, `decisionComment`, `assignedFieldOfficerId`, `assignedFieldOfficerName`, `escalatedAt`, `escalationCount`, and `budgetHoldResumeStatus` are nulled out. `fieldReports`, `steps`, and `eligibility` return empty lists; `history` omits internal same-status notes (except `SUBMIT`) and nulls out `actorId`, `actorName`, `actorRole`, and `comment`.
  - `FIELD_OFFICER`: sees assigned applications only; `eligibilityScore`, `riskTier`, and `eligibility` results remain hidden until the officer has filed at least one `FieldReport` on the application (`hasFiledReport`).

## Decision, clarification (return), escalation, history, and audit behavior

### Field report (`FIELD_PENDING -> DISTRICT_REVIEW`)

`VerificationService.fileFieldReport(...)` validates:
- Caller is the assigned `FIELD_OFFICER` and status is `FIELD_PENDING` (`409` otherwise).
- `visitDate` (IST) is between `submittedAt` (IST) and today (IST) (`422 INVALID_VISIT_DATE`).
- `recommendedAmount` is within `[scheme.minGrantAmount, application.requestedAmount]` (`422 AMOUNT_OUT_OF_RANGE`).
- At most 5 non-empty image uploads (`400 TOO_MANY_FILES`), stored via `StorageService` under `field-reports/{applicationId}` and linked via `FieldReportPhoto`.

It increments `reportNo`, saves `FieldReport`, recomputes `RiskTier` with `(eligibilityScore, recommendedAmount, finding)` and applies `RiskTierPolicy.escalateOnly` (risk tier never decreases), defaults `approvedAmount = recommendedAmount` (`BR-BUD-3`), and transitions to `DISTRICT_REVIEW` (`T03`).

### Review decisions (`DISTRICT`, `SECOND_DISTRICT`, `FINANCE`)

`VerificationService.decide(...)` validates `DecisionRequest(level, decision, comment, publicRemark, approvedAmount)`:
- If `req.level()` is provided and differs from the application's current `VerificationLevel` → `409 LEVEL_MISMATCH`.
- `REJECT` and `RETURN` require `comment` with trimmed length ≥ 10 (`400 COMMENT_REQUIRED`).
- `REJECT` requires a non-blank `publicRemark` (`400 PUBLIC_REMARK_REQUIRED`).
- `approvedAmount` is allowed only on a `DISTRICT` `APPROVE` (`422 DECISION_NOT_ALLOWED`) and must fall within `[scheme.minGrantAmount, latest FieldReport.recommendedAmount (or requestedAmount)]` (`422 AMOUNT_OUT_OF_RANGE`).
- `FINANCE` cannot submit `RETURN` (`422 DECISION_NOT_ALLOWED`).

Decision outcomes:
- `REJECT` → `REJECTED` (`T05`, `T11`, `T16`).
- `RETURN` → `FIELD_PENDING` (`T04`, `T12`) for clarification/re-verification by the field officer.
- `APPROVE`:
  - At `DISTRICT`: `HIGH` risk → `SECOND_REVIEW` (`T06`); `MEDIUM` risk → `forwardToFinanceOrHold` (`FINANCE_REVIEW` if `budgetService.hasRemaining`, else `BUDGET_HOLD` with `budgetHoldResumeStatus = FINANCE_REVIEW`); `LOW` risk → `approveOrHold` (`APPROVED` if `budgetService.tryCommit` succeeds, else `BUDGET_HOLD` with `budgetHoldResumeStatus = APPROVED`).
  - At `SECOND_DISTRICT`: `forwardToFinanceOrHold` (`FINANCE_REVIEW` or `BUDGET_HOLD`).
  - At `FINANCE`: `approveOrHold` (`APPROVED` or `BUDGET_HOLD`).

### Budget hold and resume (`ADMIN`)

When held (`T09`, `T13`, `T15`), `ApplicationWorkflowService.hold(...)` transitions to `BUDGET_HOLD` and records `budgetHoldResumeStatus` (`FINANCE_REVIEW` or `APPROVED`). `ADMIN` can call `POST /api/v1/applications/{id}/resume` (`T17`/`T18`), which re-runs `tryCommit` (for `APPROVED`) or `hasRemaining` (for `FINANCE_REVIEW`) and throws `422 BUDGET_INSUFFICIENT` if funds remain insufficient.

### Escalation (manual & scheduled)

- **Escalatables:** `SUBMITTED`, `FIELD_PENDING`, `DISTRICT_REVIEW`, `SECOND_REVIEW`, `FINANCE_REVIEW`, `BUDGET_HOLD`.
- **Manual (`POST /api/v1/applications/{id}/escalate`):** Allowed for `ADMIN`, `DISTRICT_OFFICER`, `FINANCE_APPROVER` within region scope; requires non-blank `comment` (`400 COMMENT_REQUIRED`).
- **Scheduled (`ApplicationEscalationScheduler`):** `@EnableScheduling` is active on `SubsidyGrantPlatformApplication`. Runs every `workflow.escalation-scan-ms` ms (default `3600000`), querying `findPendingBefore(ESCALATABLE, now - workflow.escalationDays)` (seeded `workflow.escalationDays = 7`) and calling `escalateOne` as `SYSTEM` (`actor = null`).
- **Behavior:** If `escalatedAt == null`, sets `escalatedAt = now`, increments `escalationCount`, records an `ESCALATE` history/audit note, and notifies `ADMIN` plus the current level's assignee/role.

### Status history and immutable audit trail

- **Status history (`application_status_history`):** Written in the same transaction for both transitions and non-transition notes (`ASSIGNMENT_PENDING`, `REASSIGN`, `ESCALATE`). `action` is truncated to 30 chars if longer.
- **Audit log (`audit_log`):** Written synchronously in the caller's transaction by `AuditService.record` (`ActorType.USER`) or `AuditService.recordSystem` (`ActorType.SYSTEM`, `actorRole = "SYSTEM"`, `actorId = null`, MDC `correlationId`).
  - `PiiMaskingUtil` masks `email` (`local[0] + "***@" + domain`) and `phone` (`X` prefix + last 4 digits) in `oldValue`/`newValue` JSONB payloads.
  - **Immutability (`D-17`, `INV-08`):** Every column on `AuditLog` is `updatable = false`; `V202611070007` grants only `SELECT, INSERT` to `gsdts_app`, revokes `UPDATE, DELETE, TRUNCATE`, and installs `BEFORE UPDATE OR DELETE` trigger `trg_audit_log_immutable` raising `'audit_log rows are immutable'`.

## Endpoints, validation, and error cases

All routes are under `/api/v1` and return `ApiResponse<T>` (except `DELETE /api/v1/applications/{id}`, which returns `204 No Content`).

| Method | Path | Purpose | Authorization | Validation / Error Notes |
|---|---|---|---|---|
| `POST` | `/applications` | Create (and optionally submit) application | `BENEFICIARY`, `ADMIN` | `schemeId`, `requestedAmount >= 0.01` required; `403` on cross-beneficiary; `409` on duplicate active app/ref; `422` on closed scheme/window/amount range or missing profile. |
| `POST` | `/applications/{id}/submit` | Submit a `DRAFT` application | Owner or `ADMIN` | `404` if not owner; `409` if not `DRAFT`. |
| `GET` | `/applications` | Scoped paginated list (`status`, `schemeId`, `beneficiaryId`, `search`) | Authenticated | Page size clamped `1..100`, sorted `createdAt DESC`. |
| `GET` | `/applications/queue` | Caller's actionable work queue | Authenticated | Sorted `pendingSince ASC`. |
| `GET` | `/applications/beneficiary/{beneficiaryId}` | List by beneficiary (scoped) | Authenticated | Uses same scope filter as `GET /applications`. |
| `GET` | `/applications/scheme/{schemeId}` | List by scheme (scoped) | Authenticated | Uses same scope filter as `GET /applications`. |
| `GET` | `/applications/{id}` | Get application detail | Role/scope view | `404` when outside caller view scope; response fields masked by role. |
| `GET` | `/applications/reference/{referenceNo}` | Lookup by reference number | Role/scope view | `404` if missing or outside view scope. |
| `GET` | `/applications/{id}/history` | Chronological status/note history | Role/scope view | Beneficiaries see stage changes + `publicRemark` only. |
| `GET` | `/applications/{id}/eligibility` | Per-criterion eligibility results | View scope + `canSeeScore` | Returns `[]` for beneficiaries and pre-report field officers. |
| `PUT` | `/applications/{id}` | Edit a `DRAFT` requested amount | Owner or `ADMIN` | `409 APPLICATION_NOT_DRAFT` if not draft; `422 AMOUNT_OUT_OF_RANGE`. |
| `DELETE` | `/applications/{id}` | Delete a `DRAFT` application | Owner or `ADMIN` | `204`; `409 APPLICATION_NOT_DRAFT` if not draft. |
| `POST` | `/applications/{id}/assign` | Assign/reassign field officer | `ADMIN` | `fieldOfficerId` required; `409` if not `SUBMITTED`/`FIELD_PENDING`; `422 INVALID_FIELD_OFFICER`. |
| `POST` | `/applications/{id}/resume` | Resume from `BUDGET_HOLD` | `ADMIN` | `409` if not `BUDGET_HOLD`; `422 BUDGET_INSUFFICIENT`. |
| `POST` | `/applications/{id}/escalate` | Manual escalation (`comment` body or param) | `ADMIN`, `DISTRICT_OFFICER`, `FINANCE_APPROVER` in scope | `400 COMMENT_REQUIRED` if blank; `403` if outside region; `409 INVALID_ESCALATION_STATE`. |
| `POST` | `/applications/{id}/field-report` | Multipart `report` JSON + `photos` (`<= 5`) | Assigned `FIELD_OFFICER` | Verified via `WorkflowSupport`; `400` on validation/`TOO_MANY_FILES`; `403` if unassigned; `409` if not `FIELD_PENDING`; `422` on visit date/amount. |
| `POST` | `/applications/{id}/decision` | Submit `APPROVE`/`REJECT`/`RETURN` decision | Scoped `DISTRICT_OFFICER` / `FINANCE_APPROVER` | Verified via `WorkflowSupport`; `403` for `ADMIN`, wrong region, or SoD (`SeparationOfDutiesException`); `409` on wrong status/`LEVEL_MISMATCH`; `400`/`422` on validation/business rules. |
| `GET` | `/audit` | Filtered paginated audit log (`referenceNo`, `entityType`, `entityId`, `actorId`, `from`, `to`) | `ADMIN` | `403 ACCESS_DENIED` for non-admin; size clamped `1..100`; sorted `occurredAt ASC, id ASC`. |

Centralized error mapping (`GlobalExceptionHandler`):
- `400`: `MethodArgumentNotValidException` (`VALIDATION_FAILED` + `fieldErrors`), `HttpMessageNotReadableException` (`MALFORMED_JSON`), `MethodArgumentTypeMismatchException` (`INVALID_PARAMETER`), `BadRequestException` (`COMMENT_REQUIRED`, `PUBLIC_REMARK_REQUIRED`, `TOO_MANY_FILES`, `BENEFICIARY_REQUIRED`).
- `403`: `AccessDeniedException`, `RegionScopeViolationException`, `SeparationOfDutiesException`, Spring `AccessDeniedException`.
- `404`: `ResourceNotFoundException`.
- `409`: `DuplicateResourceException`, `ResourceInUseException`, `ConcurrentModificationException`, `ConflictException` (`INVALID_STATUS_TRANSITION`, `LEVEL_MISMATCH`, `APPLICATION_NOT_DRAFT`, `INVALID_ESCALATION_STATE`), `DataIntegrityViolationException`, `ObjectOptimisticLockingFailureException`.
- `422`: `BusinessRuleException` (`SCHEME_NOT_OPEN`, `SCHEME_WINDOW_CLOSED`, `AMOUNT_OUT_OF_RANGE`, `PROFILE_REQUIRED`, `INVALID_FIELD_OFFICER`, `BUDGET_INSUFFICIENT`, `INVALID_VISIT_DATE`, `DECISION_NOT_ALLOWED`).
- `500`: Unhandled `Exception` (`INTERNAL_ERROR`, logs with MDC `correlationId`, no stack trace returned).

## Data, persistence, and migrations

- `V1__baseline.sql`: Baseline `public.application` table, `update_updated_at()` trigger, and initial indexes/roles/demo rows.
- `V202611070007__foundation_audit_schema.sql`: Creates `public.audit_log`, `public.api_client`, `public.shedlock`; sets `audit_log` grants/revokes for `gsdts_app` and creates `trg_audit_log_immutable`.
- `V202611190008__milestone2_workflow.sql`: Adds `eligibility_score`, `risk_tier`, `pending_since`, `escalated_at`, `escalation_count`, `decision_comment`, `acted_by`; creates `public.application_status_history`; seeds `workflow.escalationDays = 7`.
- `V202611200010__milestone3_workflow_hardening.sql`: Adds unique index `uq_eligibility_result_application_criterion` and `idx_application_escalation(escalated_at, pending_since)`.
- `V202611230011__m2_verification_workflow.sql`: Migrates `application` and `application_status_history` onto the 12-status §6.1 state machine; adds `region_id`, `approved_amount`, `assigned_field_officer_id`, `assigned_at`, `last_public_remark`, `budget_hold_resume_status`, `decided_at`; replaces `uq_application_active_beneficiary_scheme` partial unique index excluding `('AUTO_REJECTED', 'REJECTED', 'CLOSED', 'TERMINATED')`; creates `stored_file`, `beneficiary_document`, `field_report`, `field_report_photo`, `verification_step`, and `notification`; seeds `MP`/`MP-BPL`/`MP-VID`/`MP-IND` regions, demo staff users, and district budgets.
- `V202612010015__m4_lookup_indexes.sql`: Adds lookup index on `api_client(key_hash)` (used by API-key auth) alongside compliance milestone indexing.

## Tests

- `backend/src/test/java/com/govgrants/subsidygrant/application/service/ApplicationTransitionPolicyTest.java`: Unit tests verifying allowed spec transitions (`T02`, `T06`, `T14`, `T18`, `T20`), `409 ConflictException` for unlisted transitions, and zero exits from terminal statuses.
- `backend/src/test/java/com/govgrants/subsidygrant/verification/VerificationWorkflowIT.java` (with `WorkflowSupport.java`): Testcontainers/MockMvc integration tests covering low-risk district approval + budget commit, invalid region rejection on beneficiary creation, high-risk `SECOND_REVIEW` + `BR-SOD-1` blocking the same district officer + `FINANCE_REVIEW` `RETURN` rejection (`422`) + final approval, and rejection public-remark validation + unassigned field-officer / out-of-region `403` enforcement.
- `backend/src/test/java/com/govgrants/subsidygrant/audit/AuditImmutabilityTest.java` and `AuditImmutabilityIT.java`: Integration tests using PostgreSQL 15 + `SET LOCAL ROLE gsdts_app` proving `INSERT` succeeds while `UPDATE` and `DELETE` fail with permission/trigger errors.
