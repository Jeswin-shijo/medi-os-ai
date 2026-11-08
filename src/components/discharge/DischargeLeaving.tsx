import React from 'react';
import type { DischargeDetail } from '../../types';
import { dayAndTime } from '../../utils/beds';
import { canLeaveDischarge, canWardDischarge, mayLeaveOf } from '../../utils/discharge';
import { ActionError } from './DischargeActionError';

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
export const LeavingSection: React.FC<LeavingSectionProps> = ({ detail, role, busy, error, confirm, onConfirm, onLeave }) => {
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
