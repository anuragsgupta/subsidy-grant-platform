import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TooltipProps } from 'recharts';
import { inr, inrCompact } from './api';

// Same palette as beneficiary-portal/charts.tsx: gov-blue, teal, amber third; track step for "remaining/other".
export const C1 = '#1769AA';
export const C2 = '#0D9488';
export const C3 = '#D97706';
export const TRACK = '#C9DCEC';
const GRID = '#E2E8F0';
const AXIS = { fontSize: 11, fill: '#64748B' };

function ChartTip({ active, payload, label, money = true }: TooltipProps<number, string> & { money?: boolean }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-gov-border bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-text-primary">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey as string} className="flex items-center gap-2 text-text-secondary">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} aria-hidden="true" />{p.name}
          <span className="ml-auto pl-3 font-medium tabular-nums text-text-primary">{money ? inr(Number(p.value)) : p.value}</span>
        </p>
      ))}
    </div>
  );
}

const Legend = ({ items }: { items: [string, string][] }) => (
  <ul className="flex flex-wrap gap-4 text-xs text-text-secondary">
    {items.map(([name, color]) => <li key={name} className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} aria-hidden="true" />{name}</li>)}
  </ul>
);

export type Series = [key: string, label: string, color: string];
export type Row = { name: string } & Record<string, number | string>;

/** Horizontal bar chart (one category per row). Stacked or grouped; one shared value axis, never dual. */
export function BarsChart({ data, series, title, stacked = false, money = true }: { data: Row[]; series: Series[]; title: string; stacked?: boolean; money?: boolean }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-text-secondary">No data yet.</p>;
  const fmt = (v: unknown) => (money ? inr(Number(v)) : String(v ?? '—'));
  const rowH = stacked || series.length === 1 ? 36 : 22 * series.length + 14;
  return (
    <figure>
      {series.length > 1 && <Legend items={series.map(([, l, c]) => [l, c])} />}
      <div className="mt-3" style={{ height: Math.max(140, data.length * rowH + 30) }} role="img"
        aria-label={`${title}: ${data.map((d) => `${d.name} ${series.map(([k, l]) => `${l} ${fmt(d[k])}`).join(', ')}`).join('; ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" barGap={2} margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" tick={AXIS} axisLine={false} tickLine={false} tickFormatter={money ? inrCompact : undefined} allowDecimals={!money} />
            <YAxis type="category" dataKey="name" tick={AXIS} axisLine={false} tickLine={false} width={140} />
            <Tooltip content={<ChartTip money={money} />} cursor={{ fill: '#F1F5F9' }} />
            {series.map(([k, l, c], i) => (
              <Bar key={k} dataKey={k} name={l} fill={c} maxBarSize={24} stackId={stacked ? 'a' : undefined}
                radius={!stacked || i === series.length - 1 ? [0, 4, 4, 0] : 0} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs text-text-secondary">
        <summary className="cursor-pointer select-none">View as table</summary>
        <table className="mt-2 w-full tabular-nums">
          <thead><tr className="text-left"><th className="py-1">Name</th>{series.map(([k, l]) => <th key={k} className="text-right">{l}</th>)}</tr></thead>
          <tbody>{data.map((d) => <tr key={d.name} className="border-t border-gov-border"><td className="py-1">{d.name}</td>{series.map(([k]) => <td key={k} className="text-right">{fmt(d[k])}</td>)}</tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
