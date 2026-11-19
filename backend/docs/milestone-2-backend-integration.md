# Milestone 2 backend integration

## Scope

Milestone 2 adds beneficiary eligibility attributes, draft scheme criteria,
submission-time scoring, risk-based verification routing, decision actions,
status history, and escalation tracking. Existing CRUD endpoints remain
backwards compatible.

## Submission flow

1. Create a draft with `POST /api/v1/applications`.
2. Submit it with `POST /api/v1/applications/{id}/submit`.
3. The service loads the beneficiary snapshot and scheme criteria, evaluates
   every criterion, persists one `eligibility_result` per criterion, and stores
   the score.
4. Mandatory failures produce `REJECTED` with an explanatory comment. Otherwise
   the application becomes `UNDER_REVIEW` and receives a verification level.

Scoring is deterministic: `roundHalfUp(100 * passed weights / all weights)`.
Null beneficiary values fail. Risk thresholds are configurable system settings:

| Tier | Rule | Verification level |
|---|---|---|
| LOW | score >= 75 and amount <= 50,000.00 | FIELD |
| MEDIUM | score >= 50 and amount <= 200,000.00, but not LOW | DISTRICT |
| HIGH | all remaining scores/amounts | FINANCE |

## Decisions and escalation

`POST /api/v1/applications/{id}/decision` accepts `APPROVE`, `REJECT`,
`CLARIFICATION`, or `ESCALATE`, with a required comment. Invalid transitions
return `INVALID_STATUS_TRANSITION`. Every action appends to
`application_status_history`.

`POST /api/v1/applications/{id}/escalate` is idempotent with respect to business
state: repeated calls keep the application in its current pending state while
incrementing the escalation audit count. Escalation is valid only for
`SUBMITTED`, `UNDER_REVIEW`, `ON_HOLD`, and `CLARIFICATION_REQUIRED`.
The configured `workflow.escalationDays` setting is seven days; scheduled
processing can use `ApplicationRepository.findPendingBefore` to escalate
overdue records without changing the state machine.

## Synthetic test data

Flyway migration `V202611190008__milestone2_workflow.sql` adds a third
synthetic beneficiary, a second synthetic open scheme, two criteria, and
low/medium/high sample applications. No production personal information or
secrets are included.

## Frontend integration

The frontend should keep using the existing `ApiResponse` envelope and send a
Bearer token. It should treat `REJECTED`, `UNDER_REVIEW`, `FIELD_VERIFIED`,
`DISTRICT_APPROVED`, and `FINANCE_APPROVED` as distinct workflow states and
display `decisionComment` and `eligibilityScore` for authorized staff views.
