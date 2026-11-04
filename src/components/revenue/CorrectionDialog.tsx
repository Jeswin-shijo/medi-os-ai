import React, { useId, useState } from 'react';
import { PencilLine } from 'lucide-react';
import { revenueService } from '../../services';
import { useApp } from '../../context/appContextCore';
import type { RevenueBill, RevenueChargeLine, RevenueCorrectionInput, RevenueCorrectionKind } from '../../types';
import { formatRupees } from '../../utils/money';
import { CORRECTION_KIND_LABEL } from '../../utils/revenue';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const MAX = 1_000_000;

interface Props {
  bill: RevenueBill;
  /** The line being corrected; absent for a bill-level discount or write-off. */
  line?: RevenueChargeLine;
  /** The kinds offered. */
  kinds: RevenueCorrectionKind[];
  onClose(): void;
  onDone(): void;
}

/** Ask for a change, reversal, discount or write-off. An admin's request applies at once; the desk's waits for an admin. */
export const CorrectionDialog: React.FC<Props> = ({ bill, line, kinds, onClose, onDone }) => {
  const uid = useId();
  const { user, showToast } = useApp();
  const admin = user?.role === 'admin';
  const { busy, error, setError, run } = useErAction();
  const [kind, setKind] = useState<RevenueCorrectionKind>(kinds[0]);
  const [qty, setQty] = useState(line ? String(line.qty) : '');
  // A line with no price yet starts empty: the desk enters the price, and ₹0 confirms it is free (R44).
  const unpriced = !!line?.needsPrice && !line.reversed;
  const [price, setPrice] = useState(line && !unpriced ? String(line.unitPrice) : '');
  const [by, setBy] = useState<'amount' | 'percent'>('percent');
  const [amount, setAmount] = useState(kinds[0] === 'writeoff' && bill.totals.balance > 0 ? String(bill.totals.balance) : '');
  const [percent, setPercent] = useState('');
  const [reason, setReason] = useState('');

  const whole = (v: string, min: number, max: number) => v !== '' && Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max;
  let problem = '';
  if (kind === 'change') {
    if (!whole(qty, 1, 10000)) problem = 'Quantity is a whole number, 1 or more.';
    else if (!whole(price, 0, MAX)) problem = 'The price is whole rupees.';
    else if (!unpriced && Number(qty) === line?.qty && Number(price) === line?.unitPrice) problem = 'Change the quantity or the price.';
  } else if (kind === 'discount') {
    if (by === 'percent' ? !whole(percent, 1, 100) : !whole(amount, 1, MAX)) problem = by === 'percent' ? 'The percent is a whole number from 1 to 100.' : 'The discount is whole rupees, 1 or more.';
  } else if (kind === 'writeoff') {
    if (!whole(amount, 1, Math.min(MAX, Math.max(bill.totals.balance, 1)))) problem = `A write-off is for the unpaid balance only: 1 to ${formatRupees(bill.totals.balance)}.`;
  }
  if (!problem && !reason.trim()) problem = 'A reason is required.';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const body: RevenueCorrectionInput = { kind, reason: reason.trim(), ...(line ? { lineId: line._id } : {}) };
    if (kind === 'change') {
      if (Number(qty) !== line?.qty) body.qty = Number(qty);
      // An unpriced line always sends its price, even ₹0, so the change confirms it.
      if (unpriced || Number(price) !== line?.unitPrice) body.unitPrice = Number(price);
    } else if (kind === 'discount') {
      if (by === 'percent') body.percent = Number(percent);
      else body.amount = Number(amount);
    } else if (kind === 'writeoff') body.amount = Number(amount);
    const ok = await run('correct', async () => {
      await revenueService.requestCorrection(bill._id, body);
      return true;
    });
    if (!ok) return;
    showToast(admin ? 'Correction applied.' : 'Sent to an admin for approval.', 'success');
    onDone();
    onClose();
  };

  return (
    <LabDialogShell title={kinds.length === 1 ? CORRECTION_KIND_LABEL[kinds[0]] : 'Correct this charge'} icon={<PencilLine size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body admit-body">
          <p className="rev-dlg-sub">
            {line ? `${line.name} · ${line.qty} × ${formatRupees(line.unitPrice)} = ${formatRupees(line.amount)}` : `${bill.patientName} · ${bill.number}`}
          </p>
          <p className="admit-hint">{admin ? 'As an admin, this applies at once. The original line is kept.' : 'This waits for an admin to approve it. The original line is kept.'}</p>
          {kinds.length > 1 && (
            <fieldset className="admit-fieldset">
              <legend className="form-label">What to do</legend>
              <div className="admit-options">
                {kinds.map((k) => (
                  <label key={k} className={`admit-option${kind === k ? ' is-on' : ''}`}>
                    <input type="radio" name={`${uid}-kind`} value={k} checked={kind === k} onChange={() => { setKind(k); setError(null); }} />
                    {k === 'change' && unpriced ? 'Change price' : CORRECTION_KIND_LABEL[k]}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {kind === 'change' && (
            <div className="ph-line-grid">
              <div>
                <label className="form-label" htmlFor={`${uid}-qty`}>New quantity</label>
                <input id={`${uid}-qty`} className="input-field" type="number" inputMode="numeric" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} />
              </div>
              <div>
                <label className="form-label" htmlFor={`${uid}-price`}>New price each (₹)</label>
                <input id={`${uid}-price`} className="input-field" type="number" inputMode="numeric" min={0} max={MAX} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
              </div>
            </div>
          )}
          {kind === 'change' && unpriced && <p className="admit-hint">This line has no price yet. Enter it; ₹0 confirms the line is free and moves no money.</p>}
          {kind === 'reversal' && <p className="admit-hint">The whole charge is cancelled and its amount credited back.</p>}
          {kind === 'discount' && (
            <>
              <fieldset className="admit-fieldset">
                <legend className="form-label">Discount by</legend>
                <div className="admit-options">
                  {(['percent', 'amount'] as const).map((b) => (
                    <label key={b} className={`admit-option${by === b ? ' is-on' : ''}`}>
                      <input type="radio" name={`${uid}-by`} value={b} checked={by === b} onChange={() => setBy(b)} />
                      {b === 'percent' ? 'Percent' : 'Amount'}
                    </label>
                  ))}
                </div>
              </fieldset>
              <div>
                <label className="form-label" htmlFor={`${uid}-disc`}>{by === 'percent' ? 'Percent (1 to 100)' : 'Amount (₹)'}</label>
                <input id={`${uid}-disc`} className="input-field" type="number" inputMode="numeric" min={1} max={by === 'percent' ? 100 : MAX} step={1} value={by === 'percent' ? percent : amount} onChange={(e) => (by === 'percent' ? setPercent(e.target.value) : setAmount(e.target.value))} />
              </div>
            </>
          )}
          {kind === 'writeoff' && (
            <div>
              <label className="form-label" htmlFor={`${uid}-wo`}>Amount to write off (₹)</label>
              <input id={`${uid}-wo`} className="input-field" type="number" inputMode="numeric" min={1} max={Math.max(bill.totals.balance, 1)} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} />
              <p className="admit-hint">Only the unpaid balance can be written off ({formatRupees(bill.totals.balance)} now).</p>
            </div>
          )}
          <div>
            <label className="form-label" htmlFor={`${uid}-reason`}>Reason *</label>
            <input id={`${uid}-reason`} className="input-field" maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(null); }} placeholder="e.g. Patient was charged twice" />
          </div>
          {problem && (reason || amount || percent) && <p className="admit-hint">{problem}</p>}
        </div>
        {error && (
          <p className="admit-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>
            {busy ? 'Sending…' : admin ? 'Apply' : 'Ask for approval'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
