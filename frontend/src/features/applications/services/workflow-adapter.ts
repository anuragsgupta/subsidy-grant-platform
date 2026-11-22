import type { ApplicationStatus } from '../types/application.types';
import type { UserRole } from '../../../types/auth';

export type WorkflowAction = 'approve' | 'reject' | 'clarification';
export function statusForAction(status: ApplicationStatus, role: UserRole, action: WorkflowAction, verificationLevel?: string | null): ApplicationStatus | null {
  if (action === 'reject') return ['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'FIELD_VERIFIED', 'DISTRICT_APPROVED', 'FINANCE_APPROVED', 'ON_HOLD'].includes(status) ? 'REJECTED' : null;
  if (action === 'clarification') return role === 'FIELD_OFFICER' && status === 'UNDER_REVIEW' ? 'CLARIFICATION_REQUIRED' : null;
  if (status === 'UNDER_REVIEW' && verificationLevel === 'FIELD' && role === 'FIELD_OFFICER') return 'FIELD_VERIFIED';
  if (status === 'UNDER_REVIEW' && verificationLevel === 'DISTRICT' && role === 'DISTRICT_OFFICER') return 'DISTRICT_APPROVED';
  if (status === 'UNDER_REVIEW' && verificationLevel === 'FINANCE' && role === 'FINANCE_APPROVER') return 'FINANCE_APPROVED';
  if (role === 'FIELD_OFFICER' && status === 'UNDER_REVIEW' && !verificationLevel) return 'FIELD_VERIFIED';
  if (role === 'ADMIN' && status === 'SUBMITTED') return 'UNDER_REVIEW';
  return null;
}

export function currentLevel(status: ApplicationStatus): string {
  if (['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED'].includes(status)) return 'FIELD';
  if (status === 'FIELD_VERIFIED') return 'DISTRICT';
  if (status === 'DISTRICT_APPROVED') return 'FINANCE';
  return '—';
}