import React, { useEffect, useId, useState } from 'react';
import { PlusCircle } from 'lucide-react';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RevenueBill, RevenuePriceCategory, RevenuePriceItem } from '../../types';
import { formatRupees } from '../../utils/money';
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
  const [mode, setMode] = useState<'list' | 'free'>('list');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<RevenuePriceItem[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [picked, setPicked] = useState<RevenuePriceItem | null>(null);
  const [category, setCategory] = useState<RevenuePriceCategory>('other');
  const [name, setName] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [reason, setReason] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => setQuery(search.trim()), 250);
    return () => window.clearTimeout(t);
  }, [search]);
  useEffect(() => {
    if (mode !== 'list') return;
    let alive = true;
    revenueService
      .priceList({ q: query || undefined })
      .then((r) => {
        if (!alive) return;
        setItems(r.filter((i) => i.active));
        setListError(null);
      })
      .catch((err) => alive && setListError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [mode, query]);

  const q = Number(qty);
  const p = Number(price);
  const listed = mode === 'list';
  const problem = listed && !picked
    ? 'Choose an item from the price list.'
    : !listed && !name.trim()
    ? 'Name the charge.'
    : !Number.isInteger(q) || q < 1 || q > 1000
      ? 'Quantity is a whole number, 1 to 1000.'
      : (!listed || picked?.price === 0) && (price === '' || !Number.isInteger(p) || p < 0 || p > MAX_PRICE)
        ? 'The price is whole rupees.'
        : !reason.trim()
          ? 'Say why it is being added.'
          : '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run('add', () => revenueService.addCharge(
        bill._id,
        listed && picked
          ? { code: picked.code, category: picked.category, qty: q, ...(picked.price === 0 ? { unitPrice: p } : {}), reason: reason.trim() }
          : { category, name: name.trim(), qty: q, unitPrice: p, reason: reason.trim() }
      ));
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
          <fieldset className="admit-fieldset">
            <legend className="form-label">Add from</legend>
            <div className="admit-options">
              {(['list', 'free'] as const).map((m) => (
                <label key={m} className={`admit-option${mode === m ? ' is-on' : ''}`}>
                  <input type="radio" name={`${uid}-mode`} value={m} checked={mode === m} onChange={() => { setMode(m); setError(null); }} />
                  {m === 'list' ? 'Price list' : 'Free-text line'}
                </label>
              ))}
            </div>
          </fieldset>
          {listed ? (
            <div>
              <label className="form-label" htmlFor={`${uid}-search`}>Find an item</label>
              <input id={`${uid}-search`} type="search" className="input-field" autoComplete="off" maxLength={60} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="e.g. dressing, ECG, bed" />
              {listError ? (
                <p className="er-error" role="alert">{listError}</p>
              ) : !items ? (
                <p className="admit-hint">Loading the price list…</p>
              ) : items.length === 0 ? (
                <p className="admit-hint">No item matches. Use a free-text line instead.</p>
              ) : (
                <ul className="rev-pick" aria-label="Price list items">
                  {items.slice(0, 30).map((i) => (
                    <li key={i._id}>
                      <button type="button" className={`rev-pick-item${picked?._id === i._id ? ' is-on' : ''}`} aria-pressed={picked?._id === i._id} onClick={() => { setPicked(i); setError(null); }}>
                        <span className="rev-pick-name">{i.name}<span className="er-sub lab-block">{CATEGORY_LABEL[i.category]} · per {i.unit || 'unit'}</span></span>
                        {i.price === 0 ? <span className="status-pill sm orange">Needs price</span> : <b>{formatRupees(i.price)}</b>}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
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
          )}
          <div className="ph-line-grid">
            <div>
              <label className="form-label" htmlFor={`${uid}-qty`}>Quantity</label>
              <input id={`${uid}-qty`} className="input-field" type="number" inputMode="numeric" min={1} max={1000} step={1} value={qty} onChange={(e) => setQty(e.target.value)} />
            </div>
            {(!listed || picked?.price === 0) && (
              <div>
                <label className="form-label" htmlFor={`${uid}-price`}>Price each (₹) *</label>
                <input id={`${uid}-price`} className="input-field" type="number" inputMode="numeric" min={0} max={MAX_PRICE} step={1} value={price} onChange={(e) => setPrice(e.target.value)} />
              </div>
            )}
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-reason`}>Reason *</label>
            <input id={`${uid}-reason`} className="input-field" maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Not entered at the ward" />
          </div>
          {problem && (picked || name || price || reason) && <p className="admit-hint">{problem}</p>}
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
