import { apiClient } from '../../services/api-client';
import type { PagedResponse } from '../../types/api.types';
import { daysSince, fieldApi } from '../field-portal/api';
import type { AppSummary } from '../field-portal/api';

// Real-API client for the /finance portal. Notifications/fmtDate/useUnreadCount come from the field portal client.
export * from '../field-portal/api';

export type TrancheStatus = 'PENDING' | 'RELEASED' | 'PAID' | 'CANCELLED';
export interface Tranche {
  id: string; applicationId: string; referenceNo: string; beneficiaryName: string; schemeName: string; regionId: number | null;
  sequence: number; amount: number; status: TrancheStatus; dueAt: string | null; treasuryReference: string | null;
  releasedAt: string | null; paidAt: string | null; milestoneId: string | null; milestoneName: string | null;
  milestoneStatus: string | null; releasable: boolean; blockedReason: string | null;
}
export interface RegionalRow {
  regionId: number; regionName: string; allocated: number; committed: number; disbursed: number; remaining: number;
  totalMilestones: number; verifiedMilestones: number; overdueMilestones: number; complianceRate: number | null;
}
export interface Option { id: string | number; name: string }
export interface AnalyticsFilter { schemeId?: string; regionId?: string }

export const financeApi = {
  ...fieldApi,
  /** Spring binds repeated ?status=A&status=B, so build the params explicitly (axios would send status[]). */
  tranches: (statuses: TrancheStatus[]) =>
    apiClient.get<Tranche[]>('/disbursements', { params: new URLSearchParams(statuses.map((s) => ['status', s])) }).then((r) => r.data),
  schedule: (applicationId: string) => apiClient.get<Tranche[]>(`/applications/${applicationId}/disbursement`).then((r) => r.data),
  release: (id: string) => apiClient.post<Tranche>(`/disbursements/tranches/${id}/release`).then((r) => r.data),
  confirmPayment: (id: string, treasuryReference: string) =>
    apiClient.post<Tranche>(`/disbursements/tranches/${id}/payment-confirmation`, { treasuryReference }).then((r) => r.data),
  regional: (f: AnalyticsFilter = {}) =>
    apiClient.get<RegionalRow[]>('/analytics/regional', { params: { schemeId: f.schemeId || undefined, regionId: f.regionId || undefined } }).then((r) => r.data),
  schemes: () => apiClient.get<PagedResponse<Option>>('/schemes', { params: { size: 100 } }).then((r) => r.data.content),
  /** Applications in FINANCE_REVIEW in the caller's scope, oldest first (server-side). */
  approvals: (size = 100) => apiClient.get<PagedResponse<Approval>>('/applications/queue', { params: { size } }).then((r) => r.data),
  /** size=1: only totalElements is used. */
  countByStatus: (status: string) => apiClient.get<PagedResponse<Approval>>('/applications', { params: { status, size: 1 } }).then((r) => r.data.totalElements),
  regions: () => apiClient.get<Option[]>('/regions').then((r) => r.data),
};

const inrFormat = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
export const formatINR = (n: number | string | null | undefined) => (n == null ? '—' : inrFormat.format(Number(n)));

/** Sums allocated/committed/disbursed/remaining across regional rows (values may arrive as numeric strings). */
export const totals = (rows: RegionalRow[]) =>
  rows.reduce((t, r) => ({
    allocated: t.allocated + Number(r.allocated), committed: t.committed + Number(r.committed),
    disbursed: t.disbursed + Number(r.disbursed), remaining: t.remaining + Number(r.remaining),
  }), { allocated: 0, committed: 0, disbursed: 0, remaining: 0 });

export const ALL_STATUSES: TrancheStatus[] = ['PENDING', 'RELEASED', 'PAID', 'CANCELLED'];
export const inrCompact = (n: number) => `₹${new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 }).format(n)}`;

const DAY_MS = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
/** Whole calendar days from `now` to `iso` (negative = overdue); null when there is no date. */
export const daysUntil = (iso: string | null, now = new Date()) =>
  iso ? Math.round((startOfDay(new Date(iso)) - startOfDay(now)) / DAY_MS) : null;
/** Days to due for tranches still open (PENDING/RELEASED); null once paid or cancelled. */
export const openDueDays = (t: Tranche, now = new Date()) => (t.status === 'PENDING' || t.status === 'RELEASED' ? daysUntil(t.dueAt, now) : null);

/** Scheduled / paid / remaining / next due over one application's tranches (cancelled tranches excluded). */
export function trancheSummary(rows: Tranche[]) {
  const live = rows.filter((t) => t.status !== 'CANCELLED');
  const scheduled = live.reduce((s, t) => s + Number(t.amount), 0);
  const paidRows = live.filter((t) => t.status === 'PAID');
  const paid = paidRows.reduce((s, t) => s + Number(t.amount), 0);
  const nextDue = live.filter((t) => t.status !== 'PAID' && t.dueAt).sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''))[0] ?? null;
  return { scheduled, paid, remaining: scheduled - paid, nextDue, paidCount: paidRows.length, count: live.length };
}

/** Free-text match on reference, beneficiary, scheme and treasury reference. */
export const matchesTranche = (t: Tranche, term: string) => {
  const needle = term.trim().toLowerCase();
  return !needle || `${t.referenceNo} ${t.beneficiaryName} ${t.schemeName} ${t.treasuryReference ?? ''}`.toLowerCase().includes(needle);
};

export type Approval = AppSummary & { riskTier: string | null };
export const approvalAmount = (a: Approval) => Number(a.approvedAmount ?? a.requestedAmount);
export const SLA_DAYS = 7;
export const AGE_BANDS = ['0–3 days', '4–7 days', '8–14 days', 'Over 14 days'] as const;

/** Headline figures for the approvals tab; `remaining` is the unspent regional budget. */
export function approvalStats(rows: Approval[], remaining: number) {
  const waits = rows.map((a) => daysSince(a.pendingSince));
  const pending = rows.reduce((s, a) => s + approvalAmount(a), 0);
  const bands = [0, 0, 0, 0];
  waits.forEach((d) => { bands[d <= 3 ? 0 : d <= 7 ? 1 : d <= 14 ? 2 : 3] += 1; });
  return {
    count: rows.length,
    pending,
    average: rows.length ? pending / rows.length : 0,
    oldest: waits.length ? Math.max(...waits) : 0,
    overSla: waits.filter((d) => d > SLA_DAYS).length,
    escalated: rows.filter((a) => a.escalatedAt).length,
    highRisk: rows.filter((a) => a.riskTier === 'HIGH').length,
    afterApproval: remaining - pending,
    coveragePct: pending ? Math.min(100, (remaining / pending) * 100) : 100,
    bands,
  };
}
