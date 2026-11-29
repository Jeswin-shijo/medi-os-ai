import React, { useId, useState } from 'react';
import { Printer, UserRoundX } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { dischargeService } from '../../services';
import type { DischargeDetail, DischargeGatePass } from '../../types';
import { dayAndTime } from '../../utils/beds';
import { clinicNow } from '../../utils/clinicDate';
import { canLeaveDischarge, canWardDischarge, dateTimeInput, fromDateTimeInput, mayLeaveOf } from '../../utils/discharge';
import { ReasonDialog } from '../scheduling/ReasonDialog';
import { ActionError } from './DischargeActionError';

interface LeavingSectionProps {
  detail: DischargeDetail;
  role: string;
  busy: string | null;
  /** The refusal of Print gate pass, Patient left or Body released. */
  error: string | null;
  confirm: boolean;
  /** The pass this person printed last, as the print route gave it: its money line shows here as printed. */
  lastPass: DischargeGatePass | null;
  onConfirm(open: boolean): void;
  onLeave(): void;
  /** Print the gate pass, or a REPRINT of it. */
  onPrint(): void;
  /** Left without discharge: its dialog. */
  onAway(): void;
}

/** The way out: the gate pass and Patient left (Body released for a death), or how the stay ended; and Left without discharge. */
export const LeavingSection: React.FC<LeavingSectionProps> = ({ detail, role, busy, error, confirm, lastPass, onConfirm, onLeave, onPrint, onAway }) => {
  const { plan, order } = detail;
  const open = order?.state === 'ordered' || order?.state === 'ready';
  const ready = order?.state === 'ready';
  const died = order?.kind === 'died';
  const canLeave = canLeaveDischarge(role);
  // A death is never recorded as Left without discharge (R44): Body released ends it.
  const canAway = canWardDischarge(role) && plan.state !== 'completed' && order?.state !== 'left' && order?.kind !== 'died';
  const lwd = plan.leftWithoutDischarge;
  const ended = order?.state === 'left' || plan.state === 'completed';
  if (!ended && !open && !canAway) return null;

  const gatePass = order?.gatePass;
  const mayLeave = mayLeaveOf(detail);
  /** The confirm shows only while leaving is still possible; the buttons come back otherwise. */
  const confirming = confirm && mayLeave;
  const idle = busy === null;
  /** The money line of the pass shown, when this person printed it: the detail view does not carry it. */
  const billLine = gatePass && lastPass?.number === gatePass.number ? lastPass.billLine : null;
  const printLabel = busy === 'print' ? 'Printing…' : gatePass ? 'Reprint gate pass' : 'Print gate pass';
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
        <>
          <p className="dis-ended">
            <strong>
              {died ? 'Body released' : 'Patient left'} {order.leftAt ? dayAndTime(order.leftAt) : ''}
            </strong>
            {order.leftBy && <span className="er-sub">By {order.leftBy.name}</span>}
            {gatePass && <span className="er-sub">Gate pass {gatePass.number}</span>}
            {billLine && <span className="er-sub">{billLine}</span>}
          </p>
          {/* R45: the pass the patient left with can be printed again (a REPRINT, same number). */}
          {canLeave && gatePass && order.endedAs !== 'left-without-discharge' && (
            <div className="er-actions">
              <button type="button" className="btn-secondary btn-sm" disabled={!idle} onClick={onPrint}>
                <Printer size={13} aria-hidden="true" /> {busy === 'print' ? 'Printing…' : 'Reprint gate pass'}
              </button>
            </div>
          )}
        </>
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
                {billLine && <span className="er-sub">{billLine}</span>}
              </p>
            ) : (
              <p className="er-hint">{ready ? 'Ready to leave: the gate pass can print.' : 'The gate pass prints once every required line is done.'}</p>
            )}
            {canLeave && (
              <div className="er-actions">
                {!died && (
                  <button type="button" className="btn-secondary btn-sm" disabled={!ready || !idle} onClick={onPrint}>
                    <Printer size={13} aria-hidden="true" /> {printLabel}
                  </button>
                )}
                {!confirming && (
                  <button type="button" className="btn-primary btn-sm" disabled={!mayLeave || !idle} onClick={() => onConfirm(true)}>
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
                  <button type="button" className="btn-danger-soft btn-sm" disabled={!idle} onClick={onLeave}>
                    {busy === 'leave' ? 'Saving…' : died ? 'Body released' : 'Patient left'}
                  </button>
                  {/* The safe choice takes focus, so Enter on a confirm opened by mistake changes nothing. */}
                  <button type="button" className="btn-secondary btn-sm" disabled={!idle} onClick={() => onConfirm(false)} autoFocus>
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
          <button type="button" className="btn-secondary btn-sm" disabled={!idle} onClick={onAway}>
            Left without discharge
          </button>
        </div>
      )}
    </section>
  );
};

interface LeftWithoutDischargeDialogProps {
  planId: string;
  patientName: string;
  bedLabel: string;
  onClose(): void;
  /** The plan's checklist panel as the server now holds it (R48). */
  onDone(detail: DischargeDetail): void;
  /** After the dialog closes on success. */
  onFinished(): void;
}

/**
 * Left without discharge (design 4.6): a nurse or an admin records a patient who has already gone, with a reason and
 * when they were last seen (clinic clock, from the admission to now; the server checks both ends).
 */
export const LeftWithoutDischargeDialog: React.FC<LeftWithoutDischargeDialogProps> = ({ planId, patientName, bedLabel, onClose, onDone, onFinished }) => {
  const uid = useId();
  const { refreshPatients } = useApp();
  const [lastSeen, setLastSeen] = useState(() => dateTimeInput(clinicNow()));
  const seenAt = fromDateTimeInput(lastSeen);
  const seenOk = !!seenAt && seenAt.getTime() <= clinicNow().getTime();
  return (
    <ReasonDialog
      title="Left without discharge"
      icon={<UserRoundX size={18} />}
      summary={
        <>
          Record that {patientName} has already left {bedLabel} without a discharge. The bed is freed, bed days stop at the last-seen time, waiting ward medicines are
          cancelled and the Duty administrator is alerted. The bill stays open.
        </>
      }
      keepLabel="Not now"
      confirmLabel="Record it"
      busyLabel="Saving…"
      placeholder="e.g. Not in the ward at the 2 pm round"
      ready={seenOk}
      submit={async (reason) => {
        onDone(await dischargeService.leftWithoutDischarge(planId, { reason, lastSeenAt: seenAt!.toISOString() }));
        // The Patients list shows the new status (Left without discharge) without a reload.
        void refreshPatients().catch(() => undefined);
      }}
      onClose={onClose}
      onDone={onFinished}
    >
      <div>
        <label className="form-label" htmlFor={`${uid}-seen`}>
          Last seen *
        </label>
        <input id={`${uid}-seen`} type="datetime-local" className="input-field" style={{ maxWidth: 240 }} max={dateTimeInput(clinicNow())} value={lastSeen} onChange={(e) => setLastSeen(e.target.value)} aria-invalid={!seenOk} />
        {!seenOk && <span className="er-sub lab-block">Give a time no later than now.</span>}
      </div>
    </ReasonDialog>
  );
};
