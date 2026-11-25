import { apiClient } from '../../services/api-client';
import type { PagedResponse } from '../../types/api.types';
import { fieldApi } from '../field-portal/api';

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
