import type { RevenueNeed } from '../types';

// The same role sets as the API (revenue.controller.ts).
/** The Revenue page and every read: estimates, payments, charges, corrections, refunds, final bills, printing. */
export const REV_DESK = ['admin', 'staff'];
/** Price list edits, Settings → Revenue, cancelling payments. */
export const REV_ADMIN = ['admin'];
/** The running total only: one line, never a bill. */
export const REV_TOTALS = ['admin', 'staff', 'doctor', 'nurse'];

/** sessionStorage key for the Revenue Agent's open tab. */
export const REVENUE_TAB_KEY = 'mediosRevenueTab';

export const canReadRevenue = (role: string): boolean => REV_DESK.includes(role);
export const canAdminRevenue = (role: string): boolean => REV_ADMIN.includes(role);
export const canSeeRevenueTotal = (role: string): boolean => REV_TOTALS.includes(role);

export const NEED_LABEL: Record<RevenueNeed, string> = { deposit: 'Deposit', topup: 'Top-up', final: 'Final bill', refund: 'Refund' };
/** The status-pill colour for a need. */
export const NEED_TONE: Record<RevenueNeed, string> = { deposit: 'blue', topup: 'orange', final: 'purple', refund: 'red' };

export const BILL_KIND_LABEL: Record<string, string> = { opd: 'OPD', er: 'ER', admission: 'Admission', 'walk-in': 'Walk-in' };
export const PAY_MODE_LABEL: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', kiosk: 'Kiosk' };
export const PAYMENT_KIND_LABEL: Record<string, string> = { deposit: 'Deposit', part: 'Part payment', settlement: 'Settlement' };
