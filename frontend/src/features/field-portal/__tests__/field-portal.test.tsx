import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { renderWithProviders } from '../../../test/test-utils';
import { ROLE_DEFAULT_ROUTES } from '../../../types/auth';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

const mockAuth = { user: null as null | { role: string }, isAuthenticated: true, isInitializing: false, logout: vi.fn(), login: vi.fn() };
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => mockAuth }));

const paged = (content: unknown[], totalElements = content.length) => ({ content, currentPage: 0, pageSize: 20, totalElements, totalPages: 1, last: true });
const row = (id: string, escalatedAt: string | null, status = 'FIELD_PENDING') => ({ id, referenceNo: `REF-${id}`, beneficiaryFullName: `Ben ${id}`, schemeName: 'Housing', status, pendingSince: '2020-01-01T00:00:00Z', escalatedAt });

vi.mock('../api', async (orig) => {
  const actual = await orig<typeof import('../api')>();
  return {
    ...actual,
    fieldApi: {
      ...actual.fieldApi,
      list: vi.fn(({ status }: { status?: string }) => Promise.resolve(status ? paged([], 3) : paged([row('4', null, 'DISTRICT_REVIEW'), row('5', null, 'APPROVED'), row('6', null)], 7))),
      queue: vi.fn(() => Promise.resolve(paged([row('1', '2020-02-01T00:00:00Z'), row('2', null), row('3', '2020-02-02T00:00:00Z')]))),
      application: vi.fn(() => Promise.resolve({ id: 'a1', referenceNo: 'REF-a1', beneficiaryFullName: 'Ben', requestedAmount: 1000, submittedAt: '2024-01-10T00:00:00Z', availableActions: ['FIELD_REPORT'] })),
      submitReport: vi.fn(() => Promise.resolve({})),
    },
    useUnreadCount: () => ({ data: 4, isError: false }),
  };
});

import { ProtectedRoute } from '../../../routes/ProtectedRoute';
import { fieldApi, validateReport, today, workload, filterCounts, filterOf, FILTERS } from '../api';
import DashboardPage from '../pages/DashboardPage';
import VerifyPage from '../pages/VerifyPage';

describe('field portal routing', () => {
  beforeEach(() => { mockAuth.user = { role: 'FIELD_OFFICER' }; });
  it('FIELD_OFFICER default route is /field/dashboard', () => {
    expect(ROLE_DEFAULT_ROUTES.FIELD_OFFICER).toBe('/field/dashboard');
  });
  const at = () => render(
    <MemoryRouter initialEntries={['/field/dashboard']}>
      <Routes><Route path="/field" element={<ProtectedRoute allowedRoles={['FIELD_OFFICER']} />}><Route path="dashboard" element={<div>Field Home</div>} /></Route></Routes>
    </MemoryRouter>);
  it('lets a field officer in', () => { at(); expect(screen.getByText('Field Home')).toBeInTheDocument(); });
  it('blocks other roles', () => { mockAuth.user = { role: 'BENEFICIARY' }; at(); expect(screen.queryByText('Field Home')).not.toBeInTheDocument(); });
});

describe('field DashboardPage', () => {
  it('derives counts from the API', async () => {
    renderWithProviders(<DashboardPage />);
    await waitFor(() => expect(screen.getByTestId('stat-Assigned applications')).toHaveTextContent('7'));
    expect(screen.getByTestId('stat-Pending verification')).toHaveTextContent('3');
    expect(screen.getByTestId('stat-Reports filed')).toHaveTextContent('2');
    expect(screen.getByTestId('stat-Overdue (escalated)')).toHaveTextContent('2');
    expect(screen.getByRole('link', { name: /Notifications \(4\)/ })).toBeInTheDocument();
    expect(await screen.findByText('REF-1')).toBeInTheDocument();
  });
});

describe('derived workload', () => {
  const now = Date.now();
  const ago = (d: number) => new Date(now - d * 86_400_000 - 3_600_000).toISOString();
  const app = (status: string, pendingSince: string | null, escalatedAt: string | null = null) => ({ status, pendingSince, escalatedAt }) as never;
  it('counts filed reports, escalations and age buckets', () => {
    const pending = [app('FIELD_PENDING', ago(2)), app('FIELD_PENDING', ago(10), ago(1)), app('FIELD_PENDING', ago(40))];
    const w = workload([...pending, app('DISTRICT_REVIEW', null), app('REJECTED', null), app('SUBMITTED', null)], pending);
    expect(w.filed).toBe(2);
    expect(w.escalated).toBe(1);
    expect(w.oldestDays).toBe(40);
    expect(w.avgDays).toBe(17);
    expect(w.buckets.map((b) => b.Visits)).toEqual([1, 1, 0, 1]);
  });
  it('maps status filters to counts and back', () => {
    const c = filterCounts([{ status: 'FIELD_PENDING' }, { status: 'SECOND_REVIEW' }, { status: 'CLOSED' }, { status: 'REJECTED' }]);
    expect(c).toEqual({ All: 4, Pending: 1, 'In review': 1, Decided: 2 });
    expect(filterOf(FILTERS['In review'])).toBe('In review');
    expect(filterOf('SOMETHING')).toBe('All');
  });
});

describe('validateReport', () => {
  const ctx = { submittedAt: '2024-01-10T00:00:00Z', requestedAmount: 1000 };
  const ok = { visitDate: today(), finding: 'CONSISTENT', remarks: 'Visited the site, all consistent.', recommendedAmount: '500' };
  const png = (size = 10, type = 'image/png') => new File([new Uint8Array(size)], 'a.png', { type });
  it('accepts a valid draft', () => expect(validateReport(ok, [png()], ctx)).toEqual({}));
  it('rejects bad fields', () => {
    const e = validateReport({ visitDate: '2020-01-01', finding: '', remarks: 'short', recommendedAmount: '1001' }, [], ctx);
    expect(Object.keys(e).sort()).toEqual(['finding', 'recommendedAmount', 'remarks', 'visitDate']);
  });
  it('rejects bad photos', () => {
    expect(validateReport(ok, Array.from({ length: 6 }, () => png()), ctx).photos).toMatch(/At most 5/);
    expect(validateReport(ok, [png(10, 'application/pdf')], ctx).photos).toMatch(/JPEG or PNG/);
    expect(validateReport(ok, [png(5 * 1024 * 1024 + 1)], ctx).photos).toMatch(/5 MB/);
  });
});

describe('VerifyPage', () => {
  it('shows validation errors and does not submit an empty form', async () => {
    renderWithProviders(<VerifyPage />, { initialEntries: ['/field/applications/a1/verify'] });
    fireEvent.click(await screen.findByRole('button', { name: 'Submit report' }));
    expect((await screen.findAllByRole('alert')).length).toBeGreaterThanOrEqual(3);
    expect(fieldApi.submitReport).not.toHaveBeenCalled();
  });
});
