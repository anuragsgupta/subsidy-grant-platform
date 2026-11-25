import { statusTone as baseTone } from '../district-portal/ui';

export * from '../district-portal/ui';

type Tone = ReturnType<typeof baseTone>;
const TONES: Record<string, Tone> = { PENDING: 'amber', SUBMITTED: 'amber', RELEASED: 'slate', PAID: 'green', VERIFIED: 'green', CANCELLED: 'red', OVERDUE: 'red', REJECTED: 'red' };
/** Tranche + milestone statuses first, then the shared application tones. */
export const statusTone = (s: string): Tone => TONES[s] ?? baseTone(s);

