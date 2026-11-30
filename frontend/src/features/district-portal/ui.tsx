import { Pill } from '../beneficiary-portal/ui';

// Design kit comes from the beneficiary portal; file helpers from the field portal.
export * from '../beneficiary-portal/ui';
export { Photo, openFile } from '../field-portal/ui';

export const RiskPill = ({ tier }: { tier: string | null | undefined }) =>
  tier ? <Pill tone={tier === 'HIGH' ? 'red' : tier === 'MEDIUM' ? 'amber' : 'green'}>{tier} risk</Pill> : <span className="text-text-secondary">—</span>;

export const findingTone = (f: string) => (f === 'CONSISTENT' ? 'green' : f === 'MINOR_MISMATCH' ? 'amber' : 'red');
export const milestoneTone = (s: string) => (s === 'VERIFIED' ? 'green' : s === 'REJECTED' || s === 'OVERDUE' ? 'red' : s === 'SUBMITTED' ? 'blue' : 'slate');
