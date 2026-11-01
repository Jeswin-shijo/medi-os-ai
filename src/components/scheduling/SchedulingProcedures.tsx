import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Check, ChevronLeft, ChevronRight, Play, Siren, X } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SchedulingBoard, SchedulingProcedure, SchedulingProcedureStatus } from '../../types';
import { clinicNow, displayDate, displayDay, displayTime, isoDay } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
import { PRIORITY_LABEL, PRIORITY_TONE, bumpedNote, PROCEDURE_STATUS_LABEL, canClinicalScheduling, canTeamScheduling } from '../../utils/scheduling';
import { useErAction } from '../er/useErAction';
import { ActivateCathLabDialog } from './ActivateCathLabDialog';
import { BookProcedureDialog } from './BookProcedureDialog';
import { DayCalendar, type DayCalendarBlock, type DayCalendarColumn } from './DayCalendar';
import { ReasonDialog } from './ReasonDialog';

const STATUS_TONE: Record<SchedulingProcedureStatus, string> = {
  requested: 'gray',
  booked: 'blue',
  'in-progress': 'green',
  done: 'green',
  cancelled: 'red',
  'cant-book': 'orange'
};

type StatusFilter = 'open' | SchedulingProcedureStatus | 'all';
const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'open', label: 'Open' },
  { id: 'requested', label: 'Requested' },
  { id: 'booked', label: 'Booked' },
  { id: 'in-progress', label: 'In progress' },
  { id: 'cant-book', label: "Can't book yet" },
  { id: 'done', label: 'Done' },
  { id: 'cancelled', label: 'Cancelled' },
  { id: 'all', label: 'All' }
];
const OPEN: SchedulingProcedureStatus[] = ['requested', 'booked', 'in-progress', 'cant-book'];

const shiftDay = (iso: string, days: number): string => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

/** "09:30 AM" of an ISO time on the clinic calendar. */
const timeOf = (iso: string | null): string => (iso ? displayTime(new Date(iso)) : '—');

/** "Bumped" with the original time and room in the tooltip, on a requested case that an emergency moved. */
const BumpedBadge: React.FC<{ p: SchedulingProcedure }> = ({ p }) => {
  const note = bumpedNote(p);
  return note ? (
    <span className="status-pill sm red" style={{ marginLeft: 6 }} data-tip={note} aria-label={note}>
      Bumped
    </span>
  ) : null;
};

interface SchedulingProceduresProps {
  version: number;
  onChanged(): void;
}

