import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';
import type { PagedResponse } from '../../types/api.types';
import { daysSince, fieldApi } from '../field-portal/api';
import type { AppDetail, AppSummary } from '../field-portal/api';
import type { Milestone, MilestoneStatus } from '../beneficiary-portal/api';

export type { Milestone, MilestoneStatus };

// Real-API client for the /district portal. Shared reads (history, reports, beneficiary, files, notifications) come from the field portal client.
export * from '../field-portal/api';

export type DistrictLevel = 'DISTRICT' | 'SECOND_DISTRICT';
/** FINANCE reuses the district decision form (approve/reject only). */
export type DecisionLevel = DistrictLevel | 'FINANCE';
export type Decision = 'APPROVE' | 'REJECT' | 'RETURN';
export type DRow = AppSummary & { riskTier: string | null };
export type DDetail = AppDetail & { riskTier: string | null };
export interface CriterionResult { id: string; criterionId: string; passed: boolean; pointsAwarded: number; beneficiaryValue: string | null }
export interface Criterion { id: string; attribute: string; operator: string; threshold: string; weight: number; mandatory: boolean; description: string | null }
export interface SchemeInfo { id: string; minGrantAmount: number | null; maxGrantAmount: number | null }
export interface DecisionRequest { level: DecisionLevel; decision: Decision; comment?: string; publicRemark?: string; approvedAmount?: number }

export const districtApi = {
  ...fieldApi,
  list: (p: { status?: string; search?: string; page?: number; size?: number }) =>
    apiClient.get<PagedResponse<DRow>>('/applications', { params: { size: 20, ...p, status: p.status || undefined, search: p.search || undefined } }).then((r) => r.data),
  queue: (page = 0, size = 20) => apiClient.get<PagedResponse<DRow>>('/applications/queue', { params: { page, size } }).then((r) => r.data),
  application: (id: string) => apiClient.get<DDetail>(`/applications/${id}`).then((r) => r.data),
  eligibility: (id: string) => apiClient.get<CriterionResult[]>(`/applications/${id}/eligibility`).then((r) => r.data),
  criteria: (schemeId: string) => apiClient.get<Criterion[]>(`/schemes/${schemeId}/criteria`).then((r) => r.data),
  scheme: (schemeId: string) => apiClient.get<SchemeInfo>(`/schemes/${schemeId}`).then((r) => r.data),
  decide: (id: string, body: DecisionRequest) => apiClient.post<DDetail>(`/applications/${id}/decision`, body).then((r) => r.data),
  escalate: (id: string, comment: string) => apiClient.post<DDetail>(`/applications/${id}/escalate`, { comment }).then((r) => r.data),
  /** Region-scoped by the backend; Spring splits the comma list into the status set. */
  milestones: (statuses: MilestoneStatus[]) =>
    apiClient.get<Milestone[]>('/compliance/milestones', { params: { status: statuses.join(',') } }).then((r) => r.data),
  review: (id: string, body: { verified: true } | { verified: false; reason: string }) =>
    apiClient.post<Milestone>(`/compliance/milestones/${id}/review`, body).then((r) => r.data),
};

export const useMilestones = (statuses: MilestoneStatus[]) =>
  useQuery({ queryKey: ['fp', 'compliance', statuses.join(',')], queryFn: () => districtApi.milestones(statuses) });

export const levelOf = (a: { currentLevel: string | null; status: string }): DistrictLevel | null =>
  a.currentLevel === 'DISTRICT' || a.currentLevel === 'SECOND_DISTRICT' ? a.currentLevel
    : a.status === 'DISTRICT_REVIEW' ? 'DISTRICT' : a.status === 'SECOND_REVIEW' ? 'SECOND_DISTRICT' : null;

export interface DecisionDraft { decision: Decision | ''; comment: string; publicRemark: string; approvedAmount: string }

