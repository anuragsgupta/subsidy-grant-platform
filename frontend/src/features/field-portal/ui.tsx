import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fieldApi } from './api';

export { errMsg, Heading, Panel, Pill } from '../beneficiary-portal/ui';

export const statusTone = (s: string) =>
  (['APPROVED', 'CLOSED'].includes(s) ? 'green' : ['REJECTED', 'AUTO_REJECTED', 'TERMINATED'].includes(s) ? 'red' : ['FIELD_PENDING', 'BUDGET_HOLD'].includes(s) ? 'amber' : 'slate') as 'green' | 'red' | 'amber' | 'slate';

/** Fetches a protected file as a blob and exposes an object URL (revoked on unmount). */
export function useObjectUrl(fileId: string) {
  const q = useQuery({ queryKey: ['fp', 'file', fileId], queryFn: () => fieldApi.file(fileId), staleTime: Infinity });
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!q.data) return;
    const u = URL.createObjectURL(q.data);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [q.data]);
  return { url, isError: q.isError };
}

export function Photo({ fileId }: { fileId: string }) {
  const { url, isError } = useObjectUrl(fileId);
  if (isError) return <span className="text-xs text-red-700">Photo unavailable</span>;
  if (!url) return <span className="inline-block h-24 w-24 animate-pulse rounded bg-slate-100" />;
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Field evidence" className="h-24 w-24 rounded border object-cover" /></a>;
}

/** Opens (inline) or saves a protected file by fetching it with the Bearer token. */
export async function openFile(fileId: string, filename: string, download: boolean) {
  const blob = await fieldApi.file(fileId, download);
  const url = URL.createObjectURL(blob);
  if (download) {
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
  } else window.open(url, '_blank', 'noopener');
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
