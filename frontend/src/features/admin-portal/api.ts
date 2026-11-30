import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';
import type { PagedResponse } from '../../types/api.types';
import type { Milestone, SchemeCriterion, SchemeDetail, SchemeSummary } from '../beneficiary-portal/api';

// Real-API client for the /admin portal. Types mirror backend DTOs / analytics SQL aliases.
export { inr, inrCompact, label } from '../beneficiary-portal/api';
export type { Milestone, SchemeCriterion, SchemeDetail, SchemeSummary } from '../beneficiary-portal/api';
export { fmtDate } from '../field-portal/api';

export interface UtilRow { schemeId: string; schemeName: string; regionId: number; regionName: string; allocated: number; committed: number; disbursed: number; remaining: number; utilizationPct: number; commitmentPct: number }
export interface PipelineRow { schemeName: string; status: string; socialCategory: string; count: number }
export interface TurnaroundRow { regionId: number; regionName: string; avgDecisionDays: number | null; activeApplications: number; agingApplications: number }
export interface DemandRow { schemeId: string; schemeName: string; regionId: number; regionName: string; pendingCount: number; pendingAmount: number; remaining: number; gap: number }
export interface AppRow { id: string; referenceNo: string; schemeName: string; status: string; requestedAmount: number; createdAt: string }
export interface UserRow { id: string; username: string; fullName: string; email: string; active: boolean; role: string }
export interface Flag {
  id: string; applicationId: string; referenceNo: string; beneficiaryName: string; milestoneId: string | null; milestoneName: string | null;
  flagType: string; status: string; reason: string | null; actionRemark: string | null; originalDueAt: string | null; extendedDueAt: string | null; openedAt: string; resolvedAt: string | null;
}
export interface AuditRow {
  id: number; occurredAt: string; actorId: string | null; actorRole: string | null; actorType: string; action: string; entityType: string;
  entityId: string | null; referenceNo: string | null; oldValue: unknown; newValue: unknown; remark: string | null; correlationId: string | null; ipAddress: string | null;
}
export interface AuditQuery { page: number; size: number; referenceNo?: string; actorId?: string }

const get = <T>(url: string, params?: object | URLSearchParams) => apiClient.get<T>(url, { params }).then((r) => r.data);
const FLAG_STATUSES = ['OPEN', 'SUSPENDED', 'TERMINATED', 'RESOLVED'];

export const adminApi = {
  schemes: () => get<PagedResponse<SchemeSummary>>('/schemes', { size: 100 }).then((p) => p.content),
  scheme: (id: string) => get<SchemeDetail>(`/schemes/${id}`),
  criteria: (id: string) => get<SchemeCriterion[]>(`/schemes/${id}/criteria`),
  utilization: () => get<UtilRow[]>('/analytics/utilization'),
  pipeline: () => get<PipelineRow[]>('/analytics/pipeline'),
  turnaround: () => get<TurnaroundRow[]>('/analytics/turnaround'),
  demand: () => get<DemandRow[]>('/analytics/demand-vs-budget'),
  /** Newest 100 (backend sorts createdAt desc). */
  applications: () => get<PagedResponse<AppRow>>('/applications', { size: 100 }),
  // shortcut: first 100 users only (backend max page size); page server-side if user count grows past that.
  users: () => get<PagedResponse<UserRow>>('/users', { size: 100 }),
  milestones: () => get<Milestone[]>('/compliance/milestones'),
  /** Backend defaults to OPEN+SUSPENDED; ask for every status explicitly (Spring binds repeated ?status=). */
  flags: () => get<PagedResponse<Flag>>('/compliance/flags', new URLSearchParams([...FLAG_STATUSES.map((s) => ['status', s]), ['size', '100']])),
  audit: (q: AuditQuery) => get<PagedResponse<AuditRow>>('/audit', Object.fromEntries(Object.entries(q).filter(([, v]) => v !== '' && v != null))),
  /** Backend sorts oldest-first, so read the tail: total first, then the last two pages of size n. */
  async recentAudit(n: number) {
    const first = await adminApi.audit({ page: 0, size: n });
    if (first.totalElements <= n) return [...first.content].reverse();
    const p = Math.floor((first.totalElements - n) / n);
    const [a, b] = await Promise.all([adminApi.audit({ page: p, size: n }), adminApi.audit({ page: p + 1, size: n })]);
    return [...a.content, ...b.content].slice(-n).reverse();
  },
};

