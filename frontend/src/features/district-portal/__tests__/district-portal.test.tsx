import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { renderWithProviders } from '../../../test/test-utils';

globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
import { ROLE_DEFAULT_ROUTES } from '../../../types/auth';

const mockAuth = { user: null as null | { role: string }, isAuthenticated: true, isInitializing: false, logout: vi.fn(), login: vi.fn() };
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => mockAuth }));

const paged = (content: unknown[], totalElements = content.length) => ({ content, currentPage: 0, pageSize: 20, totalElements, totalPages: 1, last: true });
const row = (id: string, escalatedAt: string | null) => ({ id, referenceNo: `REF-${id}`, beneficiaryFullName: `Ben ${id}`, schemeName: 'Housing', status: 'DISTRICT_REVIEW', riskTier: 'HIGH', pendingSince: '2020-01-01T00:00:00Z', escalatedAt });

const milestone = { id: 'm1', applicationId: 'a1', referenceNo: 'REF-9', beneficiaryName: 'Asha', schemeName: 'Housing', trancheId: 't1', sequence: 1, name: 'Roof complete', description: 'Photo of the finished roof', dueAt: '2026-12-01T12:00:00Z', status: 'SUBMITTED', submittedAt: '2026-11-20T12:00:00Z', verifiedAt: null, rejectionReason: null, evidenceFileId: 'f1' };
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

vi.mock('../api', async (orig) => {
  const actual = await orig<typeof import('../api')>();
  return {
    ...actual,
    // Patched in place so hooks inside api.ts (useMilestones) see the mocks too.
    districtApi: Object.assign(actual.districtApi, {
      list: vi.fn(({ status }: { status?: string }) => Promise.resolve(paged([], status === 'DISTRICT_REVIEW' ? 5 : 2))),
      queue: vi.fn(() => Promise.resolve(paged([row('1', '2020-02-01T00:00:00Z'), row('2', null), row('3', '2020-02-02T00:00:00Z')], 7))),
      decide: vi.fn(() => Promise.resolve({})),
      milestones: vi.fn(() => Promise.resolve([milestone])),
      review: vi.fn(() => Promise.resolve({})),
      file: vi.fn(() => Promise.resolve(new Blob(['%PDF'], { type: 'application/pdf' }))),
    }),
    useUnreadCount: () => ({ data: 4, isError: false }),
  };
});

import { toast } from 'sonner';
import { ApiError } from '../../../services/api-client';
import ComplianceReviewPage from '../pages/ComplianceReviewPage';
import { ProtectedRoute } from '../../../routes/ProtectedRoute';
import { ageBuckets, approvalRate, districtApi, evidenceTiming, validateDecision, buildDecision } from '../api';
import type { DecisionDraft } from '../api';
import DashboardPage from '../pages/DashboardPage';
import { DecisionPanel } from '../DecisionPanel';

describe('district portal routing', () => {
  beforeEach(() => { mockAuth.user = { role: 'DISTRICT_OFFICER' }; });
  it('DISTRICT_OFFICER default route is /district/dashboard', () => {
    expect(ROLE_DEFAULT_ROUTES.DISTRICT_OFFICER).toBe('/district/dashboard');
  });
  const at = () => render(
    <MemoryRouter initialEntries={['/district/dashboard']}>
      <Routes><Route path="/district" element={<ProtectedRoute allowedRoles={['DISTRICT_OFFICER']} />}><Route path="dashboard" element={<div>District Home</div>} /></Route></Routes>
    </MemoryRouter>);
  it('lets a district officer in', () => { at(); expect(screen.getByText('District Home')).toBeInTheDocument(); });
  it('blocks other roles', () => { mockAuth.user = { role: 'FIELD_OFFICER' }; at(); expect(screen.queryByText('District Home')).not.toBeInTheDocument(); });
});

