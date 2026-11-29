import React, { useState } from 'react';
import { CheckCircle2, FileCheck2, TriangleAlert } from 'lucide-react';
import { revenueService } from '../../services';
import { useApp } from '../../context/appContextCore';
import type { RevenueBillView, RevenueFinalWarning } from '../../types';
import { formatRupees } from '../../utils/money';
import { needsFinalFirst } from '../../utils/revenue';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';
import { RefundDialog } from './RefundDialog';

const WARNING_LABEL: Record<RevenueFinalWarning['kind'], string> = { pharmacy: 'Pharmacy', lab: 'Lab', admission: 'Admission', 'needs-price': 'Needs price' };

interface Props {
  view: RevenueBillView;
  warnings: RevenueFinalWarning[] | null;
  /** The bill after Prepare (it is final now), with the warnings it returned. */
  onPrepared(view: RevenueBillView, warnings: RevenueFinalWarning[]): void;
  /** Reload the bill (after a settle, a refund or a refused action). */
  onRefresh(): void;
}

/** The final bill: Prepare (with its warnings), Settle and the refund request. The backend decides what is allowed; this shows the way. */
export const FinalBillPanel: React.FC<Props> = ({ view, warnings, onPrepared, onRefresh }) => {
  const { showToast } = useApp();
  const { bill, refunds, lines } = view;
  const { busy, error, run } = useErAction();
  const [confirming, setConfirming] = useState(false);
  const [refundOpen, setRefundOpen] = useState(false);
  const staged = needsFinalFirst(bill.kind);
  const settled = bill.state === 'settled';
  const balance = bill.totals.balance;
  // An OPD or walk-in bill in credit closes the same way as a final bill: Prepare, then the refund (the API needs a final bill).
  // Credit that is only an advance held for a planned procedure is not a refund yet: procedures are charged when done. The deposit ask is not linked to one
  // booking, so the rule is: a deposit ask and no procedure charge line (source 'procedure', not reversed) yet. Once one is charged, leftover credit is refundable.
  const procedureCharged = lines.some((l) => l.source.type === 'procedure' && !l.reversed);
  const advanceHeld = !staged && bill.state === 'open' && balance < 0 && !!bill.depositAsk?.amount && !procedureCharged;
  const inCredit = !staged && bill.state === 'open' && balance < 0 && !advanceHeld;
  const canPrepare = bill.state === 'open' && (staged || inCredit);
  const canSettle = !settled && balance === 0 && (!staged || bill.state === 'final');
  const waitingRefund = refunds.some((r) => r.state === 'requested' || r.state === 'approved');
  const canRefund = bill.state === 'final' && balance < 0 && !waitingRefund;
  if (settled) return null;

  const prepare = async (): Promise<boolean> => {
    const res = await run('prepare', () => revenueService.prepareFinal(bill._id));
    if (!res) {
      onRefresh();
      return false;
    }
    onPrepared(res.view, res.warnings);
    return true;
  };
  const settle = async () => {
    const res = await run('settle', () => revenueService.settle(bill._id));
    if (res) showToast(`Bill ${bill.number} settled.`, 'success');
    // A refusal (409) shows its message and the bill is reloaded: something changed under us.
    onRefresh();
  };

  return (
    <section className="rev-final" aria-label="Final bill">
      <div className="rev-final-head">
        <h4 className="rev-sub-title">
          <FileCheck2 size={15} aria-hidden="true" /> Final bill
        </h4>
        <span className={`status-pill sm ${bill.state === 'final' ? 'purple' : 'gray'}`}>{bill.state === 'final' ? 'Prepared' : 'Not prepared'}</span>
      </div>
      <p className="rev-final-text">
        {bill.state === 'open'
          ? staged
            ? 'Prepare the final bill when the patient is leaving. It checks pharmacy, lab and admission for anything still open.'
            : advanceHeld
              ? `Advance held for the planned procedure (${formatRupees(-balance)}). It is used when the procedure is done.`
              : inCredit
                ? 'The patient has paid more than the bill. Prepare the final bill, then ask for the refund. Once an admin approves it and it is paid back, the bill settles.'
                : 'An OPD or walk-in bill settles once nothing is due.'
          : balance > 0
            ? 'Take the rest of the payment, or ask an admin to write off what will not be paid.'
            : balance < 0
              ? 'The patient is owed a refund. Ask for it, then pay it once approved.'
              : 'Nothing is due. The bill can be settled.'}
      </p>
      {warnings && warnings.length > 0 && (
        <ul className="rev-warnings" aria-label="Warnings">
          {warnings.map((w, i) => (
            <li key={i} className="rev-warning">
              <TriangleAlert size={14} aria-hidden="true" />
              <span>
                <b>{WARNING_LABEL[w.kind]}.</b> {w.text}
              </span>
            </li>
          ))}
        </ul>
      )}
      {warnings && warnings.length === 0 && (
        <p className="rev-final-ok" role="status">
          <CheckCircle2 size={14} aria-hidden="true" /> No warnings. Nothing else is open for this patient.
        </p>
      )}
      {error && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
      <div className="rev-actions">
        {canPrepare && (
          <button type="button" className="btn-primary btn-sm" onClick={() => setConfirming(true)} disabled={busy !== null}>
            Prepare final bill
          </button>
        )}
        {staged && bill.state === 'final' && (
          <button type="button" className="btn-secondary btn-sm" onClick={() => void prepare()} disabled={busy !== null}>
            {busy === 'prepare' ? 'Checking…' : 'Check warnings again'}
          </button>
        )}
        {canSettle && (
          <button type="button" className="btn-primary btn-sm" onClick={() => void settle()} disabled={busy !== null}>
            {busy === 'settle' ? 'Settling…' : 'Settle bill'}
          </button>
        )}
        {canRefund && (
          <button type="button" className="btn-secondary btn-sm" onClick={() => setRefundOpen(true)} disabled={busy !== null}>
            Ask for refund of {formatRupees(-balance)}
          </button>
        )}
      </div>

      {confirming && (
        <LabDialogShell title="Prepare the final bill?" icon={<FileCheck2 size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={() => setConfirming(false)}>
          <div className="modal-body admit-body">
            <p style={{ fontSize: 'var(--fs-sm)' }}>Prepare the final bill? New charges are still accepted, with a warning.</p>
          </div>
          {error && (
            <p className="admit-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={() => setConfirming(false)} disabled={busy !== null}>
              Not yet
            </button>
            <button
              type="button"
              className="btn-primary"
              disabled={busy !== null}
              onClick={() => {
                void prepare().then((ok) => ok && setConfirming(false));
              }}
            >
              {busy === 'prepare' ? 'Preparing…' : 'Prepare'}
            </button>
          </div>
        </LabDialogShell>
      )}
      {refundOpen && <RefundDialog mode="request" billId={bill._id} owed={-balance} onClose={() => setRefundOpen(false)} onDone={onRefresh} />}
    </section>
  );
};
