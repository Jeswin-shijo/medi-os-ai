import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, LogOut, PenLine, Plus, Search } from 'lucide-react';
import { dischargeService, followUpService, pharmacyAgentService, schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type {
  DischargeCondition,
  DischargeDetail,
  DischargeFollowUpChoice,
  DischargeKind,
  DischargeOrderInput,
  DischargeOrderPatch,
  DischargeOrderView,
  FollowUpItem,
  PharmacyCatalogueMedicine,
  PharmacyCheckResult,
  PharmacyFlag,
  PharmacyLineInput,
  PharmacyLineView
} from '../../types';
import { dayAndTime } from '../../utils/beds';
import { clinicNow, displayDay, displayTime, isoDay } from '../../utils/clinicDate';
import { KIND_LABEL, dateTimeInput, fromDateTimeInput, timeInput } from '../../utils/discharge';
import { redAllergy, toInput, type Row } from '../../utils/pharmacyOrder';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';
import { LineEditor } from '../pharmacy/NewMedicineOrderDialog';
import type { PatientLite } from '../scheduling/PatientPicker';

const KINDS: DischargeKind[] = ['home', 'transfer', 'against-advice', 'died'];
const CONDITIONS: { key: DischargeCondition; label: string }[] = [
  { key: 'improved', label: 'Improved' },
  { key: 'stable', label: 'Stable' },
  { key: 'unchanged', label: 'Unchanged' },
  { key: 'deteriorated', label: 'Deteriorated' }
];
/** What each kind's checklist asks of the order (the API's line rules): R must choose, O may, '-' takes none. */
const TAKE_HOME: Record<DischargeKind, 'R' | 'O' | '-'> = { home: 'R', transfer: 'R', 'against-advice': 'O', died: '-' };
const FOLLOW_UP: Record<DischargeKind, 'R' | 'O' | '-'> = { home: 'R', transfer: '-', 'against-advice': 'O', died: '-' };
/** One line under the kind: what is different about it. */
const KIND_HINT: Record<DischargeKind, string> = {
  home: 'The gate pass waits for every line, the bill included.',
  transfer: 'The bill never holds a transfer: the gate pass tells billing what is due.',
  'against-advice': 'The nurse gets the against-advice form signed. The bill still holds the gate pass.',
  died: 'No gate pass: Body released frees the bed once the death summary, the certificate and the handover are done. The bill never holds it.'
};
/** A take-home medicine in these states can no longer be added to (the API refuses more after an issue). */
const ISSUED: readonly PharmacyLineView['status'][] = ['issued', 'stopped'];

const MAX_LINES = 10;
const MATCH_LIMIT = 6;
const CHECK_MS = 400;
const DEFAULT_DAYS = '5';
const FOLLOW_UP_DAYS = '7';
const TEXT_MAX = 300;
const NOTE_MAX = 1000;

/** `ordered`: only when changing an order whose planned day is neither today nor tomorrow (it stays as it was). */
type LeaveDay = 'today' | 'tomorrow' | 'ordered';
interface Leave {
  day: LeaveDay;
  time: string;
}

/**
 * Now plus the order-to-leaving target, to the minute: where the planned leaving time starts (R11: today unless that
 * crosses midnight). Not rounded up, so the window (the planned time less the target, or the order's time if later)
 * opens as the order is sent, as design 4.2 says; a rounded-up time would hold the clocks back a few minutes.
 */
function defaultLeave(minutes: number): Leave {
  const now = clinicNow();
  const at = new Date(now.getTime() + minutes * 60_000);
  at.setSeconds(0, 0);
  return { day: isoDay(at) === isoDay(now) ? 'today' : 'tomorrow', time: timeInput(at) };
}

/** An order's planned leaving time as the form holds it: today, tomorrow, or the day it was ordered for. */
function leaveOf(iso: string): Leave {
  const at = new Date(iso);
  const now = clinicNow();
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const day = isoDay(at) === isoDay(now) ? 'today' : isoDay(at) === isoDay(tomorrow) ? 'tomorrow' : 'ordered';
  return { day, time: timeInput(at) };
}

/** The planned leaving time on the clinic clock, or null while the time field is not a time. `ordered` is the order's own day. */
function leaveAt(leave: Leave, ordered: string | null): Date | null {
  const m = /^(\d{2}):(\d{2})$/.exec(leave.time);
  if (!m) return null;
  const d = leave.day === 'ordered' && ordered ? new Date(ordered) : clinicNow();
  if (leave.day === 'tomorrow') d.setDate(d.getDate() + 1);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

/** "today, 12:51 PM" inside a sentence (dayAndTime starts with a capital). */
const lowerDay = (text: string): string => text.replace(/^(Today|Tomorrow|Yesterday)\b/, (w) => w.toLowerCase());

/** "2 h", or "90 min": the order-to-leaving target. */
const targetText = (minutes: number): string => (minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`);

/** The start of the current minute, clinic clock: the API refuses a leaving time before it. */
const thisMinute = (): number => {
  const d = clinicNow();
  d.setSeconds(0, 0);
  return d.getTime();
};

/** A follow-up's day ("26 Sep 2026") before `today` (YYYY-MM-DD); a day that cannot be read counts as not before. */
const dayBefore = (display: string, today: string): boolean => {
  const t = Date.parse(display);
  return !Number.isNaN(t) && isoDay(new Date(t)) < today;
};

/** "on 3 Oct 2026 at 10:30 AM", or "on the waitlist" for one the desk will call about. */
const followUpWhen = (f: FollowUpItem): string =>
  f.status === 'Pending' ? `on the waitlist${f.followUpDate ? ` (from ${f.followUpDate})` : ''}` : `on ${f.followUpDate}${f.followUpTime ? ` at ${f.followUpTime}` : ''}`;

// ---------- the form's data, part by part ----------

interface Part<T> {
  data: T | null;
  error: string | null;
  retry(): void;
}

/**
 * One part of the form's data, loaded once for its key (null: not needed now), with its own error and Try again (W-M6):
 * a catalogue the chosen kind does not use never holds the order up. `load` must be stable (the loaders below).
 */
function usePart<T>(key: string | null, load: (key: string) => Promise<T>): Part<T> {
  const [got, setGot] = useState<{ key: string; data: T } | null>(null);
  const [failed, setFailed] = useState<{ key: string; text: string } | null>(null);
  const [tries, setTries] = useState(0);
  const have = key !== null && got?.key === key;
  useEffect(() => {
    if (key === null || have) return;
    let alive = true;
    load(key)
      .then((data) => {
        if (!alive) return;
        setGot({ key, data });
        setFailed(null);
      })
      .catch((err) => alive && setFailed({ key, text: errorMessage(err) }));
    return () => {
      alive = false;
    };
  }, [key, have, load, tries]);
  const retry = useCallback(() => {
    setFailed(null);
    setTries((n) => n + 1);
  }, []);
  return { data: got && got.key === key ? got.data : null, error: key !== null && failed?.key === key ? failed.text : null, retry };
}

const loadSettings = () => dischargeService.settings();
const loadMedicines = () => pharmacyAgentService.catalogue();
const loadScheduling = () => Promise.all([schedulingService.catalogue(), schedulingService.doctors({ activeOnly: true })]).then(([catalogue, doctors]) => ({ catalogue, doctors }));
/** The take-home medicines already on the order (`ids` joined by commas): whether any was issued, and what they are. */
const loadTakeHome = (ids: string) => Promise.all(ids.split(',').map((id) => pharmacyAgentService.order(id))).then((orders) => orders.flatMap((o) => o.lines));
const loadFollowUps = (uhid: string) => followUpService.getFollowUps({ uhid });

/** A part that failed: its message and Try again, inside the section that needs it. */
const PartError: React.FC<{ text: string; onRetry(): void }> = ({ text, onRetry }) => (
  <p className="er-error" role="alert">
    {text}{' '}
    <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
      Try again
    </button>
  </p>
);

interface OrderDischargeDialogProps {
  planId: string;
  patient: PatientLite;
  /**
   * Edit order (design 4.2 "Changing the order"): the order in progress. The planned time, the diagnosis, condition
   * and note change; take-home medicines can be added until one is issued; a follow-up booked while none is stored, or
   * the stored one is no longer booked or on the waitlist. The kind never changes. Only what changed is sent.
   */
  editing?: DischargeOrderView;
  onClose(): void;
  /** The plan's checklist panel as the server now holds it (R48). */
  onDone(detail: DischargeDetail): void;
}

/**
 * The doctor's discharge order (design 4.2): the kind, the planned leaving time (or, for a death, the time and cause),
 * the diagnosis and condition, the take-home medicines with Pharmacy's live safety flags, the follow-up, the receiving
 * hospital for a transfer, and a note for the summary. Sending it starts the checklist; the server checks every field
 * again, and its refusal shows here. With `editing` it changes that order instead.
 */
export const OrderDischargeDialog: React.FC<OrderDischargeDialogProps> = ({ planId, patient, editing, onClose, onDone }) => {
  const uid = useId();
  const nextKey = useRef(1);
  const { busy, error, setError, run } = useErAction();

  const [kind, setKind] = useState<DischargeKind>(editing?.kind ?? 'home');
  /** The planned leaving time as the order had it (edit), to tell whether it changed. */
  const [startLeave] = useState<Leave | null>(() => (editing ? leaveOf(editing.plannedLeaveAt) : null));
  const [leaveState, setLeave] = useState<Leave | null>(startLeave);
  const [diagnosis, setDiagnosis] = useState(editing?.diagnosis ?? '');
  const [condition, setCondition] = useState<DischargeCondition | ''>(editing?.condition ?? '');
  /** Empty until the doctor gives it: it goes into the death summary, a medico-legal record, so it never defaults to now (R60). */
  const [deathAt, setDeathAt] = useState('');
  const [cause, setCause] = useState('');
  const [receiving, setReceiving] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [note, setNote] = useState(editing?.note ?? '');

  const [noTakeHome, setNoTakeHome] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [medQuery, setMedQuery] = useState('');
  const [result, setResult] = useState<PharmacyCheckResult | null>(null);
  const [checkedFor, setCheckedFor] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  /** A new order books one unless the doctor says otherwise; an edit books one only when ticked. */
  const [followUp, setFollowUp] = useState<'book' | 'none'>(editing ? 'none' : 'book');
  const [doctorId, setDoctorId] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [days, setDays] = useState(FOLLOW_UP_DAYS);

  const died = kind === 'died';
  const takeHomeRule = TAKE_HOME[kind];
  const followUpRule = FOLLOW_UP[kind];
  /** Edit: the stored follow-up's line. Waiting while one is stored means Scheduling no longer has it booked or on the waitlist. */
  const followUpLine = editing?.lines.find((l) => l.key === 'follow-up');
  const lostFollowUp = !!editing?.followUp && followUpLine?.state === 'waiting';
  const mayBookFollowUp = followUpRule !== '-' && (!editing || !editing.followUp || lostFollowUp);

  // ---------- the data: settings first; each catalogue only gates the section that uses it ----------
  const settings = usePart('settings', loadSettings);
  const leaveMinutes = settings.data?.leaveMinutes ?? null;
  const fallbackLeave = useMemo(() => (leaveMinutes === null ? null : defaultLeave(leaveMinutes)), [leaveMinutes]);
  const leave = leaveState ?? fallbackLeave;
  // A new order loads both catalogues at once, so changing the kind never waits; an edit only what it can change.
  const medicines = usePart(!editing || takeHomeRule !== '-' ? 'catalogue' : null, loadMedicines);
  const scheduling = usePart(!editing || mayBookFollowUp ? 'catalogue' : null, loadScheduling);
  const existing = usePart(editing && takeHomeRule !== '-' && editing.takeHomeOrderIds.length ? editing.takeHomeOrderIds.join(',') : null, loadTakeHome);
  const booked = usePart(followUpRule !== '-' ? patient.uhid : null, loadFollowUps);

  const catalogue = medicines.data;
  /** Edit: whether the medicines already ordered are known (read, failed to read, or there are none). */
  const existingKnown = !editing?.takeHomeOrderIds.length || existing.data !== null || existing.error !== null;
  const existingLines = existing.data ?? [];
  const takeHomeIssued = existingLines.some((l) => ISSUED.includes(l.status));
  /** Medicines are being ordered: the kind takes them and the doctor has not ticked "No take-home medicines" (edit: none issued yet). */
  const takeHomeOn = takeHomeRule !== '-' && (editing ? existingKnown && !takeHomeIssued : !(takeHomeRule === 'R' && noTakeHome));
  const followUpOn = mayBookFollowUp && followUp === 'book';

  /** Upcoming follow-ups already booked for the patient (an earlier, cancelled order keeps its own, A13): a second booking is a duplicate. */
  const today = isoDay(clinicNow());
  const alreadyBooked = (booked.data ?? []).filter(
    (f) => (f.status === 'Scheduled' || f.status === 'Pending') && f.id !== editing?.followUp?.followUpId && !dayBefore(f.followUpDate, today)
  );

  // ---------- take-home medicines (NewMedicineOrderDialog's picker and live check) ----------
  const medicineOf = (key: string): PharmacyCatalogueMedicine | undefined => catalogue?.medicines.find((m) => m.key === key);
  const hasDuration = useCallback((frequency: string) => catalogue?.frequencies.find((f) => f.key === frequency)?.hasDuration ?? frequency !== 'STAT', [catalogue]);
  const mq = medQuery.trim().toLowerCase();
  const medMatches = useMemo(() => {
    if (!catalogue || mq.length < 1) return [];
    return catalogue.medicines
      .filter((m) => m.name.toLowerCase().includes(mq) || m.key.toLowerCase().includes(mq) || (m.aliases ?? []).some((a) => a.toLowerCase().includes(mq)) || m.classLabel.toLowerCase().includes(mq) || m.products.some((p) => p.label.toLowerCase().includes(mq)))
      .slice(0, MATCH_LIMIT);
  }, [catalogue, mq]);
  const addMedicine = (m: PharmacyCatalogueMedicine) => {
    const p = m.products[0];
    if (!p || rows.length >= MAX_LINES) return;
    setError(null);
    setRows((rs) => [
      ...rs,
      { key: nextKey.current++, medicine: m.key, product: p.key, dose: String(p.strength), route: p.routes[0] ?? 'oral', frequency: 'OD', days: DEFAULT_DAYS, note: '', known: false, reason: '' }
    ]);
    setMedQuery('');
  };
  const patchRow = (key: number, patch: Partial<Row>) => {
    setError(null);
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  /** A new product: no allergy confirmation carries over to it. */
  const changeProduct = (r: Row, productKey: string) => {
    const p = medicineOf(r.medicine)?.products.find((x) => x.key === productKey);
    if (!p) return;
    patchRow(r.key, { known: false, reason: '', product: productKey, dose: String(p.strength), route: p.routes.includes(r.route) ? r.route : (p.routes[0] ?? r.route) });
  };

  const inputs = useMemo(() => rows.map((r) => toInput(r, hasDuration(r.frequency))), [rows, hasDuration]);
  const allValid = rows.length > 0 && inputs.every((l) => l !== null);
  // The lines the check sends, as a string, so an unchanged form never calls again.
  const checkKey = takeHomeOn && allValid ? JSON.stringify(inputs) : '';

  useEffect(() => {
    if (!checkKey) return;
    const lines = JSON.parse(checkKey) as PharmacyLineInput[];
    let alive = true;
    const timer = window.setTimeout(() => {
      setChecking(true);
      dischargeService
        .check(planId, lines)
        .then((r) => {
          if (!alive) return;
          setResult(r);
          setCheckedFor(checkKey);
          setCheckError(null);
        })
        .catch((err) => alive && setCheckError(errorMessage(err)))
        .finally(() => alive && setChecking(false));
    }, CHECK_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [checkKey, planId]);

  const fresh = !!checkKey && checkedFor === checkKey && !checking && !checkError && result !== null;
  const flagsOf = (i: number): PharmacyFlag[] | undefined => (fresh ? result.lines[i]?.flags : undefined);
  const unconfirmed = fresh ? rows.filter((r, i) => redAllergy(flagsOf(i)) && !(r.known && r.reason.trim())).length : 0;
  const redCount = fresh ? result.lines.reduce((n, l) => n + l.flags.filter((f) => f.severity === 'red').length, 0) : 0;
  const allergies = result?.patient.allergies;

  // ---------- what changed (edit) and what is still missing ----------
  const planned = leave ? leaveAt(leave, editing?.plannedLeaveAt ?? null) : null;
  const plannedOk = !!planned && planned.getTime() >= thisMinute();
  const leaveChanged = !!editing && !died && !!leave && !!startLeave && (leave.day !== startLeave.day || leave.time !== startLeave.time);
  /** Edit, once the clocks run (R29): the time may move earlier, or later only up to the window plus the target. */
  const clocksRunning = !!editing && (editing.windowOpen || !!editing.windowOpenedAt);
  const latest = editing && clocksRunning && leaveMinutes !== null ? new Date(new Date(editing.windowAt).getTime() + leaveMinutes * 60_000) : null;
  const death = fromDateTimeInput(deathAt);
  const deathOk = !!death && death.getTime() <= clinicNow().getTime();
  const n = Number(days);
  const daysOk = Number.isInteger(n) && n >= 1 && n <= 365;
  const changes = editing
    ? {
        plannedLeaveAt: leaveChanged,
        diagnosis: diagnosis.trim() !== editing.diagnosis.trim(),
        condition: !died && !!condition && condition !== (editing.condition ?? ''),
        note: note.trim() !== (editing.note ?? '').trim(),
        takeHome: takeHomeOn && rows.length > 0,
        followUp: followUpOn
      }
    : null;
  const changed = !!changes && Object.values(changes).some(Boolean);

  const missing = ((): string => {
    if (!diagnosis.trim()) return 'Write the final diagnosis.';
    if (editing) {
      if (leaveChanged && !plannedOk) return 'Choose a planned leaving time from now on.';
      if (leaveChanged && latest && planned && planned.getTime() > latest.getTime()) {
        return `The clocks have started: choose ${displayTime(latest)} or earlier, or cancel the order and order again to leave later.`;
      }
    } else if (died) {
      if (!death) return 'Give the time of death.';
      if (!deathOk) return 'The time of death cannot be in the future.';
      if (!cause.trim()) return 'Give the cause of death.';
    } else {
      if (!plannedOk) return 'Choose a planned leaving time from now on.';
      if (!condition) return 'Choose the condition at discharge.';
    }
    if (!editing && kind === 'transfer') {
      if (!receiving.trim()) return 'Name the receiving hospital.';
      if (!transferReason.trim()) return 'Give the reason for the transfer.';
    }
    if (takeHomeOn) {
      if (!editing && takeHomeRule === 'R' && rows.length === 0) {
        return medicines.error ? 'The medicine list did not load: try again, or tick No take-home medicines.' : 'Add the take-home medicines, or tick No take-home medicines.';
      }
      if (rows.length > 0) {
        if (!allValid) return 'Check each medicine: a dose above 0, and 1 to 90 days.';
        if (checkError) return 'The safety check did not finish. Change a field to try again.';
        if (!fresh) return 'Checking the safety rules…';
        if (unconfirmed > 0) return `Confirm ${unconfirmed === 1 ? 'the red allergy' : `${unconfirmed} red allergies`} above to ${editing ? 'save the changes' : 'send the order'}.`;
      }
    }
    if (followUpOn) {
      if (!scheduling.data) {
        if (!scheduling.error) return 'Loading the follow-up lists…';
        return editing
          ? 'The follow-up lists did not load: try again, or untick Book a follow-up.'
          : `The follow-up lists did not load: try again, or choose ${followUpRule === 'R' ? 'No follow-up needed' : 'No follow-up'}.`;
      }
      if (!daysOk) return 'Follow-up: "in how many days" is a whole number from 1 to 365.';
      if (!doctorId && !departmentCode) return 'Choose a doctor or a department for the follow-up.';
    }
    if (editing && !changed) return 'Change something to save it.';
    return '';
  })();
  const ready = leaveMinutes !== null && !missing;

  const takeHomeLines = (): PharmacyLineInput[] =>
    rows.map((r, i) => {
      const line = inputs[i] as PharmacyLineInput;
      return redAllergy(flagsOf(i)) ? { ...line, confirm: { reason: r.reason.trim() } } : line;
    });
  const followUpChoice = (): DischargeFollowUpChoice => ({ inDays: n, ...(doctorId ? { doctorId } : { departmentCode }) });

  /** A new order: every field its kind takes. */
  const orderBody = (): DischargeOrderInput => {
    const body: DischargeOrderInput = { kind, diagnosis: diagnosis.trim(), ...(note.trim() ? { note: note.trim() } : {}) };
    if (died) {
      body.timeOfDeath = death!.toISOString();
      body.causeOfDeath = cause.trim();
    } else {
      body.plannedLeaveAt = planned!.toISOString();
      body.condition = condition as DischargeCondition;
    }
    if (kind === 'transfer') {
      body.receivingHospital = receiving.trim();
      body.transferReason = transferReason.trim();
    }
    if (takeHomeRule === 'R' && noTakeHome) body.takeHome = 'none';
    else if (takeHomeOn && rows.length > 0) body.takeHome = { lines: takeHomeLines() };
    if (followUpOn) body.followUp = followUpChoice();
    else if (followUpRule === 'R') body.followUp = 'none';
    return body;
  };

  /** An edit: only what changed (the API changes only what is sent). */
  const patchBody = (c: NonNullable<typeof changes>): DischargeOrderPatch => ({
    ...(c.plannedLeaveAt ? { plannedLeaveAt: planned!.toISOString() } : {}),
    ...(c.diagnosis ? { diagnosis: diagnosis.trim() } : {}),
    ...(c.condition ? { condition: condition as DischargeCondition } : {}),
    ...(c.note ? { note: note.trim() } : {}),
    ...(c.takeHome ? { takeHome: { lines: takeHomeLines() } } : {}),
    ...(c.followUp ? { followUp: followUpChoice() } : {})
  });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const detail = editing && changes ? await run('edit', () => dischargeService.edit(editing.id, patchBody(changes))) : await run('order', () => dischargeService.order(planId, orderBody()));
    if (!detail) return;
    onDone(detail);
    onClose();
  };

  const tomorrow = new Date(clinicNow());
  tomorrow.setDate(tomorrow.getDate() + 1);
  const orderedDay = editing && startLeave?.day === 'ordered' ? displayDay(isoDay(new Date(editing.plannedLeaveAt))) : null;

  // ---------- the parts both forms share ----------
  const picker = catalogue ? (
    <>
      <p className="admit-hint">
        {allergies === undefined ? 'Allergies and the safety flags show once you add a medicine.' : `Allergies: ${allergies.length ? allergies.join(', ') : 'none recorded'}.`} A medicine the patient
        already has on the ward shows a note, not a warning.
      </p>
      <div>
        <label className="form-label" htmlFor={`${uid}-med`}>
          Find a medicine: name or group
        </label>
        <div className="admit-search">
          <Search size={15} aria-hidden="true" />
          <input id={`${uid}-med`} className="input-field" autoComplete="off" disabled={rows.length >= MAX_LINES} placeholder="For example paracetamol" value={medQuery} onChange={(e) => setMedQuery(e.target.value)} />
        </div>
        {mq.length >= 1 && (
          <div className="admit-listbox" style={{ position: 'static', marginTop: 6 }}>
            {medMatches.length === 0 ? (
              <p className="admit-listbox-empty">No medicine matches. Ask the pharmacist to add it.</p>
            ) : (
              <ul>
                {medMatches.map((m) => (
                  <li key={m.key}>
                    <button type="button" className="er-pick" onClick={() => addMedicine(m)}>
                      <span className="admit-patient-name">
                        <Plus size={13} aria-hidden="true" /> {m.name}
                      </span>
                      <span className="admit-patient-detail">{m.classLabel}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {rows.map((r, i) => (
        <LineEditor
          key={r.key}
          uid={`${uid}-l${r.key}`}
          row={r}
          medicine={medicineOf(r.medicine)}
          catalogue={catalogue}
          flags={flagsOf(i)}
          onPatch={(p) => patchRow(r.key, p)}
          onProduct={(k) => changeProduct(r, k)}
          onRemove={() => {
            setError(null);
            setRows((rs) => rs.filter((x) => x.key !== r.key));
          }}
        />
      ))}
      {rows.length > 0 && (
        <p className="ph-check-state" role="status" aria-live="polite">
          {checkError ? (
            <span className="ph-check-fail">{checkError}</span>
          ) : checking || (allValid && !fresh) ? (
            'Checking…'
          ) : fresh ? (
            redCount ? (
              `${redCount} red ${redCount === 1 ? 'flag' : 'flags'} found.`
            ) : (
              'No red flags found.'
            )
          ) : (
            ''
          )}
        </p>
      )}
    </>
  ) : medicines.error ? (
    <PartError text={`The medicine list did not load. ${medicines.error}`} onRetry={medicines.retry} />
  ) : (
    <p className="admit-hint" role="status">
      Loading the medicine list…
    </p>
  );

  const bookedWarning =
    mayBookFollowUp && alreadyBooked.length > 0 ? (
      <div className="admit-notice is-warn dis-booked" role="note">
        <AlertTriangle size={16} aria-hidden="true" />
        <div className="admit-notice-body">
          <p>
            {patient.name} already has a follow-up {followUpWhen(alreadyBooked[0])}
            {alreadyBooked.length > 1 ? ` (and ${alreadyBooked.length - 1} more)` : ''}. A cancelled discharge order keeps the follow-up it booked: book another only if a
            second visit is needed.
          </p>
        </div>
      </div>
    ) : null;

  const followUpFields = followUpOn ? (
    scheduling.data ? (
      <>
        <div className="dis-follow-up">
          <div>
            <label className="form-label" htmlFor={`${uid}-days`}>
              In how many days *
            </label>
            <input id={`${uid}-days`} type="number" min={1} max={365} step={1} className="input-field" value={days} onChange={(e) => setDays(e.target.value)} aria-invalid={!daysOk} />
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-doc`}>
              Doctor
            </label>
            <select id={`${uid}-doc`} className="form-select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              <option value="">Any doctor of the department</option>
              {scheduling.data.doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-dept`}>
              Department{doctorId ? '' : ' *'}
            </label>
            <select id={`${uid}-dept`} className="form-select" value={departmentCode} disabled={!!doctorId} onChange={(e) => setDepartmentCode(e.target.value)}>
              <option value="">{doctorId ? 'Set by the doctor' : 'Choose a department'}</option>
              {scheduling.data.catalogue.departments.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="admit-hint">The Scheduling Agent books the first free slot from that day to a week later, or puts it on the waitlist.</p>
      </>
    ) : scheduling.error ? (
      <PartError text={`The follow-up lists did not load. ${scheduling.error}`} onRetry={scheduling.retry} />
    ) : (
      <p className="admit-hint" role="status">
        Loading the follow-up lists…
      </p>
    )
  ) : null;

  const title = editing ? 'Edit discharge order' : 'Order discharge';
  const icon = editing ? <PenLine size={18} color="var(--blue-text)" aria-hidden="true" /> : <LogOut size={18} color="var(--blue-text)" aria-hidden="true" />;
  const submitLabel = editing ? (busy ? 'Saving…' : 'Save changes') : busy ? 'Ordering…' : 'Order discharge';

  return (
    <LabDialogShell title={title} icon={icon} busy={busy !== null} onClose={onClose}>
      {/* Any edit clears the server's last refusal: change events from every field bubble to the form (R60). */}
      <form onSubmit={(e) => void submit(e)} onChange={() => setError(null)} noValidate>
        <div className="modal-body admit-body ph-order-body">
          <div>
            <span className="form-label">Patient</span>
            <div className="admit-patient">
              <div>
                <div className="admit-patient-name">{patient.name}</div>
                <div className="admit-patient-detail">{patient.uhid}</div>
              </div>
            </div>
          </div>

          {settings.error ? (
            <div role="alert" className="data-empty">
              <p>{settings.error}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={settings.retry}>
                Try again
              </button>
            </div>
          ) : leaveMinutes === null || !leave ? (
            <p className="data-empty" role="status">
              Loading the order form…
            </p>
          ) : (
            <>
              {editing ? (
                <div>
                  <span className="form-label">Kind of discharge</span>
                  <p className="dis-edit-kind">{KIND_LABEL[kind]}</p>
                  <p className="admit-hint">The kind can&apos;t change here. To change it, cancel this order and order again.</p>
                </div>
              ) : (
                <fieldset className="admit-fieldset">
                  <legend className="form-label">Kind of discharge</legend>
                  <div className="admit-options">
                    {KINDS.map((k) => (
                      <label key={k} className={`admit-option${kind === k ? ' is-on' : ''}`}>
                        {/* Focus starts on the kind once the form has loaded (the shell found nothing to focus while it loaded). */}
                        <input type="radio" name={`${uid}-kind`} value={k} checked={kind === k} onChange={() => setKind(k)} autoFocus={k === 'home'} />
                        {KIND_LABEL[k]}
                      </label>
                    ))}
                  </div>
                  <p className="admit-hint">{KIND_HINT[kind]}</p>
                </fieldset>
              )}

              {died ? (
                editing ? (
                  <dl className="rd-facts dis-facts">
                    {editing.timeOfDeath && (
                      <div>
                        <dt>Time of death</dt>
                        <dd>{dayAndTime(editing.timeOfDeath)}</dd>
                      </div>
                    )}
                    {editing.causeOfDeath && (
                      <div className="dis-wide">
                        <dt>Cause of death</dt>
                        <dd>{editing.causeOfDeath}</dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <div className="cols-2" style={{ gap: 12 }}>
                    <div>
                      <label className="form-label" htmlFor={`${uid}-death`}>
                        Time of death *
                      </label>
                      <input id={`${uid}-death`} type="datetime-local" className="input-field" max={dateTimeInput(clinicNow())} value={deathAt} onChange={(e) => setDeathAt(e.target.value)} aria-invalid={!!deathAt && !deathOk} />
                    </div>
                    <div>
                      <label className="form-label" htmlFor={`${uid}-cause`}>
                        Cause of death *
                      </label>
                      <input id={`${uid}-cause`} type="text" className="input-field" maxLength={TEXT_MAX} value={cause} onChange={(e) => setCause(e.target.value)} />
                    </div>
                  </div>
                )
              ) : (
                <div>
                  <div className="cols-2" style={{ gap: 12 }}>
                    <div>
                      <label className="form-label" htmlFor={`${uid}-day`}>
                        Planned leaving *
                      </label>
                      {/* An edit opens on the field it most often changes. */}
                      <select id={`${uid}-day`} className="form-select" value={leave.day} autoFocus={!!editing} onChange={(e) => setLeave({ ...leave, day: e.target.value as LeaveDay })}>
                        {orderedDay && <option value="ordered">As ordered, {orderedDay}</option>}
                        <option value="today">Today, {displayDay(isoDay(clinicNow()))}</option>
                        <option value="tomorrow">Tomorrow, {displayDay(isoDay(tomorrow))}</option>
                      </select>
                    </div>
                    <div>
                      <label className="form-label" htmlFor={`${uid}-time`}>
                        Time *
                      </label>
                      <input
                        id={`${uid}-time`}
                        type="time"
                        className="input-field"
                        value={leave.time}
                        onChange={(e) => setLeave({ ...leave, time: e.target.value })}
                        aria-invalid={(!editing || leaveChanged) && !plannedOk}
                      />
                    </div>
                  </div>
                  <p className="admit-hint">
                    {!editing
                      ? `Default: now plus the ${targetText(leaveMinutes)} target. The checklist's clocks start ${targetText(leaveMinutes)} before it, or now if that is later.`
                      : latest
                        ? `The clocks have run since ${lowerDay(dayAndTime(editing.windowAt))}: the time can move earlier, or later up to ${displayTime(latest)}.`
                        : `The checklist's clocks start ${targetText(leaveMinutes)} before it, or now if that is later.`}
                  </p>
                </div>
              )}

              <div>
                <label className="form-label" htmlFor={`${uid}-dx`}>
                  Final diagnosis *
                </label>
                <input id={`${uid}-dx`} type="text" className="input-field" maxLength={TEXT_MAX} value={diagnosis} autoFocus={!!editing && died} onChange={(e) => setDiagnosis(e.target.value)} />
              </div>

              {!died && (
                <fieldset className="admit-fieldset">
                  <legend className="form-label">Condition at discharge *</legend>
                  <div className="admit-options">
                    {CONDITIONS.map((c) => (
                      <label key={c.key} className={`admit-option${condition === c.key ? ' is-on' : ''}`}>
                        <input type="radio" name={`${uid}-cond`} value={c.key} checked={condition === c.key} onChange={() => setCondition(c.key)} />
                        {c.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              {kind === 'transfer' &&
                (editing ? (
                  <dl className="rd-facts dis-facts">
                    <div className="dis-wide">
                      <dt>Receiving hospital</dt>
                      <dd>{editing.receivingHospital}</dd>
                    </div>
                    <div className="dis-wide">
                      <dt>Reason for the transfer</dt>
                      <dd>{editing.transferReason}</dd>
                    </div>
                  </dl>
                ) : (
                  <div className="cols-2" style={{ gap: 12 }}>
                    <div>
                      <label className="form-label" htmlFor={`${uid}-hosp`}>
                        Receiving hospital *
                      </label>
                      <input id={`${uid}-hosp`} type="text" className="input-field" maxLength={TEXT_MAX} value={receiving} onChange={(e) => setReceiving(e.target.value)} />
                    </div>
                    <div>
                      <label className="form-label" htmlFor={`${uid}-why`}>
                        Reason for the transfer *
                      </label>
                      <input id={`${uid}-why`} type="text" className="input-field" maxLength={TEXT_MAX} value={transferReason} onChange={(e) => setTransferReason(e.target.value)} />
                    </div>
                  </div>
                ))}
              {editing && (died || kind === 'transfer') && <p className="admit-hint">To change these, cancel the order and order again.</p>}

              {takeHomeRule !== '-' &&
                (editing ? (
                  <div className="ph-meds">
                    <div className="lab-pick-head">
                      <span className="form-label">Add take-home medicines (optional)</span>
                      {takeHomeOn && rows.length > 0 && (
                        <span className="admit-count" aria-live="polite">
                          {rows.length} of {MAX_LINES} added
                        </span>
                      )}
                    </div>
                    {existingLines.length > 0 && (
                      <p className="admit-hint">
                        Already ordered: {existingLines.map((l) => `${l.productLabel || l.medicineLabel} (${l.status.replace('-', ' ')})`).join(', ')}.
                      </p>
                    )}
                    {editing.noTakeHome && !editing.takeHomeOrderIds.length && <p className="admit-hint">No take-home medicines was ticked. Adding one undoes that.</p>}
                    {existing.error && <p className="admit-hint">The take-home medicines already ordered could not be read. The server still refuses more once one is issued.</p>}
                    {!existingKnown ? (
                      <p className="admit-hint" role="status">
                        Reading the take-home medicines already ordered…
                      </p>
                    ) : takeHomeIssued ? (
                      <p className="admit-hint">Take-home medicines were already issued. To add more, cancel the discharge order and order again.</p>
                    ) : (
                      picker
                    )}
                  </div>
                ) : (
                  <div className="ph-meds">
                    <div className="lab-pick-head">
                      <span className="form-label">Take-home medicines{takeHomeRule === 'O' ? ' (optional)' : ' *'}</span>
                      {takeHomeOn && (
                        <span className="admit-count" aria-live="polite">
                          {rows.length} of {MAX_LINES} added
                        </span>
                      )}
                    </div>
                    {takeHomeRule === 'R' && (
                      <label className="admit-stay">
                        <input type="checkbox" checked={noTakeHome} onChange={(e) => setNoTakeHome(e.target.checked)} />
                        No take-home medicines
                      </label>
                    )}
                    {takeHomeOn && picker}
                  </div>
                ))}

              {followUpRule !== '-' &&
                (editing ? (
                  <fieldset className="admit-fieldset">
                    <legend className="form-label">Follow-up</legend>
                    {mayBookFollowUp ? (
                      <>
                        {lostFollowUp ? (
                          <p className="admit-hint">{followUpLine?.detail ?? 'The booked follow-up is no longer booked in Scheduling'}. A new one can be booked here.</p>
                        ) : editing.noFollowUp ? (
                          <p className="admit-hint">No follow-up needed was ticked. Booking one undoes that.</p>
                        ) : null}
                        {bookedWarning}
                        <label className="admit-stay">
                          <input type="checkbox" checked={followUp === 'book'} onChange={(e) => setFollowUp(e.target.checked ? 'book' : 'none')} />
                          Book a follow-up
                        </label>
                        {followUpFields}
                      </>
                    ) : (
                      <p className="admit-hint">
                        {followUpLine?.detail ?? 'Booked'}. To move it, use Follow-ups or the Scheduling Agent.
                      </p>
                    )}
                  </fieldset>
                ) : (
                  <fieldset className="admit-fieldset">
                    <legend className="form-label">Follow-up{followUpRule === 'O' ? ' (optional)' : ' *'}</legend>
                    {bookedWarning}
                    <div className="admit-options">
                      <label className={`admit-option${followUp === 'book' ? ' is-on' : ''}`}>
                        <input type="radio" name={`${uid}-fu`} value="book" checked={followUp === 'book'} onChange={() => setFollowUp('book')} />
                        Book a follow-up
                      </label>
                      <label className={`admit-option${followUp === 'none' ? ' is-on' : ''}`}>
                        <input type="radio" name={`${uid}-fu`} value="none" checked={followUp === 'none'} onChange={() => setFollowUp('none')} />
                        {followUpRule === 'R' ? 'No follow-up needed' : 'No follow-up'}
                      </label>
                    </div>
                    {followUpFields}
                  </fieldset>
                ))}

              <div>
                <label className="form-label" htmlFor={`${uid}-note`}>
                  Note for the summary
                </label>
                <textarea id={`${uid}-note`} className="input-field" rows={2} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
                <p className="admit-hint">
                  <span>Never sent to the AI.</span>
                  <span className="admit-count">
                    {note.length} / {NOTE_MAX}
                  </span>
                </p>
              </div>
              {/* What is still missing, read out as it changes; the submit button points at it while it is off. */}
              <p id={`${uid}-missing`} className="admit-hint" aria-live="polite">
                {missing}
              </p>
            </>
          )}
        </div>
        {error && (
          <p className="admit-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!ready || busy !== null} aria-describedby={leaveMinutes !== null && missing ? `${uid}-missing` : undefined}>
            {submitLabel}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
