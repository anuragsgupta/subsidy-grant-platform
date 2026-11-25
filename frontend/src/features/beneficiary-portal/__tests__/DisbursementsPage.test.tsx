import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, within } from '@testing-library/react';
import { renderWithProviders } from '../../../test/test-utils';

const DAY = 86_400_000;
const iso = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const ms = (n: number, status: string, extra: object = {}) => ({
  id: `m${n}`, applicationId: 'a1', referenceNo: 'REF-1', beneficiaryName: 'Ben', schemeName: 'Housing', trancheId: `t${n}`, sequence: n,
  name: `Milestone ${n}`, description: `Proof ${n}`, dueAt: iso(30), status, submittedAt: null, verifiedAt: null, rejectionReason: null, evidenceFileId: null, ...extra,
});
const MILESTONES = [
  ms(1, 'PENDING', { dueAt: iso(3) }),
  ms(2, 'REJECTED', { rejectionReason: 'Photo is blurry' }),
  ms(3, 'SUBMITTED', { submittedAt: '2026-11-20T12:00:00Z', evidenceFileId: 'f3' }),
  ms(4, 'VERIFIED', { verifiedAt: '2026-11-21T12:00:00Z' }),
  ms(5, 'OVERDUE'),
];

vi.mock('../api', async (orig) => {
  const actual = await orig<typeof import('../api')>();
  return {
    ...actual,
    useMyApplications: () => ({ data: [{ id: 'a1', referenceNo: 'REF-1', schemeName: 'Housing', status: 'APPROVED' }], isLoading: false, isError: false }),
    portalApi: {
      ...actual.portalApi,
      tranches: vi.fn(() => Promise.resolve([1, 2, 3, 4, 5].map((n) => ({ id: `t${n}`, applicationId: 'a1', referenceNo: 'REF-1', sequence: n, amount: 1000, status: 'PENDING', dueAt: null, releasedAt: null, paidAt: null, treasuryReference: null, milestoneName: `Stage ${n}` })))),
      milestones: vi.fn(() => Promise.resolve(MILESTONES)),
      submitEvidence: vi.fn(() => Promise.resolve({})),
    },
  };
});

import { portalApi } from '../api';
import DisbursementsPage from '../pages/DisbursementsPage';

const block = async (name: string) => (await screen.findByText(`Compliance: ${name}`)).closest('div.rounded-lg') as HTMLElement;

describe('DisbursementsPage compliance milestones', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the right control for each status', async () => {
    renderWithProviders(<DisbursementsPage />);
    const pending = within(await block('Milestone 1'));
    expect(pending.getByLabelText('Upload evidence')).toBeInTheDocument();
    expect(pending.getByText('Due in 3 days')).toBeInTheDocument();
    expect(pending.getByText('PDF, JPEG or PNG, up to 5 MB')).toBeInTheDocument();

    const rejected = within(await block('Milestone 2'));
    expect(rejected.getByText(/Photo is blurry/)).toBeInTheDocument();
    expect(rejected.getByLabelText('Resubmit evidence')).toBeInTheDocument();

    const submitted = within(await block('Milestone 3'));
    expect(submitted.getByText(/Under review since 20\/11\/2026/)).toBeInTheDocument();
    expect(submitted.getByRole('button', { name: 'View uploaded file' })).toBeInTheDocument();
    expect(submitted.queryByLabelText(/evidence/i)).not.toBeInTheDocument();

    const verified = within(await block('Milestone 4'));
    expect(verified.getByText('Verified on 21/11/2026')).toBeInTheDocument();

    const overdue = within(await block('Milestone 5'));
    expect(overdue.getByText('Overdue — contact your district office')).toBeInTheDocument();
    expect(overdue.queryByLabelText(/evidence/i)).not.toBeInTheDocument();
  });

  it.each([
    ['oversized', new File(['x'], 'big.pdf', { type: 'application/pdf' }), 6 * 1024 * 1024, 'File must be 5 MB or smaller.'],
    ['wrong type', new File(['x'], 'notes.txt', { type: 'text/plain' }), 10, 'File must be a PDF, JPEG or PNG.'],
  ])('rejects an %s file without calling the API', async (_, file, size, message) => {
    Object.defineProperty(file, 'size', { value: size });
    renderWithProviders(<DisbursementsPage />);
    const pending = within(await block('Milestone 1'));
    fireEvent.change(pending.getByLabelText('Upload evidence'), { target: { files: [file] } });
    expect(pending.getByRole('alert')).toHaveTextContent(message);
    const submit = pending.getByRole('button', { name: 'Submit' });
    expect(submit).toBeDisabled();
    fireEvent.click(submit);
    expect(portalApi.submitEvidence).not.toHaveBeenCalled();
  });
});
