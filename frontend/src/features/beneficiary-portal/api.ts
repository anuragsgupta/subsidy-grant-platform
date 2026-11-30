import { useQueries, useQuery } from '@tanstack/react-query';
import { ApiError, apiClient } from '../../services/api-client';
import type { PagedResponse } from '../../types/api.types';

// Real-API client for the /beneficiary portal. Types mirror backend DTOs.
export const GENDERS = ['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'] as const;
export const CATEGORIES = ['GENERAL', 'OBC', 'SC', 'ST', 'EWS', 'OTHER'] as const;
export const DOC_TYPES = ['ID_PROOF', 'INCOME_PROOF', 'LAND_PROOF', 'BANK_PROOF', 'OTHER'] as const;
export type DocType = (typeof DOC_TYPES)[number];

export interface Beneficiary {
  id: string; userId: string | null; beneficiaryType: string; fullName: string; identityReference: string;
  email: string | null; phone: string | null; address: string | null; regionCode: string | null;
  dateOfBirth: string | null; annualIncome: number | null; landHoldingAcres: number | null; houseAreaSqft: number | null;
  gender: string | null; socialCategory: string | null; isDisabled: boolean | null;
}
export interface BeneficiaryInput {
  beneficiaryType?: string; fullName: string; identityReference: string; email?: string; phone?: string; address?: string;
  regionCode?: string; dateOfBirth?: string; annualIncome?: number; landHoldingAcres?: number; houseAreaSqft?: number;
  gender?: string; socialCategory?: string; isDisabled?: boolean;
}
export interface CriterionResult { criterionId: string; description: string; mandatory: boolean; passed: boolean; pointsAwarded: number; beneficiaryValue: string | null }
export interface SchemeEligibility { schemeId: string; schemeCode: string; schemeName: string; score: number; eligible: boolean; criterionResults: CriterionResult[] }
export interface DocumentRow { id: string; documentType: string; originalFilename: string; contentType: string; sizeBytes: number; uploadedAt: string }
export interface SchemeSummary { id: string; name: string; code: string; status: string; startDate: string; endDate: string; minGrantAmount: number; maxGrantAmount: number }
export interface SchemeDetail extends SchemeSummary { description: string | null }
export interface SchemeCriterion { id: string; attribute: string; operator: string; threshold: string; weight: number; mandatory: boolean; description: string | null }
export interface AppSummary { id: string; referenceNo: string; schemeId: string; schemeCode: string; schemeName: string; requestedAmount: number; approvedAmount: number | null; status: string; currentLevel: string | null; submittedAt: string | null; createdAt: string }
export interface AppDetail extends AppSummary { eligibilityScore: number | null; decisionComment: string | null; lastPublicRemark: string | null; decidedAt: string | null }
export interface HistoryRow { id: string; fromStatus: string | null; toStatus: string; action: string; publicRemark: string | null; occurredAt: string }
export interface Tranche { id: string; applicationId: string; referenceNo: string; sequence: number; amount: number; status: string; dueAt: string | null; releasedAt: string | null; paidAt: string | null; treasuryReference: string | null; milestoneName: string | null }
export interface Region { id: number; code: string; name: string }
export type MilestoneStatus = 'PENDING' | 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | 'OVERDUE';
export interface Milestone {
  id: string; applicationId: string; referenceNo: string; beneficiaryName: string; schemeName: string; trancheId: string | null;
  sequence: number; name: string; description: string | null; dueAt: string; status: MilestoneStatus; submittedAt: string | null;
  verifiedAt: string | null; rejectionReason: string | null; evidenceFileId: string | null;
}

export const portalApi = {
  /** null when the beneficiary has not created a profile yet (backend 404). */
  async me(): Promise<Beneficiary | null> {
    try { return (await apiClient.get<Beneficiary>('/beneficiaries/me')).data; }
    catch (e) { if (e instanceof ApiError && e.httpStatus === 404) return null; throw e; }
  },
  create: (b: BeneficiaryInput) => apiClient.post<Beneficiary>('/beneficiaries', b).then((r) => r.data),
  update: (id: string, b: BeneficiaryInput) => apiClient.put<Beneficiary>(`/beneficiaries/${id}`, b).then((r) => r.data),
  eligibility: () => apiClient.get<SchemeEligibility[]>('/beneficiaries/me/eligibility').then((r) => r.data),
  documents: (id: string) => apiClient.get<DocumentRow[]>(`/beneficiaries/${id}/documents`).then((r) => r.data),
  upload: (id: string, documentType: DocType, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post<DocumentRow>(`/beneficiaries/${id}/documents`, form, { params: { documentType }, headers: { 'Content-Type': 'multipart/form-data' } }).then((r) => r.data);
  },
  regions: () => apiClient.get<Region[]>('/regions').then((r) => r.data),
  schemes: (status?: string) => apiClient.get<PagedResponse<SchemeSummary>>('/schemes', { params: { size: 100, status } }).then((r) => r.data.content),
  scheme: (id: string) => apiClient.get<SchemeDetail>(`/schemes/${id}`).then((r) => r.data),
  criteria: (id: string) => apiClient.get<SchemeCriterion[]>(`/schemes/${id}/criteria`).then((r) => r.data),
  applications: () => apiClient.get<PagedResponse<AppSummary>>('/applications', { params: { size: 100 } }).then((r) => r.data.content),
  application: (id: string) => apiClient.get<AppDetail>(`/applications/${id}`).then((r) => r.data),
  history: (id: string) => apiClient.get<HistoryRow[]>(`/applications/${id}/history`).then((r) => r.data),
  apply: (schemeId: string, requestedAmount: number) => apiClient.post<AppDetail>('/applications', { schemeId, requestedAmount }).then((r) => r.data),
  tranches: (applicationId: string) => apiClient.get<Tranche[]>(`/applications/${applicationId}/disbursement`).then((r) => r.data),
  /** Own milestones across all applications (backend scopes by owner). */
  milestones: () => apiClient.get<Milestone[]>('/compliance/milestones').then((r) => r.data),
  submitEvidence: (milestoneId: string, file: File, onProgress?: (pct: number) => void) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post<Milestone>(`/compliance/milestones/${milestoneId}/evidence`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (e) => { if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100)); },
    }).then((r) => r.data);
  },
};

