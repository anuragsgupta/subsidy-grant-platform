import DistrictApplicationDetailPage from '../../district-portal/pages/ApplicationDetailPage';

// Same full review view as district (field reports, eligibility, documents, history); the decision panel switches to FINANCE level.
export default function ApprovalDetailPage() {
  return <DistrictApplicationDetailPage backTo="/finance/approvals" backLabel="Approvals" />;
}
