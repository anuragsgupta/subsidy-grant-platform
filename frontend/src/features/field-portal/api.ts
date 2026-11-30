import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../../services/api-client';
import type { PagedResponse } from '../../types/api.types';

// Real-API client for the /field portal. Types mirror backend DTOs.
export const STATUSES = ['SUBMITTED', 'FIELD_PENDING', 'DISTRICT_REVIEW', 'SECOND_REVIEW', 'FINANCE_REVIEW', 'BUDGET_HOLD', 'APPROVED', 'REJECTED', 'AUTO_REJECTED', 'CLOSED', 'TERMINATED'] as const;
export const FINDINGS = ['CONSISTENT', 'MINOR_MISMATCH', 'MAJOR_MISMATCH'] as const;
export type Finding = (typeof FINDINGS)[number];

export interface AppSummary {
  id: string; referenceNo: string; beneficiaryId: string; beneficiaryFullName: string; schemeId: string; schemeCode: string; schemeName: string;
  regionCode: string | null; requestedAmount: number; approvedAmount: number | null; status: string; currentLevel: string | null;
  pendingSince: string | null; escalatedAt: string | null; submittedAt: string | null; createdAt: string;
}
export interface AppDetail extends AppSummary {
  eligibilityScore: number | null; assignedFieldOfficerName: string | null; escalationCount: number; decisionComment: string | null;
  lastPublicRemark: string | null; decidedAt: string | null; updatedAt: string; availableActions: string[];
}
export interface HistoryRow { id: string; fromStatus: string | null; toStatus: string; action: string; actorName: string | null; actorRole: string | null; comment: string | null; publicRemark: string | null; occurredAt: string }
export interface Beneficiary {
  id: string; beneficiaryType: string; fullName: string; email: string | null; phone: string | null; address: string | null; regionCode: string | null;
  dateOfBirth: string | null; annualIncome: number | null; landHoldingAcres: number | null; houseAreaSqft: number | null; gender: string | null; socialCategory: string | null; isDisabled: boolean | null;
}
export interface DocumentRow { id: string; fileId: string; documentType: string; originalFilename: string; contentType: string; sizeBytes: number; createdAt: string }
export interface FieldReport { id: string; reportNo: string; fieldOfficerName: string; visitDate: string; finding: Finding; remarks: string; recommendedAmount: number; photoFileIds: string[]; createdAt: string }
export interface VerificationStep { id: string; level: string; decision: string; officerName: string | null; comment: string | null; publicRemark: string | null; approvedAmount: number | null; createdAt: string }
export interface FieldReportInput { visitDate: string; finding: Finding; remarks: string; recommendedAmount: number }
export interface Notice { id: string; type: string; title: string; message: string; link: string | null; readAt: string | null; createdAt: string }

