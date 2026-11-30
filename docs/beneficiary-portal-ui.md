# Beneficiary portal — UI spec (high-fi, analyst style)

Scope: `/beneficiary/*` (`frontend/src/features/beneficiary-portal`). No new endpoints: every
extra piece of information below is **derived on the client** from APIs the portal already calls.

## Design system (reuse, don't add)

| Thing | Use |
|---|---|
| Colours | tokens in `src/index.css` — `primary-navy` sidebar, `gov-blue` primary/active, `page-bg`, `gov-border`, `text-primary` / `text-secondary`. Status colours via `Pill` tones (green / amber / red / slate). |
| Type | Inter. Page title `text-2xl font-semibold`, panel title `font-semibold`, metadata `text-xs text-text-secondary`. |
| Containers | `Panel` (white card, border, `rounded-xl`, `p-5`). Grids: `gap-4`, 1 col mobile → 2/3/4 cols at `md`/`lg`. |
| UI library | shadcn/ui (Radix + Tailwind, already in repo): `Card`, `Button`, `Input`. No MUI/Ant — they would fight the Tailwind tokens. |
| Portal kit (`ui.tsx`) | `Heading` (optional eyebrow), `Section` (Card with header row + action), `Stat` (KPI tile with icon), `Pill` (dot + text badge), `Bar` (meter on a lighter step of its hue), `Segmented` (filter toggle with counts), `Stepper` (full + compact), `TH`/`TD` table cell styles. |
| Charts (`charts.tsx`) | Recharts. `FundsChart` (monthly paid vs upcoming columns, with a "View as table" fallback), `ScoreChart` (horizontal score bars, eligible vs not). |
| States | Every query goes through `QueryState` (loading skeleton / error + retry / empty message). No profile → `NeedProfile`. |
| Fidelity | Enterprise/analyst: KPI strip on top of every list page, sectioned cards, dense tables with uppercase headers and tabular numbers, filters + search above data. |
| Chart colours | Paid `#1769AA` (gov-blue), Upcoming `#0D9488` (teal) — pair passes the dataviz validator (CVD ΔE 15.1, contrast ≥ 3:1). "Not eligible"/remaining = `#C9DCEC`, a lighter step of gov-blue, never grey. Bars ≤ 24px, 4px rounded ends, 1px solid gridlines, text never in series colour, HTML legend for 2 series. |

## Derived metadata (client only)

| Metadata | Source | Shown on |
|---|---|---|
| Profile completeness % + missing field names | `GET /beneficiaries/me` (12 fields) | Dashboard |
| Missing document types | `GET /beneficiaries/{id}/documents` vs `DOC_TYPES` (minus `OTHER`) | Dashboard, Documents |
| Eligible count (n of m), rules met (x/y), blocking mandatory rules | `GET /beneficiaries/me/eligibility` | Dashboard, Eligibility, Schemes |
| "Already applied" per scheme | `GET /applications` joined on `schemeId` (any non-terminal status) | Eligibility, Schemes, New application |
| Days left until scheme closes | `scheme.endDate` | Schemes, Scheme detail |
| Workflow stage (stepper) | `application.status` → 5 stages | Applications list, detail, Dashboard |
| Days since submitted | `submittedAt` | Application detail |
| Approved total | sum of `approvedAmount` | Dashboard |
| Scheduled / paid / remaining / next due | `GET /applications/{id}/disbursement` | Disbursements |
| Next steps (to-do list) | all of the above + `GET /compliance/milestones` | Dashboard |

Stepper stages: `Submitted → Field check → District review → Finance → Approved`.
`SECOND_REVIEW` = District, `BUDGET_HOLD` = Finance, `CLOSED` = Approved (done).
`REJECTED`, `AUTO_REJECTED`, `TERMINATED`, `DRAFT` show the status pill only, no stepper.

## Pages

### Dashboard (high-fi)
KPI strip (profile %, eligible n/m, in review, approved funding with paid meter) → application pipeline (6 cells: 5 stages + rejected) →
action queue (3/5) + eligibility score chart (2/5) → funding flow chart → recent applications table.

Original lo-fi sketch:
```
[ Profile 75% ] [ Eligible 2 of 5 ] [ Active apps 1 ] [ Approved ₹50,000 ]
+-- Next steps (2/3) ----------------+ +-- Recent applications (1/3) --+
| ! Upload evidence: Roof (3 days)   | | REF-001  Housing              |
| • Add: phone, annual income        | |  ●●●○○ District review        |
| • Upload: Land proof, Bank proof   | | ...                           |
| • Apply: Farm Grant (score 85)     | +-------------------------------+
+------------------------------------+
+-- Top eligible schemes -------------------------------------------+
```
Next steps are ordered by urgency: overdue/rejected/due evidence → profile gaps → documents → unapplied eligible schemes. Empty → "You're all caught up."

### Eligibility
Summary line "You qualify for n of m open schemes". Cards sorted eligible first, then score.
Each card: score + bar, "x/y rules met", red note listing failed mandatory rules, then
`Apply` (eligible, not applied) or `Applied →` link (already applied).

### Schemes / Scheme detail
Open schemes first. Card adds: your score pill, "Closes in N days" (amber ≤ 14 days), "Applied" pill.
Detail adds the same metadata plus rule weight next to each criterion.

### Applications / New / Detail
List columns: Reference · Scheme · Requested / Approved · Submitted · Stage · Status. Newest first.
New: dropdown marks schemes already applied (disabled) and shows your eligibility score for
the chosen scheme, with a warning when not eligible.
Detail: stepper on top, "Submitted N days ago", decision date + comment when decided.

### Documents
Checklist row of the 4 required types (✓ uploaded / missing) above the upload form.

### Disbursements
Per application header: Scheduled · Paid · Remaining · Next due. Tranche rows and compliance
blocks unchanged.

### Profile
Unchanged in this pass (has unrelated in-flight edits).

## Out of scope
Notifications page, document download/delete, any backend change.
