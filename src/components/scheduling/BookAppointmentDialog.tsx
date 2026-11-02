import React, { useEffect, useId, useMemo, useState } from 'react';
import { CalendarClock, CalendarPlus, Search } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { schedulingService } from '../../services';
import { ApiError, errorMessage } from '../../services/api';
import type { Patient, SchedulingAppointment, SchedulingCatalogue, SchedulingDoctor, SchedulingSlot } from '../../types';
import { displayDay, isoDay } from '../../utils/clinicDate';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';

const MATCH_LIMIT = 6;
const SLOT_COUNT = 24;
const TYPES = ['Consultation', 'Follow-up', 'General OPD', 'Teleconsultation'];
const TAKEN = 'That slot was just taken';

type PatientLite = Pick<Patient, 'id' | 'name' | 'uhid'>;

interface BookAppointmentDialogProps {
  /** A fixed patient (booked from the patient's own page): the search is skipped. */
  initialPatient?: PatientLite;
  /** Hide the search and "Change": the dialog is for this patient only. Without it, initialPatient is only a default. */
  lockPatient?: boolean;
  /** Moves this appointment instead of booking a new one. */
  move?: SchedulingAppointment;
  initialDoctorId?: string;
  /** The day to look from (YYYY-MM-DD); default the clinic day. */
  initialDate?: string;
  onClose(): void;
  /** After the booking or the move is saved: lists reload. */
  onDone(appointment: SchedulingAppointment, kind: 'booked' | 'moved'): void;
}

/** "Saturday, 26 September at 09:00 AM" → the day part. */
const dayOf = (label: string) => label.split(' at ')[0];

