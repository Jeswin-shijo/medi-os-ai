import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CalendarClock, Clock, LogOut, Play, ReceiptText } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { dischargeService, revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DischargeCompletionKind, DischargeDetail, DischargeGatePass, DischargeLine, DischargeOrderView, DischargePlanView, DischargeQueueRow } from '../../types';
import { useNow } from '../../hooks/useNow';
import { dayAndTime } from '../../utils/beds';
import { displayDay } from '../../utils/clinicDate';
import { timeLeft } from '../../utils/coordinator';
import { KIND_LABEL, STATUS_LABEL, STATUS_PILL, canOrderDischarge, mayLeaveOf } from '../../utils/discharge';
import { printGatePass, printHeader } from '../../utils/dischargePrint';
import { PHARMACY_TAB_KEY } from '../../utils/pharmacy';
import { stageRevenueBill } from '../../utils/revenue';
import { MeterBar } from '../beds/charts/MeterBar';
import { useErAction } from '../er/useErAction';
import { ReasonDialog } from '../scheduling/ReasonDialog';
import { BodyReceiverDialog } from './BodyReceiverDialog';
import { ActionError } from './DischargeActionError';
import { LeavingSection, LeftWithoutDischargeDialog } from './DischargeLeaving';
import { LineItem } from './DischargeLineItem';
import { OrderDischargeDialog } from './OrderDischargeDialog';
import { TargetDateDialog } from './TargetDateDialog';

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

const CONDITION_LABEL: Record<string, string> = { improved: 'Improved', stable: 'Stable', unchanged: 'Unchanged', deteriorated: 'Deteriorated' };

/** The lines other agents tick from their own records; while one waits, the bill line says to settle last (design 4.5). */
const AGENT_OWNERS: readonly DischargeLine['owner'][] = ['lab', 'pharmacy', 'scheduling'];
const isOpenLine = (l: DischargeLine) => l.state !== 'done' && l.state !== 'not-needed';

/**
 * The dialog open over the panel. Each keeps what it was opened on, so it stays while the server's answer replaces the
 * panel (a cancelled order, say, no longer shows).
 */
type PanelDialog =
  | { kind: 'order'; plan: DischargePlanView }
  | { kind: 'target'; plan: DischargePlanView }
  | { kind: 'cancel'; order: DischargeOrderView }
  | { kind: 'override'; order: DischargeOrderView }
  | { kind: 'receiver'; order: DischargeOrderView }
  | { kind: 'away'; plan: DischargePlanView };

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

/**
 * The checklist panel of one plan (layout A, beside the queue): the patient, the order and its clock, each line with its
 * owner, state and action, then the gate pass and the way out (Patient left, or Body released for a death). Every
 * change answers with the plan's DischargeDetail (R48), which replaces what the panel shows; `apply` is the
 * `onDone(detail)` the order and checklist dialogs hand their answer to.
 */