describe('district DashboardPage', () => {
  it('derives KPIs from the API', async () => {
    renderWithProviders(<DashboardPage />);
    await waitFor(() => expect(screen.getByTestId('stat-Awaiting review')).toHaveTextContent(/Awaiting review7/));
    expect(screen.getByTestId('stat-Awaiting review')).toHaveTextContent('5 district · 2 second review · 2 escalated');
    // list mock: 2 forwarded + 2 rejected
    expect(screen.getByTestId('stat-Decided')).toHaveTextContent(/Decided \(all time\)4/);
    expect(screen.getByTestId('stat-Approval rate')).toHaveTextContent(/Approval rate50%/);
    expect(screen.getByTestId('stat-Evidence awaiting review')).toHaveTextContent(/review1/);
    expect(await screen.findByText('REF-1')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Review queue by days waiting: 0–7 days district 0, second 0;.*30\+ days district 3, second 0/ })).toBeInTheDocument();
  });
});

describe('derived metadata', () => {
  it('approvalRate', () => {
    expect(approvalRate(0, 0)).toBeNull();
    expect(approvalRate(3, 1)).toBe(75);
  });
  it('ageBuckets splits by days waiting and review level', () => {
    const ago = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();
    const r = ageBuckets([
      { pendingSince: ago(1), status: 'DISTRICT_REVIEW', currentLevel: 'DISTRICT' },
      { pendingSince: ago(10), status: 'SECOND_REVIEW', currentLevel: null },
      { pendingSince: ago(40), status: 'DISTRICT_REVIEW', currentLevel: 'SECOND_DISTRICT' },
    ]);
    expect(r.map((b) => [b.District, b.Second])).toEqual([[1, 0], [0, 1], [0, 0], [0, 1]]);
  });
  it('evidenceTiming flags late, overdue, on time and upcoming', () => {
    const now = Date.parse('2026-12-10T00:00:00Z');
    const due = '2026-12-05T00:00:00Z';
    expect(evidenceTiming({ dueAt: due, submittedAt: '2026-12-08T00:00:00Z', status: 'SUBMITTED' }, now)).toEqual({ tone: 'amber', text: 'Late by 3 d' });
    expect(evidenceTiming({ dueAt: due, submittedAt: '2026-12-01T00:00:00Z', status: 'VERIFIED' }, now)).toEqual({ tone: 'green', text: 'On time' });
    expect(evidenceTiming({ dueAt: due, submittedAt: null, status: 'OVERDUE' }, now)).toEqual({ tone: 'red', text: 'Overdue 5 d' });
    expect(evidenceTiming({ dueAt: '2026-12-15T00:00:00Z', submittedAt: null, status: 'PENDING' }, now)).toEqual({ tone: 'slate', text: 'Due in 5 d' });
  });
});

describe('validateDecision / buildDecision', () => {
  const ctx = { level: 'DISTRICT' as const, min: 100, ceiling: 500 };
  const d = (o: Partial<DecisionDraft>): DecisionDraft => ({ decision: 'APPROVE', comment: '', publicRemark: '', approvedAmount: '500', ...o });
  it('approve needs only a valid amount at DISTRICT', () => {
    expect(validateDecision(d({}), ctx)).toEqual({});
    expect(validateDecision(d({ approvedAmount: '501' }), ctx).approvedAmount).toBeTruthy();
    expect(validateDecision(d({ approvedAmount: '99' }), ctx).approvedAmount).toBeTruthy();
    expect(validateDecision(d({ approvedAmount: '' }), { ...ctx, level: 'SECOND_DISTRICT' })).toEqual({});
  });
  it('reject and return need a 10 char comment; reject needs a public remark', () => {
    expect(validateDecision(d({ decision: 'RETURN', comment: ' short ' }), ctx).comment).toBeTruthy();
    expect(validateDecision(d({ decision: 'RETURN', comment: 'long enough comment' }), ctx)).toEqual({});
    const e = validateDecision(d({ decision: 'REJECT', comment: 'long enough comment' }), ctx);
    expect(Object.keys(e)).toEqual(['publicRemark']);
  });
  it('sends approvedAmount only for a DISTRICT approve', () => {
    expect(buildDecision(d({}), 'DISTRICT').approvedAmount).toBe(500);
    expect(buildDecision(d({}), 'SECOND_DISTRICT')).not.toHaveProperty('approvedAmount');
    expect(buildDecision(d({ decision: 'RETURN', comment: 'long enough comment' }), 'DISTRICT')).not.toHaveProperty('approvedAmount');
  });
});

