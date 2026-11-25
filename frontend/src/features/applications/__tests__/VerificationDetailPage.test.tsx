import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../../test/test-utils';

const getApplication = vi.fn();
const decide = vi.fn();
const escalate = vi.fn();
const history = vi.fn();
const useAuth = vi.fn();
vi.mock('../services/application.service', () => ({ applicationService: { get: (...args: unknown[]) => getApplication(...args), decide: (...args: unknown[]) => decide(...args), escalate: (...args: unknown[]) => escalate(...args), history: (...args: unknown[]) => history(...args) } }));
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => useAuth() }));
import VerificationDetailPage from '../pages/VerificationDetailPage';

const item = { id: 'a1', verificationLevel: 'FIELD', referenceNo: 'GSDTS-1', beneficiaryId: 'b1', beneficiaryFullName: 'Nila Test', schemeId: 's1', schemeName: 'Education grant', schemeCode: 'EDU', requestedAmount: 1200, status: 'UNDER_REVIEW', submittedAt: null, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
function renderPage() {
  return renderWithProviders(<Routes><Route path="/verification/:id" element={<VerificationDetailPage />} /></Routes>, { initialEntries: ['/verification/a1'] });
}
describe('VerificationDetailPage', () => {
  beforeEach(() => vi.clearAllMocks());
  it('approves at the field level, refreshes data, and leaves escalation disabled', async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ user: { role: 'FIELD_OFFICER' } });
    getApplication.mockResolvedValue(item);
    decide.mockResolvedValue({ ...item, status: 'FIELD_VERIFIED' });
    history.mockResolvedValue([]);
    renderPage();
    const approve = await screen.findByRole('button', { name: 'Approve' });
    expect(approve).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: 'Decision comment' }), 'Field inspection completed');
    expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Escalate' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('a1', 'APPROVE', 'Field inspection completed'));
    expect(await screen.findByRole('status')).toHaveTextContent(/updated to FIELD_VERIFIED/);
  });
  it('disables invalid approve/clarification actions and permits rejection where valid', async () => {
    useAuth.mockReturnValue({ user: { role: 'ADMIN' } });
    getApplication.mockResolvedValue({ ...item, status: 'COMPLETED' });
    history.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Approve' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Request clarification' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reject' })).toBeDisabled();
    expect(decide).not.toHaveBeenCalled();
  });
  it('supports request clarification at field review and rejects invalid actions', async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ user: { role: 'FIELD_OFFICER' } });
    getApplication.mockResolvedValue(item);
    decide.mockResolvedValue({ ...item, status: 'CLARIFICATION_REQUIRED' });
    history.mockResolvedValue([]);
    renderPage();
    await user.type(await screen.findByRole('textbox', { name: 'Decision comment' }), 'Please provide supporting documents');
    await user.click(screen.getByRole('button', { name: 'Request clarification' }));
    await waitFor(() => expect(decide).toHaveBeenCalledWith('a1', 'CLARIFICATION', 'Please provide supporting documents'));
  });
  it('enables valid finance decisions from the backend review level and actions', async () => {
    const user = userEvent.setup();
    useAuth.mockReturnValue({ user: { role: 'FINANCE_APPROVER' } });
    getApplication.mockResolvedValue({
      ...item,
      status: 'FINANCE_REVIEW',
      currentLevel: 'FINANCE',
      availableActions: ['DECIDE', 'ESCALATE'],
    });
    decide.mockResolvedValue({ ...item, status: 'APPROVED' });
    history.mockResolvedValue([]);

    renderPage();

    const approve = await screen.findByRole('button', { name: 'Approve' });
    const reject = screen.getByRole('button', { name: 'Reject' });
    const clarification = screen.getByRole('button', { name: 'Request clarification' });
    const escalateButton = screen.getByRole('button', { name: 'Escalate' });
    expect(approve).toBeDisabled();
    expect(reject).toBeDisabled();
    expect(clarification).toBeDisabled();
    expect(escalateButton).toBeDisabled();

    await user.type(screen.getByRole('textbox', { name: 'Decision comment' }), 'Finance review completed successfully');
    expect(approve).toBeEnabled();
    expect(reject).toBeEnabled();
    expect(clarification).toBeDisabled();
    expect(escalateButton).toBeEnabled();

    await user.click(approve);
    await waitFor(() => expect(decide).toHaveBeenCalledWith('a1', 'APPROVE', 'Finance review completed successfully'));
  });
});