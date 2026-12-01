# Government Subsidy & Grant Disbursement Tracking System (GSDTS)

A full-stack application for managing government subsidy and grant disbursements.

## Project Structure

```
subsidy-grant-platform/
├── backend/        # Spring Boot 4.x REST API (Java 21)
│   ├── pom.xml
│   ├── mvnw
│   ├── src/
│   └── docs/       # requirements.md and design documents
│
├── frontend/       # React 19 + Vite + TypeScript SPA
│   ├── package.json
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│
├── .gitignore
└── README.md
```

## Documentation

- [Milestone 3 & 4 project report](docs/MILESTONE_3_4_REPORT.md)
- [Architecture overview](docs/m4/architecture.md)
- [Security, roles, API and audit logging](docs/m4/security-and-api.md)
- [Deployment, environment variables and tests](docs/m4/deployment-and-testing.md)

## Getting Started

### Backend

```bash
cd backend
cp .env.example .env        # fill in secrets
./mvnw spring-boot:run
```

The API will be available at `http://localhost:8080/api/v1`.

### Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

The UI will be available at `http://localhost:5173`. API calls to `/api/v1` are
proxied to the backend at `http://localhost:8080` by Vite, so no backend URL is
needed in the browser. Set `VITE_API_BASE_URL` in `frontend/.env` only when the
frontend is hosted separately from the API.

### Demo logins

Flyway seeds demo accounts (Madhya Pradesh: districts Bhopal `MP-BPL`, Vidisha `MP-VID`, Indore `MP-IND`):

| Username | Password | Role | Scope |
|---|---|---|---|
| `beneficiary`, `priya` | `Beneficiary123` | Beneficiary | own profile |
| `fo_bhopal`, `fo_vidisha` | `Officer123` | Field officer | one district |
| `do_bhopal`, `do_bhopal2`, `do_vidisha`, `do_vidisha2` | `Officer123` | District officer | one district (two per district for high-risk second review) |
| `finance` | `Officer123` | Finance approver | state `MP` (all districts) |
| `admin` | `Officer123` | Administrator | global |

These are demo credentials only and must be replaced before any real deployment.

### Verification workflow (Milestone 2)

`DRAFT → SUBMITTED →` eligibility scoring and risk tier `→ FIELD_PENDING` (auto-assigned field officer)
`→ DISTRICT_REVIEW →` LOW: `APPROVED` · MEDIUM: `FINANCE_REVIEW → APPROVED` · HIGH: `SECOND_REVIEW → FINANCE_REVIEW → APPROVED`.
Insufficient budget parks the application in `BUDGET_HOLD` (admin resumes). The transition table lives in
`ApplicationTransitionPolicy`; every change goes through `ApplicationWorkflowService`.

Uploads (documents, field photos) go to Supabase Storage via its S3 API and fall back to `backend/uploads/`
when storage is unavailable.

## Requirements

See [`backend/docs/requirements.md`](backend/docs/requirements.md) for the full system specification.
