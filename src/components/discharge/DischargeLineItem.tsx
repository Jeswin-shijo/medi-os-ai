import React from 'react';
import { Circle, CircleAlert, CircleCheck, CircleMinus, FileText } from 'lucide-react';
import type { DischargeLabRequestRow, DischargeLine, DischargeLineState, DischargeOrderView } from '../../types';
import { dayAndTime } from '../../utils/beds';
import { LINE_STATE_LABEL, LINE_STATE_PILL, OWNER_LABEL, canAdminDischarge, canOrderDischarge, canTick } from '../../utils/discharge';
import { canReadPharmacy } from '../../utils/pharmacy';
import { canReadRevenue } from '../../utils/revenue';
import { ActionError } from './DischargeActionError';

const LINE_ICON: Record<DischargeLineState, React.ReactNode> = {
  done: <CircleCheck size={16} aria-hidden="true" />,
  waiting: <Circle size={16} aria-hidden="true" />,
  'not-needed': <CircleMinus size={16} aria-hidden="true" />,
  'needs-person': <CircleAlert size={16} aria-hidden="true" />
};

/** Who did it and when, as the panel's second line: "Dr. Shajin, 09:06 AM". */
const doneBy = (line: DischargeLine): string => [line.by?.name, line.at ? dayAndTime(line.at) : ''].filter(Boolean).join(', ');

/** What the line's buttons do; the panel runs each one and shows its refusal on this line. */
export interface LineHandlers {
  onTick(state: 'done' | 'not-needed'): void;
  onFollowUpLater(requestId: string): void;
  /** Body handed over: the receiver dialog. */
  onBodyHandover(): void;
  /** The admin's "Mark done (no bill)", for a stay Revenue never billed. */
  onOverride(): void;
  onOpenBill(): void;
  onOpenPharmacy(): void;
  onOpenFollowUps(): void;
  /** The summary editor (read only for those who cannot sign, and once signed). */
  onOpenSummary(): void;
  /** Read the panel again: the summary may have been drafted since. */
  onCheckSummary(): void;
}

interface LineItemProps {
  line: DischargeLine;
  order: DischargeOrderView;
  labRequests: DischargeLabRequestRow[];
  /** The order's summary is drafted: the summary line can open it. */
  hasSummary: boolean;
  role: string;
  /** The order is in progress: lines can still change. */
  open: boolean;
  busy: string | null;
  /** The refusal of this line's action (or of Follow up later, on the Lab line). */
  error: string | null;
  /** The bill line's "Settle last" hint: another agent's line still waits (design 4.5; a hint, not a rule). */
  settleLast: boolean;
  handlers: LineHandlers;
}

/** One line: its state, owner and short text, and the action this person can take on it. */
export const LineItem: React.FC<LineItemProps> = ({ line, order, labRequests, hasSummary, role, open, busy, error, settleLast, handlers }) => {
  const settled = line.state === 'done' || line.state === 'not-needed';
  const who = settled ? doneBy(line) : '';
  const text = [line.detail, who].filter(Boolean).join(' · ');
  const tickable = open && !settled && canTick(role, line.key);
  return (
    <li className={`dis-line is-${line.state}`}>
      <span className="dis-line-icon">{LINE_ICON[line.state]}</span>
      <div className="dis-line-main">
        <span className="dis-line-name">
          {line.label}
          {line.rule === 'S' && <span className="er-hint"> · never blocks</span>}
          {line.rule === 'O' && <span className="er-hint"> · optional</span>}
        </span>
        <span className="er-sub">
          {OWNER_LABEL[line.owner]}
          {text ? ` · ${text}` : ''}
        </span>
        {line.key === 'body-handover' && order.bodyReceiver && (
          <span className="er-sub">
            Received by {order.bodyReceiver.name} ({order.bodyReceiver.relationship})
          </span>
        )}
        {line.note && <span className="er-sub dis-line-note">Note: {line.note}</span>}
        {line.key === 'bill' && open && !settled && settleLast && (
          <span className="dis-settle">
            <span className="status-pill sm gray">Settle last</span>
            <span className="er-sub">Settle once the other lines are done.</span>
          </span>
        )}
        {line.key === 'lab' && labRequests.length > 0 && <LabRequests requests={labRequests} canOrder={open && canOrderDischarge(role)} busy={busy} onFollowUpLater={handlers.onFollowUpLater} />}
        {line.key === 'summary' ? (
          <SummaryActions line={line} hasSummary={hasSummary} role={role} open={open} busy={busy} onOpen={handlers.onOpenSummary} onCheck={handlers.onCheckSummary} />
        ) : (
          <LineActions line={line} order={order} role={role} open={open} tickable={tickable} busy={busy} handlers={handlers} />
        )}
        <ActionError error={error} />
      </div>
      <span className={`status-pill sm ${LINE_STATE_PILL[line.state]}`}>{LINE_STATE_LABEL[line.state]}</span>
    </li>
  );
};

/** The Lab requests on the stay: tests still waiting, a critical result to acknowledge, or put off as "follow up later". */
const LabRequests: React.FC<{ requests: DischargeLabRequestRow[]; canOrder: boolean; busy: string | null; onFollowUpLater(id: string): void }> = ({ requests, canOrder, busy, onFollowUpLater }) => (
  <ul className="dis-lab">
    {requests.map((r) => (
      <li key={r.id} className="dis-lab-row">
        <span className="lab-num">{r.number}</span>
        <span className="er-sub">{r.waiting === 0 ? 'All results in' : `${r.waiting} test${r.waiting === 1 ? '' : 's'} waiting`}</span>
        {r.critical && <span className="status-pill sm red">Critical result to acknowledge</span>}
        {r.followUpLater && <span className="status-pill sm gray">Follow up later</span>}
        {canOrder && r.waiting > 0 && !r.critical && !r.followUpLater && (
          <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => onFollowUpLater(r.id)}>
            {busy === `lab:${r.id}` ? 'Saving…' : 'Follow up later'}
          </button>
        )}
      </li>
    ))}
  </ul>
);

