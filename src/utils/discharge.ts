import type { DischargeCompletionKind, DischargeDetail, DischargeKind, DischargeLineKey, DischargeLineOwner, DischargeLineState, DischargeShownStatus } from '../types';
import { dayAndTime, isClinicToday } from './beds';
import { displayTime } from './clinicDate';

// The same role sets as the API (discharge-roles.ts). Pharmacist and lab are in none: every /discharge route is 403 for them.
/** Every read: the page, the queue, the checklist panel, the summaries and the day summary. */
export const DIS_READ = ['admin', 'doctor', 'nurse', 'staff'];
/** Target date, order, edit, cancel, Start now, follow up later, the "not needed" choices, the summary, the cause-of-death certificate tick. */
export const DIS_ORDER = ['admin', 'doctor'];
/** The nurse's hand-ticked lines (teaching and documents, against-advice form, body handed over), Left without discharge. */
export const DIS_WARD = ['admin', 'nurse'];
/** Print the gate pass, Patient left, Body released. */
export const DIS_LEAVE = ['admin', 'nurse', 'staff'];
/** Settings → Discharge, the no-bill override. */
export const DIS_ADMIN = ['admin'];

/** sessionStorage key for the Discharge Agent's open tab. */
export const DISCHARGE_TAB_KEY = 'mediosDischargeTab';
/** sessionStorage key for the plan the Discharge Agent should open once (set by "Open discharge" elsewhere). */
export const DISCHARGE_PLAN_KEY = 'mediosDischargePlan';
/** sessionStorage key for the order the Discharge Agent should open once, by its row in the queue (a clock escalation's link). */
export const DISCHARGE_ORDER_KEY = 'mediosDischargeOrder';

/**
 * Point the Discharge Agent at its Overview, with one plan's checklist open when its id is known; else, given an
 * order's id, with the checklist of the queue row that holds that order. Storage that fails just opens the last tab.
 */
export function stageDischargePlan(planId?: string | null, orderId?: string | null): void {
  try {
    sessionStorage.setItem(DISCHARGE_TAB_KEY, 'overview');
    if (planId) sessionStorage.setItem(DISCHARGE_PLAN_KEY, planId);
    else sessionStorage.removeItem(DISCHARGE_PLAN_KEY);
    if (!planId && orderId) sessionStorage.setItem(DISCHARGE_ORDER_KEY, orderId);
    else sessionStorage.removeItem(DISCHARGE_ORDER_KEY);
  } catch {
    // The Discharge Agent opens on its last tab instead.
  }
}

/** The plan a `discharge-plan:<planId>:…` link names (the morning reminder); null for an order's link. */
export const dischargeLinkPlan = (link?: string | null): string | null => /^discharge-plan:([a-f\d]{24}):/.exec(link ?? '')?.[1] ?? null;
/** The order a `discharge-order:<orderId>[:summary]` link names (a clock escalation); null for any other link. */
export const dischargeLinkOrder = (link?: string | null): string | null => /^discharge-order:([a-f\d]{24})(?::|$)/.exec(link ?? '')?.[1] ?? null;

/** "~10:30 AM" for a planned leaving time today, else "~Tomorrow, 10:30 AM". Clinic clock: display it, never count down to it. */
export const leavingAt = (iso: string): string => `~${isClinicToday(iso) ? displayTime(new Date(iso)) : dayAndTime(iso)}`;

export const canReadDischarge = (role: string): boolean => DIS_READ.includes(role);
export const canOrderDischarge = (role: string): boolean => DIS_ORDER.includes(role);
export const canWardDischarge = (role: string): boolean => DIS_WARD.includes(role);
export const canLeaveDischarge = (role: string): boolean => DIS_LEAVE.includes(role);
export const canAdminDischarge = (role: string): boolean => DIS_ADMIN.includes(role);

export const KIND_LABEL: Record<DischargeCompletionKind, string> = {
  home: 'Home',
  transfer: 'Transfer',
  'against-advice': 'Against advice',
  died: 'Died',
  'left-without-discharge': 'Left without discharge'
};

const LINE_NAMES: Record<DischargeLineKey, string> = {
  order: 'Discharge order',
  summary: 'Summary signed',
  lab: 'Lab results',
  'take-home': 'Take-home medicines',
  'follow-up': 'Follow-up',
  'ama-form': 'Against-advice form signed',
  teaching: 'Teaching and documents',
  'death-certificate': 'Cause-of-death certificate',
  'body-handover': 'Body handed over',
  bill: 'Nothing due on the bill'
};

