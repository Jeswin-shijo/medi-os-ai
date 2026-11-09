import React from 'react';
import { AlertTriangle, CalendarClock, Clock } from 'lucide-react';
import type { DischargeQueueRow } from '../../types';
import { useNow } from '../../hooks/useNow';
import { dayAndTime } from '../../utils/beds';
import { displayDay } from '../../utils/clinicDate';
import { timeLeft } from '../../utils/coordinator';
import { KIND_LABEL, STATUS_LABEL, STATUS_PILL, waitingLabel } from '../../utils/discharge';
import { tableMin } from '../../utils/layout';
import { MeterBar } from '../beds/charts/MeterBar';

interface DischargeQueueTableProps {
  /** null while the overview loads. */
  rows: DischargeQueueRow[] | null;
  error: string | null;
  /** Shown with the error when the first load failed. */
  onRetry(): void;
  selectedId: string | null;
  onSelect(row: DischargeQueueRow): void;
  title: string;
  hint: string;
  /** What an empty list says. */
  empty: string;
  /** Under the heading, above the table: the Queue tab's filters. */
  toolbar?: React.ReactNode;
  /** The Queue tab: a row with no order shows its target day, and Change target when this is given (doctor, admin). */
  showTarget?: boolean;
  onChangeTarget?(row: DischargeQueueRow): void;
}

/**
 * The clock cell. With an order whose window is open, the time left on the order-to-leaving clock (`leaveDueAt` is real
 * time); with a window still to open, when it opens (clinic clock); with no order, where the target day stands.
 */
const ClockCell: React.FC<{ row: DischargeQueueRow; now: number; showTarget?: boolean; onChangeTarget?(row: DischargeQueueRow): void }> = ({ row, now, showTarget, onChangeTarget }) => {
  if (!row.orderId) {
    const pill = (
      <span className={`status-pill sm ${STATUS_PILL[row.status]}`} data-tip={row.status === 'overdue' ? `Target was ${displayDay(row.targetDay)}` : undefined}>
        {STATUS_LABEL[row.status]}
      </span>
    );
    if (!showTarget) return pill;
    return (
      <span className="dis-target">
        {pill}
        <span className="er-sub">Target {displayDay(row.targetDay)}</span>
        {onChangeTarget && (
          <button
            type="button"
            className="btn-secondary btn-sm"
            onClick={(e) => {
              // The row selects its plan; this button only opens the dialog.
              e.stopPropagation();
              onChangeTarget(row);
            }}
          >
            <CalendarClock size={13} aria-hidden="true" /> Change target
            <span className="sr-only"> for {row.patient.name}</span>
          </button>
        )}
      </span>
    );
  }
  if (row.windowOpen === false && row.windowAt) return <span className="er-left">Opens {dayAndTime(row.windowAt)}</span>;
  if (!row.leaveDueAt) return <span className="er-ok">—</span>;
  const left = timeLeft(row.leaveDueAt, now);
  return (
    <span className={left.late ? 'er-late' : 'ph-due'} data-tip="Order to leaving">
      {left.late ? <AlertTriangle size={13} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
      {left.text}
    </span>
  );
};

/** "Today and tomorrow" and the Queue tab: who is going, how far the checklist has come, what it waits on, and the clock. */
export const DischargeQueueTable: React.FC<DischargeQueueTableProps> = ({ rows, error, onRetry, selectedId, onSelect, title, hint, empty, toolbar, showTarget, onChangeTarget }) => {
  // The clock moves with real time, not only with data.
  const now = useNow();
  return (
    <section className="medios-card bagent-card dis-queue" aria-label={title}>
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">{title}</h3>
          <span className="bagent-hint">{hint}</span>
        </div>
        {rows && <span className="bagent-hint">{rows.length === 1 ? '1 patient' : `${rows.length} patients`}</span>}
      </div>
      {toolbar}
      {!rows ? (
        error ? (
          <p className="data-empty" role="alert">
            {error}{' '}
            <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
              Try again
            </button>
          </p>
        ) : (
          <p className="data-empty">Loading the discharges…</p>
        )
      ) : rows.length === 0 ? (
        <p className="data-empty">{empty}</p>
      ) : (
        <div className="table-scroll" style={tableMin(560)}>
          <table className="data-table er-table dis-table">
            <thead>
              <tr>
                <th scope="col">Patient</th>
                <th scope="col">Bed</th>
                <th scope="col">Type</th>
                <th scope="col">Checklist</th>
                <th scope="col">Waiting on</th>
                <th scope="col">Clock</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const selected = r.planId === selectedId;
                const late = !!r.orderId && r.windowOpen !== false && !!r.leaveDueAt && timeLeft(r.leaveDueAt, now).late;
                return (
                  <tr key={r.planId} className={`er-row${selected ? ' selected' : ''}${late ? ' is-late' : ''}`} onClick={() => onSelect(r)}>
                    <td>
                      <button
                        type="button"
                        className="er-select"
                        aria-pressed={selected}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(r);
                        }}
                      >
                        <span className="er-name">{r.patient.name}</span>
                        <span className="er-sub">{r.doctor || r.patient.uhid}</span>
                      </button>
                    </td>
                    <td>
                      <span className="dis-bed">{r.bedLabel}</span>
                      <span className="er-sub lab-block">{r.wardName}</span>
                    </td>
                    <td>{r.kind ? KIND_LABEL[r.kind] : <span className="er-ok">—</span>}</td>
                    <td>
                      {r.required > 0 ? (
                        <span className={`dis-progress${r.done >= r.required ? ' is-done' : ''}`}>
                          <MeterBar value={r.done} max={r.required} tone="ok" label={`${r.done} of ${r.required} checklist lines done`} />
                          <span className="dis-progress-n">
                            {r.done}/{r.required}
                          </span>
                        </span>
                      ) : (
                        <span className="er-ok">—</span>
                      )}
                    </td>
                    <td className="dis-waiting">
                      {r.waitingOn === null ? (
                        <span className="status-pill sm green">{STATUS_LABEL.ready}</span>
                      ) : (
                        <span className={`status-pill sm ${r.orderId ? 'orange' : STATUS_PILL[r.status]}`}>{waitingLabel(r.waitingKey, r.waitingOn)}</span>
                      )}
                      {r.waitingDetail && <span className="er-sub lab-block">{r.waitingDetail}</span>}
                    </td>
                    <td>
                      <ClockCell row={r} now={now} showTarget={showTarget} onChangeTarget={onChangeTarget} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
