import { Pill } from '../field-portal/ui';

export * from '../field-portal/ui';

export const RiskPill = ({ tier }: { tier: string | null | undefined }) =>
  tier ? <Pill tone={tier === 'HIGH' ? 'red' : tier === 'MEDIUM' ? 'amber' : 'green'}>{tier} risk</Pill> : <span className="text-text-secondary">—</span>;
