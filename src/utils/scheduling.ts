import { displayDay } from './clinicDate';
import type { SchedulingProcedure, SchedulingConflictKind, SchedulingConsultStatus, SchedulingPriority, SchedulingProcedureStatus, SchedulingRoomKind, SchedulingScheduleRow, SchedulingShift } from '../types';

// The same role sets as the API (scheduling.controller.ts). Pharmacist and lab have no access.
/** The page and every read. */
export const SCHED_READ = ['admin', 'doctor', 'nurse', 'staff'];
/** Book, move and cancel appointments; every waitlist action. */
export const SCHED_BOOK = ['admin', 'doctor', 'staff'];
/** Request procedures and consults, Activate cath lab, order follow-ups, accept and complete consults. */
export const SCHED_CLINICAL = ['admin', 'doctor'];
/** Start and finish procedures. */
export const SCHED_TEAM = ['admin', 'doctor', 'nurse'];
/** Roster edits, staff, rooms and blocks, Settings → Scheduling. */
export const SCHED_ADMIN = ['admin'];

/** sessionStorage key for the Scheduling Agent's open tab. */
export const SCHEDULING_TAB_KEY = 'mediosSchedulingTab';

export const canReadScheduling = (role: string): boolean => SCHED_READ.includes(role);
export const canBookScheduling = (role: string): boolean => SCHED_BOOK.includes(role);
export const canClinicalScheduling = (role: string): boolean => SCHED_CLINICAL.includes(role);
export const canTeamScheduling = (role: string): boolean => SCHED_TEAM.includes(role);
export const canAdminScheduling = (role: string): boolean => SCHED_ADMIN.includes(role);

export const PRIORITY_LABEL: Record<SchedulingPriority, string> = { stat: 'STAT', urgent: 'Urgent', routine: 'Routine' };
/** The status-pill colour for a priority. */
export const PRIORITY_TONE: Record<SchedulingPriority, string> = { stat: 'red', urgent: 'orange', routine: 'gray' };

export const SHIFT_LABEL: Record<SchedulingShift, string> = { morning: 'Morning', evening: 'Evening', night: 'Night', 'on-call': 'On call' };

export const ROOM_KIND_LABEL: Record<SchedulingRoomKind, string> = {
  'cath-lab': 'Cath lab',
  ot: 'Operating theatre',
  procedure: 'Procedure room',
  xray: 'X-ray',
  ct: 'CT',
  ultrasound: 'Ultrasound'
};

export const PROCEDURE_STATUS_LABEL: Record<SchedulingProcedureStatus, string> = {
  requested: 'Requested',
  booked: 'Booked',
  'in-progress': 'In progress',
  done: 'Done',
  cancelled: 'Cancelled',
  'cant-book': "Can't book yet"
};

export const CONSULT_STATUS_LABEL: Record<SchedulingConsultStatus, string> = { paged: 'Paged', accepted: 'Accepted', seen: 'Seen', cancelled: 'Cancelled' };

export const CONFLICT_LABEL: Record<SchedulingConflictKind, string> = {
  'doctor-overlap': 'Doctor double-booked',
  'room-blocked': 'Room blocked',
  leave: 'Doctor on leave',
  'running-late': 'Doctor running late',
  'late-start': 'Procedure late to start',
  'roster-gap': 'Roster gap'
};

/** The conflicts that need a person soonest. */
export const CONFLICT_TONE: Record<SchedulingConflictKind, string> = {
  'doctor-overlap': 'red',
  'room-blocked': 'orange',
  leave: 'orange',
  'running-late': 'orange',
  'late-start': 'orange',
  'roster-gap': 'orange'
};

export type ScheduleFilter = 'all' | SchedulingScheduleRow['kind'];

export const SCHEDULE_FILTERS: { id: ScheduleFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'opd', label: 'OPD' },
  { id: 'procedure', label: 'Procedures' },
  { id: 'imaging', label: 'Imaging' },
  { id: 'consult', label: 'Consults' }
];

export const SCHEDULE_KIND_LABEL: Record<SchedulingScheduleRow['kind'], string> = { opd: 'OPD', procedure: 'Procedure', imaging: 'Imaging', consult: 'Consult' };

/** Minutes as words: 45 → "45 min", 90 → "1 h 30 min", 1440 → "24 h". */
export function minutesToLabel(minutes: number | null | undefined): string {
  if (minutes === null || minutes === undefined || !Number.isFinite(minutes)) return '—';
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

/** "07", "14" → "7 AM", "2 PM". */
export const hourLabel = (hour: number): string => `${hour % 12 === 0 ? 12 : hour % 12} ${hour < 12 || hour === 24 ? 'AM' : 'PM'}`;

/** Whether a waiting case was bumped for an emergency, and where it was planned (the API's `bumpedFrom`). */
export function bumpedNote(p: Pick<SchedulingProcedure, 'status' | 'bumpedFrom'>): string | null {
  if (p.status !== 'requested' || !p.bumpedFrom) return null;
  const d = new Date(p.bumpedFrom.start);
  const when = d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
  return `Bumped for an emergency. Was planned: ${when}, ${p.bumpedFrom.roomName}`;
}

/** The toast text for an ordered follow-up. */
export const followUpToast = (r: { status: 'booked' | 'waitlisted'; date?: string; time?: string }): string =>
  r.status === 'booked' ? `Follow-up booked${r.date ? ` for ${displayDay(r.date)}${r.time ? ` at ${r.time}` : ''}` : ''}` : 'No slot yet: the follow-up is on the waitlist';
