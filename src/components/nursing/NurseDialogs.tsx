import React, { useEffect, useId, useMemo, useState } from 'react';
import { Activity, AlertTriangle, BellRing, ClipboardPlus, Droplets, Pill } from 'lucide-react';
import { LabDialogShell } from '../lab/LabDialogShell';
import { nursingService } from '../../services/nursing';
import { useNurseAction } from '../../hooks/useNursing';
import { INTAKE_KINDS, OUTPUT_KINDS, REQUEST_TYPES, TASK_KINDS, localNow, previewWarning } from '../../utils/nursing';
import type { DoseRow, NursePriority } from '../../types/nursing';
import { StatusChip, fmtTime } from './NurseUi';

export interface PatientOption {
  uhid: string;
  name: string;
  bedShort: string;
}

const PatientSelect: React.FC<{ id: string; patients: PatientOption[]; value: string; onChange: (v: string) => void; locked?: boolean }> = ({ id, patients, value, onChange, locked }) => (
  <select id={id} className="input-field" value={value} onChange={(e) => onChange(e.target.value)} disabled={locked}>
    <option value="">Choose a patient…</option>
    {patients.map((p) => (
      <option key={p.uhid} value={p.uhid}>
        {p.name} · {p.bedShort} · {p.uhid}
      </option>
    ))}
  </select>
);

const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

// ---------- vitals ----------

