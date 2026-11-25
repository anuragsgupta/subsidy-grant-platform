import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ClipboardCheck, MapPin, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { DemoPageHeader } from '../../../components/demo/DemoPageHeader';
import { StatusBadge } from '../../../components/demo/StatusBadge';
import { ErrorState } from '../../../components/states/ErrorState';
import { PermissionDeniedState } from '../../../components/states/PermissionDeniedState';
import { Skeleton } from '../../../components/ui/skeleton';
import { useAuth } from '../../../contexts/AuthContext';
import { formatCurrency, formatDate } from '../../../lib/demo-format';
import { demoDataService, isApplicationVisibleToRole } from '../../../services/demo-data.service';

export default function FieldOfficerDashboardPage() {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ['field-officer-dashboard', user?.id],
    queryFn: async () => {
      const [applications, beneficiaries, schemes] = await Promise.all([
        demoDataService.listApplications(),
        demoDataService.listBeneficiaries(),
        demoDataService.listSchemes(),
      ]);
      return { applications, beneficiaries, schemes };
    },
    enabled: !!user,
  });

  if (!user || !['FIELD_OFFICER', 'ADMIN'].includes(user.role)) {
    return <PermissionDeniedState />;
  }

  const data = query.data;
  const assignments = data?.applications.filter((application) =>
    application.workflowStage === 'FIELD_PENDING'
      && (user.role === 'ADMIN' || isApplicationVisibleToRole(application, user)),
  ) ?? [];
  const regions = new Set(
    assignments.map((application) =>
      data?.beneficiaries.find((beneficiary) => beneficiary.id === application.beneficiaryId)?.regionName,
    ).filter(Boolean),
  );
  const requestedAmount = assignments.reduce((total, application) => total + application.requestedAmount, 0);

  const beneficiaryName = (id: string) =>
    data?.beneficiaries.find((beneficiary) => beneficiary.id === id)?.fullName ?? '—';
  const beneficiaryRegion = (id: string) =>
    data?.beneficiaries.find((beneficiary) => beneficiary.id === id)?.regionName ?? '—';
  const schemeName = (id: string) =>
    data?.schemes.find((scheme) => scheme.id === id)?.name ?? '—';

  return (
    <div className="flex flex-col gap-6">
      <DemoPageHeader
        title={`Field officer workspace${user.fullName ? `, ${user.fullName}` : ''}`}
        description="Review your assigned applications and complete field verification."
      >
        <Button asChild>
          <Link to="/verification">
            Open verification queue <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
      </DemoPageHeader>

      <section aria-label="Field officer summary" className="grid gap-4 sm:grid-cols-3">
        <Card className="border-gov-border">
          <CardContent className="flex items-center gap-4 p-5">
            <span className="rounded-lg bg-blue-50 p-3 text-gov-blue"><ClipboardCheck aria-hidden="true" /></span>
            <div>
              <p className="text-sm text-text-secondary">Open verifications</p>
              <p className="mt-1 text-2xl font-semibold text-text-primary">
                {query.isLoading ? <Skeleton className="h-8 w-12" /> : assignments.length}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-gov-border">
          <CardContent className="flex items-center gap-4 p-5">
            <span className="rounded-lg bg-emerald-50 p-3 text-emerald-700"><MapPin aria-hidden="true" /></span>
            <div>
              <p className="text-sm text-text-secondary">Assigned regions</p>
              <p className="mt-1 text-2xl font-semibold text-text-primary">
                {query.isLoading ? <Skeleton className="h-8 w-12" /> : regions.size}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-gov-border">
          <CardContent className="flex items-center gap-4 p-5">
            <span className="rounded-lg bg-amber-50 p-3 text-amber-700"><Wallet aria-hidden="true" /></span>
            <div>
              <p className="text-sm text-text-secondary">Value under verification</p>
              <p className="mt-1 text-2xl font-semibold text-text-primary">
                {query.isLoading ? <Skeleton className="h-8 w-32" /> : formatCurrency(requestedAmount)}
              </p>
            </div>
          </CardContent>
        </Card>
      </section>

      <Card className="border-gov-border">
        <CardHeader className="flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">My verification tasks</CardTitle>
            <p className="mt-1 text-sm text-text-secondary">Applications assigned to you and awaiting a field review.</p>
          </div>
          <Button asChild variant="outline">
            <Link to="/verification">View all</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {query.isLoading ? (
            <Skeleton className="h-48 w-full" />
          ) : query.isError ? (
            <ErrorState onRetry={() => void query.refetch()} />
          ) : assignments.length === 0 ? (
            <p className="py-10 text-center text-sm text-text-secondary">There are no field verifications assigned to you.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-xs uppercase text-text-secondary">
                  <tr>
                    <th className="p-3">Application</th>
                    <th className="p-3">Beneficiary</th>
                    <th className="p-3">Region</th>
                    <th className="p-3">Scheme</th>
                    <th className="p-3">Assigned</th>
                    <th className="p-3">Status</th>
                    <th className="p-3"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {assignments.slice(0, 5).map((application) => (
                    <tr key={application.id} className="border-b last:border-0">
                      <td className="p-3 font-medium text-text-primary">{application.referenceNo}</td>
                      <td className="p-3">{beneficiaryName(application.beneficiaryId)}</td>
                      <td className="p-3">{beneficiaryRegion(application.beneficiaryId)}</td>
                      <td className="p-3">{schemeName(application.schemeId)}</td>
                      <td className="p-3">{formatDate(application.assignedAt ?? application.submittedAt)}</td>
                      <td className="p-3"><StatusBadge status={application.workflowStage} /></td>
                      <td className="p-3">
                        <Link className="font-medium text-blue-700 hover:underline" to={`/applications/${application.id}`}>
                          Open file
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-text-secondary">Demo workspace: assignments and application data are sample data.</p>
    </div>
  );
}
