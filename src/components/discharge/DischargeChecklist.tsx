import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Circle, CircleAlert, CircleCheck, CircleMinus, Clock, Play } from 'lucide-react';
import { dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DischargeCompletionKind, DischargeDetail, DischargeLabRequestRow, DischargeLine, DischargeLineState, DischargeOrderView, DischargePlanView, DischargeQueueRow } from '../../types';
import { useNow } from '../../hooks/useNow';
import { dayAndTime } from '../../utils/beds';
import { displayDay } from '../../utils/clinicDate';
import { timeLeft } from '../../utils/coordinator';
import {
  KIND_LABEL,
  LINE_STATE_LABEL,
  LINE_STATE_PILL,
  OWNER_LABEL,
  STATUS_LABEL,
  STATUS_PILL,
  canAdminDischarge,
  canLeaveDischarge,
  canOrderDischarge,
  canTick,
  canWardDischarge
} from '../../utils/discharge';
import { canReadPharmacy } from '../../utils/pharmacy';
import { canReadRevenue } from '../../utils/revenue';
import { MeterBar } from '../beds/charts/MeterBar';
import { useErAction } from '../er/useErAction';
import { ReasonDialog } from '../scheduling/ReasonDialog';

/** Changes elsewhere settle for this long before the panel reloads; a burst of events costs one request. */
const RELOAD_MS = 300;

/** The order section's heading, by how the stay goes (or went): a Left without discharge shows as itself. */
const ORDER_TITLE: Record<DischargeCompletionKind, string> = {
  home: 'Home discharge',
  transfer: 'Transfer to another hospital',
  'against-advice': 'Discharge against advice',
  died: 'Death',
  'left-without-discharge': 'Left without discharge'
};

/** Patient left (Body released for a death) can be pressed: the order is Ready and, unless a death, its gate pass is printed. */
const mayLeaveOf = (detail: DischargeDetail): boolean => {
  const o = detail.order;
  return !!o && o.state === 'ready' && (o.kind === 'died' || !!o.gatePass);
};

/** An action's refusal, shown beside the button that was pressed. */
const ActionError: React.FC<{ error: string | null }> = ({ error }) =>
  error ? (
    <p className="er-error" role="alert">
      {error}
    </p>
  ) : null;

const CONDITION_LABEL: Record<string, string> = { improved: 'Improved', stable: 'Stable', unchanged: 'Unchanged', deteriorated: 'Deteriorated' };

const LINE_ICON: Record<DischargeLineState, React.ReactNode> = {
  done: <CircleCheck size={16} aria-hidden="true" />,
  waiting: <Circle size={16} aria-hidden="true" />,
  'not-needed': <CircleMinus size={16} aria-hidden="true" />,
  'needs-person': <CircleAlert size={16} aria-hidden="true" />
};

interface DischargeChecklistProps {
  planId: string;
  /** The plan's queue row when it is in the list: the header shows at once while the panel loads. */
  row: DischargeQueueRow | null;
  role: string;
  /** Bumps when something that ticks the lines changes (useDischarge's eventVersion): the panel reloads. */
  version: number;
  /** Takes focus when a plan is selected, and after an action that moves the work on. */
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  /** After a change of this person's own: reload the overview. */
  onChanged(): void;
}

/** "Order to leaving: 50 min left" (`dueAt` is real time). */
const ClockLine: React.FC<{ label: string; dueAt: string; now: number }> = ({ label, dueAt, now }) => {
  const left = timeLeft(dueAt, now);
  return (
    <p className="dis-clock">
      <span className="dis-clock-label">{label}</span>
      <span className={left.late ? 'er-late' : 'ph-due'}>
        {left.late ? <AlertTriangle size={13} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />}
        {left.text}
      </span>
    </p>
  );
};

/** Who did it and when, as the panel's second line: "Dr. Shajin, 09:06 AM". */
const doneBy = (line: DischargeLine): string => [line.by?.name, line.at ? dayAndTime(line.at) : ''].filter(Boolean).join(', ');