export const RecordVitalsDialog: React.FC<{ patients: PatientOption[]; uhid?: string; onClose: () => void }> = ({ patients, uhid, onClose }) => {
  const uid = useId();
  const { busy, run } = useNurseAction();
  const [who, setWho] = useState(uhid ?? '');
  const [f, setF] = useState({ sys: '', dia: '', hr: '', temp: '', spo2: '', rr: '', notes: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));
  const v = { bpSystolic: num(f.sys), bpDiastolic: num(f.dia), heartRate: num(f.hr), temperature: num(f.temp), spo2: num(f.spo2), respiratoryRate: num(f.rr) };
  const preview = useMemo(() => previewWarning(v), [f.sys, f.hr, f.temp, f.spo2, f.rr]); // eslint-disable-line react-hooks/exhaustive-deps
  const problem = !who
    ? 'Choose the patient.'
    : !v.bpSystolic || !v.bpDiastolic
      ? 'Enter the BP.'
      : v.bpSystolic < 40 || v.bpSystolic > 300 || v.bpDiastolic < 20 || v.bpDiastolic > 200
        ? 'Check the BP: systolic 40–300, diastolic 20–200.'
        : v.bpDiastolic >= v.bpSystolic
          ? 'Diastolic must be lower than systolic.'
          : !v.heartRate || v.heartRate < 20 || v.heartRate > 250
            ? 'Enter the heart rate (20–250).'
            : v.temperature != null && (v.temperature < 90 || v.temperature > 110)
              ? 'Temperature is in °F (90–110).'
              : v.spo2 != null && (v.spo2 < 50 || v.spo2 > 100)
                ? 'SpO₂ must be 50–100.'
                : v.respiratoryRate != null && (v.respiratoryRate < 4 || v.respiratoryRate > 60)
                  ? 'Respiration must be 4–60 per minute.'
                  : '';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run(
      'save',
      () =>
        nursingService.recordVitals({
          uhid: who,
          bpSystolic: Math.round(v.bpSystolic!),
          bpDiastolic: Math.round(v.bpDiastolic!),
          heartRate: Math.round(v.heartRate!),
          temperature: v.temperature,
          spo2: v.spo2 != null ? Math.round(v.spo2) : undefined,
          respiratoryRate: v.respiratoryRate != null ? Math.round(v.respiratoryRate) : undefined,
          notes: f.notes.trim() || undefined
        }),
      'Vitals recorded'
    );
    if (ok) onClose();
  };
  const field = (k: keyof typeof f, label: string, ph: string, step = '1') => (
    <div>
      <label className="form-label" htmlFor={`${uid}-${k}`}>
        {label}
      </label>
      <input id={`${uid}-${k}`} className="input-field" inputMode="decimal" type="number" step={step} value={f[k]} onChange={set(k)} placeholder={ph} />
    </div>
  );
  return (
    <LabDialogShell title="Record vitals" icon={<Activity size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body">
          <div>
            <label className="form-label" htmlFor={`${uid}-p`}>Patient *</label>
            <PatientSelect id={`${uid}-p`} patients={patients} value={who} onChange={setWho} locked={!!uhid} />
          </div>
          <div className="nr-form-grid">
            {field('sys', 'BP systolic *', '120')}
            {field('dia', 'BP diastolic *', '80')}
            {field('hr', 'Heart rate (bpm) *', '76')}
            {field('spo2', 'SpO₂ (%)', '98')}
            {field('temp', 'Temperature (°F)', '98.6', '0.1')}
            {field('rr', 'Respiration (/min)', '16')}
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-n`}>Notes</label>
            <textarea id={`${uid}-n`} className="input-field" maxLength={300} value={f.notes} onChange={set('notes')} placeholder="e.g. Patient felt mild dizziness" />
          </div>
          {(v.bpSystolic || v.heartRate) && (
            <div className={`nr-preview nr-preview-${preview.status}`} role="status">
              <span>
                Early warning score <b>{preview.score}</b>
              </span>
              <StatusChip status={preview.status} size="sm" />
              {preview.flags.length > 0 && <span className="nr-preview-flags">{preview.flags.join(' · ')}</span>}
            </div>
          )}
          {problem && who && (f.sys || f.hr) && <p className="admit-hint">{problem}</p>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>{busy ? 'Saving…' : 'Save vitals'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};

// ---------- a dose ----------

export const AdministerDialog: React.FC<{ dose: DoseRow; initialOutcome?: 'given' | 'skipped' | 'held'; onClose: () => void }> = ({ dose, initialOutcome, onClose }) => {
  const uid = useId();
  const { busy, run } = useNurseAction();
  const [outcome, setOutcome] = useState<'given' | 'skipped' | 'held'>(dose.allergyClash ? 'held' : initialOutcome ?? 'given');
  const reasons = [
    ...(dose.allergyClash ? [`Allergy: ${dose.allergyClash} – doctor informed`] : []),
    'Patient refused',
    'Nil by mouth',
    'Patient away from ward',
    'Vitals outside limits – doctor informed',
    'Medicine not available'
  ];
  const [choice, setChoice] = useState(reasons[0] && dose.allergyClash ? reasons[0] : '');
  const [other, setOther] = useState('');
  const reason = choice === '__other' ? other : choice;
  const [note, setNote] = useState('');
  const [checks, setChecks] = useState({ patient: false, drug: false, dose: false, route: false, time: false });
  const allChecked = Object.values(checks).every(Boolean);
  const problem =
    outcome === 'given' && dose.allergyClash
      ? `Allergy to ${dose.allergyClash}: this dose cannot be given.`
      : outcome === 'given' && !allChecked
        ? 'Confirm the five rights first.'
        : outcome !== 'given' && !reason.trim()
          ? `Give the reason the dose is ${outcome}.`
          : '';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run(
      'save',
      () => nursingService.administer({ medicationId: dose.medicationId, slot: dose.sos ? undefined : dose.slot, outcome, reason: reason.trim() || undefined, note: note.trim() || undefined }),
      outcome === 'given' ? `${dose.medicine} given to ${dose.patientName}` : `Dose marked ${outcome}`
    );
    if (ok) onClose();
  };
  const right = (k: keyof typeof checks, label: string) => (
    <label className="nr-check">
      <input type="checkbox" checked={checks[k]} onChange={(e) => setChecks((c) => ({ ...c, [k]: e.target.checked }))} />
      {label}
    </label>
  );
  return (
    <LabDialogShell title={dose.sos ? 'Give an SOS dose' : 'Record administration'} icon={<Pill size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body">
          <div className="nr-dose-head">
            <div>
              <strong>{dose.medicine}</strong> {dose.brand && <span className="nr-muted">({dose.brand})</span>}
              <div className="nr-muted">
                {dose.dose} · {dose.route} · {dose.frequency} ({dose.frequencyText}){dose.instructions ? ` · ${dose.instructions}` : ''}
              </div>
            </div>
            <div className="nr-dose-who">
              <b>{dose.patientName}</b>
              <span>
                {dose.bedShort} · {dose.uhid}
              </span>
              {!dose.sos && <span>Due {fmtTime(dose.slot)}</span>}
            </div>
          </div>
          {dose.allergyClash && (
            <p className="nr-alert-box" role="alert">
              <AlertTriangle size={16} aria-hidden="true" /> {dose.patientName} is allergic to <b>{dose.allergyClash}</b>. Hold this dose and inform the doctor.
            </p>
          )}
          <div className="nr-seg" role="radiogroup" aria-label="Outcome">
            {(['given', 'held', 'skipped'] as const).map((o) => (
              <button key={o} type="button" role="radio" aria-checked={outcome === o} className={outcome === o ? 'is-on' : ''} onClick={() => setOutcome(o)} disabled={o === 'given' && !!dose.allergyClash}>
                {o === 'given' ? 'Given' : o === 'held' ? 'Held' : 'Skipped / refused'}
              </button>
            ))}
          </div>
          {outcome === 'given' ? (
            <fieldset className="nr-rights">
              <legend>Five rights (confirm each)</legend>
              {right('patient', 'Right patient (name + UHID band checked)')}
              {right('drug', 'Right drug')}
              {right('dose', `Right dose (${dose.dose})`)}
              {right('route', `Right route (${dose.route})`)}
              {right('time', 'Right time')}
            </fieldset>
          ) : (
            <div>
              <label className="form-label" htmlFor={`${uid}-r`}>Reason *</label>
              <select id={`${uid}-r`} className="input-field" value={choice} onChange={(e) => setChoice(e.target.value)}>
                <option value="">Choose…</option>
                {reasons.map((r) => (
                  <option key={r}>{r}</option>
                ))}
                <option value="__other">Other…</option>
              </select>
              {choice === '__other' && (
                <input className="input-field nr-mt" maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} placeholder="Write the reason" aria-label="Reason" />
              )}
            </div>
          )}
          <div>
            <label className="form-label" htmlFor={`${uid}-n`}>Note</label>
            <input id={`${uid}-n`} className="input-field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Given after food; temperature 99.2 °F" />
          </div>
          {problem && <p className="admit-hint">{problem}</p>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>{busy ? 'Saving…' : outcome === 'given' ? 'Record as given' : `Record as ${outcome}`}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};

// ---------- a task ----------

export const AddTaskDialog: React.FC<{ patients: PatientOption[]; uhid?: string; onClose: () => void }> = ({ patients, uhid, onClose }) => {
  const uid = useId();
  const { busy, run } = useNurseAction();
  const [who, setWho] = useState(uhid ?? '');
  const [kind, setKind] = useState('other');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [priority, setPriority] = useState<NursePriority>('normal');
  const [due, setDue] = useState(localNow(30));
  useEffect(() => {
    if (!title || TASK_KINDS.some((k) => k.label === title)) setTitle(TASK_KINDS.find((k) => k.id === kind)?.label ?? '');
  }, [kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const problem = !who ? 'Choose the patient.' : title.trim().length < 2 ? 'Write what needs doing.' : !due ? 'Choose when it is due.' : '';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run('save', () => nursingService.createTask({ uhid: who, kind, title: title.trim(), detail: detail.trim() || undefined, priority, dueAt: new Date(due).toISOString() }), 'Task added');
    if (ok) onClose();
  };
  return (
    <LabDialogShell title="Add a nursing task" icon={<ClipboardPlus size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body">
          <div>
            <label className="form-label" htmlFor={`${uid}-p`}>Patient *</label>
            <PatientSelect id={`${uid}-p`} patients={patients} value={who} onChange={setWho} locked={!!uhid} />
          </div>
          <div className="nr-form-grid nr-form-2">
            <div>
              <label className="form-label" htmlFor={`${uid}-k`}>Kind</label>
              <select id={`${uid}-k`} className="input-field" value={kind} onChange={(e) => setKind(e.target.value)}>
                {TASK_KINDS.map((k) => (
                  <option key={k.id} value={k.id}>{k.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-pr`}>Priority</label>
              <select id={`${uid}-pr`} className="input-field" value={priority} onChange={(e) => setPriority(e.target.value as NursePriority)}>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-t`}>Task *</label>
            <input id={`${uid}-t`} className="input-field" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Change IV line" />
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-d`}>Details</label>
            <input id={`${uid}-d`} className="input-field" maxLength={500} value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="e.g. Ringer lactate, right forearm" />
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-due`}>Due *</label>
            <input id={`${uid}-due`} className="input-field" type="datetime-local" value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
          {problem && who && <p className="admit-hint">{problem}</p>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>{busy ? 'Saving…' : 'Add task'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};

// ---------- fluids ----------

export const IoEntryDialog: React.FC<{ patients: PatientOption[]; uhid?: string; direction: 'intake' | 'output'; onClose: () => void }> = ({ patients, uhid, direction: initial, onClose }) => {
  const uid = useId();
  const { busy, run } = useNurseAction();
  const [who, setWho] = useState(uhid ?? '');
  const [direction, setDirection] = useState(initial);
  const kinds = direction === 'intake' ? INTAKE_KINDS : OUTPUT_KINDS;
  const [kind, setKind] = useState<string>(kinds[0].id);
  const [vol, setVol] = useState('');
  const [at, setAt] = useState(localNow());
  const [note, setNote] = useState('');
  useEffect(() => setKind((direction === 'intake' ? INTAKE_KINDS : OUTPUT_KINDS)[0].id), [direction]);
  const volume = Number(vol);
  const problem = !who ? 'Choose the patient.' : !vol || !Number.isFinite(volume) || volume < 1 ? 'Enter the volume in ml.' : volume > 5000 ? 'One entry can be at most 5,000 ml.' : new Date(at).getTime() > Date.now() + 5 * 60_000 ? 'The time cannot be in the future.' : '';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run('save', () => nursingService.addIo({ uhid: who, direction, kind, volumeMl: Math.round(volume), at: new Date(at).toISOString(), note: note.trim() || undefined }), `${direction === 'intake' ? 'Intake' : 'Output'} of ${Math.round(volume)} ml charted`);
    if (ok) onClose();
  };
  return (
    <LabDialogShell title={direction === 'intake' ? 'Add intake' : 'Add output'} icon={<Droplets size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body">
          <div>
            <label className="form-label" htmlFor={`${uid}-p`}>Patient *</label>
            <PatientSelect id={`${uid}-p`} patients={patients} value={who} onChange={setWho} locked={!!uhid} />
          </div>
          <div className="nr-seg" role="radiogroup" aria-label="Intake or output">
            {(['intake', 'output'] as const).map((d) => (
              <button key={d} type="button" role="radio" aria-checked={direction === d} className={direction === d ? 'is-on' : ''} onClick={() => setDirection(d)}>
                {d === 'intake' ? 'Intake' : 'Output'}
              </button>
            ))}
          </div>
          <div className="nr-form-grid nr-form-2">
            <div>
              <label className="form-label" htmlFor={`${uid}-k`}>Type</label>
              <select id={`${uid}-k`} className="input-field" value={kind} onChange={(e) => setKind(e.target.value)}>
                {kinds.map((k) => (
                  <option key={k.id} value={k.id}>{k.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-v`}>Volume (ml) *</label>
              <input id={`${uid}-v`} className="input-field" type="number" inputMode="numeric" min={1} max={5000} value={vol} onChange={(e) => setVol(e.target.value)} placeholder="250" />
            </div>
          </div>
          <div className="nr-quick">
            {[100, 150, 200, 250, 400, 500].map((n) => (
              <button key={n} type="button" className="nr-pill-btn" onClick={() => setVol(String(n))}>{n} ml</button>
            ))}
          </div>
          <div className="nr-form-grid nr-form-2">
            <div>
              <label className="form-label" htmlFor={`${uid}-at`}>Time</label>
              <input id={`${uid}-at`} className="input-field" type="datetime-local" max={localNow(5)} value={at} onChange={(e) => setAt(e.target.value)} />
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-n`}>Note</label>
              <input id={`${uid}-n`} className="input-field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Clear, no clots" />
            </div>
          </div>
          {problem && who && vol && <p className="admit-hint">{problem}</p>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>{busy ? 'Saving…' : 'Save entry'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};

// ---------- a note ----------

export const AddNoteDialog: React.FC<{ patients: PatientOption[]; uhid?: string; onClose: () => void }> = ({ patients, uhid, onClose }) => {
  const uid = useId();
  const { busy, run } = useNurseAction();
  const [who, setWho] = useState(uhid ?? '');
  const [type, setType] = useState('general');
  const [text, setText] = useState('');
  const [important, setImportant] = useState(false);
  const problem = !who ? 'Choose the patient.' : text.trim().length < 3 ? 'Write the note.' : '';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run('save', () => nursingService.addNote({ uhid: who, type, text: text.trim(), important }), 'Note saved');
    if (ok) onClose();
  };
  return (
    <LabDialogShell title="Add a nursing note" icon={<ClipboardPlus size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body">
          <div>
            <label className="form-label" htmlFor={`${uid}-p`}>Patient *</label>
            <PatientSelect id={`${uid}-p`} patients={patients} value={who} onChange={setWho} locked={!!uhid} />
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-t`}>Note type</label>
            <select id={`${uid}-t`} className="input-field" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="general">General nursing note</option>
              <option value="assessment">Assessment note</option>
              <option value="medication">Medication note</option>
              <option value="io">Intake / output note</option>
              <option value="wound">Wound care note</option>
              <option value="procedure">Procedure note</option>
              <option value="critical">Critical note</option>
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-x`}>Note *</label>
            <textarea id={`${uid}-x`} className="input-field" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Patient comfortable. No fever. Continue monitoring." />
            <span className="nr-muted nr-small">{text.length}/1000</span>
          </div>
          <label className="nr-check">
            <input type="checkbox" checked={important || type === 'critical'} disabled={type === 'critical'} onChange={(e) => setImportant(e.target.checked)} />
            Mark as important (another nurse or the doctor reviews it)
          </label>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>{busy ? 'Saving…' : 'Save note'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};

// ---------- a patient request ----------

export const RaiseRequestDialog: React.FC<{ patients: PatientOption[]; uhid?: string; onClose: () => void }> = ({ patients, uhid, onClose }) => {
  const uid = useId();
  const { busy, run } = useNurseAction();
  const [who, setWho] = useState(uhid ?? '');
  const [type, setType] = useState('call-bell');
  const [priority, setPriority] = useState<'' | NursePriority>('');
  const [via, setVia] = useState('call-bell');
  const [note, setNote] = useState('');
  const problem = !who ? 'Choose the patient.' : '';
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run('save', () => nursingService.raiseRequest({ uhid: who, type, priority: priority || undefined, via, note: note.trim() || undefined }), 'Request logged');
    if (ok) onClose();
  };
  return (
    <LabDialogShell title="Log a patient request" icon={<BellRing size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body">
          <div>
            <label className="form-label" htmlFor={`${uid}-p`}>Patient *</label>
            <PatientSelect id={`${uid}-p`} patients={patients} value={who} onChange={setWho} locked={!!uhid} />
          </div>
          <div className="nr-form-grid nr-form-2">
            <div>
              <label className="form-label" htmlFor={`${uid}-t`}>Request</label>
              <select id={`${uid}-t`} className="input-field" value={type} onChange={(e) => setType(e.target.value)}>
                {REQUEST_TYPES.map((r) => (
                  <option key={r.id} value={r.id}>{r.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-pr`}>Priority</label>
              <select id={`${uid}-pr`} className="input-field" value={priority} onChange={(e) => setPriority(e.target.value as NursePriority)}>
                <option value="">Default for this request</option>
                <option value="urgent">Urgent</option>
                <option value="high">High</option>
                <option value="normal">Normal</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-v`}>Raised by</label>
            <select id={`${uid}-v`} className="input-field" value={via} onChange={(e) => setVia(e.target.value)}>
              <option value="call-bell">Call bell</option>
              <option value="family">Family / attender</option>
              <option value="staff">Staff</option>
            </select>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-n`}>Note</label>
            <input id={`${uid}-n`} className="input-field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Needs help to go to the washroom" />
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>{busy ? 'Saving…' : 'Log request'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};
