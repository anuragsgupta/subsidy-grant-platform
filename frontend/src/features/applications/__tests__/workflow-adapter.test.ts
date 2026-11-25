import { describe, expect, it } from 'vitest';
import { currentLevel, statusForAction } from '../services/workflow-adapter';

describe('workflow adapter', () => {
  it('allows role-appropriate approval transitions only', () => {
    expect(statusForAction('UNDER_REVIEW', 'FIELD_OFFICER', 'approve', 'FIELD')).toBe('FIELD_VERIFIED');
    expect(statusForAction('UNDER_REVIEW', 'DISTRICT_OFFICER', 'approve', 'DISTRICT')).toBe('DISTRICT_APPROVED');
    expect(statusForAction('UNDER_REVIEW', 'FINANCE_APPROVER', 'approve', 'FINANCE')).toBe('FINANCE_APPROVED');
    expect(statusForAction('COMPLETED', 'ADMIN', 'approve')).toBeNull();
    expect(statusForAction('SUBMITTED', 'BENEFICIARY', 'approve')).toBeNull();
  });
  it('permits rejection and clarification only for valid workflow states', () => {
    expect(statusForAction('UNDER_REVIEW', 'FIELD_OFFICER', 'reject', 'FIELD')).toBe('REJECTED');
    expect(statusForAction('UNDER_REVIEW', 'FIELD_OFFICER', 'clarification')).toBe('CLARIFICATION_REQUIRED');
    expect(statusForAction('COMPLETED', 'ADMIN', 'reject')).toBeNull();
    expect(statusForAction('FIELD_VERIFIED', 'FIELD_OFFICER', 'clarification')).toBeNull();
  });
  it('routes stage approvals to district and finance roles', () => {
    expect(statusForAction('FIELD_VERIFIED', 'DISTRICT_OFFICER', 'approve', 'FIELD')).toBe('DISTRICT_APPROVED');
    expect(statusForAction('DISTRICT_APPROVED', 'FINANCE_APPROVER', 'approve', 'DISTRICT')).toBe('FINANCE_APPROVED');
    expect(statusForAction('FIELD_VERIFIED', 'FIELD_OFFICER', 'approve', 'FIELD')).toBeNull();
  });
  it('maps current status to a display level without claiming backend assignment', () => {
    expect(currentLevel('UNDER_REVIEW')).toBe('FIELD');
    expect(currentLevel('FIELD_VERIFIED')).toBe('DISTRICT');
    expect(currentLevel('DISTRICT_APPROVED')).toBe('FINANCE');
    expect(currentLevel('FINANCE_REVIEW')).toBe('FINANCE');
    expect(currentLevel('SECOND_REVIEW')).toBe('SECOND_DISTRICT');
    expect(currentLevel('COMPLETED')).toBe('—');
  });
  it('allows finance decisions only for the finance review state', () => {
    expect(statusForAction('FINANCE_REVIEW', 'FINANCE_APPROVER', 'approve', 'FINANCE')).toBe('APPROVED');
    expect(statusForAction('FINANCE_REVIEW', 'FINANCE_APPROVER', 'reject', 'FINANCE')).toBe('REJECTED');
    expect(statusForAction('FINANCE_REVIEW', 'FINANCE_APPROVER', 'clarification', 'FINANCE')).toBeNull();
    expect(statusForAction('FINANCE_REVIEW', 'DISTRICT_OFFICER', 'approve', 'FINANCE')).toBeNull();
  });
});