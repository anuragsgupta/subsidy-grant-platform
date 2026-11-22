# Three-Developer Parallel Implementation Prompts

Use separate clones/worktrees or VS Code windows. Before coding, each person runs `git switch -c <branch-name>` and keeps changes isolated to the files listed below. Do not edit another person's files.

## Shared baseline prompt (send to all three developers)

You are implementing the subsidy/grant platform in this repository. Preserve existing code and API behavior. The milestone deliverables are beneficiary management, application submission/eligibility scoring, and a role-routed verification/escalation workflow.

Architecture:
- Frontend: React 19, Vite, TanStack Query, React Router, Vitest in `frontend/`.
- Backend: Spring Boot 3, Java, Maven, PostgreSQL/Supabase in `backend/`.
- API base: `/api/v1` with `ApiResponse<T>` wrappers.
- Use existing domain, mapper, repository, service, security, audit, and test patterns.
- Verification levels: `FIELD`, `DISTRICT`, `FINANCE`.
- Roles: `BENEFICIARY`, `FIELD_OFFICER`, `DISTRICT_OFFICER`, `FINANCE_APPROVER`, `ADMIN`.
- Existing flow endpoints:
  - `POST /api/v1/applications/{id}/submit`
  - `POST /api/v1/applications/{id}/decision` with `{ action, comment }`
  - `POST /api/v1/applications/{id}/escalate?comment=...`
  - `GET /api/v1/applications/{id}/history`
- Actions: `APPROVE`, `REJECT`, `CLARIFICATION`, `ESCALATE`.
- Every workflow action requires a nonblank comment in the UI and API.
- Backend decisions and escalations must be role-protected and audit-recorded.
- Do not calculate eligibility or route applications in frontend code; render backend results.

Before finishing:
1. Run the smallest relevant tests, then frontend `pnpm test` and backend `./mvnw test` if possible.
2. Add or update tests for new behavior.
3. Run `git diff --stat`, `git diff --check`, and inspect your diff.
4. Never commit secrets or local environment files.
5. Report changed files, tests run, and unresolved blockers.

## Developer 1 prompt — Backend workflow and master data

Branch: `feature/milestone3-backend-workflow`

Implement and harden the Spring Boot core:
- Beneficiary CRUD and scheme master-data APIs.
- Application create/update/list/detail APIs.
- Submission-time eligibility evaluation and deterministic score persistence.
- Risk-tier and verification-level assignment using system settings.
- Mandatory-criterion auto rejection.
- Multi-level approve/reject/clarification/escalate transitions.
- Escalation count, escalation timestamp, pending-since, comments, and status history.
- Role authorization for field/district/finance decisions; allow ADMIN only for administration, not bypassing workflow unexpectedly.
- History and audit integration for every workflow action.
- Idempotent manual escalation and overdue scheduled escalation.
- Add Flyway seeds/test fixtures only if no existing migration covers the data.

Preferred areas:
- `backend/src/main/java/com/govgrants/subsidygrant/beneficiary/`
- `backend/src/main/java/com/govgrants/subsidygrant/scheme/`
- `backend/src/main/java/com/govgrants/subsidygrant/application/`
- `backend/src/main/java/com/govgrants/subsidygrant/eligibility/`
- `backend/src/main/java/com/govgrants/subsidygrant/audit/`
- `backend/src/test/`
- `backend/src/main/resources/db/migration/`

Do not change frontend source unless a backend contract change requires coordinated interface updates.

Acceptance checks:
- Beneficiary and scheme CRUD/list endpoints work and validate input.
- Submitting an application persists one eligibility result per criterion and a score.
- Mandatory failures reject automatically.
- LOW routes FIELD, MEDIUM routes DISTRICT, HIGH routes FINANCE.
- A wrong role receives 403.
- Approval/rejection/clarification/escalation create status history and audit entries.
- All tests pass or failures are documented.

## Developer 2 prompt — Beneficiary, scheme, and application UI

Branch: `feature/milestone3-core-ui`

