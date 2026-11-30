import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../../../test/test-utils';

vi.mock('../../services/beneficiary.service', () => ({ beneficiaryService: { get: vi.fn(), update: vi.fn() } }));

import { beneficiaryService } from '../../services/beneficiary.service';
import BeneficiaryDetailPage from '../BeneficiaryDetailPage';

function renderPage() {
  return renderWithProviders(<Routes><Route path="/admin/beneficiaries/:id" element={<BeneficiaryDetailPage />} /></Routes>, { initialEntries: ['/admin/beneficiaries/b1'] });
}

const beneficiary = { id: 'b1', fullName: 'Ramesh Kumar', identityReference: 'ID-1', email: 'r@example.com', phone: '', address: '',
  regionCode: 'MP-BPL', beneficiaryType: 'INDIVIDUAL', userId: null, createdAt: '2026-01-01T00:00:00Z' };

describe('BeneficiaryDetailPage (real API)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('prefills the form and saves changes through the API', async () => {
    vi.mocked(beneficiaryService.get).mockResolvedValue(beneficiary as never);
    vi.mocked(beneficiaryService.update).mockResolvedValue(beneficiary as never);
    renderPage();
    const name = await screen.findByDisplayValue('Ramesh Kumar');
    fireEvent.change(name, { target: { value: 'Ramesh K.' } });
    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
    expect(await screen.findByRole('status')).toHaveTextContent('Beneficiary profile saved.');
    expect(beneficiaryService.update).toHaveBeenCalledWith('b1', expect.objectContaining({ fullName: 'Ramesh K.' }));
  });

  it('shows not found when the API returns nothing', async () => {
    vi.mocked(beneficiaryService.get).mockResolvedValue(null as never);
    renderPage();
    expect(await screen.findByText('Beneficiary not found.')).toBeInTheDocument();
  });
});
