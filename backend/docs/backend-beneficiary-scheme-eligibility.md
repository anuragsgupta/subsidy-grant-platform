# Beneficiary, Scheme, and Eligibility Backend

## Purpose and scope

This backend area owns beneficiary profile and document operations, scheme master data and draft eligibility criteria, live eligibility previews, and the submission-time eligibility evaluator. It does not own application state transitions or payment/disbursement behavior, except that application submission invokes the evaluator and persists each criterion result.

## Implementation status

### Implemented

- Beneficiary create, own-profile retrieval, scoped listing, get/update/delete operations, and document upload/list operations.
- Beneficiary data used for eligibility: date of birth, annual income, land holdings, house area, gender, social category, disability, beneficiary type, and region code.
- Scheme create/list/get/update/status/delete operations and criterion list/add/delete operations.
- Eligibility preview for the logged-in beneficiary across open schemes whose application window contains the current India-time date.
- Pure weighted eligibility evaluation with inclusive `BETWEEN`, `IN`/`NOT_IN`, numeric, enum, string, and boolean comparisons.
- Automatic mandatory-criterion failure detection and round-half-up weighted scoring.
- Persistence of one submission-time `eligibility_result` row per criterion.

### Partial or mismatched behavior

- The implementation currently stores an editable `identityReference`, not the requirements' HMAC-hashed national ID and masked-ID response model.
- Scheme and criterion APIs are authenticated through the global login requirement, but the scheme mutation methods do not all call `CurrentActor.requireRole(..., ADMIN)`. This is a concrete authorization gap rather than an implemented ADMIN-only rule.
- The live preview endpoint is `GET /api/v1/beneficiaries/me/eligibility`; it is not the requirements' proposed `POST /api/v1/schemes/{id}/eligibility-check`.
- The preview includes numeric scores and criterion results. The requirements leave beneficiary visibility of scores as an open question and in one section prohibit the preview from revealing them.
- Scheme status changes do not implement the full activation readiness state machine or validation described in the requirements. The current service assigns any requested `SchemeStatus` directly.
- Scheme update does not implement the requirements' status-dependent editable-field restrictions.
- Criterion update (`PUT`) and threshold/type combination validation are required in `requirements.md` but are not implemented in the current controller/service.
- Beneficiary update, create, and delete behavior does not match all requirement details for past date bounds, full national-ID/bank fields, masked identity fields, versioned updates, or profile application-history endpoints.

## Components and responsibilities

| Component | Responsibility | Source location |
|---|---|---|
| `BeneficiaryController` | Beneficiary profile/document REST entry points and paging/scope handling | `src/main/java/com/govgrants/subsidygrant/beneficiary/api/BeneficiaryController.java` |
| `BeneficiaryService` | Beneficiary registration, lookup, update, deletion, and region validation | `src/main/java/com/govgrants/subsidygrant/beneficiary/service/BeneficiaryService.java` |
| `BeneficiaryAccessService` | Own-profile, scoped-officer, and ADMIN beneficiary access checks | `src/main/java/com/govgrants/subsidygrant/beneficiary/service/BeneficiaryAccessService.java` |
| `BeneficiaryDocumentService` | Document upload/listing and document-file access | `src/main/java/com/govgrants/subsidygrant/beneficiary/service/BeneficiaryDocumentService.java` |
| `Beneficiary` | Persisted beneficiary profile and eligibility attributes | `src/main/java/com/govgrants/subsidygrant/entity/Beneficiary.java` |
| `SchemeController` | Scheme and draft criterion REST entry points | `src/main/java/com/govgrants/subsidygrant/scheme/api/SchemeController.java` |
| `SchemeService` | Scheme CRUD/status operations and draft-only criterion changes | `src/main/java/com/govgrants/subsidygrant/scheme/service/SchemeService.java` |
| `Scheme` | Persisted scheme window, grant range, and status | `src/main/java/com/govgrants/subsidygrant/entity/Scheme.java` |
| `SchemeCriterion` | Persisted scheme attribute/operator/threshold/weight rule | `src/main/java/com/govgrants/subsidygrant/scheme/domain/SchemeCriterion.java` |
| `EligibilityEvaluator` | Pure weighted rule evaluation and failed-mandatory detection | `src/main/java/com/govgrants/subsidygrant/eligibility/service/EligibilityEvaluator.java` |
| `EligibilityPreviewService` | Non-persisting preview across open, in-window schemes | `src/main/java/com/govgrants/subsidygrant/eligibility/service/EligibilityPreviewService.java` |

## Main flow

