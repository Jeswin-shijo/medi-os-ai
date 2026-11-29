import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck, PhoneCall, Search } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { useCallRunner } from '../../hooks/useCallRunner';
import { callAgentService, schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SchedulingWaitItem } from '../../types';
import { canUseCallAgent } from '../../utils/callAgent';
import { tableMin } from '../../utils/layout';
import { PRIORITY_LABEL, PRIORITY_TONE, canBookScheduling } from '../../utils/scheduling';
import { useErAction } from '../er/useErAction';
import { ReasonDialog } from './ReasonDialog';

const REASON_LABEL: Record<string, string> = {
  'doctor-leave': 'Doctor on leave',
  bumped: 'Bumped',
  'earlier-wanted': 'Wants an earlier time',
  'patient-request': 'Patient asked to change',
  'no-slot': 'No slot was free'
};
const reasonLabel = (r: string): string => REASON_LABEL[r] ?? (r ? r.charAt(0).toUpperCase() + r.slice(1).replace(/-/g, ' ') : '—');

/** One time, from an appointment slot ({date, time}) or a procedure slot ({start, room}). */
const slotText = (o: Record<string, unknown> | undefined): string => {
  if (!o) return '—';
  if (typeof o.start === 'string') {
    const d = new Date(o.start);
    const when = Number.isNaN(d.getTime()) ? o.start : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });
    return o.room ? `${when}, ${String(o.roomName ?? o.room)}` : when;
  }
  const day = typeof o.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.date) ? new Date(`${o.date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : o.date;
  return [day, o.time].filter(Boolean).join(', ') || '—';
};

interface Props {
  version: number;
  onChanged(): void;
}

/** Appointments and procedures that need a new time, each with offered times a person books after speaking to the patient. */
export const SchedulingWaitlist: React.FC<Props> = ({ version, onChanged }) => {
  const { user, showToast } = useApp();
  const role = user?.role ?? '';
  const canAct = canBookScheduling(role);
  const { busy, error: actionError, run } = useErAction();
  const [rows, setRows] = useState<SchedulingWaitItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [callsOn, setCallsOn] = useState(false);
  const [cancelFor, setCancelFor] = useState<SchedulingWaitItem | null>(null);
  const [calling, setCalling] = useState<string | null>(null);
  const runCall = useCallRunner(() => setTries((n) => n + 1));

  useEffect(() => {
    let alive = true;
    schedulingService
      .waitlist('open')
      .then((r) => {
        if (!alive) return;
        setRows(r);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [version, tries]);

  // Call patient shows only when the call agent is switched on (not "off") and this role may use it.
  useEffect(() => {
    if (!canUseCallAgent(role)) return;
    let alive = true;
    callAgentService
      .getConfig()
      .then((c) => alive && setCallsOn(c.provider !== 'none'))
      .catch(() => alive && setCallsOn(false));
    return () => {
      alive = false;
    };
  }, [role]);

  const reload = useCallback(() => {
    setTries((n) => n + 1);
    onChanged();
  }, [onChanged]);

  const sorted = useMemo(() => {
    const rank = { stat: 0, urgent: 1, routine: 2 } as const;
    return [...(rows ?? [])].sort((a, b) => rank[a.priority] - rank[b.priority] || a.createdAt.localeCompare(b.createdAt));
  }, [rows]);

  const book = async (item: SchedulingWaitItem, index: number) => {
    const saved = await run(`book-${item.id}-${index}`, () => schedulingService.bookOffered(item.id, index));
    if (saved) {
      showToast(`${item.patientName} booked for ${slotText(item.offered[index])}`, 'success');
      reload();
    } else {
      setTries((n) => n + 1); // a taken time refreshes the offers
    }
  };
  // The existing confirmation call on the item's own appointment; if the patient asks for another time, that same appointment moves.
  const callPatient = async (item: SchedulingWaitItem) => {
    if (calling) return;
    setCalling(item.id);
    try {
      await runCall(() => callAgentService.confirmAppointment(item.refId));
    } finally {
      setCalling(null);
    }
  };
  const find = async (item: SchedulingWaitItem) => {
    const saved = await run(`find-${item.id}`, () => schedulingService.findOtherTimes(item.id));
    if (saved) reload();
  };

  return (
    <section className="medios-card bagent-card sch-card" aria-label="Waitlist">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Waitlist</h3>
          <span className="bagent-hint">{rows ? `${rows.length} waiting for a new time` : 'Loading…'}</span>
        </div>
      </div>
      <p className="co-note">Nothing moves by itself. Speak to the patient, then book one of the offered times.</p>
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
        <p className="data-empty">Nobody is waiting for a new time.</p>
      ) : (
        <div className="table-scroll" style={tableMin(900)}>
          <table className="data-table lab-table">
            <thead>
              <tr>
                <th scope="col">Patient</th>
                <th scope="col">Why</th>
                <th scope="col">Was</th>
                <th scope="col">Offered times</th>
                {canAct && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {sorted.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.patientName}</strong>
                    <div className="bagent-hint">
                      {item.patientUhid} · {item.kind === 'procedure' ? 'Procedure' : 'Appointment'}
                    </div>
                  </td>
                  <td>
                    <span className="status-pill sm gray">{reasonLabel(item.reason)}</span>{' '}
                    {item.priority !== 'routine' && <span className={`status-pill sm ${PRIORITY_TONE[item.priority]}`}>{PRIORITY_LABEL[item.priority]}</span>}
                  </td>
                  <td>{slotText(item.original)}</td>
                  <td>
                    {item.offered.length === 0 ? (
                      <span className="bagent-hint">No time found yet</span>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {item.offered.map((o, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span>{slotText(o)}</span>
                            {canAct && (
                              <button type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => void book(item, i)}>
                                <CalendarCheck size={13} /> Book offered
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  {canAct && (
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => void find(item)}>
                          <Search size={13} /> Find another
                        </button>
                        {callsOn && item.kind === 'appointment' && item.reason !== 'no-slot' && (
                          <button type="button" className="btn-secondary btn-sm" disabled={calling !== null} onClick={() => void callPatient(item)}>
                            <PhoneCall size={13} /> Call patient
                          </button>
                        )}
                        <button type="button" className="btn-danger-soft btn-sm" disabled={busy !== null} onClick={() => setCancelFor(item)}>
                          Cancel booking
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cancelFor && (
        <ReasonDialog
          title="Cancel booking"
          summary={`Cancel the ${cancelFor.kind} for ${cancelFor.patientName}? It leaves the waitlist.`}
          keepLabel="Keep it"
          confirmLabel="Cancel booking"
          submit={(reason) => schedulingService.cancelWaiting(cancelFor.id, reason)}
          onClose={() => setCancelFor(null)}
          onDone={() => {
            showToast('Booking cancelled', 'success');
            reload();
          }}
        />
      )}
    </section>
  );
};
