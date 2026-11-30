import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TooltipProps } from 'recharts';
import { formatINR, inrCompact } from './api';
import type { RegionalRow } from './api';

// Shared palette (validated in beneficiary-portal/charts.tsx): gov-blue, teal, amber; remaining = lighter step of gov-blue.
const S1 = '#1769AA';
const S2 = '#0D9488';
const TRACK = '#C9DCEC';
const GRID = '#E2E8F0';
const AXIS = { fontSize: 11, fill: '#64748B' };

function ChartTip({ active, payload, label, fmt = formatINR }: TooltipProps<number, string> & { fmt?: (n: number) => string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-gov-border bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-text-primary">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey as string} className="flex items-center gap-2 text-text-secondary">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} aria-hidden="true" />{p.name}
          <span className="ml-auto pl-3 font-medium tabular-nums text-text-primary">{fmt(Number(p.value))}</span>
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

/** Per region, allocation split into disbursed + committed + remaining (stack sums to allocated). */
export function BudgetChart({ rows }: { rows: RegionalRow[] }) {
  const data = rows.map((r) => ({ name: r.regionName, Disbursed: Number(r.disbursed), Committed: Number(r.committed), Remaining: Number(r.remaining) }));
  return (
    <figure>
      <Legend items={[['Disbursed', S1], ['Committed', S2], ['Remaining', TRACK]]} />
      <div className="mt-3 h-64" role="img"
        aria-label={`Budget by region: ${data.map((d) => `${d.name} disbursed ${formatINR(d.Disbursed)}, committed ${formatINR(d.Committed)}, remaining ${formatINR(d.Remaining)}`).join('; ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="name" tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} tickFormatter={inrCompact} width={56} />
            <Tooltip content={<ChartTip />} cursor={{ fill: '#F1F5F9' }} />
            <Bar dataKey="Disbursed" stackId="b" fill={S1} maxBarSize={24} />
            <Bar dataKey="Committed" stackId="b" fill={S2} maxBarSize={24} />
            <Bar dataKey="Remaining" stackId="b" fill={TRACK} maxBarSize={24} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs text-text-secondary">
        <summary className="cursor-pointer select-none">View as table</summary>
        <table className="mt-2 w-full tabular-nums"><thead><tr className="text-left"><th className="py-1">Region</th><th>Disbursed</th><th>Committed</th><th>Remaining</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.name} className="border-t border-gov-border"><td className="py-1">{d.name}</td><td>{formatINR(d.Disbursed)}</td><td>{formatINR(d.Committed)}</td><td>{formatINR(d.Remaining)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

/** Horizontal compliance-rate bars, best first; regions without a rate are left out (never plotted as 0). */
export function ComplianceChart({ rows }: { rows: RegionalRow[] }) {
  const data = rows.filter((r) => r.complianceRate != null)
    .map((r) => ({ name: r.regionName, Rate: Number(r.complianceRate) })).sort((a, b) => b.Rate - a.Rate);
  if (!data.length) return <p className="py-10 text-center text-sm text-text-secondary">No milestone outcomes yet, so no compliance rate to plot.</p>;
  return (
    <figure>
      <div style={{ height: Math.max(120, data.length * 40) }} role="img" aria-label={`Compliance rate by region: ${data.map((d) => `${d.name} ${d.Rate}%`).join('; ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 40, left: 0, bottom: 0 }}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} unit="%" tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="name" tick={AXIS} axisLine={false} tickLine={false} width={120} />
            <Tooltip content={<ChartTip fmt={(n) => `${n}%`} />} cursor={{ fill: '#F1F5F9' }} />
            <Bar dataKey="Rate" name="Compliance rate" fill={S1} maxBarSize={18} radius={[0, 4, 4, 0]}>
              <LabelList dataKey="Rate" position="right" formatter={(v: number) => `${v}%`} style={{ fontSize: 11, fill: '#1E293B', fontWeight: 600 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs text-text-secondary">
        <summary className="cursor-pointer select-none">View as table</summary>
        <table className="mt-2 w-full tabular-nums"><thead><tr className="text-left"><th className="py-1">Region</th><th>Compliance rate</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.name} className="border-t border-gov-border"><td className="py-1">{d.name}</td><td>{d.Rate}%</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
