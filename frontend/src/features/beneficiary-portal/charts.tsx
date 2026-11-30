import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TooltipProps } from 'recharts';
import { format } from 'date-fns';
import { inr, inrCompact } from './api';
import type { SchemeEligibility, Tranche } from './api';

// Validated pair (dataviz validate_palette.js, light surface): gov-blue + teal-accent. Track = lighter step of gov-blue.
const PAID = '#1769AA';
const UPCOMING = '#0D9488';
const TRACK = '#C9DCEC';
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

/** Monthly paid vs upcoming tranche amounts; a tranche lands in the month it was paid, else the month it is due. */
export function FundsChart({ tranches }: { tranches: Tranche[] }) {
  const months = new Map<string, { key: string; month: string; Paid: number; Upcoming: number }>();
  for (const t of tranches) {
    const when = t.status === 'PAID' ? t.paidAt ?? t.dueAt : t.dueAt;
    if (!when) continue;
    const d = new Date(when);
    const key = format(d, 'yyyy-MM');
    const row = months.get(key) ?? { key, month: format(d, 'MMM yy'), Paid: 0, Upcoming: 0 };
    row[t.status === 'PAID' ? 'Paid' : 'Upcoming'] += t.amount;
    months.set(key, row);
  }
  const data = [...months.values()].sort((a, b) => a.key.localeCompare(b.key));
  if (!data.length) return <p className="py-10 text-center text-sm text-text-secondary">No dated payments scheduled yet.</p>;
  return (
    <figure>
      <Legend items={[['Paid', PAID], ['Upcoming', UPCOMING]]} />
      <div className="mt-3 h-64" role="img" aria-label={`Payments by month: ${data.map((d) => `${d.month} paid ${inr(d.Paid)}, upcoming ${inr(d.Upcoming)}`).join('; ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="month" tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={inrCompact} width={56} />
            <Tooltip content={<ChartTip />} cursor={{ fill: '#F1F5F9' }} />
            <Bar dataKey="Paid" name="Paid" fill={PAID} maxBarSize={24} radius={[4, 4, 0, 0]} />
            <Bar dataKey="Upcoming" name="Upcoming" fill={UPCOMING} maxBarSize={24} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs text-text-secondary">
        <summary className="cursor-pointer select-none">View as table</summary>
        <table className="mt-2 w-full tabular-nums"><thead><tr className="text-left"><th className="py-1">Month</th><th>Paid</th><th>Upcoming</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.key} className="border-t border-gov-border"><td className="py-1">{d.month}</td><td>{inr(d.Paid)}</td><td>{inr(d.Upcoming)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

/** Horizontal score bars per scheme (single series). Not-eligible bars use the lighter track step; the tooltip and the label say which. */
export function ScoreChart({ rows }: { rows: SchemeEligibility[] }) {
  const data = [...rows].sort((a, b) => b.score - a.score).map((r) => ({ name: r.schemeName, Score: r.score, eligible: r.eligible }));
  return (
    <figure>
      <Legend items={[['Eligible', PAID], ['Not eligible', TRACK]]} />
      <div className="mt-3" style={{ height: Math.max(120, data.length * 40) }} role="img" aria-label={`Eligibility scores: ${data.map((d) => `${d.name} ${d.Score} (${d.eligible ? 'eligible' : 'not eligible'})`).join('; ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 36, left: 0, bottom: 0 }}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" tick={AXIS} axisLine={false} tickLine={false} width={140} />
            <Tooltip content={<ChartTip money={false} />} cursor={{ fill: '#F1F5F9' }} />
            <Bar dataKey="Score" name="Score" maxBarSize={18} radius={[0, 4, 4, 0]}>
              {data.map((d) => <Cell key={d.name} fill={d.eligible ? PAID : TRACK} />)}
              <LabelList dataKey="Score" position="right" style={{ fontSize: 11, fill: '#1E293B', fontWeight: 600 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
