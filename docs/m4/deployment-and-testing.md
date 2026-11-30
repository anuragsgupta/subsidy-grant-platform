# Deployment and testing

## Environment variables (backend)

Copy `backend/.env.example` to `backend/.env` (git-ignored) and fill it in.

| Variable | Required | Purpose |
|---|---|---|
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | yes | Postgres JDBC connection (Supabase) |
| `JWT_SECRET` | yes | HS256 signing secret, at least 256 bits |
| `PII_ENCRYPTION_KEY` | yes | AES-256-GCM key for bank account numbers |
| `NATIONAL_ID_HASH_KEY` | yes | HMAC key for national id hashes |
| `CORS_ALLOWED_ORIGINS` | yes | comma-separated browser origins allowed to call the API |
| `STORAGE_ENDPOINT`, `STORAGE_ACCESS_KEY`, `STORAGE_SECRET_KEY`, `STORAGE_BUCKET`, `STORAGE_REGION` | no | Supabase Storage (S3 API); without them files go to `STORAGE_LOCAL_DIR` |
| `STORAGE_LOCAL_DIR` | no | local file fallback (default `./uploads`, `/app/uploads` in Docker) |
| `COMPLIANCE_REMINDER_DAYS` | no | reminder window before a milestone is due (default 7) |

Frontend: `VITE_API_BASE_URL` (default `/api/v1`), `VITE_BACKEND_URL` (Vite dev proxy target).

## Run locally

```bash
./start-backend.sh                 # Java 21, loads backend/.env, http://localhost:8080 (Swagger: /swagger-ui.html)
cd frontend && npm ci && npm run dev   # http://localhost:5173, /api proxied to the backend
```

## Docker

```bash
cp backend/.env.example backend/.env      # fill in; never commit
docker compose up --build                 # UI http://localhost:8081, API http://localhost:8080
```

- `backend/Dockerfile`: multi-stage (JDK 21 build, JRE 21 runtime), runs as non-root user `app`, uploads in volume `uploads`.
- `frontend/Dockerfile`: Node build, nginx serves the SPA and proxies `/api/` to `backend:8080` (same origin, so CORS is not involved for the bundled UI).
- The database is not part of the compose file; `DB_URL` points at Supabase (or any Postgres 15+). Flyway migrates on startup.
- Run a single backend instance: the compliance/escalation schedulers have no distributed lock yet.

## Tests

| What | Command |
|---|---|
| Backend unit tests | `cd backend && JAVA_HOME=/path/to/jdk-21 ./mvnw test` |
| Backend unit + integration tests (Testcontainers, needs Docker) | `cd backend && ./mvnw verify` |
| Frontend tests | `cd frontend && npm test` |
| Frontend lint / type-check + build | `npm run lint`, `npm run build` |

Integration tests (`*IT.java`) start `postgres:15`, apply all migrations and drive the API through MockMvc with the
seeded demo users (`admin`, `do_bhopal`, `fo_bhopal`, `finance`, `beneficiary`). `RoleAccessIT` covers 401/403 and API keys;
`DisbursementWorkflowIT` / `VerificationWorkflowIT` cover the workflow and its audit trail.

CI (`.github/workflows/ci.yml`) runs `mvnw verify` on Java 21 and `npm ci && lint && test && build` on Node 22
for pushes to `main` and pull requests.
