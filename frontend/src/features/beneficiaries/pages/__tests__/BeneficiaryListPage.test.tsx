import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '../../../../test/test-utils';

vi.mock('../../services/beneficiary.service', () => ({ beneficiaryService: { list: vi.fn() } }));

import { beneficiaryService } from '../../services/beneficiary.service';
import BeneficiaryListPage from '../BeneficiaryListPage';

describe('BeneficiaryListPage (real API)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders beneficiaries and filters them by search', async () => {
    vi.mocked(beneficiaryService.list).mockResolvedValue({ content: [
      { id: 'b1', fullName: 'Ramesh Kumar', identityReference: 'ID-1', beneficiaryType: 'INDIVIDUAL', regionCode: 'MP-BPL' },
      { id: 'b2', fullName: 'Sita Devi', identityReference: 'ID-2', beneficiaryType: 'INDIVIDUAL', regionCode: 'MP-VDS' },
    ] } as never);
    renderWithProviders(<BeneficiaryListPage />);
    expect(await screen.findByText('Ramesh Kumar')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/search name/i), { target: { value: 'sita' } });
    expect(screen.queryByText('Ramesh Kumar')).not.toBeInTheDocument();
    expect(screen.getByText('Sita Devi')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/search name/i), { target: { value: 'nobody' } });
    expect(screen.getByText('No matching beneficiaries.')).toBeInTheDocument();
  });

  it('shows the empty state when none are registered', async () => {
    vi.mocked(beneficiaryService.list).mockResolvedValue({ content: [] } as never);
    renderWithProviders(<BeneficiaryListPage />);
    expect(await screen.findByText('No beneficiaries have been registered yet.')).toBeInTheDocument();
  });
});