export const fieldApi = {
  list: (p: { status?: string; search?: string; page?: number; size?: number }) =>
    apiClient.get<PagedResponse<AppSummary>>('/applications', { params: { size: 20, ...p, status: p.status || undefined, search: p.search || undefined } }).then((r) => r.data),
  queue: (size = 100) => apiClient.get<PagedResponse<AppSummary>>('/applications/queue', { params: { size } }).then((r) => r.data),
  application: (id: string) => apiClient.get<AppDetail>(`/applications/${id}`).then((r) => r.data),
  history: (id: string) => apiClient.get<HistoryRow[]>(`/applications/${id}/history`).then((r) => r.data),
  reports: (id: string) => apiClient.get<FieldReport[]>(`/applications/${id}/field-reports`).then((r) => r.data),
  steps: (id: string) => apiClient.get<VerificationStep[]>(`/applications/${id}/verification-steps`).then((r) => r.data),
  beneficiary: (id: string) => apiClient.get<Beneficiary>(`/beneficiaries/${id}`).then((r) => r.data),
  documents: (id: string) => apiClient.get<DocumentRow[]>(`/beneficiaries/${id}/documents`).then((r) => r.data),
  /** Bearer-authenticated file fetch; callers turn the blob into an object URL. */
  file: (fileId: string, download = false) =>
    apiClient.get<Blob>(`/files/${fileId}/content`, { params: { download }, responseType: 'blob' }).then((r) => r.data),
  submitReport(id: string, report: FieldReportInput, photos: File[]) {
    const form = new FormData();
    form.append('report', new Blob([JSON.stringify(report)], { type: 'application/json' }));
    photos.forEach((f) => form.append('photos', f));
    return apiClient.post<FieldReport>(`/applications/${id}/field-report`, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
  },
  notifications: (page = 0, size = 20) => apiClient.get<PagedResponse<Notice>>('/notifications', { params: { page, size } }).then((r) => r.data),
  unread: () => apiClient.get<{ count: number }>('/notifications/unread-count').then((r) => r.data.count),
  markRead: (id: string) => apiClient.post(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => apiClient.post('/notifications/read-all').then((r) => r.data),
};

export const useUnreadCount = () => useQuery({ queryKey: ['fp', 'unread'], queryFn: fieldApi.unread, refetchInterval: 60_000 });

export const MAX_PHOTOS = 5;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png'];
const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => isoDay(new Date());

export interface VerifyDraft { visitDate: string; finding: string; remarks: string; recommendedAmount: string }
/** Client-side mirror of the server rules; the server remains authoritative. Returns field -> message. */
export function validateReport(d: VerifyDraft, photos: File[], ctx: { submittedAt: string | null; requestedAmount: number }): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.visitDate) e.visitDate = 'Visit date is required.';
  else if (d.visitDate > today()) e.visitDate = 'Visit date cannot be in the future.';
  else if (ctx.submittedAt && d.visitDate < ctx.submittedAt.slice(0, 10)) e.visitDate = 'Visit date cannot be before the application was submitted.';
  if (!(FINDINGS as readonly string[]).includes(d.finding)) e.finding = 'Select a finding.';
  const len = d.remarks.trim().length;
  if (len < 10 || len > 2000) e.remarks = 'Remarks must be 10 to 2000 characters.';
  const amt = Number(d.recommendedAmount);
  if (d.recommendedAmount === '' || Number.isNaN(amt) || amt < 0.01) e.recommendedAmount = 'Recommended amount must be at least 0.01.';
  else if (amt > ctx.requestedAmount) e.recommendedAmount = `Recommended amount cannot exceed the requested amount (${ctx.requestedAmount}).`;
  if (photos.length > MAX_PHOTOS) e.photos = `At most ${MAX_PHOTOS} photos.`;
  else if (photos.some((f) => !PHOTO_TYPES.includes(f.type))) e.photos = 'Photos must be JPEG or PNG.';
  else if (photos.some((f) => f.size > MAX_PHOTO_BYTES)) e.photos = 'Each photo must be 5 MB or smaller.';
  return e;
}

export const inr = (n: number | null | undefined) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN')}`);
export const label = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ') : '—');
export const fmtDate = (s: string | null | undefined) => (s ? new Date(s).toLocaleDateString('en-IN') : '—');
export const daysSince = (s: string | null | undefined) => (s ? Math.max(0, Math.floor((Date.now() - new Date(s).getTime()) / 86_400_000)) : 0);


/** Status filters for the list; values go to `?status=` (Spring binds comma lists to the status set). */
export const FILTERS = {
  All: '',
  Pending: 'FIELD_PENDING',
  'In review': 'DISTRICT_REVIEW,SECOND_REVIEW,FINANCE_REVIEW,BUDGET_HOLD',
  Decided: 'APPROVED,CLOSED,REJECTED,AUTO_REJECTED,TERMINATED',
} as const;
export type FilterKey = keyof typeof FILTERS;
export const FILTER_KEYS = Object.keys(FILTERS) as FilterKey[];
export const filterOf = (status: string): FilterKey => FILTER_KEYS.find((k) => FILTERS[k] === status) ?? 'All';
export const filterCounts = (apps: { status: string }[]) => Object.fromEntries(FILTER_KEYS.map((k) =>
  [k, k === 'All' ? apps.length : apps.filter((a) => FILTERS[k].split(',').includes(a.status)).length])) as Record<FilterKey, number>;

export const AGE_BUCKETS = ['0–7 days', '8–14 days', '15–30 days', 'Over 30 days'] as const;
export const ageBucket = (days: number) => (days <= 7 ? 0 : days <= 14 ? 1 : days <= 30 ? 2 : 3);

/** Workload figures for the dashboard: pending rows come from the queue (oldest first), the rest from the assigned list. */
export function workload(assigned: AppSummary[], pending: AppSummary[]) {
  const waits = pending.map((a) => daysSince(a.pendingSince));
  const filed = assigned.filter((a) => a.status !== 'FIELD_PENDING' && a.status !== 'SUBMITTED').length;
  return {
    filed,
    escalated: pending.filter((a) => a.escalatedAt != null).length,
    oldestDays: waits.length ? Math.max(...waits) : 0,
    avgDays: waits.length ? Math.round(waits.reduce((s, d) => s + d, 0) / waits.length) : 0,
    buckets: AGE_BUCKETS.map((name, i) => ({ name, Visits: waits.filter((d) => ageBucket(d) === i).length })),
  };
}
