import { describe, it, expect } from 'vitest';
import { approvalStats } from '../api';
import type { Approval } from '../api';

const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const app = (days: number, amount: number, extra: Partial<Approval> = {}) =>
  ({ id: String(days), pendingSince: ago(days), approvedAmount: amount, requestedAmount: amount * 2, escalatedAt: null, riskTier: 'LOW', ...extra }) as Approval;

describe('approvalStats', () => {
  it('sums district-approved amounts, buckets waits and flags SLA breaches', () => {
    const s = approvalStats([app(1, 100), app(5, 200, { riskTier: 'HIGH' }), app(20, 300, { escalatedAt: ago(1) })], 500);
    expect(s).toMatchObject({ count: 3, pending: 600, average: 200, oldest: 20, overSla: 1, escalated: 1, highRisk: 1, afterApproval: -100 });
    expect(s.bands).toEqual([1, 1, 0, 1]);
    expect(Math.round(s.coveragePct)).toBe(83);
  });
  it('falls back to the requested amount and handles an empty queue', () => {
    expect(approvalStats([app(0, 0, { approvedAmount: null, requestedAmount: 50 })], 0).pending).toBe(50);
    expect(approvalStats([], 1000)).toMatchObject({ count: 0, pending: 0, average: 0, oldest: 0, coveragePct: 100 });
  });
});