/** Book an appointment by doctor from the doctor's free slots, or move an existing one. */
export const BookAppointmentDialog: React.FC<BookAppointmentDialogProps> = ({ initialPatient, lockPatient, move, initialDoctorId, initialDate, onClose, onDone }) => {
  const { patients, user, setActiveScreen } = useApp();
  const uid = useId();
  const { busy, error, setError, run } = useErAction();

  const [catalogue, setCatalogue] = useState<SchedulingCatalogue | null>(null);
  const [doctors, setDoctors] = useState<SchedulingDoctor[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadTries, setLoadTries] = useState(0);

  const [patientQuery, setPatientQuery] = useState('');
  const [patient, setPatient] = useState<PatientLite | null>(initialPatient ?? null);
  const [department, setDepartment] = useState('');
  const [doctorId, setDoctorId] = useState(move?.doctorId ?? initialDoctorId ?? '');
  const [from, setFrom] = useState(initialDate && initialDate >= isoDay() ? initialDate : isoDay());
  const [slots, setSlots] = useState<SchedulingSlot[] | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [slotTries, setSlotTries] = useState(0);
  const [slotKey, setSlotKey] = useState('');
  const [type, setType] = useState(TYPES[0]);
  const [condition, setCondition] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([schedulingService.doctors({ activeOnly: true }), schedulingService.catalogue()])
      .then(([d, c]) => {
        if (!alive) return;
        setDoctors(d);
        setCatalogue(c);
        setLoadError(null);
      })
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [loadTries]);

  const deptName = (code: string) => catalogue?.departments.find((d) => d.code === code)?.name ?? code;
  const departments = useMemo(() => Array.from(new Set((doctors ?? []).map((d) => d.departmentCode))).sort((a, b) => deptName(a).localeCompare(deptName(b))), [doctors, catalogue]); // eslint-disable-line react-hooks/exhaustive-deps
  const doctor = doctors?.find((d) => d.id === doctorId) ?? null;
  const inDepartment = (doctors ?? []).filter((d) => !department || d.departmentCode === department);

  // The free slots of the chosen doctor from the chosen day.
  useEffect(() => {
    if (!doctorId) return;
    let alive = true;
    schedulingService
      .doctorSlots(doctorId, { from, count: SLOT_COUNT })
      .then((s) => {
        if (!alive) return;
        setSlots(s);
        setSlotsError(null);
        setSlotKey((k) => (s.some((x) => `${x.date}|${x.time}` === k) ? k : ''));
      })
      .catch((err) => {
        if (!alive) return;
        setSlots([]);
        setSlotsError(errorMessage(err));
      });
    return () => {
      alive = false;
    };
  }, [doctorId, from, slotTries]);

  const pq = patientQuery.trim().toLowerCase();
  const patientMatches = useMemo(
    () => (pq.length < 2 ? [] : patients.filter((p) => p.name.toLowerCase().includes(pq) || p.uhid.toLowerCase().includes(pq) || p.phone.includes(pq)).slice(0, MATCH_LIMIT)),
    [patients, pq]
  );

  const chosen = slots?.find((s) => `${s.date}|${s.time}` === slotKey) ?? null;
  const days = useMemo(() => {
    const groups: { date: string; label: string; items: SchedulingSlot[] }[] = [];
    for (const s of slots ?? []) {
      let g = groups[groups.length - 1];
      if (!g || g.date !== s.date) {
        g = { date: s.date, label: dayOf(s.label), items: [] };
        groups.push(g);
      }
      g.items.push(s);
    }
    return groups;
  }, [slots]);

  const ready = !!chosen && !!doctorId && (move ? true : !!patient);
  const title = move ? 'Move appointment' : 'Book appointment';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chosen || !doctorId) return;
    const done = await run('save', async () => {
      try {
        if (move) {
          const body = { date: chosen.date, time: chosen.time, ...(doctorId !== move.doctorId ? { doctorId } : {}) };
          return { apt: await schedulingService.moveAppointment(move.id, body), kind: 'moved' as const };
        }
        const apt = await schedulingService.book({
          patientId: patient!.id,
          doctorId,
          date: chosen.date,
          time: chosen.time,
          type,
          ...(condition.trim() ? { condition: condition.trim() } : {})
        });
        return { apt, kind: 'booked' as const };
      } catch (err) {
        // Someone else took the slot: show the free ones again.
        if (err instanceof ApiError && err.status === 409) {
          setSlotKey('');
          setSlotTries((n) => n + 1);
          throw new Error(err.message || TAKEN);
        }
        throw err;
      }
    });
    if (done) {
      onDone(done.apt, done.kind);
      onClose();
    }
  };

  return (
    <LabDialogShell title={title} icon={move ? <CalendarClock size={18} /> : <CalendarPlus size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="modal-body" style={{ overflowY: 'auto' }}>
          {loadError ? (
            <div role="alert" className="data-empty">
              <p>{loadError}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setLoadTries((n) => n + 1)}>
                Try again
              </button>
            </div>
          ) : !doctors || !catalogue ? (
            <p className="data-empty" role="status">
              Loading doctors…
            </p>
          ) : doctors.length === 0 ? (
            <div className="data-empty" role="status">
              <p>There are no doctors to book with yet.</p>
              {user?.role === 'admin' ? (
                <>
                  <p className="bagent-hint">Add an OP doctor in Settings → Departments, then come back.</p>
                  <button
                    type="button"
                    className="btn-secondary btn-sm"
                    onClick={() => {
                      onClose();
                      setActiveScreen('settings');
                    }}
                  >
                    Open Settings
                  </button>
                </>
              ) : (
                <p className="bagent-hint">Ask an admin to add an OP doctor in Settings → Departments.</p>
              )}
            </div>
          ) : (
            <>
              {/* Patient */}
              <div>
                <label className="form-label" htmlFor={`${uid}-patient`}>
                  Patient *
                </label>
                {move ? (
                  <p style={{ fontSize: 'var(--fs-sm)' }}>
                    <strong>{move.patientName}</strong> · {move.uhid} — now {move.doctorName ?? 'no doctor'}, {displayDay(move.date)} at {move.time}
                  </p>
                ) : patient ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 'var(--fs-sm)' }}>
                      <strong>{patient.name}</strong> · {patient.uhid}
                    </span>
                    {!lockPatient && (
                      <button type="button" className="text-link" onClick={() => setPatient(null)}>
                        Change
                      </button>
                    )}
                  </div>
                ) : (
                  <>
                    <div style={{ position: 'relative' }}>
                      <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--text-muted)' }} aria-hidden />
                      <input
                        id={`${uid}-patient`}
                        type="text"
                        className="input-field"
                        style={{ paddingLeft: 32 }}
                        placeholder="Search by name, UHID or phone"
                        value={patientQuery}
                        onChange={(e) => setPatientQuery(e.target.value)}
                        autoComplete="off"
                      />
                    </div>
                    {pq.length >= 2 && (
                      <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }} aria-label="Matching patients">
                        {patientMatches.length === 0 ? (
                          <li style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>No registered patient matches.</li>
                        ) : (
                          patientMatches.map((p) => (
                            <li key={p.id}>
                              <button
                                type="button"
                                className="btn-secondary btn-sm"
                                style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left' }}
                                onClick={() => {
                                  setPatient({ id: p.id, name: p.name, uhid: p.uhid });
                                  setPatientQuery('');
                                }}
                              >
                                {p.name} · {p.uhid}
                              </button>
                            </li>
                          ))
                        )}
                      </ul>
                    )}
                  </>
                )}
              </div>

              {/* Department, doctor, day */}
              <div className="cols-3" style={{ gap: 12 }}>
                <div>
                  <label className="form-label" htmlFor={`${uid}-dept`}>
                    Department
                  </label>
                  <select
                    id={`${uid}-dept`}
                    className="form-select"
                    value={department}
                    onChange={(e) => {
                      setDepartment(e.target.value);
                      if (doctor && e.target.value && doctor.departmentCode !== e.target.value) {
                        setDoctorId('');
                        setSlots(null);
                        setSlotKey('');
                      }
                    }}
                  >
                    <option value="">All departments</option>
                    {departments.map((c) => (
                      <option key={c} value={c}>
                        {deptName(c)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor={`${uid}-doctor`}>
                    Doctor *
                  </label>
                  <select
                    id={`${uid}-doctor`}
                    className="form-select"
                    value={doctorId}
                    onChange={(e) => {
                      setDoctorId(e.target.value);
                      setSlots(null);
                      setSlotKey('');
                      setError(null);
                    }}
                  >
                    <option value="" disabled>
                      Choose a doctor
                    </option>
                    {inDepartment.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {d.room}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor={`${uid}-date`}>
                    Free slots from
                  </label>
                  <input
                    id={`${uid}-date`}
                    type="date"
                    className="input-field"
                    value={from}
                    min={isoDay()}
                    onChange={(e) => e.target.value && setFrom(e.target.value)}
                  />
                </div>
              </div>

              {/* Free slots */}
              <div>
                <span className="form-label" id={`${uid}-slots`}>
                  Free slots {doctor ? `of ${doctor.name}` : ''} *
                </span>
                {!doctorId ? (
                  <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Choose a doctor to see the free times.</p>
                ) : slots === null ? (
                  <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }} role="status">
                    Loading free slots…
                  </p>
                ) : slotsError ? (
                  <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
                    {slotsError}{' '}
                    <button type="button" className="text-link" onClick={() => setSlotTries((n) => n + 1)}>
                      Try again
                    </button>
                  </p>
                ) : days.length === 0 ? (
                  <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>No free slots from this day. Try a later day.</p>
                ) : (
                  <div role="radiogroup" aria-labelledby={`${uid}-slots`} style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 220, overflowY: 'auto' }}>
                    {days.map((g) => (
                      <div key={g.date}>
                        <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>{g.label}</div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                          {g.items.map((s) => {
                            const key = `${s.date}|${s.time}`;
                            return (
                              <button
                                key={key}
                                type="button"
                                role="radio"
                                aria-checked={slotKey === key}
                                className={`chip-btn${slotKey === key ? ' active' : ''}`}
                                onClick={() => {
                                  setSlotKey(key);
                                  setError(null);
                                }}
                              >
                                {s.time}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {!move && (
                <div className="cols-2" style={{ gap: 12 }}>
                  <div>
                    <label className="form-label" htmlFor={`${uid}-type`}>
                      Appointment type
                    </label>
                    <select id={`${uid}-type`} className="form-select" value={type} onChange={(e) => setType(e.target.value)}>
                      {TYPES.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label" htmlFor={`${uid}-condition`}>
                      Chief complaint / purpose
                    </label>
                    <input
                      id={`${uid}-condition`}
                      type="text"
                      className="input-field"
                      maxLength={300}
                      placeholder="e.g. Hypertension follow-up"
                      value={condition}
                      onChange={(e) => setCondition(e.target.value)}
                    />
                  </div>
                </div>
              )}

              {error && (
                <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
                  {error}
                </p>
              )}
            </>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!ready || busy !== null}>
            {busy ? 'Saving…' : chosen ? `${move ? 'Move to' : 'Book'} ${chosen.time}` : move ? 'Move' : 'Book'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
