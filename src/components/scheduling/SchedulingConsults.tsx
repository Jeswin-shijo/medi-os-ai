import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Check, Pencil, Send, ThumbsUp, X } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SchedulingConsult, SchedulingDoctor } from '../../types';
import { tableMin } from '../../utils/layout';
import { CONSULT_STATUS_LABEL, PRIORITY_LABEL, PRIORITY_TONE, canClinicalScheduling, minutesToLabel } from '../../utils/scheduling';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';
import { ReasonDialog } from './ReasonDialog';
import { RequestConsultDialog } from './RequestConsultDialog';

const TICK_MS = 30_000;
const STATUS_TONE: Record<SchedulingConsult['status'], string> = { paged: 'orange', accepted: 'blue', seen: 'green', cancelled: 'red' };
const RANK = { stat: 0, urgent: 1, routine: 2 } as const;

/** Time left to see the patient, against the real-time due moment. */
const timeLeft = (dueAt: string, nowMs: number): { text: string; late: boolean } => {
  const mins = Math.round((Date.parse(dueAt) - nowMs) / 60_000);
  return mins >= 0 ? { text: `${minutesToLabel(mins)} left`, late: false } : { text: `${minutesToLabel(-mins)} overdue`, late: true };
};

interface SchedulingConsultsProps {
  version: number;
  onChanged(): void;
}

