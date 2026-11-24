import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Button } from '../../../components/ui/button';
import { QueryState } from '../../../components/states/QueryState';
import { DOC_TYPES, label, portalApi, useMyProfile } from '../api';
import type { DocType } from '../api';
import { Heading, NeedProfile, Panel, errMsg } from '../ui';

const MAX = 5 * 1024 * 1024;

function Documents({ id }: { id: string }) {
  const client = useQueryClient();
  const [type, setType] = useState<DocType>('ID_PROOF');
  const [file, setFile] = useState<File | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['bp', 'documents', id], queryFn: () => portalApi.documents(id) });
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
  return (
    <div className="space-y-6">
      <Panel>
        <h2 className="font-semibold">Upload a document</h2>
        <form className="mt-4 flex flex-wrap items-end gap-4" onSubmit={(e) => { e.preventDefault(); if (file) { setErr(null); upload.mutate(); } }}>
          <label className="space-y-1 text-sm font-medium">Type
            <select className="block h-9 rounded-md border bg-white px-3 text-sm" value={type} onChange={(e) => setType(e.target.value as DocType)}>
              {DOC_TYPES.map((t) => <option key={t} value={t}>{t === 'INCOME_PROOF' ? 'Income certificate' : label(t)}</option>)}
            </select></label>
          <label className="space-y-1 text-sm font-medium">File
            <input aria-label="File" className="block text-sm" type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => pick(e.target.files?.[0] ?? null)} /></label>
          <Button type="submit" disabled={!file || upload.isPending}>{upload.isPending ? 'Uploading…' : 'Upload'}</Button>
        </form>
        {err && <p role="alert" className="mt-3 text-sm text-red-700">{err}</p>}
      </Panel>
      <Panel>
        <h2 className="font-semibold">Uploaded documents</h2>
        <QueryState isLoading={list.isLoading} isError={list.isError} error={list.error} isEmpty={!list.data?.length} onRetry={() => void list.refetch()} emptyMessage="No documents uploaded yet.">
          <table className="mt-3 w-full text-left text-sm"><thead className="text-slate-500"><tr><th className="py-2">Type</th><th>File</th><th>Size</th><th>Uploaded</th></tr></thead>
            <tbody className="divide-y">{list.data?.map((d) => <tr key={d.id}><td className="py-2">{label(d.documentType)}</td><td>{d.originalFilename}</td><td>{Math.ceil(d.sizeBytes / 1024)} KB</td><td>{new Date(d.uploadedAt).toLocaleString()}</td></tr>)}</tbody></table>
        </QueryState>
      </Panel>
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
