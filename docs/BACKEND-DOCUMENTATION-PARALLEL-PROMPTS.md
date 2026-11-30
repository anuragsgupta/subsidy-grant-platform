# Backend Documentation Parallel Prompts

Use this guide to split a backend documentation-only pass across four team members. Each member works on a separate branch and publishes that branch for review. The deliverables are Markdown documentation; application code, tests, migrations, configuration, and generated files must remain unchanged.

## Team workflow

1. Assign one member to each workstream below. Do not have two members edit the same documentation file.
2. Before creating or editing any file, each member checks the repository and creates a new branch. If the checkout has unrelated changes, do not switch branches in that checkout or include those changes: use a clean clone or a dedicated worktree instead.
3. Each member inspects the backend implementation and existing documentation, records documentation gaps, then creates the scoped Markdown deliverables.
4. Review the diff to confirm that only the assigned Markdown files changed. Publish the branch with `git push -u origin <branch-name>` and share the branch name and a short summary with the team. Do not merge directly into the default branch.
5. Integrate and resolve any cross-document overlap only after all four branches have been reviewed.

Suggested branch setup, from a clean checkout:

```bash
git status --short --branch
git switch -c docs/backend-<workstream>
```

If `git status` shows pre-existing work, stop and use a clean worktree or clone. Do not stash, discard, stage, or commit another contributor's changes.

## Shared prompt

Copy this prompt for each member and fill in the workstream fields below.

> You are documenting the backend of the Subsidy Grant Platform. This is a documentation-only task.
>
> **Workstream:** `<workstream name>`
>
> **Assigned backend areas:** `<packages / responsibilities>`
>
> **Allowed output files:** `<exact Markdown files under backend/docs/>`
>
> **Branch name:** `<branch name>`
>
> First inspect `git status --short --branch`. Before inspecting implementation details for the purpose of writing docs or creating/editing any file, switch to a new branch named above. If the checkout contains pre-existing changes, do not switch in that checkout; use a clean clone or dedicated worktree. Never include or disturb unrelated work.
>
> Inspect the assigned implementation and relevant existing documents, especially `backend/docs/requirements.md`, `backend/docs/milestone-2-backend-integration.md`, and the applicable Flyway migrations. Identify missing, incomplete, or contradictory documentation for your assigned area. Document only behavior supported by the current source, tests, migrations, or configuration. Clearly label unknowns and discrepancies; do not guess.
>
> Create or update only the Markdown files listed as allowed output files. Do not modify Java/Kotlin/source code, tests, build files, application configuration, environment files, migrations, generated output, or documentation outside your assigned files. Do not expose secrets, credentials, personal data, or `.env` values. Do not claim that tests or runtime behavior were verified unless you actually ran the relevant checks.
>
> Use the documentation template below where applicable. Keep API paths, method names, role names, status values, and database references exact. Distinguish implemented behavior from requirements or future work, and link to related documents with relative paths.
>
> Before publishing, run `git diff --check`, inspect `git status --short`, and inspect the complete diff. Confirm that only your allowed Markdown files changed. Then publish the branch using `git push -u origin <branch-name>`. Do not merge it. Report the branch name, files created/updated, documentation gaps found, and any unresolved questions.

## Workstream assignments

### Member 1 — Platform foundation, authentication, and users

- **Branch:** `docs/backend-foundation`
- **Allowed output:** `backend/docs/backend-foundation.md`
- **Inspect:** `auth/`, `user/`, `common/`, application security/configuration, shared API response/error handling, and related tests.
- **Document:** authentication/session flow as implemented; authorization and role handling; user and role responsibilities; common API/error conventions; security-relevant configuration names without values; gaps between requirements and implementation.
- **Avoid:** documenting beneficiary business behavior beyond the authentication/authorization boundary.

### Member 2 — Beneficiaries, schemes, and eligibility

- **Branch:** `docs/backend-beneficiary-scheme-eligibility.md`
- **Allowed output:** `backend/docs/backend-beneficiary-scheme-eligibility.md`
- **Inspect:** `beneficiary/`, `scheme/`, `eligibility/`, their DTOs/repositories/entities, related migrations, and tests.
- **Document:** beneficiary data and operations; scheme and criterion management; eligibility attributes/operators; scoring and mandatory-criterion behavior; related API contracts; validation and authorization; documented gaps.
- **Avoid:** describing application state transitions except where needed to explain eligibility evaluation.

### Member 3 — Applications, verification, and audit

- **Branch:** `docs/backend-application-verification-audit`
- **Allowed output:** `backend/docs/backend-application-verification-audit.md`
- **Inspect:** `application/`, `verification/`, `audit/`, workflow policies, scheduled transitions if present, related migrations, and tests.
- **Document:** application lifecycle and state transitions; submission and eligibility handoff; verification levels/roles; decision, clarification, escalation, history, and audit behavior; endpoints, validation, and error cases; documented gaps.
- **Avoid:** documenting payment execution or financial settlement beyond the handoff to disbursement.

### Member 4 — Disbursement, compliance, analytics, notifications, and storage

- **Branch:** `docs/backend-operations-domains`
- **Allowed output:** `backend/docs/backend-operations-domains.md`
- **Inspect:** `disbursement/`, `compliance/`, `analytics/`, `notification/`, `storage/`, relevant integrations/configuration, migrations, and tests.
- **Document:** responsibilities and flows for each assigned domain; API entry points where present; role checks; persistence and external-service boundaries; errors/retries or lifecycle behavior only where evidenced; cross-domain handoffs; documented gaps.
- **Avoid:** duplicating the full application/verification workflow or claiming integrations are live when only an interface/configuration exists.

## Documentation template

Use relevant sections; omit sections that do not apply and state why if their omission could be ambiguous.

```markdown
# <Domain> Backend

## Purpose and scope
<What this backend area owns, and what it does not own.>

## Implementation status
<Implemented behavior, partial behavior, and requirements/future work, clearly separated.>

## Components and responsibilities
| Component | Responsibility | Source location |
|---|---|---|
| <class/package> | <verified responsibility> | `<relative/path>` |

## Main flow
1. <Verified step, including relevant role or system actor>
2. <Next step and persisted/resulting state>

## API
| Method | Path | Purpose | Authorization | Request/response notes |
|---|---|---|---|---|
| <method> | `<path>` | <purpose> | <verified role/rule> | <DTO/envelope/error notes> |

## Data and persistence
<Relevant entities/tables, relationships, constraints, and migration references. Do not restate the entire schema.>

## Validation, authorization, and errors
<Rules and error behavior confirmed by code/tests.>

## Configuration and integrations
<Configuration key names and integration boundaries only; never include secret values.>

## Tests
<Relevant test files and the behavior they cover. Mark tests as inspected, not run, unless they were run.>

## Documentation gaps and open questions
- <Gap or discrepancy, with source references and impact>

## Related documentation
- [<Document title>](<relative-path>)
```

## Integration checklist

- Confirm each branch contains only its assigned Markdown file(s).
- Reconcile terminology and relative links across the four documents.
- Keep current implementation facts distinct from requirements in `backend/docs/requirements.md`.
- Add links from a backend documentation index only after the team agrees which existing README/index file should own those links.
- Review every endpoint, role, status, and database claim against its source; remove unsupported claims.
- Merge branches through the repository's normal review process, not by pushing directly to the default branch.