1. A beneficiary or ADMIN calls beneficiary registration. A beneficiary request is linked to the logged-in user; an ADMIN may supply a `userId`. The service rejects duplicate identity references and duplicate user links.
2. The service validates a supplied region code against `regionRepository` and persists the beneficiary profile, including eligibility attributes.
3. An authenticated beneficiary calls `/api/v1/beneficiaries/me/eligibility`. The service resolves the beneficiary profile and all open schemes currently in their application window.
4. `EligibilityEvaluator` creates each criterion result by reading the matching beneficiary attribute, applying the operator, awarding the criterion weight on pass, and marking the outcome for auto-rejection if a mandatory criterion fails.
5. The preview returns a scheme ID/code/name, numeric score, `eligible` flag, and per-criterion result; it writes no eligibility or application rows.
6. When an application is submitted, application code loads the beneficiary and scheme criteria, calls `EligibilityEvaluator`, stores the weighted score on the application and one `eligibility_result` row per criterion. Mandatory failures set `AUTO_REJECTED`; the application flow and routing are documented outside this workstream.

## API

| Method | Path | Purpose | Authorization | Request/response notes |
|---|---|---|---|---|
| `POST` | `/api/v1/beneficiaries` | Register a beneficiary | BENEFICIARY or ADMIN | Beneficiary is linked to caller; ADMIN may send `userId`. Returns 201 and `ApiResponse<BeneficiaryResponse>`. |
| `GET` | `/api/v1/beneficiaries/me` | Own beneficiary profile | BENEFICIARY | 404 when no profile exists. |
| `GET` | `/api/v1/beneficiaries/me/eligibility` | Live eligibility preview | BENEFICIARY | Returns list of `SchemeEligibility`, including numeric score and criterion results. |
| `GET` | `/api/v1/beneficiaries` | List beneficiaries | ADMIN, DISTRICT_OFFICER, FINANCE_APPROVER, FIELD_OFFICER | ADMIN sees all; other roles use region/scope filtering. Pagination defaults to page 0 and size 20; maximum size is 100. |
| `GET` | `/api/v1/beneficiaries/{id}` | Get beneficiary | Object access check | Own profile, assigned field applications, region scope, or ADMIN. Unauthorized/non-owner records are reported as 404 by `BeneficiaryAccessService`. |
| `GET` | `/api/v1/beneficiaries/region/{regionCode}` | List by region | ADMIN | Paginated. |
| `GET` | `/api/v1/beneficiaries/type/{type}` | List by beneficiary type | ADMIN | Paginated; `type` is `INDIVIDUAL`, `ORGANIZATION`, or `BUSINESS`. |
| `PUT` | `/api/v1/beneficiaries/{id}` | Update profile | Owner or ADMIN | Bean validation applies; identity reference uniqueness is rechecked. |
| `DELETE` | `/api/v1/beneficiaries/{id}` | Delete beneficiary | ADMIN | No in-service application guard is currently present before deletion. |
| `POST` | `/api/v1/beneficiaries/{id}/documents` | Upload document | Owner or ADMIN edit access | Multipart `file` plus optional `documentType`; PDF/JPEG/PNG and maximum 5 MB. |
| `GET` | `/api/v1/beneficiaries/{id}/documents` | List documents | Beneficiary view access | Returns document metadata, not storage keys or raw files. |
| `POST` | `/api/v1/schemes` | Create scheme | Authenticated; no explicit role check in controller/service | Intended ADMIN-only behavior. Returns 201 and `ApiResponse<SchemeResponse>`. |
| `GET` | `/api/v1/schemes` | List schemes | Authenticated | Optional `status` filter and pagination. |
| `GET` | `/api/v1/schemes/{id}` | Get scheme | Authenticated | Returns scheme data. |
| `GET` | `/api/v1/schemes/code/{code}` | Get scheme by code | Authenticated | 404 if absent. |
| `GET` | `/api/v1/schemes/{id}/criteria` | List criteria | Authenticated | Ordered by criterion creation timestamp. |
| `POST` | `/api/v1/schemes/{id}/criteria` | Add criterion | Authenticated; no explicit role check | Only DRAFT; maximum 20 criteria; weight 1–100. |
| `DELETE` | `/api/v1/schemes/{id}/criteria/{criterionId}` | Delete criterion | Authenticated; no explicit role check | Only DRAFT; criterion must belong to the scheme. |
| `PUT` | `/api/v1/schemes/{id}` | Update scheme | Authenticated; no explicit role check | Intended ADMIN-only behavior; validates date and grant ranges. |
| `PATCH` | `/api/v1/schemes/{id}/status` | Change scheme status | Authenticated; no explicit role check | Directly stores the supplied status; no status-transition validation in the service. |
| `DELETE` | `/api/v1/schemes/{id}` | Delete scheme | Authenticated; no explicit role check | 409 when the scheme has associated applications. |

