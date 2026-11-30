import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders } from '../../../../test/test-utils';

vi.mock('../../services/application.service', () => ({ applicationService: { create: vi.fn(), setStatus: vi.fn() } }));
vi.mock('../../../beneficiaries/services/beneficiary.service', () => ({ beneficiaryService: { list: vi.fn() } }));
vi.mock('../../../schemes/services/scheme.service', () => ({ schemeService: { list: vi.fn() } }));

import { applicationService } from '../../services/application.service';
import { beneficiaryService } from '../../../beneficiaries/services/beneficiary.service';
import { schemeService } from '../../../schemes/services/scheme.service';
import SubmitApplicationPage from '../SubmitApplicationPage';

describe('SubmitApplicationPage (real API)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(beneficiaryService.list).mockResolvedValue({ content: [{ id: 'b1', fullName: 'Ramesh Kumar', identityReference: 'ID-1' }] } as never);
    vi.mocked(schemeService.list).mockResolvedValue({ content: [
      { id: 's1', name: 'Open Fund', status: 'OPEN', minGrantAmount: 1000, maxGrantAmount: 5000 },
      { id: 's2', name: 'Draft Fund', status: 'DRAFT', minGrantAmount: 1000, maxGrantAmount: 5000 },
    ] } as never);
  });

  it('offers only OPEN schemes and keeps submit disabled until the form is complete', async () => {
    renderWithProviders(<SubmitApplicationPage />);
    expect(await screen.findByRole('option', { name: /Open Fund/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /Draft Fund/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /submit application/i })).toBeDisabled();
  });

  it('creates and submits a draft, then shows the reference number', async () => {
    vi.mocked(applicationService.create).mockResolvedValue({ id: 'a1', referenceNo: 'APP-0001', status: 'DRAFT' } as never);
    vi.mocked(applicationService.setStatus).mockResolvedValue({ id: 'a1', referenceNo: 'APP-0001', status: 'SUBMITTED' } as never);
    renderWithProviders(<SubmitApplicationPage />);
    await screen.findByRole('option', { name: /Open Fund/ });
    fireEvent.change(screen.getByLabelText(/^beneficiary/i), { target: { value: 'b1' } });
    fireEvent.change(screen.getByLabelText(/open scheme/i), { target: { value: 's1' } });
    fireEvent.change(screen.getByLabelText(/requested grant amount/i), { target: { value: '2500' } });
    fireEvent.click(screen.getByRole('button', { name: /submit application/i }));
    expect(await screen.findByText('APP-0001')).toBeInTheDocument();
    expect(applicationService.create).toHaveBeenCalledWith(expect.objectContaining({ beneficiaryId: 'b1', schemeId: 's1', requestedAmount: 2500 }));
    expect(applicationService.setStatus).toHaveBeenCalledWith('a1', 'SUBMITTED');
  });
});