export const useSchemes = () => useQuery({ queryKey: ['admin', 'schemes'], queryFn: adminApi.schemes });
export const useUtilization = () => useQuery({ queryKey: ['admin', 'utilization'], queryFn: adminApi.utilization });
export const usePipeline = () => useQuery({ queryKey: ['admin', 'pipeline'], queryFn: adminApi.pipeline });
export const useTurnaround = () => useQuery({ queryKey: ['admin', 'turnaround'], queryFn: adminApi.turnaround });
export const useDemand = () => useQuery({ queryKey: ['admin', 'demand'], queryFn: adminApi.demand });
export const useApplications = () => useQuery({ queryKey: ['admin', 'applications'], queryFn: adminApi.applications });
export const useUsers = () => useQuery({ queryKey: ['admin', 'users'], queryFn: adminApi.users });
export const useMilestones = () => useQuery({ queryKey: ['admin', 'milestones'], queryFn: adminApi.milestones });
export const useFlags = () => useQuery({ queryKey: ['admin', 'flags'], queryFn: adminApi.flags });
export const useRecentAudit = () => useQuery({ queryKey: ['admin', 'recent-audit'], queryFn: () => adminApi.recentAudit(8) });

// ---- Derived metrics (pure) ----
const n = (v: unknown) => Number(v ?? 0);
export const APPROVED = ['APPROVED', 'CLOSED'];
export const REJECTED = ['REJECTED', 'AUTO_REJECTED', 'TERMINATED'];

/** status → count, summed across schemes and categories. */
export function countByStatus(rows: PipelineRow[]) {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(r.status, (m.get(r.status) ?? 0) + n(r.count)));
  return m;
}
/** Approved share of decided applications (approved + rejected); null when nothing is decided. */
export function approvalRate(rows: PipelineRow[]) {
  const by = countByStatus(rows);
  const sum = (ss: string[]) => ss.reduce((s, k) => s + (by.get(k) ?? 0), 0);
  const ok = sum(APPROVED);
  const decided = ok + sum(REJECTED);
  return decided ? Math.round((ok / decided) * 100) : null;
}
/** Total applications per scheme name (pipeline rows carry name only). */
export function appsByScheme(rows: PipelineRow[]) {
  const m = new Map<string, number>();
  rows.forEach((r) => m.set(r.schemeName, (m.get(r.schemeName) ?? 0) + n(r.count)));
  return m;
}
export interface Budget { key: string; name: string; allocated: number; committed: number; disbursed: number; remaining: number; usedPct: number }
/** Sums budget rows by scheme or region; usedPct = (committed + disbursed) / allocated. */
export function budgetBy(rows: UtilRow[], by: 'scheme' | 'region'): Budget[] {
  const m = new Map<string, Budget>();
  for (const r of rows) {
    const key = by === 'scheme' ? r.schemeId : String(r.regionId);
    const b = m.get(key) ?? { key, name: by === 'scheme' ? r.schemeName : r.regionName, allocated: 0, committed: 0, disbursed: 0, remaining: 0, usedPct: 0 };
    b.allocated += n(r.allocated); b.committed += n(r.committed); b.disbursed += n(r.disbursed); b.remaining += n(r.remaining);
    m.set(key, b);
  }
  return [...m.values()].map((b) => ({ ...b, usedPct: b.allocated ? Math.round(((b.committed + b.disbursed) / b.allocated) * 100) : 0 }));
}
export const total = <T>(rows: T[], f: (r: T) => unknown) => rows.reduce((s, r) => s + n(f(r)), 0);
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
export const fmtDateTime = (s: string | null | undefined) => (s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' }) : '—');
