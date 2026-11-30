import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TooltipProps } from 'recharts';
import { ageBuckets } from './api';

// Same validated pair as the beneficiary portal: gov-blue + teal.
const FIRST = '#1769AA';
const SECOND = '#0D9488';
const GRID = '#E2E8F0';
const AXIS = { fontSize: 11, fill: '#64748B' };

function ChartTip({ active, payload, label }: TooltipProps<number, string>) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-gov-border bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-semibold text-text-primary">{label}</p>
      {payload.map((p) => (
        <p key={p.dataKey as string} className="flex items-center gap-2 text-text-secondary">
          <span className="h-2 w-2 rounded-sm" style={{ background: p.color }} aria-hidden="true" />{p.name}
          <span className="ml-auto pl-3 font-medium tabular-nums text-text-primary">{p.value}</span>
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

/** Review queue by days waiting, first vs second district review. */
export function QueueAgeChart({ rows }: { rows: Parameters<typeof ageBuckets>[0] }) {
  const data = ageBuckets(rows);
  return (
    <figure>
      <Legend items={[['District review', FIRST], ['Second review', SECOND]]} />
      <div className="mt-3 h-56" role="img" aria-label={`Review queue by days waiting: ${data.map((d) => `${d.bucket} district ${d.District}, second ${d.Second}`).join('; ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="bucket" tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} width={32} />
            <Tooltip content={<ChartTip />} cursor={{ fill: '#F1F5F9' }} />
            <Bar dataKey="District" name="District review" fill={FIRST} maxBarSize={24} radius={[4, 4, 0, 0]} />
            <Bar dataKey="Second" name="Second review" fill={SECOND} maxBarSize={24} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs text-text-secondary">
        <summary className="cursor-pointer select-none">View as table</summary>
        <table className="mt-2 w-full tabular-nums"><thead><tr className="text-left"><th className="py-1">Waiting</th><th>District review</th><th>Second review</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.bucket} className="border-t border-gov-border"><td className="py-1">{d.bucket}</td><td>{d.District}</td><td>{d.Second}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