describe('DecisionPanel', () => {
  const panel = (level: 'DISTRICT' | 'SECOND_DISTRICT') =>
    renderWithProviders(<DecisionPanel applicationId="a1" level={level} riskTier="MEDIUM" min={100} ceiling={500} />);
  it('blocks an invalid reject without calling the API', async () => {
    panel('DISTRICT');
    fireEvent.click(screen.getByLabelText('Reject'));
    fireEvent.click(screen.getByRole('button', { name: 'Submit decision' }));
    expect((await screen.findAllByRole('alert')).length).toBe(2);
    expect(districtApi.decide).not.toHaveBeenCalled();
  });
  it('shows the amount field only for DISTRICT approve, prefilled', () => {
    panel('DISTRICT');
    fireEvent.click(screen.getByLabelText('Approve'));
    expect(screen.getByLabelText('Approved amount')).toHaveValue(500);
  });
  it('hides the amount field at SECOND_DISTRICT and submits', async () => {
    panel('SECOND_DISTRICT');
    fireEvent.click(screen.getByLabelText('Approve'));
    expect(screen.queryByLabelText('Approved amount')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Submit decision' }));
    await waitFor(() => expect(districtApi.decide).toHaveBeenCalledWith('a1', { level: 'SECOND_DISTRICT', decision: 'APPROVE' }));
  });
});

describe('ComplianceReviewPage', () => {
  beforeEach(() => vi.clearAllMocks());
  const openReview = async () => {
    renderWithProviders(<ComplianceReviewPage />);
    expect(await screen.findByRole('link', { name: 'REF-9' })).toHaveAttribute('href', '/district/applications/a1');
    fireEvent.click(screen.getByRole('button', { name: 'Review' }));
    // Wait for the dialog itself; the required-evidence text also appears in the table row.
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByText('Review evidence: Roof complete')).toBeInTheDocument();
  };
  it('lists submitted evidence by default and verifies after confirmation', async () => {
    await openReview();
    fireEvent.click(screen.getByRole('button', { name: 'Verify…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm verification' }));
    await waitFor(() => expect(districtApi.review).toHaveBeenCalledWith('m1', { verified: true }));
  });
  it('keeps Confirm rejection disabled until a 10+ character reason is given', async () => {
    await openReview();
    fireEvent.click(screen.getByRole('button', { name: 'Reject…' }));
    const confirm = screen.getByRole('button', { name: 'Confirm rejection' });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Rejection reason/), { target: { value: '   ' } });
    expect(confirm).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Rejection reason/), { target: { value: ' Blurry photo ' } });
    fireEvent.click(confirm);
    await waitFor(() => expect(districtApi.review).toHaveBeenCalledWith('m1', { verified: false, reason: 'Blurry photo' }));
  });
  it('on 409 shows the already-reviewed toast and refetches', async () => {
    vi.mocked(districtApi.review).mockRejectedValueOnce(new ApiError('MILESTONE_NOT_SUBMITTED', 'Evidence has not been submitted', undefined, 409));
    await openReview();
    const calls = vi.mocked(districtApi.milestones).mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Verify…' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirm verification' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('This evidence was already reviewed.'));
    await waitFor(() => expect(vi.mocked(districtApi.milestones).mock.calls.length).toBeGreaterThan(calls));
  });
});