export const DischargeChecklist: React.FC<DischargeChecklistProps> = ({ planId, row, role, version, headingRef, onChanged }) => {
  const { setActiveScreen } = useApp();
  const [detail, setDetail] = useState<DischargeDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [dialog, setDialog] = useState<PanelDialog | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  /** The gate pass this person printed last: the panel shows its money line as it was printed (the detail has none). */
  const [lastPass, setLastPass] = useState<DischargeGatePass | null>(null);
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
  /** A dialog's answer: shown at once, and focus back on the panel's heading. */
  const done = (next: DischargeDetail) => {
    apply(next);
    headingRef.current?.focus({ preventScroll: true });
  };
  const focusHeading = () => headingRef.current?.focus({ preventScroll: true });

  /**
   * Print gate pass (or a REPRINT). One press, one print: the header lookup, the print and the panel's re-read all run
   * inside the action's lock, so the button stays off until the panel shows the pass (review M3). The route answers
   * with what it prints, not the panel, so the panel is read again; that read takes a load number like every other
   * load, and an answer or load that lands after it wins. Should it fail, the panel loads again the usual way.
   */
  const printPass = async (order: DischargeOrderView) => {
    setErrorAt('print');
    const printed = await run('print', async () => {
      const view = await dischargeService.gatePass(order.id);
      printGatePass({ ...view, header: await printHeader(view.header) });
      setLastPass(view);
      const mine = ++seq.current;
      const next = await dischargeService.detail(planId).catch(() => null);
      return { next: seq.current === mine ? next : null, failed: !next };
    });
    if (!printed) return;
    if (printed.next) apply(printed.next);
    else if (printed.failed) {
      retry.current = true;
      setTries((n) => n + 1);
    }
  };

  /** Open bill (admin, front desk): the stay's admission bill on Revenue's Running bills, the one still open first. */
  const openBill = async (plan: DischargePlanView) => {
    setErrorAt('bill');
    const billId = await run('bill', async () => {
      try {
        const bills = await revenueService.bills({ kind: 'admission', q: plan.patient.uhid });
        const stay = bills.filter((b) => b.admission === plan.admissionId);
        return (stay.find((b) => b.state !== 'settled') ?? stay[0])?._id ?? null;
      } catch {
        // Running bills opens with no bill chosen; the desk can search there.
        return null;
      }
    });
    if (billId === undefined) return;
    stageRevenueBill(billId);
    setActiveScreen('revenue-agent');
  };
  /** Open in Pharmacy: the To issue tab, where the take-home medicines wait. */
  const openPharmacy = () => {
    try {
      sessionStorage.setItem(PHARMACY_TAB_KEY, 'to-issue');
    } catch {
      // The Pharmacy Agent opens on its last tab instead.
    }
    setActiveScreen('pharmacy-agent');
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
  const inSection = !!order && !!errorAt && (errorAt === 'start' || errorAt === 'leave' || errorAt === 'print' || order.lines.some((l) => forLine(l.key)(errorAt)));
  const settleLast = !!order && order.lines.some((l) => AGENT_OWNERS.includes(l.owner) && isOpenLine(l));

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
            <OrderSection
              order={order}
              role={role}
              now={now}
              busy={busy !== null}
              error={errorFor((at) => at === 'start')}
              onStartNow={() => void act('start', () => dischargeService.startNow(order.id))}
              onCancel={() => setDialog({ kind: 'cancel', order })}
            />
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
                    <button type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => setDialog({ kind: 'order', plan })}>
                      <LogOut size={13} aria-hidden="true" /> Order discharge
                    </button>
                    <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => setDialog({ kind: 'target', plan })}>
                      <CalendarClock size={13} aria-hidden="true" /> Change target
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
                    settleLast={settleLast}
                    handlers={{
                      onTick: (state) => void act(line.key, () => dischargeService.tick(order.id, line.key, { state })),
                      onFollowUpLater: (requestId) => void act(`lab:${requestId}`, () => dischargeService.followUpLater(order.id, requestId)),
                      onBodyHandover: () => setDialog({ kind: 'receiver', order }),
                      onOverride: () => setDialog({ kind: 'override', order }),
                      onOpenBill: () => void openBill(detail.plan),
                      onOpenPharmacy: openPharmacy,
                      onOpenFollowUps: () => setActiveScreen('follow-ups')
                    }}
                  />
                ))}
              </ul>
            </section>
          )}

          <LeavingSection
            detail={detail}
            role={role}
            busy={busy}
            error={errorFor((at) => at === 'leave' || at === 'print')}
            confirm={confirmLeave}
            lastPass={lastPass}
            onConfirm={setConfirmLeave}
            onLeave={() => order && void act('leave', () => (order.kind === 'died' ? dischargeService.bodyReleased(order.id) : dischargeService.left(order.id)))}
            onPrint={() => order && void printPass(order)}
            onAway={() => setDialog({ kind: 'away', plan: detail.plan })}
          />
        </>
      )}

      {dialog?.kind === 'order' && <OrderDischargeDialog planId={dialog.plan.id} patient={dialog.plan.patient} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'target' && <TargetDateDialog planId={dialog.plan.id} patientName={dialog.plan.patient.name} targetDay={dialog.plan.targetDay} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'receiver' && <BodyReceiverDialog orderId={dialog.order.id} patientName={name} onClose={() => setDialog(null)} onDone={done} />}
      {dialog?.kind === 'away' && (
        <LeftWithoutDischargeDialog planId={dialog.plan.id} patientName={dialog.plan.patient.name} bedLabel={dialog.plan.bedLabel} onClose={() => setDialog(null)} onDone={apply} onFinished={focusHeading} />
      )}
      {dialog?.kind === 'cancel' && (
        <ReasonDialog
          title="Cancel the discharge order"
          summary={
            <>
              Cancel {name}&apos;s {KIND_LABEL[dialog.order.kind].toLowerCase()} discharge order? The checklist and its clocks stop. Take-home medicines not yet issued are
              cancelled; a booked follow-up stays.
            </>
          }
          keepLabel="Keep the order"
          confirmLabel="Cancel order"
          submit={async (reason) => apply(await dischargeService.cancel(dialog.order.id, reason))}
          onClose={() => setDialog(null)}
          onDone={focusHeading}
        />
      )}
      {dialog?.kind === 'override' && (
        <ReasonDialog
          title="Mark the bill line done"
          icon={<ReceiptText size={18} />}
          summary={
            <>
              Revenue has no bill for {name}&apos;s stay, so &ldquo;Nothing due on the bill&rdquo; needs a person. Mark it done only when billing confirms nothing is owed. If a bill
              opens later, the line follows it again.
            </>
          }
          keepLabel="Not now"
          confirmLabel="Mark done"
          confirmClass="btn-primary"
          busyLabel="Saving…"
          placeholder="e.g. Billing confirmed: charity case, nothing to bill"
          submit={async (reason) => apply(await dischargeService.overrideBill(dialog.order.id, reason))}
          onClose={() => setDialog(null)}
          onDone={focusHeading}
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