interface LineActionsProps {
  line: DischargeLine;
  order: DischargeOrderView;
  role: string;
  open: boolean;
  tickable: boolean;
  busy: string | null;
  handlers: LineHandlers;
}

interface SummaryActionsProps {
  line: DischargeLine;
  hasSummary: boolean;
  role: string;
  open: boolean;
  busy: string | null;
  onOpen(): void;
  onCheck(): void;
}

/**
 * The summary line: Open summary for a doctor or an admin while it waits to be signed, else View summary (any reader,
 * signed or not, and after the patient has left). Opening never drafts it (Task 10 M7, R63): until the background
 * draft, or the one-minute pass, has saved it, the line says so, and Check again reads the panel again.
 */
const SummaryActions: React.FC<SummaryActionsProps> = ({ line, hasSummary, role, open, busy, onOpen, onCheck }) => {
  const canSign = canOrderDischarge(role);
  if (!hasSummary) {
    if (!open || line.state === 'done') return null;
    return (
      <>
        <span className="er-sub">The summary is being drafted. It shows here once it is ready.</span>
        <div className="er-actions dis-line-actions">
          <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={onCheck}>
            Check again
          </button>
        </div>
      </>
    );
  }
  const toSign = canSign && open && line.state !== 'done';
  return (
    <div className="er-actions dis-line-actions">
      <button type="button" className={toSign ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'} disabled={busy !== null} onClick={onOpen}>
        <FileText size={13} aria-hidden="true" /> {toSign ? 'Open summary' : 'View summary'}
      </button>
    </div>
  );
};

/**
 * What this person can do on a line still open: a hand line marked done (Body handed over through its receiver
 * dialog); a take-home or follow-up line marked not needed; Open in Pharmacy, Open bill and the admin's no-bill
 * override. The summary line has its own (SummaryActions).
 */
const LineActions: React.FC<LineActionsProps> = ({ line, order, role, open, tickable, busy, handlers }) => {
  if (!open || line.state === 'done' || line.state === 'not-needed') return null;
  const buttons: React.ReactNode[] = [];
  const saving = busy === line.key;
  const idle = busy === null;
  if (line.key === 'take-home' && order.takeHomeOrderIds.length > 0 && canReadPharmacy(role)) {
    buttons.push(
      <button key="pharmacy" type="button" className="btn-secondary btn-sm" disabled={!idle} onClick={handlers.onOpenPharmacy}>
        Open in Pharmacy
      </button>
    );
  }
  if (line.key === 'bill' && canReadRevenue(role)) {
    buttons.push(
      <button key="bill" type="button" className="btn-secondary btn-sm" disabled={!idle} onClick={handlers.onOpenBill}>
        {saving ? 'Opening…' : 'Open bill'}
      </button>
    );
  }
  if (line.key === 'bill' && line.state === 'needs-person' && canAdminDischarge(role)) {
    buttons.push(
      <button key="override" type="button" className="btn-secondary btn-sm" disabled={!idle} onClick={handlers.onOverride}>
        Mark done (no bill)
      </button>
    );
  }
  if (tickable && line.key === 'body-handover') {
    buttons.push(
      <button key="tick" type="button" className="btn-primary btn-sm" disabled={!idle} onClick={handlers.onBodyHandover}>
        Mark done
      </button>
    );
  } else if (tickable && (line.key === 'take-home' || line.key === 'follow-up')) {
    // The doctor's choice instead of ordering: once medicines are ordered or a follow-up is booked, a change of mind
    // goes through Pharmacy or Scheduling, so the choice is not offered (it would also cancel the ordered medicines).
    const nothingOrdered = line.key === 'take-home' ? order.takeHomeOrderIds.length === 0 : !order.followUp;
    // A follow-up was booked, yet the line waits: Scheduling no longer has it booked (missed, completed, or gone). The
    // order keeps that booking, so the doctor can still say none is needed, or look at it in Follow-ups.
    const followUpLost = line.key === 'follow-up' && !!order.followUp;
    if (nothingOrdered || followUpLost) {
      buttons.push(
        <button key="tick" type="button" className="btn-secondary btn-sm" disabled={!idle} onClick={() => handlers.onTick('not-needed')}>
          {saving ? 'Saving…' : line.key === 'take-home' ? 'No take-home medicines' : 'No follow-up needed'}
        </button>
      );
    }
    if (followUpLost) {
      buttons.push(
        <button key="follow-ups" type="button" className="btn-secondary btn-sm" disabled={!idle} onClick={handlers.onOpenFollowUps}>
          Open Follow-ups
        </button>
      );
    }
  } else if (tickable) {
    buttons.push(
      <button key="tick" type="button" className="btn-primary btn-sm" disabled={!idle} onClick={() => handlers.onTick('done')}>
        {saving ? 'Saving…' : 'Mark done'}
      </button>
    );
  }
  return buttons.length ? <div className="er-actions dis-line-actions">{buttons}</div> : null;
};
