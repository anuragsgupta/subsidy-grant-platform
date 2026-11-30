import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../../../test/test-utils';

vi.mock('../../../../contexts/AuthContext', () => ({ useAuth: vi.fn() }));
vi.mock('../../../../services/domain.service', () => ({
  schemeService: { list: vi.fn() },
  userService: { list: vi.fn() },
  applicationService: { list: vi.fn() },
  auditService: { list: vi.fn() },
}));

import { useAuth } from '../../../../contexts/AuthContext';
import { schemeService, userService, applicationService, auditService } from '../../../../services/domain.service';
import DashboardPage from '../DashboardPage';

function asRole(role: string) {
  vi.mocked(useAuth).mockReturnValue({ user: { id: 'u1', role } as never, isAuthenticated: true, isInitializing: false, login: vi.fn(), logout: vi.fn() } as never);
}

describe('DashboardPage (real API)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(schemeService.list).mockResolvedValue({ content: [
      { id: 's1', code: 'AGR', name: 'Agricultural Fund', status: 'OPEN', startDate: '2026-01-01', endDate: '2026-12-31' },
    ] } as never);
    vi.mocked(applicationService.list).mockResolvedValue({ content: [] } as never);
    vi.mocked(auditService.list).mockResolvedValue({ content: [
      { id: 1, action: 'TRANCHE_RELEASED', entityType: 'DISBURSEMENT_TRANCHE', occurredAt: '2026-11-01T10:00:00Z' },
    ] } as never);
  });

  it('shows live data for an admin', async () => {
    asRole('ADMIN');
    vi.mocked(userService.list).mockResolvedValue({ content: [{ id: 'u1' }, { id: 'u2' }] } as never);
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('Agricultural Fund')).toBeInTheDocument();
    expect(screen.getByText('TRANCHE RELEASED')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /manage users/i })).toBeInTheDocument();
  });

  it('still renders when some endpoints are forbidden for the role', async () => {
    asRole('FIELD_OFFICER');
    vi.mocked(userService.list).mockRejectedValue(new Error('403'));
    vi.mocked(auditService.list).mockRejectedValue(new Error('403'));
    renderWithProviders(<DashboardPage />);
    expect(await screen.findByText('Agricultural Fund')).toBeInTheDocument();
    expect(screen.getByText('No audit activity available.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /open verification queue/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /manage users/i })).not.toBeInTheDocument();
  });
});
