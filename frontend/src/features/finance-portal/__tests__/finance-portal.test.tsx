import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { renderWithProviders } from '../../../test/test-utils';
import { ROLE_DEFAULT_ROUTES } from '../../../types/auth';

const mockAuth = { user: null as null | { role: string }, isAuthenticated: true, isInitializing: false, logout: vi.fn(), login: vi.fn() };
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => mockAuth }));
// jsdom has no ResizeObserver; recharts' ResponsiveContainer needs one.
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const region = (regionId: number, allocated: number, committed: number, disbursed: number, complianceRate: number | null) => ({
  regionId, regionName: `Region ${regionId}`, allocated, committed, disbursed, remaining: allocated - committed - disbursed,
  totalMilestones: 2, verifiedMilestones: 1, overdueMilestones: 0, complianceRate,
});
const REGIONS = [region(1, 1_000_000, 200_000, 300_000, 75.5), region(2, 500_000, 50_000, 100_000, null)];
const tranche = (id: string, status: string, releasable: boolean, blockedReason: string | null = null) => ({
  id, applicationId: `app-${id}`, referenceNo: `REF-${id}`, beneficiaryName: `Ben ${id}`, schemeName: 'Housing', regionId: 1,
  sequence: 1, amount: 25_000, status, dueAt: '2030-01-01T00:00:00Z', treasuryReference: null, releasedAt: null, paidAt: null,
  milestoneId: null, milestoneName: null, milestoneStatus: null, releasable, blockedReason,
});

vi.mock('../api', async (orig) => {
  const actual = await orig<typeof import('../api')>();
  return {
    ...actual,
    financeApi: {
      ...actual.financeApi,
      regional: vi.fn(() => Promise.resolve(REGIONS)),
      tranches: vi.fn(([s]: string[]) => Promise.resolve(s === 'RELEASED'
        ? [tranche('r1', 'RELEASED', false)]
        : [tranche('p1', 'PENDING', true), tranche('p2', 'PENDING', false, 'Milestone 1 not verified')])),
      release: vi.fn(() => Promise.resolve({})),
      confirmPayment: vi.fn(() => Promise.resolve({})),
      schemes: vi.fn(() => Promise.resolve([{ id: 's1', name: 'Housing' }])),
      regions: vi.fn(() => Promise.resolve([{ id: 1, name: 'Region 1' }])),
    },
    useUnreadCount: () => ({ data: 0, isError: false }),
  };
});

import { ProtectedRoute } from '../../../routes/ProtectedRoute';
import { financeApi, formatINR } from '../api';
import DashboardPage from '../pages/DashboardPage';
import DisbursementsPage from '../pages/DisbursementsPage';
import RegionalAnalyticsPage from '../pages/RegionalAnalyticsPage';

beforeEach(() => { vi.clearAllMocks(); mockAuth.user = { role: 'FINANCE_APPROVER' }; });

describe('finance portal routing', () => {
  it('FINANCE_APPROVER default route is /finance/dashboard', () => {
    expect(ROLE_DEFAULT_ROUTES.FINANCE_APPROVER).toBe('/finance/dashboard');
  });
  const at = () => render(
    <MemoryRouter initialEntries={['/finance/dashboard']}>
      <Routes><Route path="/finance" element={<ProtectedRoute allowedRoles={['FINANCE_APPROVER']} />}><Route path="dashboard" element={<div>Finance Home</div>} /></Route></Routes>
    </MemoryRouter>);
  it('lets a finance approver in', () => { at(); expect(screen.getByText('Finance Home')).toBeInTheDocument(); });
  it('blocks other roles', () => { mockAuth.user = { role: 'DISTRICT_OFFICER' }; at(); expect(screen.queryByText('Finance Home')).not.toBeInTheDocument(); });
});

describe('formatINR', () => {
  it('formats rupees without decimals and nulls as a dash', () => {
    expect(formatINR(1234567)).toBe('₹12,34,567');
    expect(formatINR(null)).toBe('—');
  });
});

describe('finance DashboardPage', () => {
  it('KPI totals equal the sum of the regional rows', async () => {
    renderWithProviders(<DashboardPage />);
    await waitFor(() => expect(screen.getByTestId('kpi-Allocated')).toHaveTextContent(formatINR(1_500_000)));
    expect(screen.getByTestId('kpi-Committed')).toHaveTextContent(formatINR(250_000));
    expect(screen.getByTestId('kpi-Disbursed')).toHaveTextContent(formatINR(400_000));
    expect(screen.getByTestId('kpi-Remaining')).toHaveTextContent(formatINR(850_000));
    // Only the releasable pending tranche is "ready to release".
    expect(await screen.findAllByText('REF-p1')).not.toHaveLength(0);
  });
});

describe('finance DisbursementsPage', () => {
  it('release needs dialog confirmation, then calls release exactly once', async () => {
    renderWithProviders(<DisbursementsPage />);
    const row = (await screen.findByText('REF-p1')).closest('tr')!;
    fireEvent.click(within(row).getByRole('button', { name: 'Release' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Ben p1')).toBeInTheDocument();
    expect(within(dialog).getByText(formatINR(25_000))).toBeInTheDocument();
    expect(financeApi.release).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm release' }));
    await waitFor(() => expect(financeApi.release).toHaveBeenCalledTimes(1));
    expect(financeApi.release).toHaveBeenCalledWith('p1');
  });

  it('a non-releasable tranche shows its blockedReason and a disabled button', async () => {
    renderWithProviders(<DisbursementsPage />);
    const row = (await screen.findByText('REF-p2')).closest('tr')!;
    expect(within(row).getByText('Milestone 1 not verified')).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Release' })).toBeDisabled();
  });

  it('payment confirmation cannot submit an empty or whitespace treasury reference', async () => {
    renderWithProviders(<DisbursementsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Released' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Confirm payment' }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: 'Confirm payment' });
    expect(submit).toBeDisabled();
    fireEvent.change(within(dialog).getByLabelText('Treasury reference'), { target: { value: '   ' } });
    expect(submit).toBeDisabled();
    fireEvent.submit(submit.closest('form')!);
    expect(financeApi.confirmPayment).not.toHaveBeenCalled();
    fireEvent.change(within(dialog).getByLabelText('Treasury reference'), { target: { value: ' TRY-42 ' } });
    fireEvent.click(submit);
    await waitFor(() => expect(financeApi.confirmPayment).toHaveBeenCalledWith('r1', 'TRY-42'));
  });
});

describe('finance RegionalAnalyticsPage', () => {
  it('renders a null complianceRate as "—", never 0', async () => {
    renderWithProviders(<RegionalAnalyticsPage />, { initialEntries: ['/finance/analytics?schemeId=s1'] });
    expect(await screen.findByTestId('compliance-2')).toHaveTextContent('—');
    expect(screen.getByTestId('compliance-1')).toHaveTextContent('75.5%');
    expect(financeApi.regional).toHaveBeenCalledWith({ schemeId: 's1', regionId: '' });
  });
});