/**
 * The checklist panel of one plan (layout A, beside the queue): the patient, the order and its clock, each line with its
 * owner, state and action, then the gate pass and the way out (Patient left, or Body released for a death). Every
 * change answers with the plan's DischargeDetail (R48), which replaces what the panel shows; `apply` is the
 * `onDone(detail)` the order and checklist dialogs hand their answer to.
 */
export const DischargeChecklist: React.FC<DischargeChecklistProps> = ({ planId, row, role, version, headingRef, onChanged }) => {
  const [detail, setDetail] = useState<DischargeDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  /** The order being cancelled: kept here so the dialog stays while the answer (with no order) replaces the panel. */
  const [cancelling, setCancelling] = useState<DischargeOrderView | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  /** The action last pressed: its refusal shows in the section that holds its button. */
  const [errorAt, setErrorAt] = useState<string | null>(null);
  const { busy, error, run } = useErAction();
  const now = useNow();
  /** Each load and each answer takes a number; a load that comes back after a newer answer is dropped. */
  const seq = useRef(0);
  const loaded = useRef(false);
  const retry = useRef(false);

  useEffect(() => {
    const mine = ++seq.current;
    const immediate = !loaded.current || retry.current;
    retry.current = false;
    const timer = window.setTimeout(
      () => {
        dischargeService
          .detail(planId)
          .then((next) => {
            if (seq.current !== mine) return;
            loaded.current = true;
            setDetail(next);
            setLoadError(null);
            // A live change (a new charge, a line no longer done) closes an open "Patient left?" confirm.
            if (!mayLeaveOf(next)) setConfirmLeave(false);
          })
          .catch((err) => seq.current === mine && setLoadError(errorMessage(err)));
      },
      immediate ? 0 : RELOAD_MS
    );
    return () => window.clearTimeout(timer);
  }, [planId, version, tries]);

  // The first load makes the panel much taller. If it was just opened (its heading has focus) on a stacked layout,
  // bring it into view again: while it was loading, the page may have been too short to scroll it to the top.
  const placed = useRef(false);
  useEffect(() => {
    if (!detail || placed.current) return;
    placed.current = true;
    const heading = headingRef.current;
    if (heading && document.activeElement === heading && window.matchMedia('(max-width: 1100px)').matches) {
      heading.closest('section')?.scrollIntoView({ block: 'start' });
    }
  }, [detail, headingRef]);

  /** Show the server's answer to a change (R48), and refresh the queue and the cards. */
  const apply = useCallback(
    (next: DischargeDetail) => {
      seq.current += 1;
      loaded.current = true;
      setDetail(next);
      setLoadError(null);
      setConfirmLeave(false);
      onChanged();
    },
    [onChanged]
  );
  /** Runs a route that answers with the panel; focus stays in the panel when the pressed button goes away. */
  const act = async (name: string, call: () => Promise<DischargeDetail>) => {
    setErrorAt(name);
    const next = await run(name, call);
    if (!next) return;
    apply(next);
    headingRef.current?.focus({ preventScroll: true });
  };

  const plan = detail?.plan;
  const order = detail?.order;
  /** The stay's facts: from the loaded panel, else from the queue row while it loads. */
  const stay: Pick<DischargePlanView, 'patient' | 'bedLabel' | 'wardName' | 'doctor' | 'targetDay'> | null = plan ?? row;
  const name = stay?.patient.name ?? 'Discharge checklist';
  const status = plan?.status ?? row?.status;
  const open = order?.state === 'ordered' || order?.state === 'ready';
  /** The refusal of the action last pressed, when `match` names it. */
  const errorFor = (match: (at: string) => boolean): string | null => (error && errorAt && match(errorAt) ? error : null);
  const forLine = (key: string) => (at: string) => at === key || (key === 'lab' && at.startsWith('lab:'));
  // Every action's button sits in the order, a line or the leaving section; should that section be gone, the top shows it.
  const inSection = !!order && !!errorAt && (errorAt === 'start' || errorAt === 'leave' || order.lines.some((l) => forLine(l.key)(errorAt)));

  return (
    <div className="er-panel-body">
      <header className="er-panel-head">
        <div className="er-panel-title">
          <h3 ref={headingRef} tabIndex={-1} className="card-title er-heading">
            {name}
          </h3>
          {status && <span className={`status-pill sm ${STATUS_PILL[status]}`}>{STATUS_LABEL[status]}</span>}
          {order && <span className="status-pill sm gray">{KIND_LABEL[order.endedAs ?? order.kind]}</span>}
        </div>
        {stay && (
          <>
            <p className="er-hint">
              {stay.patient.uhid} · {stay.bedLabel} · {stay.wardName}
            </p>
            <p className="er-hint">
              {stay.doctor ? `Admitted under ${stay.doctor} · ` : ''}Target {displayDay(stay.targetDay)}
            </p>
          </>
        )}
      </header>

      {!detail ? (
        loadError ? (
          <p className="er-error" role="alert">
            {loadError}{' '}
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => {
                retry.current = true;
                setTries((n) => n + 1);
              }}
            >
              Try again
            </button>
          </p>
        ) : (
          <p className="data-empty">Loading the checklist…</p>
        )
      ) : (
        <>
          {loadError && (
            <p className="bagent-banner" role="alert">
              Showing the checklist as last loaded. {loadError}
            </p>
          )}
          {!inSection && <ActionError error={error} />}

          {order ? (
            <OrderSection order={order} role={role} now={now} busy={busy !== null} error={errorFor((at) => at === 'start')} onStartNow={() => void act('start', () => dischargeService.startNow(order.id))} onCancel={() => setCancelling(order)} />
          ) : (
            plan &&
            plan.state !== 'completed' && (
              <section className="er-section" aria-label="Discharge order">
                <h4 className="er-section-title">No discharge order yet</h4>
                <p className="er-hint">
                  {plan.status === 'overdue' ? `The target day was ${displayDay(plan.targetDay)}.` : `Target day ${displayDay(plan.targetDay)}.`} Only a doctor&apos;s order starts the
                  discharge checklist.
                </p>
                {plan.targetLog.length > 0 && <TargetMoved entry={plan.targetLog[plan.targetLog.length - 1]} />}
                {canOrderDischarge(role) && (
                  <div className="er-actions">
                    <button type="button" className="btn-primary btn-sm" disabled>
                      Order discharge
                    </button>
                    <button type="button" className="btn-secondary btn-sm" disabled>
                      Change target
                    </button>
                  </div>
                )}
              </section>
            )
          )}

          {order && (
            <section className="er-section" aria-label="Checklist">
              <div className="er-section-head">
                <h4 className="er-section-title">Checklist</h4>
                <span className="er-push dis-progress-text">
                  {order.done} of {order.required} done
                </span>
              </div>
              <span className={`dis-progress${order.done >= order.required ? ' is-done' : ''}`}>
                <MeterBar value={order.done} max={order.required} tone="ok" label={`${order.done} of ${order.required} required lines done`} />
              </span>
              <ul className="dis-lines">
                {order.lines.map((line) => (
                  <LineItem
                    key={line.key}
                    line={line}
                    order={order}
                    labRequests={detail.labRequests}
                    role={role}
                    open={open}
                    busy={busy}
                    error={errorFor(forLine(line.key))}
                    onTick={(state) => void act(line.key, () => dischargeService.tick(order.id, line.key, { state }))}
                    onFollowUpLater={(requestId) => void act(`lab:${requestId}`, () => dischargeService.followUpLater(order.id, requestId))}
                  />
                ))}
              </ul>
            </section>
          )}

          <LeavingSection
            detail={detail}
            role={role}
            busy={busy}
            error={errorFor((at) => at === 'leave')}
            confirm={confirmLeave}
            onConfirm={setConfirmLeave}
            onLeave={() => order && void act('leave', () => (order.kind === 'died' ? dischargeService.bodyReleased(order.id) : dischargeService.left(order.id)))}
          />
        </>
      )}

      {cancelling && (
        <ReasonDialog
          title="Cancel the discharge order"
          summary={
            <>
              Cancel {name}&apos;s {KIND_LABEL[cancelling.kind].toLowerCase()} discharge order? The checklist and its clocks stop. Take-home medicines not yet issued are
              cancelled; a booked follow-up stays.
            </>
          }
          keepLabel="Keep the order"
          confirmLabel="Cancel order"
          submit={async (reason) => apply(await dischargeService.cancel(cancelling.id, reason))}
          onClose={() => setCancelling(null)}
          onDone={() => headingRef.current?.focus({ preventScroll: true })}
        />
      )}
    </div>
  );
};

