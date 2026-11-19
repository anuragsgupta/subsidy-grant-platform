# Frontend/backend API mapping

Frontend calls use the shared authenticated Axios client. Its base URL is `VITE_API_BASE_URL`; configure it with the backend API root so the backend `/api/v1` prefix is included. The client attaches the bearer token, unwraps the standard `ApiResponse<T>.data`, normalizes errors as `ApiError`, redirects on 401, and preserves field validation messages.

## Milestone 2 endpoints currently implemented

| UI operation | Method and path (relative to `/api/v1`) | Contract |
|---|---|---|
| List beneficiaries | `GET /beneficiaries?page=0&size=100` | `PagedResponse<BeneficiarySummary>`; backend currently supports pagination only, not text search. UI filters the returned page locally. |
| Beneficiary detail | `GET /beneficiaries/{id}` | `BeneficiaryResponse` |
| Register beneficiary | `POST /beneficiaries` | `CreateBeneficiaryRequest` → `BeneficiaryResponse` |
| Update beneficiary | `PUT /beneficiaries/{id}` | `UpdateBeneficiaryRequest` → `BeneficiaryResponse` |
| List schemes | `GET /schemes?page=0&size=100` | `PagedResponse<SchemeSummaryResponse>` |
| Scheme detail | `GET /schemes/{id}` | `SchemeResponse` |
| List applications | `GET /applications?page=0&size=100` | `PagedResponse<ApplicationSummaryResponse>` |
| Create application | `POST /applications` | `{beneficiaryId, schemeId, referenceNo, requestedAmount, status?}` → `ApplicationResponse` |
| Submit application | `POST /applications/{id}/submit` | Evaluates criteria and routes to FIELD, DISTRICT, or FINANCE |
| Decide application | `POST /applications/{id}/decision` | `{action, comment}`; actions are `APPROVE`, `REJECT`, `CLARIFICATION`, or `ESCALATE` |
| Escalate application | `POST /applications/{id}/escalate?comment=...` | Idempotently records escalation for a pending application |
| Application history | `GET /applications/{id}/history` | Ordered status/action history |
| Configure scheme criteria | `GET/POST/DELETE /schemes/{id}/criteria[/{criterionId}]` | Draft-scheme criterion configuration |
| Change application status | `PATCH /applications/{id}/status` | `{status}` → `ApplicationResponse`; retain for generic transitions only |
| Admin audit search | `GET /audit?referenceNo=...&page=0&size=100` | `PagedResponse<AuditLogResponse>`; endpoint is ADMIN-only |

Success responses are Spring `ApiResponse<T>` envelopes with `data`; paginated payloads use `content`, `currentPage`, `pageSize`, `totalElements`, `totalPages`, and `last`. Delete returns 204. Existing client handles 401 globally and callers render 403/404/500/validation failures through shared query/error states and `ApiError`.

## Contract behavior and UI rules

The frontend does not calculate eligibility, risk tier, verification level, or status transitions. It renders `eligibilityScore`, `riskTier`, `verificationLevel`, `decisionComment`, and status history returned by the backend. Submission and decision actions call the dedicated workflow endpoints and rely on server-side validation and authorization.

Scores use `roundHalfUp(100 * passedWeight / totalWeight)`. LOW is score at least 75 and amount at most 50000, routing to FIELD; MEDIUM is score at least 50 and amount at most 200000 but not LOW, routing to DISTRICT; all remaining combinations route to FINANCE. Thresholds are read from system settings.

Beneficiary API does not support a text search query. Local search covers only the loaded page. Scheme and beneficiary pages display backend-returned fields and do not synthesize missing eligibility or template data.