import type { ReactNode } from 'react';
import { statusTone as baseTone } from '../field-portal/ui';
import { Pill } from '../beneficiary-portal/ui';

export * from '../beneficiary-portal/ui';
// openFile is re-exported for the beneficiary portal (DisbursementsPage).
export { openFile } from '../field-portal/ui';

type Tone = ReturnType<typeof baseTone> | 'blue';
const TONES: Record<string, Tone> = { PENDING: 'amber', SUBMITTED: 'amber', RELEASED: 'blue', PAID: 'green', VERIFIED: 'green', CANCELLED: 'red', OVERDUE: 'red', REJECTED: 'red' };
/** Tranche + milestone statuses first, then the shared application tones. */
export const statusTone = (s: string): Tone => TONES[s] ?? baseTone(s);

/** Days until due as a pill: overdue red, within a week amber, later slate. */
export function DuePill({ days }: { days: number | null }): ReactNode {
  if (days == null) return <span className="text-text-secondary">—</span>;
  if (days < 0) return <Pill tone="red">Overdue {-days}d</Pill>;
  if (days === 0) return <Pill tone="amber">Due today</Pill>;
  return <Pill tone={days <= 7 ? 'amber' : 'slate'}>In {days}d</Pill>;
}
