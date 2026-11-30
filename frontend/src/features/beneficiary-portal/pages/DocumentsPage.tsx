import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Circle, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { DOC_TYPES, REQUIRED_DOCS, docLabel, portalApi, useMyDocuments, useMyProfile } from '../api';
import type { DocType } from '../api';
import { Bar, Heading, NeedProfile, Pill, Section, TD, TH, errMsg } from '../ui';

const MAX = 5 * 1024 * 1024;

function Documents({ id }: { id: string }) {
  const client = useQueryClient();
  const [type, setType] = useState<DocType>('ID_PROOF');
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const list = useMyDocuments(id);
  const have = new Set((list.data ?? []).map((d) => d.documentType));
  const upload = useMutation({
    mutationFn: () => portalApi.upload(id, type, file as File),
    onSuccess: async () => { setFile(null); toast.success('Document uploaded'); await client.invalidateQueries({ queryKey: ['bp', 'documents', id] }); },
    onError: (e) => setErr(errMsg(e, 'Upload failed.')),
  });
  const pick = (f: File | null) => {
    setErr(null);
    if (f && f.size > MAX) { setErr('File must be 5 MB or smaller (PDF, JPEG or PNG).'); return setFile(null); }
    setFile(f);
  };
  const done = REQUIRED_DOCS.filter((t) => have.has(t)).length;
  return (
    <div className="space-y-6">
      {list.isSuccess && (
        <Section title="Required documents" description={`${done} of ${REQUIRED_DOCS.length} uploaded`} action={<div className="w-32 pt-1"><Bar pct={(done / REQUIRED_DOCS.length) * 100} /></div>}>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {REQUIRED_DOCS.map((t) => {
              const latest = list.data.filter((d) => d.documentType === t).sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))[0];
              return (
                <li key={t}>
                  <button type="button" onClick={() => setType(t)} aria-pressed={type === t}
                    className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors hover:border-gov-blue ${type === t ? 'border-gov-blue bg-gov-blue/5' : 'border-gov-border'}`}>
                    {latest ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-status-green" aria-label="Uploaded" /> : <Circle size={18} className="mt-0.5 shrink-0 text-slate-300" aria-label="Missing" />}
                    <span><span className="block font-medium">{docLabel(t)}</span><span className="text-xs text-text-secondary">{latest ? `Uploaded ${new Date(latest.uploadedAt).toLocaleDateString('en-IN')}` : 'Not uploaded'}</span></span>
                  </button>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      <Section title="Upload a document" description="PDF, JPEG or PNG, up to 5 MB. Pick a type above or below.">
        <form className="flex flex-wrap items-end gap-4" onSubmit={(e) => { e.preventDefault(); if (file) { setErr(null); upload.mutate(); } }}>
          <label className="space-y-1.5 text-sm font-medium">Type
            <select className="block h-9 rounded-md border border-gov-border bg-white px-3 text-sm" value={type} onChange={(e) => setType(e.target.value as DocType)}>
              {DOC_TYPES.map((t) => <option key={t} value={t}>{docLabel(t)}</option>)}
            </select></label>
          <label className="space-y-1.5 text-sm font-medium">File
            <input aria-label="File" className="block text-sm file:mr-3 file:rounded-md file:border file:border-gov-border file:bg-slate-50 file:px-3 file:py-1.5 file:text-sm file:font-medium" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => pick(e.target.files?.[0] ?? null)} /></label>
          <Button type="submit" disabled={!file || upload.isPending}>{upload.isPending ? 'Uploading…' : 'Upload'}</Button>
        </form>
        {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      </Section>
      <Section title="Uploaded documents" description={list.data ? `${list.data.length} file${list.data.length === 1 ? '' : 's'}` : undefined} bodyClassName="overflow-x-auto p-0">
        <QueryState isLoading={list.isLoading} isError={list.isError} error={list.error} isEmpty={!list.data?.length} onRetry={() => void list.refetch()} emptyMessage="No documents uploaded yet.">
          <table className="w-full text-sm"><thead className="bg-slate-50"><tr><th className={TH}>Type</th><th className={TH}>File</th><th className={TH}>Format</th><th className={`${TH} text-right`}>Size</th><th className={TH}>Uploaded</th></tr></thead>
            <tbody className="divide-y divide-gov-border">{[...(list.data ?? [])].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)).map((d) => (
              <tr key={d.id} className="hover:bg-slate-50"><td className={TD}><Pill tone="blue">{docLabel(d.documentType)}</Pill></td>
                <td className={`${TD} flex items-center gap-2 font-medium`}><FileText size={16} className="shrink-0 text-text-secondary" aria-hidden="true" />{d.originalFilename}</td>
                <td className={`${TD} text-text-secondary`}>{d.contentType.split('/')[1]?.toUpperCase()}</td>
                <td className={`${TD} text-right tabular-nums`}>{Math.ceil(d.sizeBytes / 1024)} KB</td>
                <td className={`${TD} text-text-secondary`}>{new Date(d.uploadedAt).toLocaleString('en-IN')}</td></tr>))}</tbody></table>
        </QueryState>
      </Section>
    </div>
  );
}

export default function DocumentsPage() {
  const q = useMyProfile();
  return (
    <>
      <Heading title="Documents" hint="Upload identity, income, land and bank proofs (PDF, JPEG or PNG, up to 5 MB)." />
      <QueryState isLoading={q.isLoading} isError={q.isError} error={q.error} isEmpty={false} onRetry={() => void q.refetch()}>
        {q.data ? <Documents id={q.data.id} /> : <NeedProfile />}
      </QueryState>
    </>
  );
}
