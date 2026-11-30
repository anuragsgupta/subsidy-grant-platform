# Platform Foundation Backend

## Purpose and scope

The foundation backend owns beneficiary self-registration and authentication, staff-user and role administration, region bindings, system settings, request identity, and shared API response/error handling. It also provides the actor context used by downstream services for authorization and audit attribution.

It does not own beneficiary profiles, application workflow, eligibility, verification, or disbursement business rules. Authentication is implemented with application-issued JWTs; Supabase Auth is not the identity provider.

## Implementation status

### Implemented

- Public beneficiary registration and login, plus an authenticated current-user endpoint.
- Stateless bearer-token authentication, role checks, region context, login lockout, and active-user checks on protected requests.
- Admin-managed staff users, single-role assignment, role-specific region-binding validation, and read-only role lookups.
- Region read and admin management endpoints, and admin-managed typed system settings with caching.
- Common success/error envelopes, field validation errors, correlation IDs, and centralized exception mapping.

### Partial or not implemented

- Refresh tokens and SSO are outside the current requirements scope; no server-side JWT revocation mechanism is implemented.
- Login does not check `AppUser.active`; active status is checked by the JWT filter on protected requests. An inactive account with valid credentials can therefore receive a token, but subsequent protected requests are rejected.
- Existing JWTs retain their role claim after an administrator changes a user's role. The filter reloads region IDs per request but does not reload the role; no token-revocation mechanism is present.
- User deletion currently checks `audit_log` references. Checks for workflow tables are TODOs, so the implementation does not yet enforce the full “no workflow or audit references” requirement.
- The default application configuration does not currently bind the documented environment-variable names to Spring datasource/JWT properties; see [Configuration and integrations](#configuration-and-integrations).

## Components and responsibilities

| Component | Responsibility | Source location |
|---|---|---|
| `AuthController` / request and response DTOs | Exposes registration, login, and current-user endpoints; validates request payloads and wraps responses. | `backend/src/main/java/com/govgrants/subsidygrant/auth/api/` |
| `AuthService` | Registers beneficiaries, authenticates credentials, tracks lockout state, audits login events, and builds the current-user response. | `backend/src/main/java/com/govgrants/subsidygrant/auth/service/AuthService.java` |
| `JwtService` | Signs and parses HS256 access tokens with subject, role, issue-time, and expiry claims. | `backend/src/main/java/com/govgrants/subsidygrant/auth/service/JwtService.java` |
| `JwtAuthFilter` / `UserStatusCache` | Validates bearer tokens, rejects inactive or missing users, installs Spring Security authentication and `ActorContext`, and caches active status for up to 60 seconds. | `backend/src/main/java/com/govgrants/subsidygrant/auth/filter/JwtAuthFilter.java`; `backend/src/main/java/com/govgrants/subsidygrant/auth/service/UserStatusCache.java` |
| `SecurityConfig` | Configures stateless security, public routes, CORS, BCrypt, and JSON 401/403 responses. | `backend/src/main/java/com/govgrants/subsidygrant/auth/config/SecurityConfig.java` |
| `UserController` / `UserService` | Provides admin staff-user management, including role/region assignment, status changes, and deletion. Mutations write audit entries. | `backend/src/main/java/com/govgrants/subsidygrant/user/api/UserController.java`; `backend/src/main/java/com/govgrants/subsidygrant/user/service/UserService.java` |
| `RoleController` / `RoleService` | Reads the seeded role catalog; no role mutation endpoints are exposed. | `backend/src/main/java/com/govgrants/subsidygrant/user/api/RoleController.java`; `backend/src/main/java/com/govgrants/subsidygrant/user/service/RoleService.java` |
| `RegionController` / `RegionService` | Reads regions for authenticated users and lets admins create or rename regions. The hierarchy is STATE → DISTRICT. | `backend/src/main/java/com/govgrants/subsidygrant/user/api/RegionController.java`; `backend/src/main/java/com/govgrants/subsidygrant/user/service/RegionService.java` |
| `SettingController` / `SettingService` / `SettingsCacheService` | Lets admins read and update seeded settings; validates values, records changes, and evicts cached values. | `backend/src/main/java/com/govgrants/subsidygrant/user/api/SettingController.java`; `backend/src/main/java/com/govgrants/subsidygrant/user/service/` |
| Shared response and error components | Defines API envelopes, pagination, correlation IDs, and centralized exception-to-HTTP mapping. | `backend/src/main/java/com/govgrants/subsidygrant/common/` |
| `AppUser`, `Role`, `UserRole`, `Region`, `UserRegion`, `SystemSetting` | Maps user credentials/status, role and region bindings, and platform settings to persistence. | `backend/src/main/java/com/govgrants/subsidygrant/auth/domain/`; `backend/src/main/java/com/govgrants/subsidygrant/user/domain/` |

## Main flow

1. A visitor submits `POST /api/v1/auth/register`. Bean Validation checks the request; `AuthService` checks case-insensitive username/email uniqueness and password character classes, hashes the password with BCrypt, activates the account, assigns the `BENEFICIARY` role, and records a system-attributed audit entry.
2. A user submits `POST /api/v1/auth/login`. The service checks the password, records login success/failure, updates failed-login and lockout fields, and issues a signed JWT. Failed-login thresholds and lock duration are read from system settings.
3. A client sends the JWT as `Authorization: Bearer …` to a protected endpoint. `JwtAuthFilter` verifies signature and expiry, checks user active status through a 60-second cache, reads current region IDs, then creates the Spring Security principal and request-scoped `ActorContext`.
4. Controllers enforce authentication and, where required, the `ADMIN` role; services perform business validation and persistence. User/region/setting mutations record audit entries. Responses use the shared envelope except `DELETE /api/v1/users/{id}`, which returns 204 with no body.

## API

All paths below are under `/api/v1`. Unless marked public, endpoints require a valid bearer token. Responses generally use `ApiResponse<T>`; paginated user results contain `PagedResponse<T>` in `data`.

| Method | Path | Purpose | Authorization | Request/response notes |
|---|---|---|---|---|
| `POST` | `/auth/register` | Register a beneficiary account. | Public | Validated `RegisterRequest`; 201 with `UserResponse`. The role and active state are assigned by the server. |
| `POST` | `/auth/login` | Authenticate and issue an access token. | Public | Validated `LoginRequest`; 200 with `TokenResponse` (`accessToken`, `tokenType`, `expiresAt`). |
| `GET` | `/auth/me` | Return the authenticated user's profile and region IDs. | Any authenticated user | 200 with `UserResponse`. |
| `POST` | `/users` | Create a staff user. | `ADMIN` | Requires user details, role ID, and region IDs; 201 with `UserResponse`. |
| `GET` | `/users` | Search and list staff users. | `ADMIN` | Optional `role`, `regionId`, `active`, `q`, `page`, `size`; page defaults to 0/20 and size is clamped to 1–100. `q` searches name/email. |
| `GET` | `/users/{id}` | Read a user. | `ADMIN` | UUID path ID; 404 when missing. |
| `PUT` | `/users/{id}` | Update a user's name and phone. | `ADMIN` | Email, username, ID, and `auth_user_id` are not editable here. |
| `PATCH` | `/users/{id}/status` | Activate or deactivate a user. | `ADMIN` | An admin cannot deactivate themselves; active-status cache is evicted. |
| `DELETE` | `/users/{id}` | Delete an unreferenced user. | `ADMIN` | 204 on success; currently checks audit references, with workflow-reference checks pending. |
| `PUT` | `/users/{id}/role` | Replace a user's role. | `ADMIN` | Role must exist; change is blocked while active field-pending assignments exist. |
| `PUT` | `/users/{id}/regions` | Replace a user's region bindings. | `ADMIN` | Validates role-specific binding rules; field-officer changes are blocked while active field assignments exist. |
| `GET` | `/users/{id}/roles` | List a user's assigned roles. | `ADMIN` | Returns a list of role responses. |
| `GET` | `/roles`, `/roles/{id}`, `/roles/name/{name}` | Read the role catalog. | Any authenticated user | Missing role lookups return 404. There are no role create/update/delete endpoints. |
| `GET` | `/regions?type=&parentId=`, `/regions/{id}` | List or read regions. | Any authenticated user | List supports optional type and parent filters. |
| `POST` | `/regions` | Create a STATE or DISTRICT. | `ADMIN` | 201; a DISTRICT must have an existing STATE parent. |
| `PUT` | `/regions/{id}` | Rename a region. | `ADMIN` | Region code/type are immutable after creation. No delete endpoint exists. |
| `GET` | `/settings` | Read system settings. | `ADMIN` | Returns the setting list. |
| `PUT` | `/settings/{key}` | Validate and update one setting. | `ADMIN` | Unknown keys return 404; successful changes are audited and evict the cache. |

## Data and persistence

- `app_user` stores username, email, password hash, active state, failed-login count, lock expiry, timestamps, and optimistic-lock version. `auth_user_id` remains nullable and is not client-settable.
- `user_role` and `user_region` are join tables. Although the database can represent multiple roles, the current user service assigns/replaces one role per user. Region bindings are persisted separately.
- `region` stores the two-level STATE → DISTRICT hierarchy. `system_setting` stores typed settings including `auth.maxFailedLogins` and `auth.lockMinutes`.
- The baseline schema is in `backend/src/main/resources/db/migration/V1__baseline.sql`; foundation auth/user tables and setting seeds are extended in `backend/src/main/resources/db/migration/V202611070001__foundation_auth_schema.sql`.
- `backend/src/main/resources/db/migration/V202611230011__m2_verification_workflow.sql` seeds demo officer/admin users for the development dataset; do not treat these fixed demo credentials as production provisioning.
- User, role, and region reads/writes use JPA repositories. User/region/settings mutation audit behavior is delegated to the audit slice.

## Validation, authorization, and errors

- Registration and staff-user creation validate username format/length, password length, full name, email, and optional phone. The service additionally requires at least one letter and one digit in passwords. Password hashes are never included in response DTOs.
- Registration assigns only `BENEFICIARY`; role and active fields are not accepted as registration DTO properties. Staff creation requires an existing role and validates region bindings: `ADMIN`/`BENEFICIARY` have none; `FIELD_OFFICER`/`DISTRICT_OFFICER` have exactly one district; `FINANCE_APPROVER` has one or more existing regions.
- Passwords use BCrypt strength 12. Login failures return a generic invalid-credentials message. The default seeded lockout settings are five failed attempts and a 15-minute lock; subsequent attempts during a lock do not extend it.
- Security is stateless; CSRF is disabled. Public routes are registration, login, OpenAPI/Swagger, and `/actuator/health`. Other requests require authentication. User, region, and settings admin operations perform explicit `ADMIN` checks.
- Validation and malformed requests map to 400; authentication to 401; authorization to 403; missing resources to 404; duplicates/resource-in-use/concurrency to 409; business rules to 422; lockout to 429; unexpected errors to 500. Error bodies use `ApiResponse`, include correlation IDs, and do not expose stack traces.
- Correlation IDs are read from `X-Correlation-Id`, generated when absent, placed in logging MDC, and returned in the response header.

## Configuration and integrations

Configuration names below are property/environment names only; no secret values belong in this document.

- `JwtService` requires `app.jwt.secret`; `app.jwt.expiration-minutes` defaults to 30. The HS256 signing key must be at least 256 bits.
- `SecurityConfig` reads `app.cors.allowed-origins`, defaulting to `http://localhost:5173`.
- Spring Boot datasource settings are conventionally `spring.datasource.url`, `spring.datasource.username`, and `spring.datasource.password`.
- `backend/.env.example` documents `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, and `JWT_SECRET`, but the repository currently has no default `application.yml` mapping these names to Spring properties. Spring Boot does not load a `.env` file automatically; deployment/local startup must explicitly export/map values (for example `DB_URL` → `SPRING_DATASOURCE_URL`, `JWT_SECRET` → `APP_JWT_SECRET`) or add application configuration.
- `backend/src/main/resources/application-dev.yml` currently contains Flyway ordering and SQL/debug logging only; it does not configure datasource credentials or the JWT secret.
- The database may be Supabase Postgres, but authentication is application-issued JWT rather than Supabase Auth. Supabase-specific storage is outside this foundation slice.

## Tests

Inspected; not run for this documentation change.

- `backend/src/test/java/com/govgrants/subsidygrant/auth/service/AuthServiceTest.java` — registration uniqueness, password failures, lockout, lock expiry, success reset.
- `backend/src/test/java/com/govgrants/subsidygrant/auth/service/JwtServiceTest.java` — claims, valid/expired/tampered token behavior.
- `backend/src/test/java/com/govgrants/subsidygrant/auth/api/AuthControllerTest.java` and `AuthControllerIT.java` — registration/login responses, duplicate accounts, protected-route 401/403 behavior, current-user lookup, lockout.
- `backend/src/test/java/com/govgrants/subsidygrant/user/service/UserServiceTest.java` — admin self-deactivation, active assignment guards, audit-referenced deletion, and invalid officer-region bindings.
- `backend/src/test/java/com/govgrants/subsidygrant/user/service/RegionServiceTest.java` — region hierarchy and parent validation.
- `backend/src/test/java/com/govgrants/subsidygrant/user/service/SettingsCacheServiceTest.java` — setting reads, parsing, and cache eviction.

## Documentation gaps and open questions

- The implementation does not reject inactive users at login; only protected requests check active status. This differs from `AC-AUTH-02.1` in `backend/docs/requirements.md`.
- The response's `expiresAt` is always calculated as 30 minutes in `AuthService`, while the JWT expiry uses configurable `app.jwt.expiration-minutes`; changing that property can make the response expiry disagree with the signed token.
- Role changes do not invalidate already-issued JWTs; the old role claim remains effective until token expiry. Decide whether this is acceptable or whether role changes should revoke/version tokens.
- `UserService` currently checks only `audit_log` references before deletion. Workflow-reference checks are TODOs and should be completed before claiming `AC-USR-01.6` is fully implemented.
- The later verification-workflow migration seeds demo ADMIN/officer accounts with a fixed development credential. Document a safe production bootstrap/rotation process and ensure demo credentials are not used in deployed environments.
- The `.env.example` names and actual Spring property names are not wired by a default application configuration, which can prevent a fresh backend from starting without manual environment mapping.

## Related documentation

- [Backend requirements](./requirements.md)
- [Foundation auth/user migration](../src/main/resources/db/migration/V202611070001__foundation_auth_schema.sql)
- [Baseline schema](../src/main/resources/db/migration/V1__baseline.sql)