const TargetMoved: React.FC<{ entry: DischargeDetail['plan']['targetLog'][number] }> = ({ entry }) => (
  <p className="er-hint">
    Moved from {displayDay(entry.from)} by {entry.by.name}
    {entry.note ? `: ${entry.note}` : ''}
  </p>
);

interface OrderSectionProps {
  order: DischargeOrderView;
  role: string;
  now: number;
  busy: boolean;
  /** The refusal of Start now. */
  error: string | null;
  onStartNow(): void;
  onCancel(): void;
}

/** The order: who gave it, the planned leaving time, the clocks, what the doctor wrote, and Start now and Cancel. */
const OrderSection: React.FC<OrderSectionProps> = ({ order, role, now, busy, error, onStartNow, onCancel }) => {
  const open = order.state === 'ordered' || order.state === 'ready';
  const summaryWaiting = order.lines.some((l) => l.key === 'summary' && l.state !== 'done');
  const canOrder = canOrderDischarge(role);
  return (
    <section className="er-section" aria-label="Discharge order">
      <div className="er-section-head">
        <h4 className="er-section-title">{ORDER_TITLE[order.endedAs ?? order.kind]}</h4>
      </div>
      <p className="er-hint">
        Ordered by {order.orderedBy.name || 'a doctor'}, {dayAndTime(order.orderedAt)}
        {order.startedNow ? ` · started now by ${order.startedNow.by.name}` : ''}
      </p>
      {open &&
        (order.windowOpen ? (
          <div className="dis-clocks">
            <ClockLine label="Order to leaving" dueAt={order.leaveDueAt} now={now} />
            {summaryWaiting && <ClockLine label="Summary signed" dueAt={order.summaryDueAt} now={now} />}
          </div>
        ) : (
          <p className="dis-clock">
            <span className="dis-clock-label">The window opens</span>
            <span className="er-left">{dayAndTime(order.windowAt)}</span>
          </p>
        ))}
      <dl className="rd-facts dis-facts">
        {order.kind !== 'died' && (
          <div>
            <dt>Planned leaving</dt>
            <dd>{dayAndTime(order.plannedLeaveAt)}</dd>
          </div>
        )}
        {order.condition && (
          <div>
            <dt>Condition</dt>
            <dd>{CONDITION_LABEL[order.condition] ?? order.condition}</dd>
          </div>
        )}
        <div className="dis-wide">
          <dt>Diagnosis</dt>
          <dd>{order.diagnosis}</dd>
        </div>
        {order.timeOfDeath && (
          <div>
            <dt>Time of death</dt>
            <dd>{dayAndTime(order.timeOfDeath)}</dd>
          </div>
        )}
        {order.causeOfDeath && (
          <div className="dis-wide">
            <dt>Cause of death</dt>
            <dd>{order.causeOfDeath}</dd>
          </div>
        )}
        {order.receivingHospital && (
          <div className="dis-wide">
            <dt>Receiving hospital</dt>
            <dd>{order.receivingHospital}</dd>
          </div>
        )}
        {order.transferReason && (
          <div className="dis-wide">
            <dt>Reason for transfer</dt>
            <dd>{order.transferReason}</dd>
          </div>
        )}
        {order.note && (
          <div className="dis-wide">
            <dt>Doctor&apos;s note</dt>
            <dd>{order.note}</dd>
          </div>
        )}
      </dl>
      {open && canOrder && (
        <div className="er-actions">
          {!order.windowOpen && (
            <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={onStartNow}>
              <Play size={13} aria-hidden="true" /> Start now
            </button>
          )}
          <button type="button" className="btn-danger-soft btn-sm" disabled={busy} onClick={onCancel}>
            Cancel order
          </button>
        </div>
      )}
      <ActionError error={error} />
    </section>
  );
};

