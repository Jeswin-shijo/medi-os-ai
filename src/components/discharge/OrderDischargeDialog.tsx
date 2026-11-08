import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { LogOut, Plus, Search } from 'lucide-react';
import { dischargeService, pharmacyAgentService, schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type {
  DischargeCondition,
  DischargeDetail,
  DischargeKind,
  DischargeOrderInput,
  PharmacyCatalogue,
  PharmacyCatalogueMedicine,
  PharmacyCheckResult,
  PharmacyFlag,
  PharmacyLineInput,
  SchedulingCatalogue,
  SchedulingDoctor
} from '../../types';
import { clinicNow, displayDay, isoDay } from '../../utils/clinicDate';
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

const MAX_LINES = 10;
const MATCH_LIMIT = 6;
const CHECK_MS = 400;
const DEFAULT_DAYS = '5';
const FOLLOW_UP_DAYS = '7';
const TEXT_MAX = 300;
const NOTE_MAX = 1000;

type LeaveDay = 'today' | 'tomorrow';

/**
 * Now plus the order-to-leaving target, to the minute: where the planned leaving time starts (R11: today unless that
 * crosses midnight). Not rounded up, so the window (the planned time less the target, or the order's time if later)
 * opens as the order is sent, as design 4.2 says; a rounded-up time would hold the clocks back a few minutes.
 */
function defaultLeave(minutes: number): { day: LeaveDay; time: string } {
  const now = clinicNow();
  const at = new Date(now.getTime() + minutes * 60_000);
  at.setSeconds(0, 0);
  return { day: isoDay(at) === isoDay(now) ? 'today' : 'tomorrow', time: timeInput(at) };
}

/** The planned leaving time on the clinic clock, or null while the time field is not a time. */
function leaveAt(day: LeaveDay, time: string): Date | null {
  const m = /^(\d{2}):(\d{2})$/.exec(time);
  if (!m) return null;
  const d = clinicNow();
  if (day === 'tomorrow') d.setDate(d.getDate() + 1);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

/** "2 h", or "90 min": the order-to-leaving target. */
const targetText = (minutes: number): string => (minutes % 60 === 0 ? `${minutes / 60} h` : `${minutes} min`);

/** The start of the current minute, clinic clock: the API refuses a leaving time before it. */
const thisMinute = (): number => {
  const d = clinicNow();
  d.setSeconds(0, 0);
  return d.getTime();
};

interface Loaded {
  leaveMinutes: number;
  medicines: PharmacyCatalogue;
  scheduling: SchedulingCatalogue;
  doctors: SchedulingDoctor[];
}

interface OrderDischargeDialogProps {
  planId: string;
  patient: PatientLite;
  onClose(): void;
  /** The plan's checklist panel as the server now holds it (R48). */
  onDone(detail: DischargeDetail): void;
}

/**
 * The doctor's discharge order (design 4.2): the kind, the planned leaving time (or, for a death, the time and cause),
 * the diagnosis and condition, the take-home medicines with Pharmacy's live safety flags, the follow-up, the receiving
 * hospital for a transfer, and a note for the summary. Sending it starts the checklist; the server checks every field
 * again, and its refusal shows here.
 */
export const OrderDischargeDialog: React.FC<OrderDischargeDialogProps> = ({ planId, patient, onClose, onDone }) => {
  const uid = useId();
  const nextKey = useRef(1);
  const { busy, error, setError, run } = useErAction();

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  const [kind, setKind] = useState<DischargeKind>('home');
  const [leave, setLeave] = useState<{ day: LeaveDay; time: string } | null>(null);
  const [diagnosis, setDiagnosis] = useState('');
  const [condition, setCondition] = useState<DischargeCondition | ''>('');
  /** Empty until the doctor gives it: it goes into the death summary, a medico-legal record, so it never defaults to now (R60). */
  const [deathAt, setDeathAt] = useState('');
  const [cause, setCause] = useState('');
  const [receiving, setReceiving] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [note, setNote] = useState('');

  const [noTakeHome, setNoTakeHome] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [medQuery, setMedQuery] = useState('');
  const [result, setResult] = useState<PharmacyCheckResult | null>(null);
  const [checkedFor, setCheckedFor] = useState('');
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [followUp, setFollowUp] = useState<'book' | 'none'>('book');
  const [doctorId, setDoctorId] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [days, setDays] = useState(FOLLOW_UP_DAYS);

  useEffect(() => {
    let alive = true;
    Promise.all([dischargeService.settings(), pharmacyAgentService.catalogue(), schedulingService.catalogue(), schedulingService.doctors({ activeOnly: true })])
      .then(([cfg, medicines, scheduling, doctors]) => {
        if (!alive) return;
        setLoaded({ leaveMinutes: cfg.leaveMinutes, medicines, scheduling, doctors });
        setLeave((l) => l ?? defaultLeave(cfg.leaveMinutes));
        setLoadError(null);
      })
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [tries]);

  const catalogue = loaded?.medicines ?? null;
  const died = kind === 'died';
  const takeHomeRule = TAKE_HOME[kind];
  const followUpRule = FOLLOW_UP[kind];
  /** Medicines are being ordered: the kind takes them and the doctor has not ticked "No take-home medicines". */
  const takeHomeOn = takeHomeRule !== '-' && !(takeHomeRule === 'R' && noTakeHome);
  const followUpOn = followUpRule !== '-' && followUp === 'book';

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

  // ---------- what is still missing ----------
  const planned = leave ? leaveAt(leave.day, leave.time) : null;
  const plannedOk = !!planned && planned.getTime() >= thisMinute();
  const death = fromDateTimeInput(deathAt);
  const deathOk = !!death && death.getTime() <= clinicNow().getTime();
  const n = Number(days);
  const daysOk = Number.isInteger(n) && n >= 1 && n <= 365;

  const missing = ((): string => {
    if (!diagnosis.trim()) return 'Write the final diagnosis.';
    if (died) {
      if (!death) return 'Give the time of death.';
      if (!deathOk) return 'The time of death cannot be in the future.';
      if (!cause.trim()) return 'Give the cause of death.';
    } else {
      if (!plannedOk) return 'Choose a planned leaving time from now on.';
      if (!condition) return 'Choose the condition at discharge.';
    }
    if (kind === 'transfer') {
      if (!receiving.trim()) return 'Name the receiving hospital.';
      if (!transferReason.trim()) return 'Give the reason for the transfer.';
    }
    if (takeHomeOn) {
      if (takeHomeRule === 'R' && rows.length === 0) return 'Add the take-home medicines, or tick No take-home medicines.';
      if (rows.length > 0) {
        if (!allValid) return 'Check each medicine: a dose above 0, and 1 to 90 days.';
        if (checkError) return 'The safety check did not finish. Change a field to try again.';
        if (!fresh) return 'Checking the safety rules…';
        if (unconfirmed > 0) return `Confirm ${unconfirmed === 1 ? 'the red allergy' : `${unconfirmed} red allergies`} above to send the order.`;
      }
    }
    if (followUpOn) {
      if (!daysOk) return 'Follow-up: "in how many days" is a whole number from 1 to 365.';
      if (!doctorId && !departmentCode) return 'Choose a doctor or a department for the follow-up.';
    }
    return '';
  })();
  const ready = !!loaded && !missing;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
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
    else if (takeHomeOn && rows.length > 0) {
      body.takeHome = {
        lines: rows.map((r, i) => {
          const line = inputs[i] as PharmacyLineInput;
          return redAllergy(flagsOf(i)) ? { ...line, confirm: { reason: r.reason.trim() } } : line;
        })
      };
    }
    if (followUpOn) body.followUp = { inDays: n, ...(doctorId ? { doctorId } : { departmentCode }) };
    else if (followUpRule === 'R') body.followUp = 'none';
    const detail = await run('order', () => dischargeService.order(planId, body));
    if (!detail) return;
    onDone(detail);
    onClose();
  };

  const tomorrow = new Date(clinicNow());
  tomorrow.setDate(tomorrow.getDate() + 1);

  return (
    <LabDialogShell title="Order discharge" icon={<LogOut size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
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

          {loadError ? (
            <div role="alert" className="data-empty">
              <p>{loadError}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((x) => x + 1)}>
                Try again
              </button>
            </div>
          ) : !loaded || !catalogue || !leave ? (
            <p className="data-empty" role="status">
              Loading the order form…
            </p>
          ) : (
            <>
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

              {died ? (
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
              ) : (
                <div>
                  <div className="cols-2" style={{ gap: 12 }}>
                    <div>
                      <label className="form-label" htmlFor={`${uid}-day`}>
                        Planned leaving *
                      </label>
                      <select id={`${uid}-day`} className="form-select" value={leave.day} onChange={(e) => setLeave({ ...leave, day: e.target.value as LeaveDay })}>
                        <option value="today">Today, {displayDay(isoDay(clinicNow()))}</option>
                        <option value="tomorrow">Tomorrow, {displayDay(isoDay(tomorrow))}</option>
                      </select>
                    </div>
                    <div>
                      <label className="form-label" htmlFor={`${uid}-time`}>
                        Time *
                      </label>
                      <input id={`${uid}-time`} type="time" className="input-field" value={leave.time} onChange={(e) => setLeave({ ...leave, time: e.target.value })} aria-invalid={!plannedOk} />
                    </div>
                  </div>
                  <p className="admit-hint">
                    Default: now plus the {targetText(loaded.leaveMinutes)} target. The checklist&apos;s clocks start {targetText(loaded.leaveMinutes)} before it, or now if that is later.
                  </p>
                </div>
              )}

              <div>
                <label className="form-label" htmlFor={`${uid}-dx`}>
                  Final diagnosis *
                </label>
                <input id={`${uid}-dx`} type="text" className="input-field" maxLength={TEXT_MAX} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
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

              {kind === 'transfer' && (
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
              )}

              {takeHomeRule !== '-' && (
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
                  {takeHomeOn && (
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
                  )}
                </div>
              )}

              {followUpRule !== '-' && (
                <fieldset className="admit-fieldset">
                  <legend className="form-label">Follow-up{followUpRule === 'O' ? ' (optional)' : ' *'}</legend>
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
                  {followUpOn && (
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
                          {loaded.doctors.map((d) => (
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
                          {loaded.scheduling.departments.map((d) => (
                            <option key={d.code} value={d.code}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                  {followUpOn && <p className="admit-hint">The Scheduling Agent books the first free slot from that day to a week later, or puts it on the waitlist.</p>}
                </fieldset>
              )}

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
          <button type="submit" className="btn-primary" disabled={!ready || busy !== null} aria-describedby={loaded && missing ? `${uid}-missing` : undefined}>
            {busy ? 'Ordering…' : 'Order discharge'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
