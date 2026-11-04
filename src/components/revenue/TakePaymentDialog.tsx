import React, { useId, useState } from 'react';
import { CheckCircle2, Wallet } from 'lucide-react';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RevenueBill, RevenuePayMode, RevenuePayment, RevenuePaymentKind, Saved } from '../../types';
import { formatRupees } from '../../utils/money';
import { printReceipt } from '../../utils/revenuePrint';
import { PAYMENT_KIND_LABEL, PAY_MODE_LABEL } from '../../utils/revenue';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const MODES: RevenuePayMode[] = ['cash', 'upi', 'card'];
const KINDS: RevenuePaymentKind[] = ['deposit', 'part', 'settlement'];
const MAX = 1_000_000;

interface Props {
  bill: RevenueBill;
  /** Opens with this amount (a deposit or top-up ask, or the balance). */
  suggested?: number;
  onClose(): void;
  /** Called as soon as the payment is saved, so the bill refreshes behind the dialog. */
  onDone(): void;
}

/** Take a payment: amount, mode (cash, UPI or card), kind and a reference. Offers the receipt afterwards. */
export const TakePaymentDialog: React.FC<Props> = ({ bill, suggested, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, setError, run } = useErAction();
  const balance = bill.totals.balance;
  const [amount, setAmount] = useState(suggested ? String(suggested) : '');
  const [mode, setMode] = useState<RevenuePayMode>('cash');
  const [kind, setKind] = useState<RevenuePaymentKind>(bill.totals.payments === 0 && bill.kind !== 'opd' && bill.kind !== 'walk-in' ? 'deposit' : 'part');
  const [reference, setReference] = useState('');
  // The payment route returns the saved record, keyed `id` (not `_id`).
  const [saved, setSaved] = useState<Saved<RevenuePayment> | null>(null);
  const [printing, setPrinting] = useState(false);

  const value = Number(amount);
  const problem = !Number.isInteger(value) || value < 1 || value > MAX ? 'Enter a whole number of rupees, from 1 to 10,00,000.' : '';
  const asks: { label: string; amount: number }[] = [];
  // The deposit ask counts what is already paid; once it is covered there is nothing to offer.
  const depositLeft = (bill.depositAsk?.amount ?? 0) - bill.totals.payments;
  if (depositLeft > 0) asks.push({ label: `Deposit ${formatRupees(depositLeft)}`, amount: depositLeft });
  if (bill.topupAsk?.amount && !bill.topupAsk.metAt) asks.push({ label: `Top-up ${formatRupees(bill.topupAsk.amount)}`, amount: bill.topupAsk.amount });
  if (balance > 0) asks.push({ label: `Balance ${formatRupees(balance)}`, amount: Math.min(balance, MAX) });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const payment = await run('pay', () => revenueService.recordPayment(bill._id, { amount: value, mode, kind, reference: reference.trim() || undefined }));
    if (!payment) return;
    setSaved(payment);
    onDone();
  };

  const print = async () => {
    if (!saved) return;
    setPrinting(true);
    try {
      printReceipt(await revenueService.receipt(saved.id));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPrinting(false);
    }
  };

  return (
    <LabDialogShell title="Take a payment" icon={<Wallet size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      {saved ? (
        <>
          <div className="modal-body admit-body">
            <p className="rev-done" role="status">
              <CheckCircle2 size={18} aria-hidden="true" /> {formatRupees(saved.amount)} received by {PAY_MODE_LABEL[saved.mode] ?? saved.mode}. Receipt {saved.receiptNumber}.
            </p>
            {error && (
              <p role="alert" className="er-error">
                {error}
              </p>
            )}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Done
            </button>
            <button type="button" className="btn-primary" onClick={() => void print()} disabled={printing}>
              {printing ? 'Preparing…' : 'Print receipt'}
            </button>
          </div>
        </>
      ) : (
        <form onSubmit={(e) => void submit(e)} noValidate>
          <div className="modal-body admit-body">
            <p className="rev-dlg-sub">
              {bill.patientName} · {bill.number}
            </p>
            <div>
              <label className="form-label" htmlFor={`${uid}-amount`}>
                Amount (₹) *
              </label>
              <input id={`${uid}-amount`} className="input-field" type="number" inputMode="numeric" min={1} max={MAX} step={1} value={amount} onChange={(e) => { setAmount(e.target.value); setError(null); }} />
              {asks.length > 0 && (
                <div className="rev-quick">
                  {asks.map((a) => (
                    <button key={a.label} type="button" className="chip-btn" onClick={() => setAmount(String(a.amount))}>
                      {a.label}
                    </button>
                  ))}
                </div>
              )}
              {amount !== '' && problem && <p className="admit-hint">{problem}</p>}
            </div>
            <fieldset className="admit-fieldset">
              <legend className="form-label">Paid by</legend>
              <div className="admit-options">
                {MODES.map((m) => (
                  <label key={m} className={`admit-option${mode === m ? ' is-on' : ''}`}>
                    <input type="radio" name={`${uid}-mode`} value={m} checked={mode === m} onChange={() => setMode(m)} />
                    {PAY_MODE_LABEL[m]}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="ph-line-grid">
              <div>
                <label className="form-label" htmlFor={`${uid}-kind`}>
                  Payment for
                </label>
                <select id={`${uid}-kind`} className="form-select" value={kind} onChange={(e) => setKind(e.target.value as RevenuePaymentKind)}>
                  {KINDS.map((k) => (
                    <option key={k} value={k}>
                      {PAYMENT_KIND_LABEL[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor={`${uid}-ref`}>
                  Reference (optional)
                </label>
                <input id={`${uid}-ref`} className="input-field" maxLength={80} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} placeholder={mode === 'upi' ? 'UPI reference' : mode === 'card' ? 'Last 4 digits or slip no.' : ''} />
              </div>
            </div>
          </div>
          {error && (
            <p className="admit-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>
              {busy ? 'Saving…' : `Take ${problem ? 'payment' : formatRupees(value)}`}
            </button>
          </div>
        </form>
      )}
    </LabDialogShell>
  );
};
