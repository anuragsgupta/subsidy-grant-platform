import { Badge } from './badge';
const colors: Record<string,string> = {
  OPEN:'bg-emerald-50 text-emerald-700 border-emerald-200', ACTIVE:'bg-emerald-50 text-emerald-700 border-emerald-200',
  DRAFT:'bg-slate-100 text-slate-700 border-slate-200', PAUSED:'bg-amber-50 text-amber-700 border-amber-200',
  CLOSED:'bg-slate-100 text-slate-600 border-slate-200', false:'bg-slate-100 text-slate-600 border-slate-200',
  true:'bg-emerald-50 text-emerald-700 border-emerald-200', COMPLETED:'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED:'bg-red-50 text-red-700 border-red-200', UNDER_REVIEW:'bg-blue-50 text-blue-700 border-blue-200',
};
export function StatusBadge({status}:{status:string}) { return <Badge variant="outline" className={colors[status] ?? 'bg-slate-50 text-slate-700 border-slate-200'}>{status.replace(/_/g,' ')}</Badge> }
