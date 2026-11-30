import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders } from '../../../../test/test-utils';

vi.mock('../../services/application.service', () => ({ applicationService: { get: vi.fn() } }));
vi.mock('../../../audit/services/audit.service', () => ({ auditService: { queryAudit: vi.fn() } }));

import { applicationService } from '../../services/application.service';
import { auditService } from '../../../audit/services/audit.service';
import ApplicationDetailPage from '../ApplicationDetailPage';

function renderPage() {
  return renderWithProviders(<Routes><Route path="/applications/:id" element={<ApplicationDetailPage />} /></Routes>, { initialEntries: ['/applications/a1'] });
}

const application = { id: 'a1', referenceNo: 'APP-0001', schemeName: 'Agricultural Fund', beneficiaryFullName: 'Ramesh Kumar',
  status: 'DISTRICT_REVIEW', requestedAmount: 25000, eligibilityScore: 80, verificationLevel: 'DISTRICT' };

describe('ApplicationDetailPage (real API)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders the application and its audit history', async () => {
    vi.mocked(applicationService.get).mockResolvedValue(application as never);
    vi.mocked(auditService.queryAudit).mockResolvedValue({ content: [
      { id: 1, action: 'APPLICATION_FIELD_REPORT', remark: 'Field report #1', occurredAt: '2026-11-01T10:00:00Z' },
    ] } as never);
    renderPage();
    expect(await screen.findByText('APP-0001')).toBeInTheDocument();
    expect(screen.getByText('80/100')).toBeInTheDocument();
    expect(await screen.findByText('APPLICATION FIELD REPORT')).toBeInTheDocument();
    expect(auditService.queryAudit).toHaveBeenCalledWith(expect.objectContaining({ referenceNo: 'APP-0001' }));
  });

  it('explains when audit history is not accessible to the caller', async () => {
    vi.mocked(applicationService.get).mockResolvedValue(application as never);
    vi.mocked(auditService.queryAudit).mockRejectedValue(new Error('403'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(/audit history is unavailable/i);
  });

  it('shows not found when the API returns nothing', async () => {
    vi.mocked(applicationService.get).mockResolvedValue(null as never);
    renderPage();
    expect(await screen.findByText('Application not found.')).toBeInTheDocument();
  });
});