/** Procedure requests by status, the room board for a day, Activate cath lab, and Start, Done and Cancel. */
export const SchedulingProcedures: React.FC<SchedulingProceduresProps> = ({ version, onChanged }) => {
  const { user, showToast } = useApp();
  const role = user?.role ?? '';
  const canRequest = canClinicalScheduling(role);
  const canTeam = canTeamScheduling(role);
  const { busy, error: actionError, run } = useErAction();

  const [day, setDay] = useState(() => isoDay());
  const [filter, setFilter] = useState<StatusFilter>('open');
  const [rows, setRows] = useState<SchedulingProcedure[] | null>(null);
  const [board, setBoard] = useState<SchedulingBoard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [dialog, setDialog] = useState<{ kind: 'book' } | { kind: 'cath' } | { kind: 'cancel'; proc: SchedulingProcedure } | null>(null);

  useEffect(() => {
    let alive = true;
    Promise.all([schedulingService.procedures(), schedulingService.board(day)])
      .then(([r, b]) => {
        if (!alive) return;
        setRows(r);
        setBoard(b);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [day, version, tries]);

  const reload = useCallback(() => {
    setTries((n) => n + 1);
    onChanged();
  }, [onChanged]);

  const visible = useMemo(() => {
    const list = (rows ?? []).filter((p) => (filter === 'all' ? true : filter === 'open' ? OPEN.includes(p.status) : p.status === filter));
    const rank = { stat: 0, urgent: 1, routine: 2 } as const;
    return list.sort((a, b) => rank[a.priority] - rank[b.priority] || (a.start ?? '').localeCompare(b.start ?? '') || a.number.localeCompare(b.number));
  }, [rows, filter]);

  const columns: DayCalendarColumn[] = useMemo(() => (board?.rooms ?? []).map((r) => ({ key: r.key, label: r.name })), [board]);
  const blocks: DayCalendarBlock[] = useMemo(() => {
    const out: DayCalendarBlock[] = [];
    for (const r of board?.rooms ?? []) {
      for (const p of r.bookings) {
        if (!p.start || !p.end || p.status === 'cancelled') continue;
        out.push({ column: r.key, start: p.start, end: p.end, kind: 'procedure', label: `${p.number} · ${p.procedureName} · ${PROCEDURE_STATUS_LABEL[p.status]}`, status: PROCEDURE_STATUS_LABEL[p.status] });
      }
      for (const b of r.blocks) out.push({ column: r.key, start: b.from, end: b.to, kind: 'block', label: b.reason || 'Blocked', status: 'Blocked' });
    }
    return out;
  }, [board]);
  // The grid starts at 7 AM, or earlier when a case (a STAT can start at any hour) begins before that.
  const startHour = useMemo(() => {
    const dayStart = new Date(`${day}T00:00:00`).getTime();
    const earliest = blocks.reduce((m, b) => Math.min(m, Math.floor((new Date(b.start).getTime() - dayStart) / 3_600_000)), 7);
    return Math.max(0, earliest);
  }, [blocks, day]);
  const isToday = day === isoDay();
  const now = clinicNow();

  const act = async (p: SchedulingProcedure, kind: 'start' | 'done') => {
    const saved = await run(`${kind}-${p.id}`, () => (kind === 'start' ? schedulingService.startProcedure(p.id) : schedulingService.finishProcedure(p.id)));
    if (saved) {
      showToast(kind === 'start' ? `${p.number} started` : `${p.number} done`);
      reload();
    }
  };

  const waiting = board?.waiting ?? [];

  return (
    <div className="bagent-grid">
      <section className="medios-card bagent-card sch-card" aria-label="Procedure requests">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Procedure requests</h3>
            <span className="bagent-hint">
              {rows ? `${rows.filter((p) => OPEN.includes(p.status)).length} open` : 'Loading…'}
              {waiting.length > 0 ? ` · ${waiting.length} waiting for a room` : ''}
            </span>
          </div>
          {canRequest && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn-secondary btn-sm" style={{ color: 'var(--red-dark)' }} onClick={() => setDialog({ kind: 'cath' })}>
                <Siren size={14} /> Activate cath lab
              </button>
              <button type="button" className="btn-primary btn-sm" onClick={() => setDialog({ kind: 'book' })}>
                <CalendarPlus size={14} /> Book procedure
              </button>
            </div>
          )}
        </div>

        <div className="sch-seg" role="group" aria-label="Filter by status" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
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
          <p className="data-empty">No procedures here.</p>
        ) : (
          <div className="table-scroll sch-sched-wrap" style={tableMin(760)}>
            <table className="data-table lab-table">
              <thead>
                <tr>
                  <th scope="col">Procedure</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Room and time</th>
                  <th scope="col">Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <span className="er-name">{p.procedureName}</span>
                      <span className="er-sub lab-block">
                        {p.number} · <span className={`status-pill sm ${PRIORITY_TONE[p.priority]}`}>{PRIORITY_LABEL[p.priority]}</span>
                      </span>
                    </td>
                    <td>
                      <span className="er-name">{p.patientName}</span>
                      <span className="er-sub lab-block">{p.patientUhid}</span>
                    </td>
                    <td>
                      {p.roomName && p.start ? (
                        <>
                          <span className="er-name">{p.roomName}</span>
                          <span className="er-sub lab-block">
                            {displayDate(new Date(p.start))} · {timeOf(p.start)}–{timeOf(p.end)}
                          </span>
                        </>
                      ) : (
                        <span className="er-sub">Not planned yet</span>
                      )}
                      {p.team.some((m) => m.unfilled) && <span className="er-sub lab-block">Missing: {p.team.filter((m) => m.unfilled).map((m) => m.roleLabel).join(', ')}</span>}
                    </td>
                    <td>
                      <span className={`status-pill sm ${STATUS_TONE[p.status]}`}>{PROCEDURE_STATUS_LABEL[p.status]}</span>
                      <BumpedBadge p={p} />
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {canTeam && p.status === 'booked' && (
                          <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => act(p, 'start')}>
                            <Play size={13} /> Start
                          </button>
                        )}
                        {canTeam && p.status === 'in-progress' && (
                          <button type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => act(p, 'done')}>
                            <Check size={13} /> Done
                          </button>
                        )}
                        {canRequest && (p.status === 'requested' || p.status === 'booked' || p.status === 'cant-book') && (
                          <button type="button" className="btn-danger-soft btn-sm" disabled={busy !== null} onClick={() => setDialog({ kind: 'cancel', proc: p })}>
                            <X size={13} /> Cancel
                          </button>
                        )}
                        {!(canTeam && (p.status === 'booked' || p.status === 'in-progress')) && !(canRequest && ['requested', 'booked', 'cant-book'].includes(p.status)) && <span className="er-sub">—</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="medios-card bagent-card sch-card" aria-label="Room board">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Room board</h3>
            <span className="bagent-hint">{displayDay(day)}</span>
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
          <button type="button" className="btn-secondary btn-sm" onClick={() => setDay(isoDay())} disabled={isToday}>
            Today
          </button>
        </div>
        {board === null ? (
          <p className="data-empty" role="status">
            Loading…
          </p>
        ) : (
          <DayCalendar columns={columns} blocks={blocks} day={day} startHour={startHour} endHour={24} nowMinutes={isToday ? now.getHours() * 60 + now.getMinutes() : null} label="Room board" emptyText="No rooms to show." />
        )}
        {waiting.length > 0 && (
          <div>
            <h4 className="card-title" style={{ fontSize: 'var(--fs-sm)', marginBottom: 6 }}>
              Waiting for a room
            </h4>
            <ul className="sch-conflicts">
              {waiting.map((p) => (
                <li key={p.id} className="sch-conflict">
                  <span>
                    <strong>{p.procedureName}</strong> · {p.patientName} · {p.number}{' '}
                    <span className={`status-pill sm ${STATUS_TONE[p.status]}`}>{PROCEDURE_STATUS_LABEL[p.status]}</span>
                    <BumpedBadge p={p} />
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {dialog?.kind === 'book' && (
        <BookProcedureDialog
          onClose={() => setDialog(null)}
          onDone={(p, testsNote) => {
            showToast(testsNote ? `${p.number} booked. ${testsNote}` : `${p.number} requested: ${p.procedureName}`);
            reload();
          }}
        />
      )}
      {dialog?.kind === 'cath' && (
        <ActivateCathLabDialog
          onClose={() => setDialog(null)}
          onDone={(p) => {
            showToast(`Cath lab activated: ${p.number}`);
            reload();
          }}
        />
      )}
      {dialog?.kind === 'cancel' && (
        <ReasonDialog
          title="Cancel procedure"
          summary={
            <>
              <strong>{dialog.proc.procedureName}</strong> · {dialog.proc.patientName} · {dialog.proc.number}
            </>
          }
          keepLabel="Keep procedure"
          confirmLabel="Cancel procedure"
          submit={(reason) => schedulingService.cancelProcedure(dialog.proc.id, reason)}
          onClose={() => setDialog(null)}
          onDone={() => {
            showToast(`${dialog.proc.number} cancelled`);
            reload();
          }}
        />
      )}
    </div>
  );
};
