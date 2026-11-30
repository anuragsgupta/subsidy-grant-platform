import { describe, it, expect, vi } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderWithProviders } from '../../../test/test-utils';

vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { fullName: 'Asha Rao', role: 'ADMIN' }, logout: vi.fn() }) }));
// jsdom has no ResizeObserver; recharts' ResponsiveContainer needs one.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const ok = <T,>(data: T) => ({ data, isLoading: false, isError: false, isSuccess: true, error: null, refetch: vi.fn() });
const PIPELINE = [
  { schemeName: 'Housing', status: 'APPROVED', socialCategory: 'SC', count: 3 },
  { schemeName: 'Housing', status: 'REJECTED', socialCategory: 'GENERAL', count: 1 },
  { schemeName: 'Solar', status: 'FIELD_PENDING', socialCategory: 'OBC', count: 2 },
];
const UTIL = [
  { schemeId: 's1', schemeName: 'Housing', regionId: 1, regionName: 'North', allocated: 1_000_000, committed: 100_000, disbursed: 400_000, remaining: 500_000, utilizationPct: 40, commitmentPct: 50 },
  { schemeId: 's1', schemeName: 'Housing', regionId: 2, regionName: 'South', allocated: 1_000_000, committed: 0, disbursed: 100_000, remaining: 900_000, utilizationPct: 10, commitmentPct: 10 },
];
const USERS = [
  { id: 'u1', username: 'admin', fullName: 'Asha Rao', email: 'a@x.in', active: true, role: 'ADMIN' },
  { id: 'u2', username: 'fo1', fullName: 'Field One', email: 'f@x.in', active: true, role: 'FIELD_OFFICER' },
  { id: 'u3', username: 'ben', fullName: 'Ben Kumar', email: 'b@x.in', active: false, role: 'BENEFICIARY' },
];

vi.mock('../api', async (orig) => {
  const actual = await orig<typeof import('../api')>();
  return {
    ...actual,
    useSchemes: () => ok([{ id: 's1', name: 'Housing', code: 'HSG', status: 'OPEN' }, { id: 's2', name: 'Solar', code: 'SOL', status: 'DRAFT' }]),
    usePipeline: () => ok(PIPELINE),
    useUtilization: () => ok(UTIL),
    useApplications: () => ok({ content: [{ id: 'a1', createdAt: new Date().toISOString() }, { id: 'a2', createdAt: '2020-01-01T00:00:00Z' }], totalElements: 2 }),
    useRecentAudit: () => ok([{ id: 1, action: 'APPLICATION_SUBMITTED', entityType: 'APPLICATION', referenceNo: 'REF-9', actorRole: 'BENEFICIARY', actorType: 'USER', occurredAt: '2026-11-01T10:00:00Z' }]),
    useFlags: () => ok({ content: [{ id: 'f1', referenceNo: 'REF-7', beneficiaryName: 'Ben', flagType: 'OVERDUE', status: 'OPEN', milestoneName: 'Roof photo', openedAt: '2026-11-01T00:00:00Z' }] }),
    useMilestones: () => ok([]),
    useUsers: () => ok({ content: USERS, totalElements: 3 }),
  };
});

import { approvalRate, budgetBy } from '../api';
import { AdminLayout } from '../AdminLayout';
import DashboardPage from '../pages/DashboardPage';
import UsersPage from '../pages/UsersPage';

describe('admin portal', () => {
  it('layout renders grouped nav and the admin breadcrumb', () => {
    renderWithProviders(<AdminLayout />, { initialEntries: ['/admin/audit'] });
    const nav = screen.getByRole('complementary', { name: 'Admin navigation' });
    for (const l of ['Dashboard', 'Schemes', 'Users', 'Analytics', 'Compliance', 'Audit log']) expect(within(nav).getByRole('link', { name: l })).toBeInTheDocument();
    expect(within(nav).getByText('Admin console')).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Breadcrumb' })).getByText('Audit log')).toBeInTheDocument();
  });

  it('dashboard shows KPIs derived from the API hooks', () => {
    renderWithProviders(<DashboardPage />);
    const kpi = (name: string) => screen.getByText(name).closest('div[class*="p-5"]') as HTMLElement;
    expect(within(kpi('Active schemes')).getByText('1')).toBeInTheDocument();
    expect(within(kpi('Applications (30 days)')).getByText('1')).toBeInTheDocument();
    expect(within(kpi('Approval rate')).getByText('75%')).toBeInTheDocument();
    expect(within(kpi('Funds disbursed')).getByText(/25% of ₹20,00,000 budget/)).toBeInTheDocument();
    expect(screen.getByText('REF-7 · Ben')).toBeInTheDocument();
    expect(screen.getByText('APPLICATION SUBMITTED')).toBeInTheDocument();
  });

  it('derives approval rate and budget use', () => {
    expect(approvalRate(PIPELINE)).toBe(75);
    expect(approvalRate([])).toBeNull();
    const [b] = budgetBy(UTIL, 'scheme');
    expect(b).toMatchObject({ allocated: 2_000_000, disbursed: 500_000, usedPct: 30 });
    expect(budgetBy(UTIL, 'region').map((r) => r.usedPct)).toEqual([50, 10]);
  });

  it('users page filters by role with counts', () => {
    renderWithProviders(<UsersPage />);
    const group = screen.getByRole('group', { name: 'Filter by role' });
    fireEvent.click(within(group).getByRole('button', { name: /Field Officer/ }));
    expect(screen.getByText('Field One')).toBeInTheDocument();
    expect(screen.queryByText('Ben Kumar')).not.toBeInTheDocument();
    expect(within(group).getByRole('button', { name: /All/ })).toHaveTextContent('3');
  });
});
