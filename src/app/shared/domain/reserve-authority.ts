import { ReserveComponentType, UserRole } from '../../core/api/api.models';

/** Authority thresholds (spec 6.3, BR-R-02). They apply to the amount of one transaction. */
export const AUTO_APPROVAL_LIMIT = 10_000;
export const SUPERVISOR_LIMIT = 100_000;
export const MANAGER_LIMIT = 10_000_000;
/** BR-R-05: approved reserves on one claim above this need a Manager override. */
export const CLAIM_RESERVE_CAP = 10_000_000;

export type ApprovalLevel = 'auto' | 'supervisor' | 'manager';

export interface ThresholdInfo {
  level: ApprovalLevel;
  /** i18n key: threshold.auto | threshold.supervisor | threshold.manager */
  labelKey: string;
  tone: 'success' | 'warning';
}

/** Which approval a reserve transaction of this amount needs. Negative amounts are judged by size. */
export function approvalLevelFor(amount: number): ApprovalLevel {
  const size = Math.abs(amount);
  if (size <= AUTO_APPROVAL_LIMIT) {
    return 'auto';
  }
  return size <= SUPERVISOR_LIMIT ? 'supervisor' : 'manager';
}

export function thresholdInfo(amount: number | null | undefined): ThresholdInfo | null {
  if (amount === null || amount === undefined || Number.isNaN(amount) || amount === 0) {
    return null;
  }
  switch (approvalLevelFor(amount)) {
    case 'auto':
      return { level: 'auto', labelKey: 'threshold.auto', tone: 'success' };
    case 'supervisor':
      return { level: 'supervisor', labelKey: 'threshold.supervisor', tone: 'warning' };
    default:
      return { level: 'manager', labelKey: 'threshold.manager', tone: 'warning' };
  }
}

/** Largest single transaction a role may approve (spec 3). */
export function approvalAuthority(role: UserRole | null): number {
  switch (role) {
    case 'Supervisor':
      return SUPERVISOR_LIMIT;
    case 'Manager':
      return MANAGER_LIMIT;
    default:
      return 0;
  }
}

export function canApproveAmount(role: UserRole | null, amount: number): boolean {
  return Math.abs(amount) <= approvalAuthority(role);
}

/** BR-R-01: only SubrogationRecoverable may be negative. */
export function allowsNegative(component: ReserveComponentType | null | undefined): boolean {
  return component === 'SubrogationRecoverable';
}
