import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../../../test/test-utils';

vi.mock('../../services/scheme.service', () => ({ schemeService: { get: vi.fn() } }));

import { schemeService } from '../../services/scheme.service';
import SchemeDetailPage from '../SchemeDetailPage';

function renderPage() {
  return renderWithProviders(<Routes><Route path="/schemes/:id" element={<SchemeDetailPage />} /></Routes>, { initialEntries: ['/schemes/s1'] });
}

describe('SchemeDetailPage (real API)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the scheme, its criteria and tranche plan', async () => {
    vi.mocked(schemeService.get).mockResolvedValue({
      id: 's1', code: 'AGR-001', name: 'Agricultural Fund', status: 'OPEN', description: 'Farm support',
      minGrantAmount: 1000, maxGrantAmount: 5000, startDate: '2026-01-01', endDate: '2026-12-31',
      criteria: [{ id: 'c1', attribute: 'AGE', operator: 'GTE', threshold: '18', mandatory: true }],
      milestoneTemplates: [{ id: 'm1', name: 'Setup', tranchePercentage: 100, dueDays: 30 }],
    } as never);
    renderPage();
    expect(await screen.findByText('Agricultural Fund')).toBeInTheDocument();
    expect(schemeService.get).toHaveBeenCalledWith('s1');
    expect(screen.getByText('Mandatory')).toBeInTheDocument();
    expect(screen.getByText(/Setup — 100%/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /start application/i })).toHaveAttribute('href', '/applications/new?schemeId=s1');
  });

  it('shows not found when the API returns nothing', async () => {
    vi.mocked(schemeService.get).mockResolvedValue(null as never);
    renderPage();
    expect(await screen.findByText('Scheme not found.')).toBeInTheDocument();
  });
});
