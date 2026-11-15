import type { AgentKey, Priority } from '../types';
import { AGENT_LIST } from '../types';
import { dayAndTime } from './beds';
import { toClinicClock } from './clinicDate';

export const PRIORITY_RANK: Record<Priority, number> = { critical: 0, high: 1, medium: 2, low: 3 };
export const PRIORITY_LABELS: Record<Priority, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
/** Pill colours as in the Coordinator mockup: High red, Medium blue, Low green; Critical is a solid red so it still stands out. */
export const PRIORITY_PILLS: Record<Priority, string> = { critical: 'red is-solid', high: 'red', medium: 'blue', low: 'green' };

export const agentName = (key: string): string => AGENT_LIST.find((a) => a.key === key)?.name ?? key;
export const agentNames = (keys: AgentKey[]): string => keys.map(agentName).join(', ');

/** A real-clock time (message, clock, escalation, approval) as "Today, 10:30 AM" on the clinic's calendar. */
export const realDayAndTime = (iso: string): string => dayAndTime(toClinicClock(iso));

/** A row's time split for a narrow column: { time: "10:30 AM", day: null } today, else day "Yesterday" or "25 Sep". */
export const realRowTime = (iso: string): { time: string; day: string | null } => {
  const text = realDayAndTime(iso);
  const cut = text.indexOf(', ');
  if (cut === -1) return { time: text, day: null };
  const day = text.slice(0, cut);
  return { time: text.slice(cut + 2), day: day === 'Today' ? null : day };
};

/** "just now", "5 min ago", "3 h ago" for a real-clock time; older than a day falls back to a date and time. */
export function ago(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const min = Math.floor((now - t) / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min} min ago`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} h ago`;
  return realDayAndTime(iso);
}

/** "12 min left", "1 h 05 min left" or "overdue by 4 min". */
export function timeLeft(dueAt: string, now: number = Date.now()): { text: string; late: boolean } {
  const ms = new Date(dueAt).getTime() - now;
  if (Number.isNaN(ms)) return { text: '', late: false };
  const late = ms < 0;
  const min = Math.max(0, Math.ceil(Math.abs(ms) / 60_000));
  const span = min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')} min` : `${min} min`;
  return { text: late ? `overdue by ${span}` : `${span} left`, late };
}

const ACRONYMS = new Set(['er', 'ecg', 'ct', 'icu', 'hdu', 'upi']);
const CLOCK_LABELS: Record<string, string> = {
  'er-triage': 'Triage',
  'er-doctor': 'Doctor review',
  'revenue-final': 'Final bill prepared',
  'revenue-topup': 'Top-up collected',
  'revenue-refund': 'Refund paid',
  'discharge-leave': 'Order to leaving',
  'discharge-summary': 'Summary signed',
  'support-response': 'First response',
  'support-response-billing': 'First response',
  'support-response-ward': 'First response',
  'support-response-clinical': 'First response',
  'support-checkup-doctor': 'Doctor review'
};
/** The ER pathway steps' labels, for `er-step-<step>` clocks. */
const ER_STEP_LABELS: Record<string, string> = {
  ecg: 'ECG done',
  doctor: 'Seen by a doctor',
  ct: 'CT scan done',
  'last-known-well': 'Last known well recorded',
  cultures: 'Blood cultures taken',
  antibiotics: 'Antibiotics given'
};

/** A message type like "bed.request" read as words: "Bed request". Acronyms like ER and ECG stay in capitals. */
export function typeLabel(type: string): string {
  const words = type.replace(/[._-]+/g, ' ').trim();
  if (!words) return type;
  const text = words.split(' ').map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w)).join(' ');
  return text[0].toUpperCase() + text.slice(1);
}

/** A clock's name: the ER ones read as words ("Doctor review", "ECG done"); the rest as typeLabel. */
export function clockLabel(def: string): string {
  if (CLOCK_LABELS[def]) return CLOCK_LABELS[def];
  if (def.startsWith('er-step-')) {
    const step = def.slice('er-step-'.length);
    return ER_STEP_LABELS[step] ?? typeLabel(step);
  }
  return typeLabel(def);
}

/**
 * An escalation's text split into its parts: "Escalated to Lab in charge: Lab turnaround overdue — LR-0018 · CBC, …"
 * gives { to: "Lab in charge", headline: "Lab turnaround overdue", ref: "LR-0018", detail: "CBC, …" }.
 */
