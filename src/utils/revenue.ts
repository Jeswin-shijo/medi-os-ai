import type { RevenueNeed } from '../types';
import { formatRupees } from './money';

// The same role sets as the API (revenue.controller.ts).
/** The Revenue page and every read: estimates, payments, charges, corrections, refunds, final bills, printing. */
export const REV_DESK = ['admin', 'staff'];
/** Price list edits, Settings → Revenue, cancelling payments. */
export const REV_ADMIN = ['admin'];
/** The running total only: one line, never a bill. */
export const REV_TOTALS = ['admin', 'staff', 'doctor', 'nurse'];

/** sessionStorage key for the Revenue Agent's open tab. */
export const REVENUE_TAB_KEY = 'mediosRevenueTab';
/** sessionStorage key for the bill the Revenue Agent should open once (set by "Open bill" elsewhere). */
export const REVENUE_BILL_KEY = 'mediosRevenueBill';

/** Point the Revenue Agent at the Running bills tab, and at one bill when its id is known. Storage that fails just opens the last tab. */
export function stageRevenueBill(billId?: string | null): void {
  try {
    sessionStorage.setItem(REVENUE_TAB_KEY, 'bills');
    if (billId) sessionStorage.setItem(REVENUE_BILL_KEY, billId);
    else sessionStorage.removeItem(REVENUE_BILL_KEY);
  } catch {
    // The Revenue Agent opens on its last tab instead.
  }
}

export const canReadRevenue = (role: string): boolean => REV_DESK.includes(role);
export const canAdminRevenue = (role: string): boolean => REV_ADMIN.includes(role);
export const canSeeRevenueTotal = (role: string): boolean => REV_TOTALS.includes(role);

export const NEED_LABEL: Record<RevenueNeed, string> = { deposit: 'Deposit', topup: 'Top-up', final: 'Final bill', refund: 'Refund' };
/** The status-pill colour for a need. */
export const NEED_TONE: Record<RevenueNeed, string> = { deposit: 'blue', topup: 'orange', final: 'purple', refund: 'red' };

export const BILL_KIND_LABEL: Record<string, string> = { opd: 'OPD', er: 'ER', admission: 'Admission', 'walk-in': 'Walk-in' };
export const PAY_MODE_LABEL: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', kiosk: 'Kiosk' };
export const PAYMENT_KIND_LABEL: Record<string, string> = { deposit: 'Deposit', part: 'Part payment', settlement: 'Settlement' };

export const CATEGORY_LABEL: Record<string, string> = {
  consultation: 'Consultation',
  er: 'Emergency',
  bed: 'Bed and stay',
  nursing: 'Nursing',
  lab: 'Laboratory',
  imaging: 'Imaging',
  pharmacy: 'Pharmacy',
  procedure: 'Procedures',
  consumables: 'Consumables',
  other: 'Other',
  discount: 'Discounts',
  'write-off': 'Write-off'
};
/** The order the bill lists its categories in. */
export const CATEGORY_ORDER = Object.keys(CATEGORY_LABEL);
/** The categories a missed charge can be filed under (discounts and write-offs come only from corrections). */
export const CHARGE_CATEGORIES = CATEGORY_ORDER.filter((c) => c !== 'discount' && c !== 'write-off');

const SOURCE_LABEL: Record<string, string> = {
  'er.arrived': 'ER arrival',
  'er.doctor-seen': 'Doctor seen in ER',
  lab: 'Lab test',
  pharmacy: 'Pharmacy',
  'pharmacy.issued': 'Medicine issued',
  procedure: 'Procedure',
  consult: 'Consult',
  'opd-fee': 'OPD fee',
  'bed-day': 'Bed day',
  'nursing-day': 'Nursing day',
  correction: 'Correction',
  manual: 'Added by the desk'
};
export const sourceLabel = (type: string): string => SOURCE_LABEL[type] ?? type;

export const CORRECTION_KIND_LABEL: Record<string, string> = { change: 'Change', reversal: 'Reversal', discount: 'Discount', writeoff: 'Write-off' };
export const REFUND_STATE_LABEL: Record<string, string> = { requested: 'Waiting for approval', approved: 'Approved', paid: 'Paid', rejected: 'Rejected', void: 'Void' };

export interface BalanceText {
  text: string;
  /** The words without the amount ("Balance due", "Nothing due", "Refund owed", "In credit"). */
  label: string;
  tone: 'red' | 'green' | 'blue' | 'orange';
}

/** One wording for a bill's balance everywhere (never a bare negative): due, nothing due, refund owed or in credit. */
export function balanceText(balance: number, state: string): BalanceText {
  if (balance > 0) return { text: `Balance due ${formatRupees(balance)}`, label: 'Balance due', tone: 'orange' };
  if (balance === 0) return { text: 'Nothing due', label: 'Nothing due', tone: 'green' };
  const amount = formatRupees(Math.abs(balance));
  return state === 'final' || state === 'settled'
    ? { text: `Refund owed ${amount}`, label: 'Refund owed', tone: 'red' }
    : { text: `In credit ${amount}`, label: 'In credit', tone: 'blue' };
}

/** ER and admission bills settle only once final; OPD and walk-in bills can settle from open. */
export const needsFinalFirst = (kind: string): boolean => kind === 'er' || kind === 'admission';