// Mirrors StorageService.DOCUMENTS and MAX_BYTES (backend checks magic bytes; this is only the early check).
export const EVIDENCE_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
export const EVIDENCE_MAX_BYTES = 5 * 1024 * 1024;
export const EVIDENCE_HINT = 'PDF, JPEG or PNG, up to 5 MB';
export const validateEvidence = (f: File) =>
  !EVIDENCE_TYPES.includes(f.type) ? 'File must be a PDF, JPEG or PNG.' : f.size > EVIDENCE_MAX_BYTES ? 'File must be 5 MB or smaller.' : null;

export const useMyProfile = () => useQuery({ queryKey: ['bp', 'me'], queryFn: portalApi.me });
export const useMyEligibility = () => useQuery({ queryKey: ['bp', 'eligibility'], queryFn: portalApi.eligibility });
export const useMyApplications = () => useQuery({ queryKey: ['bp', 'applications'], queryFn: portalApi.applications });

/** 12 digits, spaces allowed. */
export const isAadhaar = (v: string) => /^\d{12}$/.test(v.replace(/\s/g, ''));
export const maskAadhaar = (v: string) => { const d = v.replace(/\s/g, ''); return d.length === 12 ? `XXXX XXXX ${d.slice(8)}` : v; };
export const inr = (n: number | null | undefined) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN')}`);
export const label = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ') : '—');

export const useMyDocuments = (id: string | undefined) =>
  useQuery({ queryKey: ['bp', 'documents', id], queryFn: () => portalApi.documents(id as string), enabled: !!id });
export const useMyMilestones = () => useQuery({ queryKey: ['bp', 'milestones'], queryFn: portalApi.milestones });

/** Doc types every beneficiary is expected to provide. */
export const REQUIRED_DOCS = DOC_TYPES.filter((t) => t !== 'OTHER');
export const docLabel = (t: string) => (t === 'INCOME_PROOF' ? 'Income certificate' : label(t));
const TERMINAL = ['REJECTED', 'AUTO_REJECTED', 'TERMINATED'];
/** schemeId → the beneficiary's live (non-rejected) application for it. */
export const appliedBySchemeId = (apps: AppSummary[] | undefined) =>
  new Map((apps ?? []).filter((a) => !TERMINAL.includes(a.status)).map((a) => [a.schemeId, a]));
/** Whole days from now until `iso` (negative = past); null when absent. */
export const daysUntil = (iso: string | null | undefined) => (iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000) : null);

/** Payment schedules of approved applications — no "my tranches" endpoint exists (GET /disbursements is staff-only). */
export const PAYABLE = ['APPROVED', 'CLOSED'];
export function useMySchedules(apps: AppSummary[] | undefined) {
  const approved = (apps ?? []).filter((a) => PAYABLE.includes(a.status));
  const schedules = useQueries({ queries: approved.map((a) => ({ queryKey: ['bp', 'tranches', a.id], queryFn: () => portalApi.tranches(a.id) })) });
  const tranches = schedules.flatMap((q) => q.data ?? []).filter((t) => t.status !== 'CANCELLED');
  return { approved, schedules, tranches, isLoading: schedules.some((q) => q.isLoading) };
}
/** Scheduled / paid / remaining totals and the next unpaid tranche (cancelled excluded). */
export function fundsSummary(tranches: Tranche[]) {
  const live = tranches.filter((t) => t.status !== 'CANCELLED');
  const total = live.reduce((s, t) => s + t.amount, 0);
  const paid = live.filter((t) => t.status === 'PAID').reduce((s, t) => s + t.amount, 0);
  const next = live.filter((t) => t.status !== 'PAID' && t.dueAt).sort((x, y) => (x.dueAt as string).localeCompare(y.dueAt as string))[0];
  return { total, paid, remaining: total - paid, next };
}
const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
export const inrCompact = (n: number) => `₹${compact.format(n)}`;
