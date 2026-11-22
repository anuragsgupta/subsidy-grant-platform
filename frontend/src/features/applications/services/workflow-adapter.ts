import type { ApplicationStatus } from '../types/application.types';
import type { UserRole } from '../../../types/auth';

export type WorkflowAction = 'approve' | 'reject' | 'clarification';
export type VerificationLevel = 'FIELD' | 'DISTRICT' | 'FINANCE';

export function levelForStatus(status: ApplicationStatus, verificationLevel?: VerificationLevel | null): VerificationLevel | null {
  if (status === 'FIELD_VERIFIED') return 'DISTRICT';
  if (status === 'DISTRICT_APPROVED') return 'FINANCE';
  if (status === 'UNDER_REVIEW' || status === 'CLARIFICATION_REQUIRED' || status === 'SUBMITTED') return verificationLevel || 'FIELD';
  return null;
}

export function roleForLevel(level: VerificationLevel): UserRole {
  if (level === 'FIELD') return 'FIELD_OFFICER';
  if (level === 'DISTRICT') return 'DISTRICT_OFFICER';
  return 'FINANCE_APPROVER';
}

export function statusForAction(status: ApplicationStatus, role: UserRole, action: WorkflowAction, verificationLevel?: VerificationLevel | null): ApplicationStatus | null {
  const level = levelForStatus(status, verificationLevel);
  const roleMatches = level !== null && roleForLevel(level) === role;

  if (action === 'reject') {
    return roleMatches && ['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'FIELD_VERIFIED', 'DISTRICT_APPROVED', 'ON_HOLD'].includes(status)
      ? 'REJECTED'
      : null;
  }
  if (action === 'clarification') {
    return roleMatches && ['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'FIELD_VERIFIED', 'DISTRICT_APPROVED', 'ON_HOLD'].includes(status)
      ? 'CLARIFICATION_REQUIRED'
      : null;
  }
  if (!roleMatches) return null;
  if (status === 'UNDER_REVIEW') {
    if (level === 'FIELD') return 'FIELD_VERIFIED';
    if (level === 'DISTRICT') return 'DISTRICT_APPROVED';
    return 'FINANCE_APPROVED';
  }
  if (status === 'FIELD_VERIFIED' && level === 'DISTRICT') return 'DISTRICT_APPROVED';
  if (status === 'DISTRICT_APPROVED' && level === 'FINANCE') return 'FINANCE_APPROVED';
  return null;
}

export function currentLevel(status: ApplicationStatus, verificationLevel?: VerificationLevel | null): string {
  return levelForStatus(status, verificationLevel) || '—';
}