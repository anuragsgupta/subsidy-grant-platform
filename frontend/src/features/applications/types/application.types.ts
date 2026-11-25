export type VerificationLevel = 'FIELD' | 'DISTRICT' | 'SECOND_DISTRICT' | 'FINANCE';
export type ApplicationStatus =
  | 'DRAFT' | 'SUBMITTED' | 'AUTO_REJECTED' | 'FIELD_PENDING' | 'DISTRICT_REVIEW'
  | 'SECOND_REVIEW' | 'FINANCE_REVIEW' | 'BUDGET_HOLD' | 'APPROVED' | 'REJECTED'
  | 'CLOSED' | 'TERMINATED'
  | 'UNDER_REVIEW' | 'CLARIFICATION_REQUIRED' | 'FIELD_VERIFIED' | 'DISTRICT_APPROVED'
  | 'FINANCE_APPROVED' | 'DISBURSEMENT_IN_PROGRESS' | 'COMPLETED' | 'ON_HOLD';
export interface ApplicationSummary {
  id: string;
  referenceNo: string;
  beneficiaryId: string;
  beneficiaryFullName: string;
  schemeId: string;
  schemeCode: string;
  requestedAmount: number;
  status: ApplicationStatus;
  eligibilityScore?: number | null;
  riskTier?: 'LOW' | 'MEDIUM' | 'HIGH' | null;
  currentLevel?: VerificationLevel | null;
  verificationLevel?: VerificationLevel | null;
  availableActions?: string[];
  createdAt: string;
}
export interface Application extends ApplicationSummary {
  schemeName: string;
  approvedAmount?: number | null;
  submittedAt: string | null;
  updatedAt: string;
  eligibilityScore?: number | null;
  eligibilityDecision?: 'ELIGIBLE' | 'INELIGIBLE' | 'PENDING' | 'CLARIFICATION_REQUIRED';
  eligibilityExplanation?: string[];
  auditHistory?: AuditEvent[];
}
export interface CreateApplicationRequest {
  beneficiaryId: string;
  schemeId: string;
  referenceNo: string;
  requestedAmount: number;
}
export interface ApplicationStatusHistory {
  id: string;
  applicationId: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  actorId: string | null;
  action: string;
  comment: string | null;
  occurredAt: string;
}

export interface AuditEvent {
  id: number | string;
  occurredAt: string;
  actorRole: string;
  action: string;
  entityType: string;
  remark: string | null;
  newValue?: unknown;
}