All listed endpoints use the common `ApiResponse<T>` success/error envelope and the global authenticated-request filter. Paged lists use `PagedResponse<T>`.

## Data and persistence

- `public.beneficiary` contains profile fields and eligibility attributes, and is linked to `app_user` by nullable unique `user_id`.
- `public.scheme` stores name/code, application window, grant amount range, and status. `V1__baseline.sql` establishes the baseline tables and seeds demo data.
- `V202611070004__scheme_eligibility_schema.sql` adds `scheme_criterion` and eligibility attributes. It adds weighted criteria with attribute/operator/threshold/weight/mandatory/description fields and adds `eligibility_result`.
- `V202611240014__beneficiary_house_area_and_criteria.sql` adds `house_area_sqft`, adds `HOUSE_AREA` to the criterion attribute constraint, and seeds criteria for existing demo schemes.
- `eligibility_result` is append-only by migration grants and stores `application_id`, `criterion_id`, pass state, awarded points, and beneficiary value.
- Scheme criteria reference a scheme with cascade deletion. Eligibility results reference criteria with `ON DELETE RESTRICT`.

## Validation, authorization, and errors

- Global security requires authentication except auth, OpenAPI, and health paths.
- Beneficiary creation requires a beneficiary type and full name; identity reference is required and unique.
- Annual income, land holding, and house area accept only non-negative values.
- Scheme names/codes and dates/ranges are validated by DTO and service rules. Duplicate scheme codes return a duplicate-resource error; invalid date or amount ranges use `INVALID_DATE_RANGE` or `INVALID_AMOUNT_RANGE`.
- Criterion weight is validated from 1 through 100, threshold is nonblank with length at most 200, attribute/operator are required, and description is at most 500 characters.
- A scheme may have at most 20 criteria, and criteria can be changed only while the scheme status is `DRAFT`.
- Eligibility null beneficiary values fail their criterion. `matches` failures and parse failures also fail the criterion rather than throwing.
- Numeric comparisons use `BigDecimal`; enum/string comparisons are case-insensitive. `BETWEEN` bounds are inclusive. `IN`/`NOT_IN` compare comma-separated threshold items case-insensitively.
- The score is `roundHalfUp(100 * passed weights / total weights)`, or 0 when the scheme has no criteria.
- A failed mandatory criterion sets `autoRejected=true`; no submission-time route or tier is assigned for that application in the eligibility handoff.

## Configuration and integrations

- Age is calculated in the `Asia/Kolkata` zone from date of birth.
- Live previews use the current India-time date.
- Application submission also uses `Asia/Kolkata` for scheme window checks.
- Document storage uses the storage configuration and Supabase/local-disk fallback implemented in the storage domain; the document service does not expose storage keys.
- No external beneficiary-registry integration is called by the current implementation.

## Tests

- [EligibilityEvaluatorTest](../src/test/java/com/govgrants/subsidygrant/eligibility/service/EligibilityEvaluatorTest.java) is inspected. It covers weighted pass scoring, inclusive `BETWEEN`, null values, `HOUSE_AREA`, and missing house-area mandatory failure.
- No dedicated beneficiary or scheme controller/service test files covering these domains were found in the inspected test tree.
- Tests are inspected but not run for this documentation update.

## Documentation gaps and open questions

- `scheme_criterion` migration and Java code support `HOUSE_AREA`, while older requirements text lists only AGE, income, land, gender, social category, disability, beneficiary type, and region. Source code and migration win for current behavior, but requirements should be reconciled.
- The requirements require ADMIN-only scheme mutations, criterion update, status transition validation, activation readiness checks, and criterion threshold validation; these are not implemented in the current source.
- Beneficiary persistence still uses `identity_reference`, and the code does not implement the requirements' HMAC hashed national ID or masked response fields.
- The live eligibility preview reveals numeric score and criterion breakdown, while [requirements.md](./requirements.md) has conflicting visibility guidance and an open question.
- The requirements specify a `POST /schemes/{id}/eligibility-check`; the implementation instead exposes `GET /beneficiaries/me/eligibility` across all open schemes.
- [milestone-2-backend-integration.md](./milestone-2-backend-integration.md) describes legacy application statuses and routing details that do not match the current application state model; application workflow should be reconciled separately.
- DELETE beneficiary behavior is documented in requirements as 409 if applications exist, but the current service deletes a beneficiary directly. Database foreign keys may prevent deletion, but the API should provide an explicit business rule.

## Related documentation

- [Requirements](./requirements.md)
- [Milestone 2 Backend Integration](./milestone-2-backend-integration.md)
- [Platform Foundation](./backend-foundation.md)
