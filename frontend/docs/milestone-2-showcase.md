# Milestone 2 frontend showcase

## Routes/pages

- `/milestone-2` — navigation-accessible live API walkthrough and latest application status.
- `/admin/beneficiaries` — beneficiary list and client-side search within the loaded page.
- `/admin/beneficiaries/new` — register a beneficiary.
- `/admin/beneficiaries/:id` — view and edit beneficiary profile.
- `/schemes` and `/schemes/:id` — scheme catalogue, grant limits, dates, status and any rules/templates returned.
- `/applications/new` — select beneficiary and open scheme, enter requested amount, submit, and advance a returned DRAFT to SUBMITTED through the status API.
- `/applications` and `/applications/:id` — application register, current status, eligibility result placeholders and accessible audit events.
- `/verification` and `/verification/:id` — status/level filters, application detail and UI-gated status actions.

All routes remain under the existing authenticated `AppShell`/`ProtectedRoute`. Sidebar role filtering follows existing conventions; backend authorization remains authoritative.

## Required API endpoints

Configure `VITE_API_BASE_URL` to the backend `/api/v1` base. The experience calls `GET/POST /beneficiaries`, `GET/PUT /beneficiaries/{id}`, `GET /schemes`, `GET /schemes/{id}`, `GET/POST /applications`, `GET /applications/{id}`, `POST /applications/{id}/submit`, `POST /applications/{id}/decision`, `POST /applications/{id}/escalate`, `GET /applications/{id}/history`, and administrator-only `GET /audit?referenceNo=...`. Exact request/response notes are in [BACKEND-API-MAPPING.md](BACKEND-API-MAPPING.md).

## Example test flow

1. Sign in with an authorized account and open `/milestone-2`.
2. Register a beneficiary through the Beneficiaries link (or choose an existing record).
3. Choose an OPEN scheme and review its status and grant limits.
4. Submit a request amount between those backend-provided limits.
5. Submit the DRAFT to trigger backend eligibility evaluation and routing. Follow the confirmation to application detail to review its score, tier, verification level, and status.
6. Open Verification. Authorized staff can use decision and escalation actions. The backend validates every transition and comment. Application status history is available from `GET /applications/{id}/history`.

Sample data identifiers are environment-specific. Use the beneficiary and scheme IDs returned by the live API; no identifiers or mock dataset are hardcoded.

## Tests

From `frontend/`, run `npm test` for Vitest. `npm run build` performs TypeScript project checks and the Vite production build. Focused examples cover service calls/envelope errors, beneficiary registration/list UI, application submission/status service, workflow action gating, and eligibility status/score rendering.

## Finalized backend contract

- The standard success envelope and paged response match `frontend/src/types/api.types.ts` and the existing API client.
- Application detail includes `eligibilityScore`, `riskTier`, `verificationLevel`, `decisionComment`, `pendingSince`, and escalation fields.
- Submission uses `POST /applications/{id}/submit`; it evaluates beneficiary/scheme criteria and returns the routed status and verification level.
- Decisions use `POST /applications/{id}/decision` with `APPROVE`, `REJECT`, `CLARIFICATION`, or `ESCALATE` and a required comment.
- Escalation uses `POST /applications/{id}/escalate?comment=...` and application history uses `GET /applications/{id}/history`.
- Routing and eligibility thresholds are backend configuration and are not duplicated by the frontend. The UI only renders the returned score, tier, level, status, comment, and history.
- Error details may include `fieldErrors`; 401 redirects through the shared client, 403 displays permission state, and other API failures display retry/error feedback.