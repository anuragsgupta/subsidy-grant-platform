import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../test/test-utils';

const mocks = vi.hoisted(() => ({
  listApplications: vi.fn(),
  listBeneficiaries: vi.fn(),
  listSchemes: vi.fn(),
  user: { id: 'demo-field-officer', role: 'FIELD_OFFICER' as string, fullName: 'Officer Demo', regionIds: [1] },
}));

vi.mock('../../../services/demo-data.service', () => ({
  demoDataService: {
    listApplications: mocks.listApplications,
    listBeneficiaries: mocks.listBeneficiaries,
    listSchemes: mocks.listSchemes,
  },
  isApplicationVisibleToRole: (application: { workflowStage: string; assignedOfficerId?: string }, user: { id: string; role: string }) =>
    user.role === 'ADMIN' || (user.role === 'FIELD_OFFICER' && application.workflowStage === 'FIELD_PENDING' && application.assignedOfficerId === user.id),
}));
vi.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: mocks.user }) }));

import FieldVerificationQueuePage from '../pages/FieldVerificationQueuePage';

describe('FieldVerificationQueuePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user.role = 'FIELD_OFFICER';
    mocks.listApplications.mockResolvedValue([
      { id: 'a-1', referenceNo: 'APP-NORTH-1', beneficiaryId: 'b-1', schemeId: 's-1', status: 'FIELD_PENDING', workflowStage: 'FIELD_PENDING', requestedAmount: 25000, submittedAt: '2025-01-01T10:00:00Z', assignedOfficerId: 'demo-field-officer' },
      { id: 'a-2', referenceNo: 'APP-SOUTH-2', beneficiaryId: 'b-2', schemeId: 's-1', status: 'FIELD_PENDING', workflowStage: 'FIELD_PENDING', requestedAmount: 30000, submittedAt: '2025-01-02T10:00:00Z', assignedOfficerId: 'demo-field-officer' },
      { id: 'a-3', referenceNo: 'APP-NORTH-3', beneficiaryId: 'b-1', schemeId: 's-1', status: 'DISTRICT_REVIEW', workflowStage: 'DISTRICT_REVIEW', requestedAmount: 20000, submittedAt: '2025-01-03T10:00:00Z' },
    ]);
    mocks.listBeneficiaries.mockResolvedValue([
      { id: 'b-1', fullName: 'Riya Sharma', regionName: 'North District' },
      { id: 'b-2', fullName: 'Arun Das', regionName: 'South District' },
    ]);
    mocks.listSchemes.mockResolvedValue([{ id: 's-1', name: 'Farmer Support' }]);
  });

  it('filters assigned field tasks by search term', async () => {
    const user = userEvent.setup();
    renderWithProviders(<FieldVerificationQueuePage />);

    expect(await screen.findByText('APP-NORTH-1')).toBeTruthy();
    expect(screen.getByText('APP-SOUTH-2')).toBeTruthy();
    expect(screen.queryByText('APP-NORTH-3')).toBeNull();

    await user.type(screen.getByRole('textbox', { name: /search verification tasks/i }), 'South');

    expect(screen.getByText('APP-SOUTH-2')).toBeTruthy();
    expect(screen.queryByText('APP-NORTH-1')).toBeNull();
  });
});
