import { createBrowserRouter, Navigate } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import type { ComponentType } from 'react';
import { BeneficiaryLayout } from '../features/beneficiary-portal/BeneficiaryLayout';
import { FieldLayout } from '../features/field-portal/FieldLayout';
import { DistrictLayout } from '../features/district-portal/DistrictLayout';
import { FinanceLayout } from '../features/finance-portal/FinanceLayout';
import { AdminLayout } from '../features/admin-portal/AdminLayout';
import { AppShell } from '../components/layout/AppShell';
import { ProtectedRoute } from '../routes/ProtectedRoute';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_DEFAULT_ROUTES } from '../types/auth';
import { NotFoundPage } from '../features/common/NotFoundPage';
import { PlaceholderPage } from '../features/placeholders/PlaceholderPage';

const loadingFallback = <div className="p-6 text-text-secondary">Loadingâ€¦</div>;

function lazyPage(factory: () => Promise<{ default: ComponentType }>) {
  const Component = lazy(factory);
  return (
    <Suspense fallback={loadingFallback}>
      <Component />
    </Suspense>
  );
}

/** Redirects to the role-appropriate default route. */
function RoleRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={ROLE_DEFAULT_ROUTES[user.role]} replace />;
}

export const router = createBrowserRouter([
  // Public routes (no AppShell, no auth)
  {
    path: '/login',
    element: lazyPage(() => import('../features/auth/pages/LoginPage')),
  },
  {
    path: '/register',
    element: lazyPage(() => import('../features/auth/pages/RegisterPage')),
  },

  // Beneficiary portal: own layout + sidebar, BENEFICIARY only
  {
    path: '/beneficiary',
    element: <ProtectedRoute allowedRoles={['BENEFICIARY']} />,
    children: [
      {
        element: <BeneficiaryLayout />,
        children: [
          { index: true, element: <Navigate to="/beneficiary/dashboard" replace /> },
          { path: 'dashboard', element: lazyPage(() => import('../features/beneficiary-portal/pages/DashboardPage')) },
          { path: 'profile', element: lazyPage(() => import('../features/beneficiary-portal/pages/ProfilePage')) },
          { path: 'documents', element: lazyPage(() => import('../features/beneficiary-portal/pages/DocumentsPage')) },
          { path: 'eligibility', element: lazyPage(() => import('../features/beneficiary-portal/pages/EligibilityPage')) },
          { path: 'schemes', element: lazyPage(() => import('../features/beneficiary-portal/pages/SchemesPage').then((m) => ({ default: m.SchemeListPage }))) },
          { path: 'schemes/:id', element: lazyPage(() => import('../features/beneficiary-portal/pages/SchemesPage').then((m) => ({ default: m.SchemeDetailPage }))) },
          { path: 'applications', element: lazyPage(() => import('../features/beneficiary-portal/pages/ApplicationsPage').then((m) => ({ default: m.ApplicationListPage }))) },
          { path: 'applications/new', element: lazyPage(() => import('../features/beneficiary-portal/pages/ApplicationsPage').then((m) => ({ default: m.NewApplicationPage }))) },
          { path: 'applications/:id', element: lazyPage(() => import('../features/beneficiary-portal/pages/ApplicationsPage').then((m) => ({ default: m.ApplicationDetailPage }))) },
          { path: 'disbursements', element: lazyPage(() => import('../features/beneficiary-portal/pages/DisbursementsPage')) },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },

  // Field officer portal: own layout + sidebar, FIELD_OFFICER only
  {
    path: '/field',
    element: <ProtectedRoute allowedRoles={['FIELD_OFFICER']} />,
    children: [
      {
        element: <FieldLayout />,
        children: [
          { index: true, element: <Navigate to="/field/dashboard" replace /> },
          { path: 'dashboard', element: lazyPage(() => import('../features/field-portal/pages/DashboardPage')) },
          { path: 'applications', element: lazyPage(() => import('../features/field-portal/pages/ApplicationListPage')) },
          { path: 'applications/:id', element: lazyPage(() => import('../features/field-portal/pages/ApplicationDetailPage')) },
          { path: 'applications/:id/verify', element: lazyPage(() => import('../features/field-portal/pages/VerifyPage')) },
          { path: 'notifications', element: lazyPage(() => import('../features/field-portal/pages/NotificationsPage')) },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },

  // District officer portal: own layout + sidebar, DISTRICT_OFFICER only
  {
    path: '/district',
    element: <ProtectedRoute allowedRoles={['DISTRICT_OFFICER']} />,
    children: [
      {
        element: <DistrictLayout />,
        children: [
          { index: true, element: <Navigate to="/district/dashboard" replace /> },
          { path: 'dashboard', element: lazyPage(() => import('../features/district-portal/pages/DashboardPage')) },
          { path: 'applications', element: lazyPage(() => import('../features/district-portal/pages/ApplicationListPage')) },
          { path: 'applications/:id', element: lazyPage(() => import('../features/district-portal/pages/ApplicationDetailPage')) },
          { path: 'compliance', element: lazyPage(() => import('../features/district-portal/pages/ComplianceReviewPage')) },
          { path: 'notifications', element: lazyPage(() => import('../features/district-portal/pages/NotificationsPage')) },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },

  // Finance approver portal: own layout + sidebar, FINANCE_APPROVER only
  {
    path: '/finance',
    element: <ProtectedRoute allowedRoles={['FINANCE_APPROVER']} />,
    children: [
      {
        element: <FinanceLayout />,
        children: [
          { index: true, element: <Navigate to="/finance/dashboard" replace /> },
          { path: 'dashboard', element: lazyPage(() => import('../features/finance-portal/pages/DashboardPage')) },
          { path: 'approvals', element: lazyPage(() => import('../features/finance-portal/pages/ApprovalsPage')) },
          { path: 'approvals/:id', element: lazyPage(() => import('../features/finance-portal/pages/ApprovalDetailPage')) },
          { path: 'disbursements', element: lazyPage(() => import('../features/finance-portal/pages/DisbursementsPage')) },
          { path: 'applications/:id', element: lazyPage(() => import('../features/finance-portal/pages/ApplicationSchedulePage')) },
          { path: 'analytics', element: lazyPage(() => import('../features/finance-portal/pages/RegionalAnalyticsPage')) },
          { path: 'notifications', element: lazyPage(() => import('../features/finance-portal/pages/NotificationsPage')) },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },

  // Admin portal: own layout + sidebar, ADMIN only. Legacy pages mounted where the portal has no replacement yet.
  {
    path: '/admin',
    element: <ProtectedRoute allowedRoles={['ADMIN']} />,
    children: [
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: <Navigate to="/admin/dashboard" replace /> },
          { path: 'dashboard', element: lazyPage(() => import('../features/admin-portal/pages/DashboardPage')) },
          { path: 'schemes', element: lazyPage(() => import('../features/admin-portal/pages/SchemesPage').then((m) => ({ default: m.SchemeListPage }))) },
          { path: 'schemes/:id', element: lazyPage(() => import('../features/admin-portal/pages/SchemesPage').then((m) => ({ default: m.SchemeDetailPage }))) },
          { path: 'users', element: lazyPage(() => import('../features/admin-portal/pages/UsersPage')) },
          { path: 'users/new', element: lazyPage(() => import('../features/users/pages/CreateUserPage')) },
          { path: 'users/:id', element: lazyPage(() => import('../features/users/pages/UserDetailPage')) },
          { path: 'analytics', element: lazyPage(() => import('../features/admin-portal/pages/AnalyticsPage')) },
          { path: 'compliance', element: lazyPage(() => import('../features/admin-portal/pages/CompliancePage')) },
          { path: 'audit', element: lazyPage(() => import('../features/admin-portal/pages/AuditPage')) },
          { path: 'beneficiaries', element: lazyPage(() => import('../features/beneficiaries/pages/BeneficiaryListPage')) },
          { path: 'beneficiaries/new', element: lazyPage(() => import('../features/beneficiaries/pages/CreateBeneficiaryPage')) },
          { path: 'beneficiaries/:id', element: lazyPage(() => import('../features/beneficiaries/pages/BeneficiaryDetailPage')) },
          { path: 'regions', element: lazyPage(() => import('../features/regions/pages/RegionListPage')) },
          { path: 'settings', element: lazyPage(() => import('../features/settings/pages/SettingsPage')) },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },

  // Protected routes â€” wrapped in ProtectedRoute, rendered inside AppShell
  {
    path: '/',
    element: <ProtectedRoute />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <RoleRedirect /> },
          { path: 'dashboard', element: lazyPage(() => import('../features/dashboard/pages/DashboardPage')) },
          { path: 'profile', element: lazyPage(() => import('../features/profile/pages/ProfilePage')) },
          { path: 'schemes', element: lazyPage(() => import('../features/schemes/pages/SchemeListPage')) },
          { path: 'schemes/:id', element: lazyPage(() => import('../features/schemes/pages/SchemeDetailPage')) },
          { path: 'applications', element: lazyPage(() => import('../features/applications/pages/ApplicationListPage')) },
          { path: 'applications/new', element: lazyPage(() => import('../features/applications/pages/SubmitApplicationPage')) },
          { path: 'applications/:id', element: lazyPage(() => import('../features/applications/pages/ApplicationDetailPage')) },

          // Role-scoped dashboards (all render the same DashboardPage for now)
          { path: 'portal/dashboard', element: <Navigate to="/beneficiary/dashboard" replace /> },

          // Placeholder sections
          { path: 'eligibility', element: lazyPage(() => import('../features/eligibility/pages/EligibilityListPage')) },
          { path: 'eligibility/schemes/:schemeId', element: lazyPage(() => import('../features/eligibility/pages/EligibilityCriteriaPage')) },
          { path: 'eligibility/applications/:applicationId', element: lazyPage(() => import('../features/eligibility/pages/EligibilityResultPage')) },
          { path: 'verification', element: lazyPage(() => import('../features/applications/pages/VerificationQueuePage')) },
          { path: 'verification/:id', element: lazyPage(() => import('../features/applications/pages/VerificationDetailPage')) },
          { path: 'milestone-2', element: lazyPage(() => import('../features/applications/pages/Milestone2ShowcasePage')) },
          { path: 'disbursement', element: <PlaceholderPage title="Disbursement" description="This feature is coming soon." /> },
          { path: 'compliance', element: <PlaceholderPage title="Compliance" description="This feature is coming soon." /> },
          { path: 'analytics', element: <PlaceholderPage title="Analytics" description="This feature is coming soon." /> },

          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
