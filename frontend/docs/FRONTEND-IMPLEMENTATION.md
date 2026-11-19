# Frontend Implementation

## Implemented pages

- Professional responsive application shell with desktop sidebar, mobile navigation, breadcrumbs, notifications placeholder, profile menu and logout.
- Live dashboard backed by scheme, user, application and audit APIs where available. No financial or government expenditure figures are fabricated.
- Scheme list, search, status filter, pagination, create, edit and status management using `SchemeController` contracts.
- User list, search, role and active filters, pagination, create, activate/deactivate, role lookup and region lookup using `UserController`, `RoleController` and `RegionController` contracts.
- Region hierarchy list and region creation using `RegionController`.
- Audit log table with entity/reference/date filters and pagination using `AuditController`; sensitive value payload and IP fields are omitted.
- Application and beneficiary register pages backed by their real list endpoints.
- System settings management using `SettingController`.
- Coming-soon preview states for eligibility, verification, disbursements and other unfinished modules.

## Component architecture

Reusable components include `PageHeader`, `StatusBadge`, `LoadingState`, `EmptyState`, `ErrorState`, shadcn `Card`, `Button`, `Input`, `Select`, and `Dialog` components. Domain types live in `src/types/backend.ts`; HTTP integration is centralized in `src/services/domain.service.ts` and uses the existing `apiClient` and authentication context.

## API integration

The application uses `VITE_API_BASE_URL` from `.env.example`. The existing Axios interceptor attaches the stored JWT, unwraps `ApiResponse.data`, normalizes backend failures to `ApiError`, and redirects to login on 401. 403 responses are displayed through normal API error handling.

## Demonstration data

No financial metrics or illustrative government expenditure are presented. Dashboard totals are live API results only. If a service is unavailable or unauthorized, the dashboard leaves metrics at zero or unavailable and does not claim demonstration figures.

## Unsupported modules

- Eligibility: no controller or endpoint inspected.
- Verification: no verification workflow controller inspected.
- Disbursement: no disbursement controller inspected.
- Compliance: no compliance controller inspected.
- Analytics: no aggregate analytics endpoint inspected.

These screens are navigation previews only and do not trigger fake API calls.

## Running

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Set `VITE_API_BASE_URL=http://localhost:8080/api/v1` and start the Spring Boot backend on port 8080.

```bash
npm run test
npm run build
npm run lint
```

## Verification

Run the commands above after starting the backend. Verify public login/register, JWT hydration, protected route behavior, admin-only navigation, scheme CRUD and status operations, user status/role/region operations, region creation, audit filtering and the no-request preview states.
