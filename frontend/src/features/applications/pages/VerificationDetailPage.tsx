import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../../contexts/AuthContext';
import { ApiError } from '../../../services/api-client';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { applicationService } from '../services/application.service';
import { currentLevel, levelForStatus, roleForLevel, statusForAction } from '../services/workflow-adapter';
import type { WorkflowAction } from '../services/workflow-adapter';

export default function VerificationDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  const client = useQueryClient();
  const [feedback, setFeedback] = useState('');
  const [comment, setComment] = useState('');
  const appQuery = useQuery({ queryKey: ['applications', id], queryFn: () => applicationService.get(id), enabled: Boolean(id) });
  const app = appQuery.data;
  const history = useQuery({ queryKey: ['applications', id, 'history'], queryFn: () => applicationService.history(id), enabled: Boolean(id) });
  const action = useMutation({
    mutationFn: async ({ kind, note }: { kind: WorkflowAction | 'escalate'; note: string }) => {
      if (kind === 'escalate') {
        await applicationService.escalate(id, note);
        const refreshed = await appQuery.refetch();
        if (refreshed.data) return refreshed.data;
        if (app) return app;
        throw new Error('Application could not be refreshed after escalation');
      }
      return applicationService.decide(id, kind === 'approve' ? 'APPROVE' : kind === 'reject' ? 'REJECT' : 'CLARIFICATION', note);
    },
    onSuccess: async (updated, variables) => {
      setFeedback(variables.kind === 'escalate' ? 'Application escalated for review.' : `Application status updated to ${updated.status}.`);
      setComment('');
      await client.invalidateQueries({ queryKey: ['applications'] });
      await client.invalidateQueries({ queryKey: ['applications', id] });
      await client.invalidateQueries({ queryKey: ['applications', id, 'history'] });
    },
  });
  const reviewLevel = app?.currentLevel ?? app?.verificationLevel;
  const target = (kind: WorkflowAction) => app && user ? statusForAction(app.status, user.role, kind, reviewLevel) : null;
  const perform = (kind: WorkflowAction | 'escalate') => {
    if (!comment.trim()) return;
    setFeedback('');
    action.mutate({ kind, note: comment.trim() });
  };
  const canAct = app?.availableActions
    ? app.availableActions.includes('DECIDE')
    : Boolean(user && ['ADMIN', 'FIELD_OFFICER', 'DISTRICT_OFFICER', 'FINANCE_APPROVER'].includes(user.role));
  const escalationLevel = app ? levelForStatus(app.status, reviewLevel) : null;
  const canEscalate = app?.availableActions
    ? app.availableActions.includes('ESCALATE')
    : Boolean(app && user && escalationLevel && roleForLevel(escalationLevel) === user.role && ['SUBMITTED', 'UNDER_REVIEW', 'CLARIFICATION_REQUIRED', 'ON_HOLD'].includes(app.status));
  const hasComment = Boolean(comment.trim());
  const hasDecisionComment = comment.trim().length >= 10;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 p-6">
      <Link className="text-sm text-blue-700 hover:underline" to="/verification">← Verification queue</Link>
      <QueryState isLoading={appQuery.isLoading} isError={appQuery.isError} error={appQuery.error} isEmpty={!app} onRetry={() => void appQuery.refetch()} emptyMessage="Application not found.">
        {app && <>
          <header>
            <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Verification review · {app.referenceNo}</p>
            <h1 className="mt-1 text-3xl font-semibold">{app.beneficiaryFullName}</h1>
            <p className="mt-2 text-slate-600">{app.schemeName} · current owner level: {currentLevel(app.status, reviewLevel)}</p>
          </header>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[['Status', app.status.replace(/_/g, ' ')], ['Requested grant', `₹${app.requestedAmount.toLocaleString()}`], ['Eligibility score', app.eligibilityScore == null ? 'Not returned' : `${app.eligibilityScore}/100`], ['Assigned level', reviewLevel || currentLevel(app.status, reviewLevel)]].map(([label, value]) => (
              <div key={label} className="rounded-xl border bg-white p-4"><p className="text-sm text-slate-500">{label}</p><p className="mt-1 font-semibold">{value}</p></div>
            ))}
          </section>
          <section className="space-y-4 rounded-xl border bg-white p-6">
            <div><h2 className="text-lg font-semibold">Workflow actions</h2><p className="mt-1 text-sm text-slate-600">Only the role assigned to the application's verification level may approve it.</p></div>
            {feedback && <p role="status" className="text-sm text-emerald-700">{feedback}</p>}
            {action.isError && <p role="alert" className="text-sm text-red-700">{action.error instanceof ApiError ? action.error.message : 'Workflow action failed.'}</p>}
            <label className="block text-sm font-medium">Decision comment
              <textarea aria-label="Decision comment" required className="mt-2 min-h-24 w-full rounded-md border px-3 py-2" value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Add verification findings or the reason for this decision…" />
            </label>
            <div className="flex flex-wrap gap-3">
              <Button disabled={!canAct || !target('approve') || !hasComment || action.isPending} onClick={() => perform('approve')}>Approve</Button>
              <Button variant="destructive" disabled={!canAct || !target('reject') || !hasDecisionComment || action.isPending} onClick={() => perform('reject')}>Reject</Button>
              <Button variant="outline" disabled={!canAct || !target('clarification') || !hasDecisionComment || action.isPending} onClick={() => perform('clarification')}>Request clarification</Button>
              <Button variant="outline" disabled={!canEscalate || !hasComment || action.isPending} onClick={() => perform('escalate')}>Escalate</Button>
            </div>
          </section>
          <section className="rounded-xl border bg-white p-6">
            <h2 className="text-lg font-semibold">Audit history</h2>
            {history.isLoading && <p className="mt-3 text-sm text-slate-500">Loading history…</p>}
            {history.isError && <p role="alert" className="mt-3 text-sm text-amber-800">The application audit timeline could not be loaded.</p>}
            {history.data?.length ? <ol className="mt-4 space-y-4 border-l pl-5">{history.data.map((event) => <li key={event.id} className="relative"><span className="absolute -left-[1.57rem] top-1 h-2.5 w-2.5 rounded-full bg-blue-600" /><p className="font-medium">{event.action.replace(/_/g, ' ')}</p><p className="text-sm text-slate-600">{event.comment || event.toStatus.replace(/_/g, ' ').toLowerCase()} · {new Date(event.occurredAt).toLocaleString()}</p></li>)}</ol> : !history.isLoading && !history.isError && <p className="mt-3 text-sm text-slate-600">No audit events recorded.</p>}
          </section>
        </>}
      </QueryState>
    </main>
  );
}
