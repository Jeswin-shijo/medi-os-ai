import React, { useId, useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { revenueService } from '../../services';
import type { RevenueBill, RevenuePriceCategory } from '../../types';
import { CATEGORY_LABEL, CHARGE_CATEGORIES } from '../../utils/revenue';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const MAX_PRICE = 1_000_000;

interface Props {
  bill: RevenueBill;
  onClose(): void;
  onDone(): void;
}

/** Add a charge the desk forgot to bill. The reason is kept with the line. */
export const AddChargeDialog: React.FC<Props> = ({ bill, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, setError, run } = useErAction();
  const [category, setCategory] = useState<RevenuePriceCategory>('other');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [reason, setReason] = useState('');

  const q = Number(qty);
  const p = Number(price);
  const problem = !name.trim()
    ? 'Name the charge.'
    : !Number.isInteger(q) || q < 1
      ? 'Quantity is a whole number, 1 or more.'
      : price === '' || !Number.isInteger(p) || p < 0 || p > MAX_PRICE
        ? 'The price is whole rupees.'
        : !reason.trim()
          ? 'Say why it is being added.'
          : '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run('add', () => revenueService.addCharge(bill._id, { category, name: name.trim(), qty: q, unitPrice: p, reason: reason.trim() }));
    if (!ok) return;
    onDone();
    onClose();
  };

  return (
    <LabDialogShell title="Add a charge" icon={<PlusCircle size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body admit-body">
          <p className="rev-dlg-sub">
            For a charge that was not billed automatically · {bill.patientName} · {bill.number}
          </p>
          <div className="ph-line-grid">
            <div>
              <label className="form-label" htmlFor={`${uid}-cat`}>Category</label>
              <select id={`${uid}-cat`} className="form-select" value={category} onChange={(e) => setCategory(e.target.value as RevenuePriceCategory)}>
                {CHARGE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-name`}>Charge *</label>
              <input id={`${uid}-name`} className="input-field" maxLength={120} autoComplete="off" value={name} onChange={(e) => { setName(e.target.value); setError(null); }} placeholder="e.g. Dressing" />
            </div>
          </div>
          <div className="ph-line-grid">
            <div>
              <label className="form-label" htmlFor={`${uid}-qty`}>Quantity</label>
              <input id={`${uid}-qty`} className="input-field" type="number" inputMode="numeric" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-price`}>Price each (₹) *</label>
              <input id={`${uid}-price`} className="input-field" type="number" inputMode="numeric" min={0} max={MAX_PRICE} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-reason`}>Reason *</label>
            <input id={`${uid}-reason`} className="input-field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Not entered at the ward" />
          </div>
          {problem && (name || price || reason) && <p className="admit-hint">{problem}</p>}
        </div>
        {error && (
          <p className="admit-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>
            {busy ? 'Adding…' : 'Add charge'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