interface LineItemProps {
  line: DischargeLine;
  order: DischargeOrderView;
  labRequests: DischargeLabRequestRow[];
  role: string;
  /** The order is in progress: lines can still change. */
  open: boolean;
  busy: string | null;
  /** The refusal of this line's action (or of Follow up later, on the Lab line). */
  error: string | null;
  onTick(state: 'done' | 'not-needed'): void;
  onFollowUpLater(requestId: string): void;
}

/** One line: its state, owner and short text, and the action this person can take on it. */
const LineItem: React.FC<LineItemProps> = ({ line, order, labRequests, role, open, busy, error, onTick, onFollowUpLater }) => {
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
        {line.key === 'lab' && labRequests.length > 0 && <LabRequests requests={labRequests} canOrder={open && canOrderDischarge(role)} busy={busy} onFollowUpLater={onFollowUpLater} />}
        <LineActions line={line} order={order} role={role} open={open} tickable={tickable} busy={busy} onTick={onTick} />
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
  onTick(state: 'done' | 'not-needed'): void;
}

/**
 * What this person can do on a line still open. A hand line is marked done, and a take-home or follow-up line marked
 * not needed, straight away. The summary editor, the body receiver, Open in Pharmacy and Open bill are shown here and
 * come with their dialogs and links.
 */
