import { describe, it, expect, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../../test/test-utils';

vi.mock('../api', async (orig) => {
  const actual = await orig<typeof import('../api')>();
  return {
    ...actual,
    useMyProfile: () => ({ isSuccess: true, isLoading: false, data: { id: 'b1' } }),
    useMyEligibility: () => ({
      isLoading: false, isError: false, error: null, refetch: vi.fn(),
      data: [
        { schemeId: 's1', schemeCode: 'A', schemeName: 'Housing Aid', score: 80, eligible: true,
          criterionResults: [{ criterionId: 'c1', description: 'Income below limit', mandatory: true, passed: true, pointsAwarded: 40, beneficiaryValue: '90000' }] },
        { schemeId: 's2', schemeCode: 'B', schemeName: 'Farm Grant', score: 20, eligible: false, criterionResults: [] },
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
    expect(screen.getByText('Not eligible')).toBeInTheDocument();
  });
});

describe('aadhaar helpers', () => {
  it('validates 12 digits and masks', () => {
    expect(isAadhaar('1234 5678 9012')).toBe(true);
    expect(isAadhaar('12345')).toBe(false);
    expect(maskAadhaar('123456789012')).toBe('XXXX XXXX 9012');
  });
});