export function splitEscalation(text: string): { to: string | null; headline: string; ref: string | null; detail: string | null } {
  const lead = /^Escalated to (.+?): (.+)$/.exec(text);
  const rest = lead ? lead[2] : text;
  const [headline, ...tail] = rest.split(' — ');
  const after = tail.join(' — ');
  const [ref, ...detail] = after ? after.split(' · ') : [];
  return { to: lead ? lead[1] : null, headline, ref: ref || null, detail: detail.length ? detail.join(' · ') : null };
}

/** The agent a record number belongs to: LR- lab request, MO- medicine order, CO- consult, BL-/RC-/RF- bills, SP- ticket, CU- check-up call. */
export function refAgent(ref: string | null): AgentKey | null {
  if (!ref) return null;
  if (/^(SP|CU)-/.test(ref)) return 'patient-support';
  if (/^LR-/.test(ref)) return 'lab';
  if (/^MO-/.test(ref)) return 'pharmacy';
  if (/^(CO|PR|AP)-/.test(ref)) return 'scheduling';
  if (/^(BL|RC|RF|ES)-/.test(ref)) return 'revenue';
  if (/^(ER|ERV)-/.test(ref)) return 'er';
  if (/^(GP|DO)-/.test(ref)) return 'discharge';
  return null;
}

/**
 * The agent a clock or escalation ladder belongs to, from its key ("lab-tat", "pharmacy-query", "consult"). Patient
 * Support's key has a hyphen of its own: its ladders are `patient-support` and `support-*`, its clocks `support-*`.
 */
export function keyAgent(key: string | null | undefined): AgentKey | null {
  if (!key) return null;
  if (/^(patient-support|support)(?:[-.:]|$)/.test(key)) return 'patient-support';
  const head = key.split(/[-.:]/)[0];
  if (head === 'consult') return 'scheduling';
  return AGENT_LIST.some((a) => a.key === head) ? (head as AgentKey) : null;
}

/**
 * Which agent's work a message is about. Agents' own messages are theirs; the Coordinator's clock and escalation
 * messages belong to the agent whose clock ran out (its key, the record number, or the clock message that caused it).
 */
type OwnedMessage = { from: AgentKey; to: AgentKey[]; type: string; case: string | null; summary: string; payload: Record<string, unknown>; causedBy: string | null };

/** The agent a missed-deadline headline belongs to, from its words ("Doctor review overdue" is the ER's). */
function headlineAgent(headline: string): AgentKey | null {
  const h = headline.toLowerCase();
  if (/^(doctor review|triage|ecg|ct scan|antibiotics|blood cultures|last known well|seen by a doctor)/.test(h)) return 'er';
  if (/^bed /.test(h)) return 'bed';
  if (/^(lab |sample|critical result|recollection)/.test(h)) return 'lab';
  if (/^(medicine|pharmacy)/.test(h)) return 'pharmacy';
  if (/^(consult|procedure)/.test(h)) return 'scheduling';
  if (/^(final bill|top-up|refund)/.test(h)) return 'revenue';
  if (/^(order to leaving|summary signed|discharge)/.test(h)) return 'discharge';
  // "Doctor review overdue" stays the ER's: a check-up's escalation names its CU- number, which refAgent reads first.
  if (/^(first response|ticket|check-up|family update)/.test(h)) return 'patient-support';
  return null;
}

export function messageOwner(m: OwnedMessage, byId: Map<string, OwnedMessage>, depth = 0): AgentKey {
  if (m.from !== 'coordinator') return m.from;
  const fromKey = keyAgent(typeof m.payload?.clockKey === 'string' ? m.payload.clockKey : null);
  if (fromKey) return fromKey;
  const e = splitEscalation(m.summary);
  const fromRef = refAgent(e.ref);
  if (fromRef) return fromRef;
  const cause = m.causedBy ? byId.get(m.causedBy) : undefined;
  if (cause && depth < 3) return messageOwner(cause, byId, depth + 1);
  // An escalation names the clock that ran out: the clock message on the same case with that headline owns it.
  if (m.type === 'escalation.raised' && m.case) {
    for (const other of byId.values()) {
      if (other.type === 'clock.expired' && other.case === m.case && other.summary === e.headline) {
        const k = keyAgent(typeof other.payload?.clockKey === 'string' ? other.payload.clockKey : null);
        if (k) return k;
      }
    }
  }
  return headlineAgent(e.headline) ?? m.to.find((k) => k !== 'coordinator') ?? 'coordinator';
}

/** sessionStorage: the case the Coordinator page opens when it loads (set by the Agent Swarm OS hub). */
export const COORDINATOR_CASE_KEY = 'mediosCoordinatorCase';
