import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { DemoPageHeader } from '../../../components/demo/DemoPageHeader';
import { StatusBadge } from '../../../components/demo/StatusBadge';
import { Card, CardContent } from '../../../components/ui/card';
import { Input } from '../../../components/ui/input';
import { ErrorState } from '../../../components/states/ErrorState';
import { PermissionDeniedState } from '../../../components/states/PermissionDeniedState';
import { Skeleton } from '../../../components/ui/skeleton';
import { useAuth } from '../../../contexts/AuthContext';
import { formatCurrency, formatDate } from '../../../lib/demo-format';
import { demoDataService, isApplicationVisibleToRole } from '../../../services/demo-data.service';

export default function FieldVerificationQueuePage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const query = useQuery({
    queryKey: ['field-verification-queue', user?.id],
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

  const tasks = useMemo(() => {
    if (!user || !query.data) return [];
    const term = search.trim().toLocaleLowerCase();
    return query.data.applications
      .filter((application) =>
        application.workflowStage === 'FIELD_PENDING'
          && (user.role === 'ADMIN' || isApplicationVisibleToRole(application, user)),
      )
      .filter((application) => {
        if (!term) return true;
        const beneficiary = query.data.beneficiaries.find((item) => item.id === application.beneficiaryId);
        const scheme = query.data.schemes.find((item) => item.id === application.schemeId);
        return [
          application.referenceNo,
          beneficiary?.fullName,
          beneficiary?.regionName,
          scheme?.name,
        ].some((value) => value?.toLocaleLowerCase().includes(term));
      })
      .sort((left, right) => Date.parse(left.assignedAt ?? left.submittedAt) - Date.parse(right.assignedAt ?? right.submittedAt));
  }, [query.data, search, user]);

  if (!user || !['FIELD_OFFICER', 'ADMIN'].includes(user.role)) {
    return <PermissionDeniedState />;
  }

  const beneficiaryName = (id: string) =>
    query.data?.beneficiaries.find((beneficiary) => beneficiary.id === id)?.fullName ?? '—';
  const beneficiaryRegion = (id: string) =>
    query.data?.beneficiaries.find((beneficiary) => beneficiary.id === id)?.regionName ?? '—';
  const schemeName = (id: string) =>
    query.data?.schemes.find((scheme) => scheme.id === id)?.name ?? '—';

  return (
    <div className="flex flex-col gap-5">
      <DemoPageHeader
        title="Verification tasks"
        description="Your assigned applications awaiting an in-person field review."
      />
      <Card className="border-gov-border">
        <CardContent className="pt-6">
          <label className="relative mb-5 block max-w-md">
            <Search aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={16} />
            <Input
              aria-label="Search verification tasks"
              className="pl-9"
              placeholder="Search by application, beneficiary, or region"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          {query.isLoading ? (
            <Skeleton className="h-56 w-full" />
          ) : query.isError ? (
            <ErrorState onRetry={() => void query.refetch()} />
          ) : tasks.length === 0 ? (
            <p className="py-10 text-center text-sm text-text-secondary">
              {search ? 'No assigned tasks match your search.' : 'There are no field verifications assigned to you.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b text-xs uppercase text-text-secondary">
                  <tr>
                    <th className="p-3">Application</th>
                    <th className="p-3">Beneficiary</th>
                    <th className="p-3">Region</th>
                    <th className="p-3">Scheme</th>
                    <th className="p-3">Requested amount</th>
                    <th className="p-3">Assigned date</th>
                    <th className="p-3">Status</th>
                    <th className="p-3"><span className="sr-only">Action</span></th>
                  </tr>
                </thead>
                <tbody>
                  {tasks.map((application) => (
                    <tr key={application.id} className="border-b last:border-0">
                      <td className="p-3 font-medium text-text-primary">{application.referenceNo}</td>
                      <td className="p-3">{beneficiaryName(application.beneficiaryId)}</td>
                      <td className="p-3">{beneficiaryRegion(application.beneficiaryId)}</td>
                      <td className="p-3">{schemeName(application.schemeId)}</td>
                      <td className="p-3">{formatCurrency(application.requestedAmount)}</td>
                      <td className="p-3">{formatDate(application.assignedAt ?? application.submittedAt)}</td>
                      <td className="p-3"><StatusBadge status={application.workflowStage} /></td>
                      <td className="p-3">
                        <Link className="font-medium text-blue-700 hover:underline" to={`/applications/${application.id}`}>
                          Review file
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-4 text-xs text-text-secondary">Demo workspace: task data is sample data and is not saved to the backend.</p>
        </CardContent>
      </Card>
    </div>
  );
}