Implement the React UI for master data and application entry:
- Beneficiary list, search within loaded page, detail, registration, and edit flows.
- Scheme list/detail and draft-criterion UI where supported.
- Application list, detail, draft creation, submission, eligibility summary, and status timeline.
- Shared loading, empty, error, and permission states.
- API mapping through the existing authenticated Axios client and `ApiResponse<T>` envelope.
- Do not synthesize eligibility, verification level, risk tier, or status transitions in UI code.

Preferred areas:
- `frontend/src/features/beneficiaries/`
- `frontend/src/features/schemes/`
- `frontend/src/features/applications/pages/ApplicationListPage.tsx`
- `frontend/src/features/applications/pages/SubmitApplicationPage.tsx`
- `frontend/src/features/applications/pages/ApplicationDetailPage.tsx`
- `frontend/src/features/applications/services/`
- `frontend/src/features/applications/types/`
- `frontend/src/features/applications/__tests__/`

Do not change backend workflow authorization or database files.

Acceptance checks:
- Forms validate required fields and show backend field errors.
- Submission calls `POST /applications/{id}/submit` and refreshes the application.
- Application detail renders the backend eligibility score, explanation, verification level, comment, and status history.
- Beneficiary/scheme pages handle 401/403/404/500 consistently.
- Vitest coverage includes list/detail/create/submission behavior.

## Developer 3 prompt — Verification queue, role workflows, and dashboards

Branch: `feature/milestone3-verification-ui`

Implement the field/district/finance verification experience:
- Verification queue filtered by status and verification level.
- Verification detail page showing applicant, scheme, grant amount, score, assigned level, and audit timeline.
- Required decision comment textarea.
- Approve, reject, clarification, and escalation actions.
- Disable actions when role, status, or comment is invalid.
- Role-specific dashboard entry points and quick actions.
- Make dedicated decision/escalation API calls; do not use the generic status patch endpoint for workflow decisions.
- Refresh TanStack Query state after every action.

Preferred areas:
- `frontend/src/features/applications/pages/VerificationQueuePage.tsx`
- `frontend/src/features/applications/pages/VerificationDetailPage.tsx`
- `frontend/src/features/applications/services/application.service.ts`
- `frontend/src/features/applications/services/workflow-adapter.ts`
- `frontend/src/features/dashboard/`
- `frontend/src/features/applications/__tests__/`

Do not change beneficiary/scheme CRUD pages or backend database code.

Acceptance checks:
- FIELD sees low-risk applications assigned to FIELD.
- DISTRICT sees medium-risk applications assigned to DISTRICT.
- FINANCE sees high-risk applications assigned to FINANCE.
- Approval/rejection/clarification/escalation sends a comment and dedicated endpoint.
- Wrong-role actions are disabled and backend 403 remains a visible error.
- Vitest coverage includes role routing and action success/failure.

# Merge prompt — run after all three branches are ready

Create a merge integration branch and merge in this order: Developer 1 backend, Developer 2 core UI, Developer 3 verification UI.

```bash
git switch main
git pull --ff-only
git switch -c integration/milestone3-core-workflow
git merge --no-ff feature/milestone3-backend-workflow
git merge --no-ff feature/milestone3-core-ui
git merge --no-ff feature/milestone3-verification-ui
```

Merge responsibilities:
1. Resolve contracts by source of truth: backend DTO/controllers plus `frontend/docs/BACKEND-API-MAPPING.md`.
2. Keep UI role and status behavior aligned with backend verification-level and transition rules.
3. Preserve the shared API client, auth context, route protection, audit, and test utilities.
4. Remove duplicate implementations rather than keeping parallel adapters.
5. Run a combined backend/frontend test pass.

Merge verification commands:

```bash
cd backend && ./mvnw test
cd ../frontend && pnpm test && pnpm build
cd ..
git diff --check
git --no-pager status --short
git --no-pager diff --stat
```

Manual workflow smoke test:
1. Start PostgreSQL/Supabase and the backend.
2. Start the frontend.
3. Log in with an ADMIN account and create a beneficiary and open scheme.
4. Create and submit a grant application.
5. Confirm the returned score, risk tier, and verification level.
6. Log in as the matching FIELD, DISTRICT, or FINANCE role.
7. Approve, reject, request clarification, or escalate with a comment.
8. Verify status history and audit logs show the actor, action, comment, and timestamp.

Only merge to main after both suites pass and the role smoke test completes.
