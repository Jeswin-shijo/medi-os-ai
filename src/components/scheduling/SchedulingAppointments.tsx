import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { CalendarClock, CalendarOff, CalendarPlus, ChevronLeft, ChevronRight, Hourglass, X } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SchedulingAppointment, SchedulingDoctor, SchedulingLeave } from '../../types';
import { clockMinutes, displayDay, isoDay } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
import { canAdminScheduling, canBookScheduling } from '../../utils/scheduling';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';
import { BookAppointmentDialog } from './BookAppointmentDialog';
import { LeaveList } from './LeaveList';

const STATUS_TONE: Record<SchedulingAppointment['status'], string> = {
  Scheduled: 'gray',
  'Checked In': 'green',
  Waiting: 'orange',
  'In Consultation': 'blue',
  Completed: 'green',
  Canceled: 'red',
  'No Show': 'red'
};

/** The same ISO-day shift the other screens use, on whole days. */
const shiftDay = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
};

interface SchedulingAppointmentsProps {
  /** Bumps when the page's data changes (a Scheduling event or a reload). */
  version: number;
  /** After an action of this person's own: the overview and counts refresh. */
  onChanged(): void;
}

/** Appointments by day and doctor: book, move, cancel, ask for an earlier time, and add a doctor's leave. */
export const SchedulingAppointments: React.FC<SchedulingAppointmentsProps> = ({ version, onChanged }) => {
  const { user, showToast } = useApp();
  const role = user?.role ?? '';
  const canBook = canBookScheduling(role);
  const isAdmin = canAdminScheduling(role);
  const uid = useId();
  const { busy, error: actionError, run } = useErAction();

  const [day, setDay] = useState(() => isoDay());
  const [doctorId, setDoctorId] = useState('');
  const [doctors, setDoctors] = useState<SchedulingDoctor[]>([]);
  const [rows, setRows] = useState<SchedulingAppointment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [dialog, setDialog] = useState<{ kind: 'book' } | { kind: 'move'; apt: SchedulingAppointment } | { kind: 'cancel'; apt: SchedulingAppointment } | { kind: 'leave' } | null>(null);

  useEffect(() => {
    let alive = true;
    schedulingService
      .doctors({ activeOnly: true })
      .then((d) => alive && setDoctors(d))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [version, tries]);

  useEffect(() => {
    let alive = true;
    schedulingService
      .appointments(day, doctorId || undefined)
      .then((r) => {
        if (!alive) return;
        setRows(r);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [day, doctorId, version, tries]);

  const reload = useCallback(() => {
    setTries((n) => n + 1);
    onChanged();
  }, [onChanged]);

  const sorted = useMemo(() => [...(rows ?? [])].sort((a, b) => clockMinutes(a.time) - clockMinutes(b.time) || (a.doctorName ?? '').localeCompare(b.doctorName ?? '')), [rows]);
  const live = sorted.filter((a) => a.status !== 'Canceled').length;
  // Who may add leave: an admin for anyone, a doctor for their own profile.
  const leaveDoctors = isAdmin ? doctors : doctors.filter((d) => d.userId && d.userId === user?.id);

  const askEarlier = async (apt: SchedulingAppointment) => {
    const item = await run(`earlier-${apt.id}`, () => schedulingService.wantsEarlier(apt.id));
    if (item) {
      showToast(`${apt.patientName} is on the waitlist for an earlier time`);
      reload();
    }
  };

  return (
    <section className="medios-card bagent-card sch-card" aria-label="Appointments by doctor">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Appointments by doctor</h3>
          <span className="bagent-hint">{displayDay(day)} · {live} booked{doctorId ? ` with ${doctors.find((d) => d.id === doctorId)?.name ?? 'this doctor'}` : ''}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {leaveDoctors.length > 0 && (
            <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog({ kind: 'leave' })}>
              <CalendarOff size={14} /> Add leave
            </button>
          )}
          {canBook && (
            <button type="button" className="btn-primary btn-sm" onClick={() => setDialog({ kind: 'book' })}>
              <CalendarPlus size={14} /> Book appointment
            </button>
          )}
        </div>
      </div>

      <div className="bagent-filters" style={{ alignItems: 'center' }}>
        <button type="button" className="icon-btn" aria-label="Previous day" onClick={() => setDay((d) => shiftDay(d, -1))}>
          <ChevronLeft size={16} />
        </button>
        <input type="date" className="input-field" style={{ width: 160 }} aria-label="Day" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
        <button type="button" className="icon-btn" aria-label="Next day" onClick={() => setDay((d) => shiftDay(d, 1))}>
          <ChevronRight size={16} />
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={() => setDay(isoDay())} disabled={day === isoDay()}>
          Today
        </button>
        <select className="form-select" style={{ width: 'auto', minWidth: 180, maxWidth: '100%' }} aria-label="Doctor" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
          <option value="">All doctors</option>
          {doctors.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </div>

      {actionError && (
        <p role="alert" className="cs-error">
          {actionError}
        </p>
      )}
      {error ? (
        <p className="data-empty" role="alert">
          {error}{' '}
          <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
            Try again
          </button>
        </p>
      ) : rows === null ? (
        <p className="data-empty" role="status">
          Loading…
        </p>
      ) : sorted.length === 0 ? (
        <p className="data-empty">No appointments on this day{doctorId ? ' for this doctor' : ''}.</p>
      ) : (
        <div className="table-scroll sch-sched-wrap" style={tableMin(640)}>
          <table className="data-table lab-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Patient</th>
                <th scope="col">Doctor</th>
                <th scope="col">Status</th>
                {canBook && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {sorted.map((a) => {
                const open = a.status === 'Scheduled';
                return (
                  <tr key={a.id}>
                    <td className="lab-time">{a.time}</td>
                    <td>
                      <span className="er-name">{a.patientName}</span>
                      <span className="er-sub lab-block">
                        {a.uhid} · {a.type}
                        {a.condition ? ` · ${a.condition}` : ''}
                      </span>
                    </td>
                    <td>{a.doctorName ?? '—'}</td>
                    <td>
                      <span className={`status-pill sm ${STATUS_TONE[a.status]}`}>{a.status}</span>
                    </td>
                    {canBook && (
                      <td>
                        {open ? (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog({ kind: 'move', apt: a })}>
                              <CalendarClock size={13} /> Move
                            </button>
                            <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => askEarlier(a)} data-tip="Put the patient on the waitlist for an earlier time">
                              <Hourglass size={13} /> Wants earlier
                            </button>
                            <button type="button" className="btn-danger-soft btn-sm" onClick={() => setDialog({ kind: 'cancel', apt: a })}>
                              <X size={13} /> Cancel
                            </button>
                          </div>
                        ) : (
                          <span className="er-sub">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === 'book' && (
        <BookAppointmentDialog
          initialDoctorId={doctorId || undefined}
          initialDate={day}
          onClose={() => setDialog(null)}
          onDone={(apt) => {
            showToast(`Booked ${apt.patientName} with ${apt.doctorName ?? 'the doctor'} at ${apt.time}`);
            setDay(apt.date);
            reload();
          }}
        />
      )}
      {dialog?.kind === 'move' && (
        <BookAppointmentDialog
          move={dialog.apt}
          initialDate={dialog.apt.date}
          onClose={() => setDialog(null)}
          onDone={(apt) => {
            showToast(`Moved ${apt.patientName} to ${apt.doctorName ?? 'the doctor'} at ${apt.time}`);
            setDay(apt.date);
            reload();
          }}
        />
      )}
      {dialog?.kind === 'cancel' && (
        <CancelAppointmentDialog
          appointment={dialog.apt}
          onClose={() => setDialog(null)}
          onDone={() => {
            showToast(`Cancelled ${dialog.apt.patientName}'s appointment`);
            reload();
          }}
        />
      )}
      {dialog?.kind === 'leave' && (
        <AddLeaveDialog
          idPrefix={uid}
          doctors={leaveDoctors}
          initialDoctorId={leaveDoctors.some((d) => d.id === doctorId) ? doctorId : leaveDoctors[0]?.id}
          initialDay={day}
          onClose={() => setDialog(null)}
          onDone={(d) => {
            showToast(`Leave added for ${d.name}`);
            reload();
          }}
          onRemoved={(d) => {
            showToast(`Leave removed for ${d.name}`);
            reload();
          }}
        />
      )}
    </section>
  );
};

/** Cancel an appointment: the reason is kept with it. */
export const CancelAppointmentDialog: React.FC<{ appointment: SchedulingAppointment; onClose(): void; onDone(): void }> = ({ appointment, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [reason, setReason] = useState('');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    const ok = await run('cancel', () => schedulingService.cancelAppointment(appointment.id, reason.trim()));
    if (ok) {
      onDone();
      onClose();
    }
  };
  return (
    <LabDialogShell title="Cancel appointment" icon={<X size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--fs-sm)' }}>
            <strong>{appointment.patientName}</strong> · {appointment.uhid} — {appointment.doctorName ?? 'no doctor'}, {displayDay(appointment.date)} at {appointment.time}
          </p>
          <div>
            <label className="form-label" htmlFor={`${uid}-reason`}>
              Reason *
            </label>
            <input id={`${uid}-reason`} type="text" className="input-field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Patient asked to cancel" />
          </div>
          {error && (
            <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Keep appointment
          </button>
          <button type="submit" className="btn-danger-soft" disabled={!reason.trim() || busy !== null}>
            {busy ? 'Cancelling…' : 'Cancel appointment'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};

interface AddLeaveDialogProps {
  idPrefix: string;
  doctors: SchedulingDoctor[];
  initialDoctorId?: string;
  initialDay: string;
  onClose(): void;
  onDone(doctor: SchedulingDoctor): void;
  /** A leave period was removed from the doctor's list. */
  onRemoved(doctor: SchedulingDoctor): void;
}

/** Add leave to a doctor: bookings in the range move to the waitlist with new times offered. */
const AddLeaveDialog: React.FC<AddLeaveDialogProps> = ({ idPrefix, doctors, initialDoctorId, initialDay, onClose, onDone, onRemoved }) => {
  const { busy, error, run } = useErAction();
  const [doctorId, setDoctorId] = useState(initialDoctorId ?? '');
  // Leave removed in this dialog, so the list and the next add use the saved list, not the one the page loaded.
  const [saved, setSaved] = useState<Record<string, SchedulingLeave[]>>({});
  const [from, setFrom] = useState(initialDay);
  const [to, setTo] = useState(initialDay);
  const [reason, setReason] = useState('');
  const found = doctors.find((d) => d.id === doctorId);
  const doctor = found && saved[found.id] ? { ...found, leave: saved[found.id] } : found;
  const valid = !!doctor && !!from && !!to && to >= from;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctor || !valid) return;
    const result = await run('leave', () =>
      schedulingService.setDoctorProfile(doctor.id, {
        leave: [...doctor.leave.map((l) => ({ from: l.from, to: l.to, reason: l.reason })), { from, to, ...(reason.trim() ? { reason: reason.trim() } : {}) }]
      })
    );
    if (result) {
      onDone(doctor);
      onClose();
    }
  };

  return (
    <LabDialogShell title="Add leave" icon={<CalendarOff size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="modal-body">
          <div>
            <label className="form-label" htmlFor={`${idPrefix}-leave-doctor`}>
              Doctor *
            </label>
            <select id={`${idPrefix}-leave-doctor`} className="form-select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="cols-2" style={{ gap: 12 }}>
            <div>
              <label className="form-label" htmlFor={`${idPrefix}-leave-from`}>
                From *
              </label>
              <input id={`${idPrefix}-leave-from`} type="date" className="input-field" value={from} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value); }} />
            </div>
            <div>
              <label className="form-label" htmlFor={`${idPrefix}-leave-to`}>
                To *
              </label>
              <input id={`${idPrefix}-leave-to`} type="date" className="input-field" min={from} value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${idPrefix}-leave-reason`}>
              Reason
            </label>
            <input id={`${idPrefix}-leave-reason`} type="text" className="input-field" maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Medical conference" />
          </div>
          <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)' }}>
            Bookings in these days are moved to the waitlist, and new times are offered.
          </p>
          {doctor && (
            <div>
              <span className="form-label">{doctor.name}'s leave</span>
              <LeaveList
                doctor={doctor}
                leave={doctor.leave}
                onChanged={(leave) => {
                  setSaved((m) => ({ ...m, [doctor.id]: leave }));
                  onRemoved(doctor);
                }}
              />
            </div>
          )}
          {error && (
            <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!valid || busy !== null}>
            {busy ? 'Saving…' : 'Add leave'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
