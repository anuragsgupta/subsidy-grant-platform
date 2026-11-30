import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../../../test/test-utils';

vi.mock('../../services/scheme.service', () => ({ schemeService: { list: vi.fn() } }));

import { schemeService } from '../../services/scheme.service';
import SchemeListPage from '../SchemeListPage';

const scheme = (id: string, name: string, status: string) =>
  ({ id, code: id.toUpperCase(), name, status, description: '', minGrantAmount: 1000, maxGrantAmount: 5000 });

describe('SchemeListPage (real API)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders schemes returned by the API', async () => {
    vi.mocked(schemeService.list).mockResolvedValue({ content: [scheme('s1', 'Agricultural Fund', 'OPEN'), scheme('s2', 'Rural Housing', 'DRAFT')] } as never);
    renderWithProviders(<SchemeListPage />);
    expect(await screen.findByText('Agricultural Fund')).toBeInTheDocument();
    expect(screen.getByText('Rural Housing')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /view scheme details/i })[0]).toHaveAttribute('href', '/schemes/s1');
  });

  it('shows the empty state when the API returns no schemes', async () => {
    vi.mocked(schemeService.list).mockResolvedValue({ content: [] } as never);
    renderWithProviders(<SchemeListPage />);
    expect(await screen.findByText('No schemes are available.')).toBeInTheDocument();
  });

  it('shows the backend error state when the request fails', async () => {
    vi.mocked(schemeService.list).mockRejectedValue(new Error('down'));
    renderWithProviders(<SchemeListPage />);
    expect(await screen.findByText(/backend not available/i)).toBeInTheDocument();
  });
});
