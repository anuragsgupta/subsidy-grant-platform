import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../../../test/test-utils';

vi.mock('../../services/application.service', () => ({ applicationService: { list: vi.fn() } }));

import { applicationService } from '../../services/application.service';
import ApplicationListPage from '../ApplicationListPage';

describe('ApplicationListPage (real API)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders applications returned by the API', async () => {
    vi.mocked(applicationService.list).mockResolvedValue({ content: [
      { id: 'a1', referenceNo: 'APP-0001', beneficiaryFullName: 'Ramesh Kumar', schemeCode: 'AGR', requestedAmount: 25000, status: 'DISTRICT_REVIEW' },
      { id: 'a2', referenceNo: 'APP-0002', beneficiaryFullName: 'Sita Devi', schemeCode: 'RHS', requestedAmount: 10000, status: 'APPROVED' },
    ] } as never);
    renderWithProviders(<ApplicationListPage />);
    expect(await screen.findByText('APP-0001')).toBeInTheDocument();
    expect(screen.getByText('APP-0002')).toBeInTheDocument();
    expect(screen.getByText('DISTRICT REVIEW')).toBeInTheDocument();
  });

  it('shows the empty state when there are no applications', async () => {
    vi.mocked(applicationService.list).mockResolvedValue({ content: [] } as never);
    renderWithProviders(<ApplicationListPage />);
    expect(await screen.findByText('No applications have been submitted.')).toBeInTheDocument();
  });
});