/** Client-side mirror of the server rules; the server stays authoritative. Returns field -> message. */
export function validateDecision(d: DecisionDraft, ctx: { level: DecisionLevel; min: number | null; ceiling: number }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.decision) { e.decision = ctx.level === 'FINANCE' ? 'Choose Approve or Reject.' : 'Choose Approve, Reject or Return.'; return e; }
  const c = d.comment.trim().length;
  if (c > 2000) e.comment = 'Comment must be at most 2000 characters.';
  else if (d.decision !== 'APPROVE' && c < 10) e.comment = 'Comment must be at least 10 characters.';
  const p = d.publicRemark.trim().length;
  if (p > 500) e.publicRemark = 'Public remark must be at most 500 characters.';
  else if (d.decision === 'REJECT' && p === 0) e.publicRemark = 'A public remark is required when rejecting.';
  if (d.decision === 'APPROVE' && ctx.level === 'DISTRICT') {
    const amt = Number(d.approvedAmount);
    if (d.approvedAmount.trim() === '' || Number.isNaN(amt)) e.approvedAmount = 'Approved amount is required.';
    else if (ctx.min != null && amt < ctx.min) e.approvedAmount = `Approved amount cannot be below the scheme minimum (${ctx.min}).`;
    else if (amt > ctx.ceiling) e.approvedAmount = `Approved amount cannot exceed ${ctx.ceiling}.`;
  }
  return e;
}

/** approvedAmount is sent only for a DISTRICT-level approve. */
export function buildDecision(d: DecisionDraft, level: DecisionLevel): DecisionRequest {
  const req: DecisionRequest = { level, decision: d.decision as Decision };
  if (d.comment.trim()) req.comment = d.comment.trim();
  if (d.publicRemark.trim()) req.publicRemark = d.publicRemark.trim();
  if (d.decision === 'APPROVE' && level === 'DISTRICT') req.approvedAmount = Number(d.approvedAmount);
  return req;
}

// ---- Derived metadata (client only; no dashboard endpoint exists) ----

/** District-approved outcomes: forwarded to finance or approved outright. */
export const FORWARDED = 'FINANCE_REVIEW,BUDGET_HOLD,APPROVED,CLOSED';
export const REJECTED = 'REJECTED';

/** Share of decided applications that were not rejected; null when nothing is decided yet. */
export const approvalRate = (forwarded: number, rejected: number) =>
  forwarded + rejected ? Math.round((forwarded / (forwarded + rejected)) * 100) : null;

export const AGE_BUCKETS = ['0–7 days', '8–14 days', '15–30 days', '30+ days'] as const;
const ageBucket = (days: number) => (days <= 7 ? 0 : days <= 14 ? 1 : days <= 30 ? 2 : 3);

/** Queue rows by days waiting, split into first (district) and second review. */
export function ageBuckets(rows: { pendingSince: string | null; status: string; currentLevel: string | null }[]) {
  const out = AGE_BUCKETS.map((bucket) => ({ bucket, District: 0, Second: 0 }));
  rows.forEach((r) => { out[ageBucket(daysSince(r.pendingSince))][levelOf(r) === 'SECOND_DISTRICT' ? 'Second' : 'District'] += 1; });
  return out;
}

/** Days a milestone's evidence was late, or is overdue; negative = days left. */
export const daysPastDue = (m: Pick<Milestone, 'dueAt' | 'submittedAt'>, now = Date.now()) =>
  Math.floor(((m.submittedAt ? new Date(m.submittedAt).getTime() : now) - new Date(m.dueAt).getTime()) / 86_400_000);

/** Timing badge for a compliance milestone: late/overdue vs on time. */
export function evidenceTiming(m: Pick<Milestone, 'dueAt' | 'submittedAt' | 'status'>, now = Date.now()): { tone: 'red' | 'amber' | 'green' | 'slate'; text: string } {
  const d = daysPastDue(m, now);
  if (!m.submittedAt) return d > 0 || m.status === 'OVERDUE' ? { tone: 'red', text: `Overdue ${Math.max(d, 0)} d` } : { tone: 'slate', text: `Due in ${-d} d` };
  return d > 0 ? { tone: 'amber', text: `Late by ${d} d` } : { tone: 'green', text: 'On time' };
}