const LineActions: React.FC<LineActionsProps> = ({ line, order, role, open, tickable, busy, onTick }) => {
  if (!open || line.state === 'done' || line.state === 'not-needed') return null;
  const buttons: React.ReactNode[] = [];
  const saving = busy === line.key;
  if (line.key === 'summary' && canOrderDischarge(role)) {
    buttons.push(
      <button key="summary" type="button" className="btn-secondary btn-sm" disabled>
        Open summary
      </button>
    );
  }
  if (line.key === 'take-home' && order.takeHomeOrderIds.length > 0 && canReadPharmacy(role)) {
    buttons.push(
      <button key="pharmacy" type="button" className="btn-secondary btn-sm" disabled>
        Open in Pharmacy
      </button>
    );
  }
  if (line.key === 'bill' && canReadRevenue(role)) {
    buttons.push(
      <button key="bill" type="button" className="btn-secondary btn-sm" disabled>
        Open bill
      </button>
    );
  }
  if (line.key === 'bill' && line.state === 'needs-person' && canAdminDischarge(role)) {
    buttons.push(
      <button key="override" type="button" className="btn-secondary btn-sm" disabled>
        Mark done (no bill)
      </button>
    );
  }
  if (tickable && line.key === 'body-handover') {
    buttons.push(
      <button key="tick" type="button" className="btn-secondary btn-sm" disabled>
        Mark done
      </button>
    );
  } else if (tickable && (line.key === 'take-home' || line.key === 'follow-up')) {
    // The doctor's choice instead of ordering: once medicines are ordered or a follow-up is booked, a change of mind
    // goes through Pharmacy or Scheduling, so the choice is not offered (it would also cancel the ordered medicines).
    const nothingOrdered = line.key === 'take-home' ? order.takeHomeOrderIds.length === 0 : !order.followUp;
    if (nothingOrdered) {
      buttons.push(
        <button key="tick" type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => onTick('not-needed')}>
          {saving ? 'Saving…' : line.key === 'take-home' ? 'No take-home medicines' : 'No follow-up needed'}
        </button>
      );
    }
  } else if (tickable) {
    buttons.push(
      <button key="tick" type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => onTick('done')}>
        {saving ? 'Saving…' : 'Mark done'}
      </button>
    );
  }
  return buttons.length ? <div className="er-actions dis-line-actions">{buttons}</div> : null;
};

interface LeavingSectionProps {
  detail: DischargeDetail;
  role: string;
  busy: string | null;
  /** The refusal of Patient left or Body released. */
  error: string | null;
  confirm: boolean;
  onConfirm(open: boolean): void;
  onLeave(): void;
}

