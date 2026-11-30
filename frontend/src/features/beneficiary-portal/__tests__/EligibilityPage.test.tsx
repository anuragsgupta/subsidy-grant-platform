import { describe, it, expect, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { renderWithProviders } from '../../../test/test-utils';

// jsdom has no ResizeObserver; recharts' ResponsiveContainer needs one.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

vi.mock('../api', async (orig) => {
  const actual = await orig<typeof import('../api')>();
  return {
    ...actual,
    useMyProfile: () => ({ isSuccess: true, isLoading: false, data: { id: 'b1' } }),
    useMyApplications: () => ({ data: [{ id: 'a9', schemeId: 's3', referenceNo: 'REF-9', status: 'SUBMITTED' }] }),
    useMyEligibility: () => ({
      isLoading: false, isError: false, error: null, refetch: vi.fn(),
      data: [
        { schemeId: 's1', schemeCode: 'A', schemeName: 'Housing Aid', score: 80, eligible: true,
          criterionResults: [{ criterionId: 'c1', description: 'Income below limit', mandatory: true, passed: true, pointsAwarded: 40, beneficiaryValue: '90000' }] },
        { schemeId: 's2', schemeCode: 'B', schemeName: 'Farm Grant', score: 20, eligible: false,
          criterionResults: [{ criterionId: 'c2', description: 'Owns land', mandatory: true, passed: false, pointsAwarded: 0, beneficiaryValue: null }] },
        { schemeId: 's3', schemeCode: 'C', schemeName: 'Solar Aid', score: 90, eligible: true, criterionResults: [] },
      ],
    }),
  };
});

import EligibilityPage from '../pages/EligibilityPage';
import { isAadhaar, maskAadhaar } from '../api';

describe('beneficiary EligibilityPage', () => {
  it('shows Apply only for eligible schemes', () => {
    renderWithProviders(<EligibilityPage />);
    expect(screen.getByText('Housing Aid')).toBeInTheDocument();
    expect(screen.getByText('Income below limit')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Apply' })).toHaveLength(1);
    expect(within(screen.getByRole('article', { name: 'Farm Grant' })).getByText('Not eligible')).toBeInTheDocument();
    expect(screen.getByText(/You qualify for 2 of 3/)).toBeInTheDocument();
    expect(screen.getByText(/Blocked by mandatory rule: Owns land/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Applied · track REF-9/ })).toHaveAttribute('href', '/beneficiary/applications/a9');
  });
});

describe('aadhaar helpers', () => {
  it('validates 12 digits and masks', () => {
    expect(isAadhaar('1234 5678 9012')).toBe(true);
    expect(isAadhaar('12345')).toBe(false);
    expect(maskAadhaar('123456789012')).toBe('XXXX XXXX 9012');
  });
});
