import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fieldApi } from './api';

export { Bar, errMsg, Heading, Panel, Pill, Section, Segmented, Stat, Stepper, STAGES, TD, TH, stageIndex, stageName } from '../beneficiary-portal/ui';

export const statusTone = (s: string) =>
  (['APPROVED', 'CLOSED'].includes(s) ? 'green' : ['REJECTED', 'AUTO_REJECTED', 'TERMINATED'].includes(s) ? 'red' : ['FIELD_PENDING', 'BUDGET_HOLD'].includes(s) ? 'amber' : 'slate') as 'green' | 'red' | 'amber' | 'slate';

// shortcut: derived KPIs/counts read the first 100 assigned rows (backend page cap); add a summary endpoint if officers exceed that.
export const useAssigned = () => useQuery({ queryKey: ['fp', 'assigned'], queryFn: () => fieldApi.list({ size: 100 }) });
export const usePendingQueue = () => useQuery({ queryKey: ['fp', 'dash', 'queue'], queryFn: () => fieldApi.queue(100) });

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

export function Photo({ fileId, className = 'h-24 w-24' }: { fileId: string; className?: string }) {
  const { url, isError } = useObjectUrl(fileId);
  if (isError) return <span className="text-xs text-red-700">Photo unavailable</span>;
  if (!url) return <span className={`inline-block animate-pulse rounded bg-slate-100 ${className}`} />;
  return <a href={url} target="_blank" rel="noreferrer"><img src={url} alt="Field evidence" className={`rounded border object-cover ${className}`} /></a>;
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