/** The way out: the gate pass and Patient left (Body released for a death), or how the stay ended; and Left without discharge. */
const LeavingSection: React.FC<LeavingSectionProps> = ({ detail, role, busy, error, confirm, onConfirm, onLeave }) => {
  const { plan, order } = detail;
  const open = order?.state === 'ordered' || order?.state === 'ready';
  const ready = order?.state === 'ready';
  const died = order?.kind === 'died';
  const canLeave = canLeaveDischarge(role);
  const canAway = canWardDischarge(role) && plan.state !== 'completed' && order?.state !== 'left';
  const lwd = plan.leftWithoutDischarge;
  const ended = order?.state === 'left' || plan.state === 'completed';
  if (!ended && !open && !canAway) return null;

  const gatePass = order?.gatePass;
  const mayLeave = mayLeaveOf(detail);
  /** The confirm shows only while leaving is still possible; the buttons come back otherwise. */
  const confirming = confirm && mayLeave;
  return (
    <section className="er-section" aria-label="Leaving">
      <h4 className="er-section-title">Leaving</h4>
      {lwd ? (
        <p className="dis-ended">
          <strong>Left without discharge</strong>
          <span className="er-sub">
            Last seen {dayAndTime(lwd.lastSeenAt)} · recorded by {lwd.by.name}, {dayAndTime(lwd.at)}
          </span>
          <span className="er-sub">Reason: {lwd.reason}</span>
        </p>
      ) : order?.state === 'left' ? (
        <p className="dis-ended">
          <strong>
            {died ? 'Body released' : 'Patient left'} {order.leftAt ? dayAndTime(order.leftAt) : ''}
          </strong>
          {order.leftBy && <span className="er-sub">By {order.leftBy.name}</span>}
          {gatePass && <span className="er-sub">Gate pass {gatePass.number}</span>}
        </p>
      ) : (
        order &&
        open && (
          <>
            {died ? (
              <p className="er-hint">A death has no gate pass. Body released frees the bed once the checklist is done; the bill never holds it.</p>
            ) : gatePass ? (
              <p className="dis-gate">
                <span className="lab-num">{gatePass.number}</span>
                <span className="er-sub">
                  Printed {dayAndTime(gatePass.printedAt[0])} by {gatePass.by.name}
                  {gatePass.printedAt.length > 1 ? ` · reprinted ${gatePass.printedAt.length - 1}×` : ''}
                </span>
              </p>
            ) : (
              <p className="er-hint">{ready ? 'Ready to leave: the gate pass can print.' : 'The gate pass prints once every required line is done.'}</p>
            )}
            {canLeave && (
              <div className="er-actions">
                {!died && (
                  <button type="button" className="btn-secondary btn-sm" disabled>
                    {gatePass ? 'Reprint gate pass' : 'Print gate pass'}
                  </button>
                )}
                {!confirming && (
                  <button type="button" className="btn-primary btn-sm" disabled={!mayLeave || busy !== null} onClick={() => onConfirm(true)}>
                    {died ? 'Body released' : 'Patient left'}
                  </button>
                )}
              </div>
            )}
            {canLeave && confirming && (
              <div className="bed-confirm" role="alertdialog" aria-label={died ? 'Confirm body released' : 'Confirm patient left'}>
                <p>
                  {died ? `Release ${plan.patient.name}'s body and free ${plan.bedLabel} for cleaning?` : `Mark ${plan.patient.name} as left and free ${plan.bedLabel} for cleaning?`}
                </p>
                <div className="er-actions">
                  <button type="button" className="btn-danger-soft btn-sm" disabled={busy !== null} onClick={onLeave}>
                    {busy === 'leave' ? 'Saving…' : died ? 'Body released' : 'Patient left'}
                  </button>
                  {/* The safe choice takes focus, so Enter on a confirm opened by mistake changes nothing. */}
                  <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => onConfirm(false)} autoFocus>
                    Not yet
                  </button>
                </div>
              </div>
            )}
          </>
        )
      )}
      <ActionError error={error} />
      {canAway && (
        <div className="er-actions">
          <button type="button" className="btn-secondary btn-sm" disabled>
            Left without discharge
          </button>
        </div>
      )}
    </section>
  );
};
