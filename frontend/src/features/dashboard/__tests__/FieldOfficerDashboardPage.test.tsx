import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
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

import FieldOfficerDashboardPage from '../pages/FieldOfficerDashboardPage';

describe('FieldOfficerDashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user.role = 'FIELD_OFFICER';
    mocks.listApplications.mockResolvedValue([
      { id: 'assigned', referenceNo: 'APP-FIELD-1', beneficiaryId: 'b-1', schemeId: 's-1', status: 'FIELD_PENDING', workflowStage: 'FIELD_PENDING', requestedAmount: 25000, submittedAt: '2025-01-01T10:00:00Z', assignedOfficerId: 'demo-field-officer' },
      { id: 'unassigned', referenceNo: 'APP-FIELD-2', beneficiaryId: 'b-2', schemeId: 's-1', status: 'FIELD_PENDING', workflowStage: 'FIELD_PENDING', requestedAmount: 18000, submittedAt: '2025-01-02T10:00:00Z', assignedOfficerId: 'another-officer' },
    ]);
    mocks.listBeneficiaries.mockResolvedValue([
      { id: 'b-1', fullName: 'Riya Sharma', regionName: 'North District' },
      { id: 'b-2', fullName: 'Arun Das', regionName: 'South District' },
    ]);
    mocks.listSchemes.mockResolvedValue([{ id: 's-1', name: 'Farmer Support' }]);
  });

  it('shows only the signed-in officer’s assigned field tasks', async () => {
    renderWithProviders(<FieldOfficerDashboardPage />);

    expect(await screen.findByText('APP-FIELD-1')).toBeTruthy();
    expect(screen.queryByText('APP-FIELD-2')).toBeNull();
    expect(screen.getByText('Open verifications')).toBeTruthy();
    expect(screen.getAllByTestId('demo-badge')).toHaveLength(1);
  });
});
