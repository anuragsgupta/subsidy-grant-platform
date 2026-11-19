import type { PagedResponse } from './api.types';

export type SchemeStatus = 'DRAFT' | 'OPEN' | 'PAUSED' | 'CLOSED';
export type RegionType = 'STATE' | 'DISTRICT';
export type ApplicationStatus = 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'CLARIFICATION_REQUIRED' | 'FIELD_VERIFIED' | 'DISTRICT_APPROVED' | 'FINANCE_APPROVED' | 'REJECTED' | 'DISBURSEMENT_IN_PROGRESS' | 'COMPLETED' | 'ON_HOLD';
export type BeneficiaryType = 'INDIVIDUAL' | 'ORGANIZATION' | 'BUSINESS';

export interface SchemeSummary { id: string; name: string; code: string; status: SchemeStatus; startDate: string; endDate: string; minGrantAmount: string; maxGrantAmount: string }
export interface Scheme extends SchemeSummary { description: string | null; createdAt: string; updatedAt: string }
export interface CreateSchemeRequest { name: string; code: string; description?: string; startDate: string; endDate: string; minGrantAmount: number | string; maxGrantAmount: number | string; status?: SchemeStatus }
export interface UpdateSchemeRequest { name: string; description?: string; startDate: string; endDate: string; minGrantAmount: number | string; maxGrantAmount: number | string }

export interface Role { id: number; name: string; description: string; createdAt: string }
export interface Region { id: number; code: string; name: string; type: RegionType; parentId: number | null }
export interface UserSummary { id: string; username: string; fullName: string; email: string; active: boolean; role: string }
export interface UserDetail { id: string; username: string; fullName: string; email: string; phone: string | null; active: boolean; role: string; regionIds: number[]; createdAt: string; updatedAt: string }
export interface CreateUserRequest { username: string; password: string; fullName: string; email: string; phone?: string; roleId: number; regionIds: number[] }
export interface UpdateUserRequest { fullName: string; phone?: string }

export interface AuditLog { id: number; occurredAt: string; actorId: string | null; actorRole: string | null; actorType: 'USER' | 'SYSTEM' | 'API_CLIENT'; action: string; entityType: string; entityId: string | null; referenceNo: string | null; oldValue: unknown; newValue: unknown; remark: string | null; correlationId: string | null; ipAddress: string | null }

export interface ApplicationSummary { id: string; referenceNo: string; beneficiaryId: string; beneficiaryFullName: string; schemeId: string; schemeCode: string; requestedAmount: string; status: ApplicationStatus; createdAt: string }
export interface Application extends ApplicationSummary { schemeName: string; submittedAt: string | null; updatedAt: string }
export interface BeneficiarySummary { id: string; userId: string | null; beneficiaryType: BeneficiaryType; fullName: string; identityReference: string; regionCode: string | null }
export interface Setting { key: string; value: string; valueType: 'STRING' | 'INTEGER' | 'DECIMAL' | 'BOOLEAN'; description: string; updatedBy: string | null; createdAt: string; updatedAt: string }

export type SchemesPage = PagedResponse<SchemeSummary>;
export type UsersPage = PagedResponse<UserSummary>;
export type AuditsPage = PagedResponse<AuditLog>;
export type ApplicationsPage = PagedResponse<ApplicationSummary>;
export type BeneficiariesPage = PagedResponse<BeneficiarySummary>;
