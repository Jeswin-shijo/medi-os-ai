import React, { useId, useState } from 'react';
import { Undo2 } from 'lucide-react';
import { revenueService } from '../../services';
import { useApp } from '../../context/appContextCore';
import type { RevenuePayMode, RevenueRefund } from '../../types';
import { formatRupees } from '../../utils/money';
import { PAY_MODE_LABEL } from '../../utils/revenue';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const MODES: RevenuePayMode[] = ['cash', 'upi', 'card'];

interface Props {
  /** Ask for a refund of what the bill owes, or pay one that is approved. */
  mode: 'request' | 'pay';
  billId: string;
  /** What the final bill owes the patient (request) . */
  owed?: number;
  refund?: RevenueRefund;
  onClose(): void;
  onDone(): void;
}

/** Request a refund (a person in Approvals then decides) or pay an approved one. */
export const RefundDialog: React.FC<Props> = ({ mode, billId, owed, refund, onClose, onDone }) => {
  const uid = useId();
  const { showToast } = useApp();
  const { busy, error, run } = useErAction();
  const [how, setHow] = useState<RevenuePayMode>('cash');
  const [reference, setReference] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await run('refund', async () => {
      if (mode === 'request') await revenueService.requestRefund(billId);
      else if (refund) await revenueService.payRefund(refund._id, { mode: how, reference: reference.trim() || undefined });
      return true;
    });
    if (!ok) return;
    showToast(mode === 'request' ? 'Refund sent for approval.' : 'Refund paid.', 'success');
    onDone();
    onClose();
  };

  return (
    <LabDialogShell title={mode === 'request' ? 'Ask for a refund' : 'Pay the refund'} icon={<Undo2 size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <div className="modal-body admit-body">
          {mode === 'request' ? (
            <p style={{ fontSize: 'var(--fs-sm)' }}>
              The final bill owes the patient {formatRupees(owed ?? 0)}. An admin approves the refund, then the desk pays it back.
            </p>
          ) : (
            <>
              <p style={{ fontSize: 'var(--fs-sm)' }}>
                Approved refund {refund?.number}: {formatRupees(refund?.amount ?? 0)}. It pays the smaller of this and what the bill still owes.
              </p>
              <fieldset className="admit-fieldset">
                <legend className="form-label">Paid back by</legend>
                <div className="admit-options">
                  {MODES.map((m) => (
                    <label key={m} className={`admit-option${how === m ? ' is-on' : ''}`}>
                      <input type="radio" name={`${uid}-mode`} value={m} checked={how === m} onChange={() => setHow(m)} />
                      {PAY_MODE_LABEL[m]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <label className="form-label" htmlFor={`${uid}-ref`}>Reference (optional)</label>
                <input id={`${uid}-ref`} className="input-field" maxLength={80} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} />
              </div>
            </>
          )}
        </div>
        {error && (
          <p className="admit-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy !== null}>
            {busy ? 'Working…' : mode === 'request' ? 'Ask for refund' : 'Pay refund'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
