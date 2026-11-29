import React, { useId, useState } from 'react';
import { IndianRupee } from 'lucide-react';
import { revenueService } from '../../services';
import { useApp } from '../../context/appContextCore';
import type { RevenuePriceCategory, RevenuePriceItem } from '../../types';
import { CATEGORY_LABEL, CHARGE_CATEGORIES } from '../../utils/revenue';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const CODE = /^[a-z]+:[a-z0-9.-]+$/;
const MAX = 1_000_000;

interface Props {
  /** The item being changed; none adds a new one. */
  item?: RevenuePriceItem;
  onClose(): void;
  onDone(): void;
}

/** Add or change one price (admin). A new price applies only to charges made after it; existing lines keep theirs. */
export const PriceDialog: React.FC<Props> = ({ item, onClose, onDone }) => {
  const uid = useId();
  const { showToast } = useApp();
  const { busy, error, run } = useErAction();
  const [code, setCode] = useState(item?.code ?? '');
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState<RevenuePriceCategory>(item?.category ?? 'other');
  const [unit, setUnit] = useState(item?.unit ?? '');
  const [price, setPrice] = useState(item ? String(item.price) : '');
  const [active, setActive] = useState(item?.active ?? true);

  const value = Number(price);
  const problem = !CODE.test(code)
    ? 'Code: lower-case letters, a colon, then letters, digits, dots or hyphens (for example lab:cbc).'
    : !name.trim()
      ? 'Enter a name.'
      : price.trim() === '' || !Number.isInteger(value) || value < 0 || value > MAX
        ? 'Price: a whole number of rupees, 0 to 10,00,000. Use 0 while the price is not known.'
        : '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run('save', async () => {
      await revenueService.savePrice({ code, name: name.trim(), category, unit: unit.trim() || undefined, price: value, active });
      return true;
    });
    if (!ok) return;
    showToast(item ? 'Price saved.' : 'Item added.', 'success');
    onDone();
    onClose();
  };

  return (
    <LabDialogShell title={item ? `Change ${item.name}` : 'Add a price'} icon={<IndianRupee size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body admit-body">
          <p className="rev-notice">A new price applies to charges made from now on. Lines already on a bill keep the price they were charged at.</p>
          <div>
            <label className="form-label" htmlFor={`${uid}-code`}>Code</label>
            <input id={`${uid}-code`} className="input-field" value={code} readOnly={!!item} maxLength={60} autoComplete="off" placeholder="lab:cbc" onChange={(e) => setCode(e.target.value.trim())} />
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-name`}>Name</label>
            <input id={`${uid}-name`} className="input-field" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="rev-two">
            <div>
              <label className="form-label" htmlFor={`${uid}-cat`}>Category</label>
              <select id={`${uid}-cat`} className="form-select" value={category} onChange={(e) => setCategory(e.target.value as RevenuePriceCategory)}>
                {CHARGE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-unit`}>Unit (optional)</label>
              <input id={`${uid}-unit`} className="input-field" value={unit} maxLength={30} placeholder="each, per day" onChange={(e) => setUnit(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-price`}>Price (₹)</label>
            <input id={`${uid}-price`} className="input-field" type="number" inputMode="numeric" min={0} value={price} onChange={(e) => setPrice(e.target.value)} />
          </div>
          <label className="rev-check">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> In use (new charges can pick it)
          </label>
          {problem && <p className="rev-dlg-sub" role="status" style={{ color: 'var(--red-dark)' }}>{problem}</p>}
        </div>
        {error && (
          <p className="admit-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy !== null || !!problem}>{busy ? 'Saving…' : 'Save price'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};
