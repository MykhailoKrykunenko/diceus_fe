import { approvalLevelFor, canApproveAmount, thresholdInfo } from './reserve-authority';

describe('reserve authority (spec 6.3)', () => {
  it('auto-approves up to and including $10,000', () => {
    expect(approvalLevelFor(10_000)).toBe('auto');
    expect(thresholdInfo(10_000)?.labelKey).toBe('threshold.auto');
  });

  it('needs a supervisor above $10,000 up to $100,000', () => {
    expect(approvalLevelFor(10_000.01)).toBe('supervisor');
    expect(approvalLevelFor(100_000)).toBe('supervisor');
  });

  it('needs a manager above $100,000', () => {
    expect(approvalLevelFor(100_000.01)).toBe('manager');
    expect(thresholdInfo(250_000)?.tone).toBe('warning');
  });

  it('judges negative amounts by their size', () => {
    expect(approvalLevelFor(-50_000)).toBe('supervisor');
  });

  it('shows no indicator without an amount', () => {
    expect(thresholdInfo(null)).toBeNull();
    expect(thresholdInfo(0)).toBeNull();
  });

  it('limits approval by role', () => {
    expect(canApproveAmount('Handler', 5_000)).toBe(false);
    expect(canApproveAmount('Supervisor', 100_000)).toBe(true);
    expect(canApproveAmount('Supervisor', 100_001)).toBe(false);
    expect(canApproveAmount('Manager', 9_000_000)).toBe(true);
  });
});