/** Open consults with the time left, then Accept, Seen, Re-page and Cancel. */
export const SchedulingConsults: React.FC<SchedulingConsultsProps> = ({ version, onChanged }) => {
  const { user, showToast } = useApp();
  const role = user?.role ?? '';
  const isAdmin = role === 'admin';
  const canAct = canClinicalScheduling(role);
  const { busy, error: actionError, run } = useErAction();

  const [showAll, setShowAll] = useState(false);
  // The Open view asks the server for paged and accepted consults, so an old open one is never cut off by a newest-200 limit.
  const [rows, setRows] = useState<SchedulingConsult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [dialog, setDialog] = useState<{ kind: 'request' } | { kind: 'cancel'; consult: SchedulingConsult } | { kind: 'repage'; consult: SchedulingConsult } | null>(null);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), TICK_MS);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let alive = true;
    schedulingService
      .consults(showAll ? undefined : 'open')
      .then((r) => {
        if (!alive) return;
        setRows(r);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [version, tries, showAll]);

  const reload = useCallback(() => {
    setTries((n) => n + 1);
    onChanged();
  }, [onChanged]);

  const open = useMemo(() => (rows ?? []).filter((c) => c.status === 'paged' || c.status === 'accepted'), [rows]);
  const visible = useMemo(() => {
    const list = showAll ? [...(rows ?? [])] : [...open];
    const live = (c: SchedulingConsult) => (c.status === 'paged' || c.status === 'accepted' ? 0 : 1);
    return list.sort((a, b) => live(a) - live(b) || RANK[a.priority] - RANK[b.priority] || a.dueAt.localeCompare(b.dueAt));
  }, [rows, open, showAll]);

  const act = async (c: SchedulingConsult, kind: 'accept' | 'seen') => {
    const saved = await run(`${kind}-${c.id}`, () => (kind === 'accept' ? schedulingService.acceptConsult(c.id) : schedulingService.seenConsult(c.id)));
    if (saved) {
      showToast(kind === 'accept' ? `${c.number} accepted` : `${c.number} marked seen`);
      reload();
    }
  };

  return (
    <section className="medios-card bagent-card sch-card" aria-label="Consults">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Consults</h3>
          <span className="bagent-hint">{rows ? `${open.length} open` : 'Loading…'}</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="sch-seg" role="group" aria-label="Which consults">
            <button type="button" aria-pressed={!showAll} onClick={() => setShowAll(false)}>
              Open
            </button>
            <button type="button" aria-pressed={showAll} onClick={() => setShowAll(true)}>
              All
            </button>
          </div>
          {canAct && (
            <button type="button" className="btn-primary btn-sm" onClick={() => setDialog({ kind: 'request' })}>
              <Send size={14} /> Request consult
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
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
      ) : visible.length === 0 ? (
        <p className="data-empty">No open consults.</p>
      ) : (
        <div className="table-scroll sch-sched-wrap" style={tableMin(820)}>
          <table className="data-table lab-table">
            <thead>
              <tr>
                {canAct && <th scope="col">Actions</th>}
                <th scope="col">Consult</th>
                <th scope="col">Patient</th>
                <th scope="col">Paged to</th>
                <th scope="col">Time left</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((c) => {
                const live = c.status === 'paged' || c.status === 'accepted';
                const left = live ? timeLeft(c.dueAt, nowMs) : null;
                const mine = c.requestedBy.id === user?.id || isAdmin;
                return (
                  <tr key={c.id}>
                    {canAct && (
                      <td>
                        {live ? (
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {c.status === 'paged' && (
                              <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => act(c, 'accept')}>
                                <ThumbsUp size={13} /> Accept
                              </button>
                            )}
                            <button type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => act(c, 'seen')}>
                              <Check size={13} /> Seen
                            </button>
                            {mine && (
                              <>
                                <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => setDialog({ kind: 'repage', consult: c })}>
                                  <Pencil size={13} /> Re-page
                                </button>
                                <button type="button" className="btn-danger-soft btn-sm" disabled={busy !== null} onClick={() => setDialog({ kind: 'cancel', consult: c })}>
                                  <X size={13} /> Cancel
                                </button>
                              </>
                            )}
                          </div>
                        ) : (
                          <span className="er-sub">—</span>
                        )}
                      </td>
                    )}
                    <td>
                      <span className="er-name">{c.department}</span>
                      <span className="er-sub lab-block">
                        {c.number} · <span className={`status-pill sm ${PRIORITY_TONE[c.priority]}`}>{PRIORITY_LABEL[c.priority]}</span>
                      </span>
                      <span className="er-sub lab-block" style={{ whiteSpace: 'normal' }}>
                        {c.reason}
                      </span>
                    </td>
                    <td>
                      <span className="er-name">{c.patientName}</span>
                      <span className="er-sub lab-block">{c.patientUhid}</span>
                    </td>
                    <td>
                      {c.pagedTo?.name ?? '—'}
                      <span className="er-sub lab-block">from {c.requestedBy.name}</span>
                    </td>
                    <td>{left ? <span className={left.late ? 'text-red' : ''} style={left.late ? { color: 'var(--red-dark)', fontWeight: 600 } : undefined}>{left.text}</span> : <span className="er-sub">—</span>}</td>
                    <td>
                      <span className={`status-pill sm ${STATUS_TONE[c.status]}`}>{CONSULT_STATUS_LABEL[c.status]}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {dialog?.kind === 'request' && (
        <RequestConsultDialog
          onClose={() => setDialog(null)}
          onDone={(c) => {
            showToast(`${c.number}: ${c.department} paged${c.pagedTo ? ` (${c.pagedTo.name})` : ''}`);
            reload();
          }}
        />
      )}
      {dialog?.kind === 'cancel' && (
        <ReasonDialog
          title="Cancel consult"
          summary={
            <>
              <strong>{dialog.consult.department}</strong> consult for {dialog.consult.patientName} · {dialog.consult.number}
            </>
          }
          keepLabel="Keep consult"
          confirmLabel="Cancel consult"
          maxLength={500}
          submit={(reason) => schedulingService.cancelConsult(dialog.consult.id, reason)}
          onClose={() => setDialog(null)}
          onDone={() => {
            showToast(`${dialog.consult.number} cancelled`);
            reload();
          }}
        />
      )}
      {dialog?.kind === 'repage' && (
        <RepageDialog
          consult={dialog.consult}
          onClose={() => setDialog(null)}
          onDone={() => {
            showToast(`${dialog.consult.number} paged again`);
            reload();
          }}
        />
      )}
    </section>
  );
};

/** Page another doctor of the department; the time left carries on. */
const RepageDialog: React.FC<{ consult: SchedulingConsult; onClose(): void; onDone(): void }> = ({ consult, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [doctors, setDoctors] = useState<SchedulingDoctor[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [userId, setUserId] = useState('');

  useEffect(() => {
    let alive = true;
    schedulingService
      .doctors({ activeOnly: true })
      .then((d) => alive && setDoctors(d.filter((x) => x.departmentCode === consult.departmentCode && x.userId && x.userId !== consult.pagedTo?.id)))
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [consult.departmentCode, consult.pagedTo?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return;
    const ok = await run('repage', () => schedulingService.repageConsult(consult.id, userId));
    if (ok) {
      onDone();
      onClose();
    }
  };

  return (
    <LabDialogShell title="Re-page consult" icon={<Pencil size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--fs-sm)' }}>
            <strong>{consult.department}</strong> consult for {consult.patientName} · {consult.number}. Now with {consult.pagedTo?.name ?? 'no one'}.
          </p>
          {loadError ? (
            <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
              {loadError}
            </p>
          ) : !doctors ? (
            <p className="data-empty" role="status">
              Loading doctors…
            </p>
          ) : doctors.length === 0 ? (
            <p className="data-empty">No other doctor with a login in this department.</p>
          ) : (
            <div>
              <label className="form-label" htmlFor={`${uid}-doctor`}>
                Page *
              </label>
              <select id={`${uid}-doctor`} className="form-select" value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="" disabled>
                  Choose a doctor
                </option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.userId!}>
                    {d.name}
                  </option>
                ))}
              </select>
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
          <button type="submit" className="btn-primary" disabled={!userId || busy !== null}>
            {busy ? 'Paging…' : 'Re-page'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
