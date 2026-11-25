import type { ApplicationStatus } from '../types/application.types';
import type { UserRole } from '../../../types/auth';

export type WorkflowAction = 'approve' | 'reject' | 'clarification';
export type VerificationLevel = 'FIELD' | 'DISTRICT' | 'SECOND_DISTRICT' | 'FINANCE';

export function levelForStatus(status: ApplicationStatus, verificationLevel?: VerificationLevel | null): VerificationLevel | null {
  if (status === 'FIELD_PENDING') return 'FIELD';
  if (status === 'DISTRICT_REVIEW') return 'DISTRICT';
  if (status === 'SECOND_REVIEW') return 'SECOND_DISTRICT';
  if (status === 'FINANCE_REVIEW') return 'FINANCE';
  if (status === 'FIELD_VERIFIED') return 'DISTRICT';
  if (status === 'DISTRICT_APPROVED') return 'FINANCE';
  if (status === 'UNDER_REVIEW' || status === 'CLARIFICATION_REQUIRED' || status === 'SUBMITTED') return verificationLevel || 'FIELD';
  return null;
}

export function roleForLevel(level: VerificationLevel): UserRole {
  if (level === 'FIELD') return 'FIELD_OFFICER';
  if (level === 'DISTRICT' || level === 'SECOND_DISTRICT') return 'DISTRICT_OFFICER';
  return 'FINANCE_APPROVER';
}

export function statusForAction(status: ApplicationStatus, role: UserRole, action: WorkflowAction, verificationLevel?: VerificationLevel | null): ApplicationStatus | null {
  const level = levelForStatus(status, verificationLevel);
  const roleMatches = level !== null && roleForLevel(level) === role;

  if (action === 'reject') {
    return roleMatches && ['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'FIELD_VERIFIED', 'DISTRICT_APPROVED', 'ON_HOLD', 'DISTRICT_REVIEW', 'SECOND_REVIEW', 'FINANCE_REVIEW'].includes(status)
      ? 'REJECTED'
      : null;
  }
  if (action === 'clarification') {
    return roleMatches && level !== 'FINANCE' && ['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'FIELD_VERIFIED', 'DISTRICT_APPROVED', 'ON_HOLD', 'DISTRICT_REVIEW', 'SECOND_REVIEW'].includes(status)
      ? status === 'DISTRICT_REVIEW' || status === 'SECOND_REVIEW' ? 'FIELD_PENDING' : 'CLARIFICATION_REQUIRED'
      : null;
  }
  if (!roleMatches) return null;
  if (status === 'FINANCE_REVIEW' && level === 'FINANCE') return 'APPROVED';
  if (status === 'SECOND_REVIEW' && level === 'SECOND_DISTRICT') return 'FINANCE_REVIEW';
  if (status === 'DISTRICT_REVIEW' && level === 'DISTRICT') return 'APPROVED';
  if (status === 'FIELD_PENDING') return null;
  if (status === 'UNDER_REVIEW') {
    if (level === 'FIELD') return 'FIELD_VERIFIED';
    if (level === 'DISTRICT') return 'DISTRICT_APPROVED';
    if (level === 'SECOND_DISTRICT') return 'FINANCE_REVIEW';
    return 'FINANCE_APPROVED';
  }
  if (status === 'FIELD_VERIFIED' && level === 'DISTRICT') return 'DISTRICT_APPROVED';
  if (status === 'DISTRICT_APPROVED' && level === 'FINANCE') return 'FINANCE_APPROVED';
  return null;
}

export function currentLevel(status: ApplicationStatus, verificationLevel?: VerificationLevel | null): string {
  return levelForStatus(status, verificationLevel) || '—';
}