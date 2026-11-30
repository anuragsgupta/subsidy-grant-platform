import { Bar, BarChart, CartesianGrid, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { TooltipProps } from 'recharts';

// Same validated constants as beneficiary-portal/charts.tsx.
const SERIES = '#1769AA';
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

/** Pending site visits grouped by how long they have waited (single series, so no legend). */
export function WorkloadChart({ data }: { data: { name: string; Visits: number }[] }) {
  return (
    <figure>
      <div className="h-56" role="img" aria-label={`Pending visits by waiting time: ${data.map((d) => `${d.name} ${d.Visits}`).join('; ')}`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 16, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="name" tick={AXIS} axisLine={{ stroke: GRID }} tickLine={false} />
            <YAxis tick={AXIS} axisLine={false} tickLine={false} allowDecimals={false} width={32} />
            <Tooltip content={<ChartTip />} cursor={{ fill: '#F1F5F9' }} />
            <Bar dataKey="Visits" name="Pending visits" fill={SERIES} maxBarSize={24} radius={[4, 4, 0, 0]}>
              <LabelList dataKey="Visits" position="top" style={{ fontSize: 11, fill: '#1E293B', fontWeight: 600 }} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-xs text-text-secondary">
        <summary className="cursor-pointer select-none">View as table</summary>
        <table className="mt-2 w-full tabular-nums"><thead><tr className="text-left"><th className="py-1">Waiting</th><th>Pending visits</th></tr></thead>
          <tbody>{data.map((d) => <tr key={d.name} className="border-t border-gov-border"><td className="py-1">{d.name}</td><td>{d.Visits}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}