/** A line's label for a kind, as the API names it: a transfer or an against-advice discharge hands over documents only. */
export const LINE_LABEL = (key: DischargeLineKey, kind: DischargeKind): string =>
  key === 'teaching' && (kind === 'transfer' || kind === 'against-advice') ? 'Documents handed over' : LINE_NAMES[key];

/**
 * What a queue row waits on, read as a to-do: the line's own name can read as done ("Summary signed"), so those lines
 * say what is still to happen. The other lines keep their label (the row's `waitingOn`).
 */
export const WAITING_LABEL: Partial<Record<DischargeLineKey, string>> = {
  summary: 'Summary to sign',
  'ama-form': 'Against-advice form',
  'body-handover': 'Body handover',
  bill: 'Bill'
};
/** The "Waiting on" text of a queue row: WAITING_LABEL by its line, else the row's own label; null when Ready. */
export const waitingLabel = (key: DischargeLineKey | null, waitingOn: string | null): string | null => (key && WAITING_LABEL[key]) || waitingOn;

/** Who a line waits on, for the panel. */
export const OWNER_LABEL: Record<DischargeLineOwner, string> = {
  doctor: 'Doctor',
  nurse: 'Nurse',
  lab: 'Lab Agent',
  pharmacy: 'Pharmacy Agent',
  scheduling: 'Scheduling Agent',
  revenue: 'Revenue Agent'
};

export const STATUS_LABEL: Record<DischargeShownStatus, string> = {
  planned: 'Planned',
  'due-tomorrow': 'Due tomorrow',
  'due-today': 'Due today',
  overdue: 'Overdue',
  ordered: 'Ordered',
  ready: 'Ready to leave',
  left: 'Left'
};
/** The status-pill colour for a shown status. */
export const STATUS_PILL: Record<DischargeShownStatus, string> = {
  planned: 'gray',
  'due-tomorrow': 'gray',
  'due-today': 'orange',
  overdue: 'red',
  ordered: 'blue',
  ready: 'green',
  left: 'gray'
};

export const LINE_STATE_LABEL: Record<DischargeLineState, string> = { done: 'Done', waiting: 'Waiting', 'not-needed': 'Not needed', 'needs-person': 'Needs a person' };
/** The status-pill colour for a line's state. */
export const LINE_STATE_PILL: Record<DischargeLineState, string> = { done: 'green', waiting: 'orange', 'not-needed': 'gray', 'needs-person': 'red' };

/** Lines a person ticks done (the API's hand lines). */
export const HAND_LINES: readonly DischargeLineKey[] = ['ama-form', 'teaching', 'death-certificate', 'body-handover'];
/** Agent lines a doctor can mark not needed ("No take-home medicines", "No follow-up needed"). */
export const CHOICE_LINES: readonly DischargeLineKey[] = ['take-home', 'follow-up'];

/**
 * Whether this role may tick the line, as the API decides: a nurse's line (teaching and documents, the against-advice
 * form, body handed over) needs a nurse or an admin; the cause-of-death certificate and the "not needed" choices need a
 * doctor or an admin. Lines read from the agents' records and the doctor's order and summary are never ticked.
 */
export function canTick(role: string, key: DischargeLineKey): boolean {
  if (HAND_LINES.includes(key)) return key === 'death-certificate' ? canOrderDischarge(role) : canWardDischarge(role);
  if (CHOICE_LINES.includes(key)) return canOrderDischarge(role);
  return false;
}

/** Patient left (Body released for a death) can be pressed: the order is Ready and, unless a death, its gate pass is printed. */
export const mayLeaveOf = (detail: DischargeDetail): boolean => {
  const o = detail.order;
  return !!o && o.state === 'ready' && (o.kind === 'died' || !!o.gatePass);
};

const pad2 = (n: number) => String(n).padStart(2, '0');
/** "14:05", a time input's value. */
export const timeInput = (d: Date): string => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
/** "2026-09-26T14:05", a datetime-local input's value (clinic clock, local time). */
export const dateTimeInput = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${timeInput(d)}`;
/** A datetime-local input's value as a Date (local time), or null when it is not one. */
export function fromDateTimeInput(value: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])) : null;
}
