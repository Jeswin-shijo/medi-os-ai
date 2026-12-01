import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Printer, Search, Trash2, UserPlus } from 'lucide-react';
import { errorMessage } from '../services/api';
import { eyeApi, rupees, type BillItem, type EyeBill, type EyePatient, type StockItem } from './eyeApi';
import { useEye } from './eyeCtx';
import { Avatar } from './eyeKit';
import { printBill } from './eyePrints';

export interface CartLine {
  stock: StockItem;
  qty: number;
  rate: number;
}

const MODES = ['Cash', 'UPI', 'Card'];

/** Pick or quick-add the patient a counter sale is billed to. */
export const PatientPicker: React.FC<{ value: EyePatient | null; onChange: (p: EyePatient | null) => void }> = ({ value, onChange }) => {
  const { toast } = useEye();
  const [q, setQ] = useState('');
  const [list, setList] = useState<EyePatient[]>([]);
  const [quick, setQuick] = useState<{ name: string; phone: string } | null>(null);
  useEffect(() => {
    if (q.trim().length < 2) return setList([]);
    const t = window.setTimeout(() => eyeApi.patients(q).then((r) => setList(r.slice(0, 6))).catch(() => setList([])), 250);
    return () => window.clearTimeout(t);
  }, [q]);
  if (value)
    return (
      <div className="eye-item">
        <Avatar name={value.name} photo={value.photo} size={34} />
        <div className="eye-item-main">
          <b>{value.name}</b>
          <small>
            {value.mrn} · {value.phone || 'no phone'}
            {value.allergies ? ` · Allergy: ${value.allergies}` : ''}
          </small>
        </div>
        <button className="eye-btn sm" onClick={() => onChange(null)}>
          Change
        </button>
      </div>
    );
  return (
    <div>
      <div className="eye-row">
        <div style={{ position: 'relative', flex: 1 }}>
          <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
          <input className="eye-input" style={{ paddingLeft: 30 }} placeholder="Customer: name, UHID or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find customer" />
        </div>
        <button className="eye-btn sm" onClick={() => setQuick({ name: q, phone: '' })}>
          <UserPlus size={12} /> New
        </button>
      </div>
      <div className="eye-list" style={{ marginTop: 6 }}>
        {list.map((p) => (
          <button key={p.id} className="eye-item" onClick={() => onChange(p)}>
            <Avatar name={p.name} size={28} />
            <div className="eye-item-main">
              <b>{p.name}</b>
              <small>
                {p.mrn} · {p.phone}
              </small>
            </div>
          </button>
        ))}
      </div>
      {quick && (
        <div className="eye-item" style={{ marginTop: 6, flexWrap: 'wrap' }}>
          <input className="eye-input" style={{ flex: 2, minWidth: 140 }} placeholder="Name" value={quick.name} onChange={(e) => setQuick({ ...quick, name: e.target.value })} aria-label="New customer name" />
          <input className="eye-input" style={{ flex: 1, minWidth: 120 }} placeholder="Phone" inputMode="tel" value={quick.phone} onChange={(e) => setQuick({ ...quick, phone: e.target.value })} aria-label="New customer phone" />
          <button
            className="eye-btn sm primary"
            disabled={!quick.name.trim()}
            onClick={async () => {
              try {
                const p = await eyeApi.createPatient({ name: quick.name, phone: quick.phone, referralSource: 'Counter customer' });
                onChange(p);
                setQuick(null);
                toast(`${p.name} added · ${p.mrn}`, 'success');
              } catch (e) {
                toast(errorMessage(e), 'error');
              }
            }}
          >
            Add
          </button>
        </div>
      )}
    </div>
  );
};

/** Item search grid for a counter (filtered stock). */
export const ItemGrid: React.FC<{ stock: StockItem[]; onAdd: (s: StockItem) => void; placeholder?: string }> = ({ stock, onAdd, placeholder }) => {
  const [q, setQ] = useState('');
  const shown = useMemo(() => stock.filter((s) => `${s.brand} ${s.name} ${s.kind} ${s.sku ?? ''}`.toLowerCase().includes(q.toLowerCase())).slice(0, 60), [stock, q]);
  return (
    <div>
      <div style={{ position: 'relative', marginBottom: 8 }}>
        <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
        <input className="eye-input" style={{ paddingLeft: 30 }} placeholder={placeholder ?? 'Search items'} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
      </div>
      <div className="eye-pos-grid">
        {shown.map((s) => (
          <button key={s.id} className="eye-pos-item" disabled={s.qty <= 0} onClick={() => onAdd(s)} title={s.qty <= 0 ? 'Out of stock' : 'Add to bill'}>
            <small>
              {s.kind} · {s.brand}
            </small>
            <b>{s.name}</b>
            <span className="eye-row" style={{ justifyContent: 'space-between' }}>
              <b style={{ color: '#3ef0b8' }}>{rupees(s.price)}</b>
              <span className={`eye-pill ${s.qty <= 0 ? 'red' : s.qty <= s.reorderLevel ? 'orange' : ''}`}>{s.qty} left</span>
            </span>
            {s.expiry && <small>Exp {s.expiry}{s.batch ? ` · ${s.batch}` : ''}</small>}
          </button>
        ))}
        {shown.length === 0 && <div className="eye-empty">No item.</div>}
      </div>
    </div>
  );
};

/**
 * The bill being built: lines, quantity, discount, one or more payments (cash + UPI…), then save and print.
 * Every line is a stock item, so the shelf goes down when the bill is saved.
 */
export const CartPanel: React.FC<{
  lines: CartLine[];
  setLines: (l: CartLine[]) => void;
  patient: EyePatient | null;
  category: 'Pharmacy' | 'Optical';
  visitId?: string;
  extraItems?: BillItem[];
  onSaved: (b: EyeBill) => void;
  autoDiscount?: { amount: number; reason: string } | null;
}> = ({ lines, setLines, patient, category, visitId, extraItems = [], onSaved, autoDiscount }) => {
  const { toast, settings } = useEye();
  const [discount, setDiscount] = useState('');
  const [reason, setReason] = useState('');
  const [payments, setPayments] = useState<{ mode: string; amount: string; ref: string }[]>([{ mode: 'Cash', amount: '', ref: '' }]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!autoDiscount) return;
    setDiscount(autoDiscount.amount ? String(autoDiscount.amount) : '');
    setReason(autoDiscount.reason);
  }, [autoDiscount?.amount, autoDiscount?.reason]);

  const gross = lines.reduce((s, l) => s + l.qty * l.rate, 0) + extraItems.reduce((s, i) => s + i.amount, 0);
  const disc = Math.min(gross, Number(discount) || 0);
  const total = Math.round((gross - disc) * 100) / 100;
  const scale = gross ? total / gross : 1;
  const gst = lines.reduce((s, l) => s + (l.qty * l.rate * scale * (l.stock.gstRate ?? 0)) / (100 + (l.stock.gstRate ?? 0)), 0);
  const entered = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);

  useEffect(() => {
    // Keep a single payment equal to the total until the user splits it.
    setPayments((ps) => (ps.length === 1 ? [{ ...ps[0], amount: total ? String(total) : '' }] : ps));
  }, [total]);

  const setQty = (i: number, qty: number) => {
    const l = lines[i];
    if (qty < 1) return setLines(lines.filter((_, j) => j !== i));
    if (qty > l.stock.qty) return toast(`Only ${l.stock.qty} of ${l.stock.name} in stock`, 'warning');
    setLines(lines.map((x, j) => (j === i ? { ...x, qty } : x)));
  };

  const save = async () => {
    if (!patient) return toast('Choose the customer first', 'warning');
    setBusy(true);
    try {
      const b = await eyeApi.createBill({
        patientId: patient.id,
        visitId,
        category,
        items: [...lines.map((l) => ({ stockId: l.stock.id, qty: l.qty, rate: l.rate, category, label: `${l.stock.brand} ${l.stock.name}`.trim() })), ...extraItems],
        discount: disc,
        discountReason: reason,
        payments: payments.filter((p) => Number(p.amount) > 0).map((p) => ({ mode: p.mode, amount: Number(p.amount), ref: p.ref }))
      });
      toast(`${b.billNo} saved · ${rupees(b.total)} · ${b.status}`, 'success');
      printBill(b, settings?.hospitalName);
      setLines([]);
      setDiscount('');
      setReason('');
      setPayments([{ mode: 'Cash', amount: '', ref: '' }]);
      onSaved(b);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="eye-stack" style={{ gap: 10 }}>
      {lines.length === 0 && extraItems.length === 0 ? (
        <div className="eye-empty">Add items to the bill.</div>
      ) : (
        <div className="eye-list">
          {lines.map((l, i) => (
            <div key={l.stock.id} className="eye-item" style={{ flexWrap: 'wrap' }}>
              <div className="eye-item-main" style={{ minWidth: 160 }}>
                <b>{l.stock.name}</b>
                <small>
                  {l.stock.brand}
                  {l.stock.batch ? ` · Batch ${l.stock.batch}` : ''}
                  {l.stock.expiry ? ` · Exp ${l.stock.expiry}` : ''}
                  {l.stock.gstRate ? ` · GST ${l.stock.gstRate}%` : ''}
                </small>
              </div>
              <div className="eye-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                <button className="eye-icon-btn" onClick={() => setQty(i, l.qty - 1)} aria-label="One less">
                  <Minus size={12} />
                </button>
                <b className="eye-num" style={{ width: 26, textAlign: 'center' }}>
                  {l.qty}
                </b>
                <button className="eye-icon-btn" onClick={() => setQty(i, l.qty + 1)} aria-label="One more">
                  <Plus size={12} />
                </button>
              </div>
              <input className="eye-input" style={{ width: 90, textAlign: 'right' }} type="number" min={0} value={l.rate} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, rate: Number(e.target.value) || 0 } : x)))} aria-label={`${l.stock.name} rate`} />
              <b className="eye-num" style={{ width: 80, textAlign: 'right' }}>
                {rupees(l.qty * l.rate)}
              </b>
              <button className="eye-icon-btn" onClick={() => setLines(lines.filter((_, j) => j !== i))} aria-label={`Remove ${l.stock.name}`}>
                <Trash2 size={12} />
              </button>
            </div>
          ))}
          {extraItems.map((x) => (
            <div key={x.label} className="eye-item">
              <div className="eye-item-main">
                <b>{x.label}</b>
              </div>
              <b className="eye-num">{rupees(x.amount)}</b>
            </div>
          ))}
        </div>
      )}
      <div className="eye-form">
        <div className="eye-field">
          <label htmlFor={`cd-${category}`}>Discount ₹</label>
          <input id={`cd-${category}`} className="eye-input" type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} />
        </div>
        <div className="eye-field">
          <label htmlFor={`cr-${category}`}>Reason {disc >= gross * 0.2 && disc > 0 ? '*' : ''}</label>
          <input id={`cr-${category}`} className="eye-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Senior citizen, staff, camp…" />
        </div>
      </div>
      <div>
        <div className="eye-section-title">Payment</div>
        {payments.map((p, i) => (
          <div key={i} className="eye-row" style={{ marginBottom: 6, flexWrap: 'nowrap' }}>
            <select className="eye-select" style={{ width: 110 }} value={p.mode} onChange={(e) => setPayments(payments.map((x, j) => (j === i ? { ...x, mode: e.target.value } : x)))} aria-label="Payment mode">
              {[...MODES, ...(patient?.insuranceScheme ? [`Insurance (${patient.insuranceScheme})`] : [])].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <input className="eye-input" type="number" min={0} style={{ flex: 1 }} value={p.amount} onChange={(e) => setPayments(payments.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} aria-label="Amount" />
            {p.mode !== 'Cash' && <input className="eye-input" style={{ flex: 1 }} placeholder="Ref / UTR" value={p.ref} onChange={(e) => setPayments(payments.map((x, j) => (j === i ? { ...x, ref: e.target.value } : x)))} aria-label="Payment reference" />}
            {payments.length > 1 && (
              <button className="eye-icon-btn" onClick={() => setPayments(payments.filter((_, j) => j !== i))} aria-label="Remove payment">
                <Trash2 size={12} />
              </button>
            )}
          </div>
        ))}
        {payments.length < 3 && (
          <button className="eye-btn sm" onClick={() => setPayments([...payments, { mode: 'UPI', amount: String(Math.max(0, Math.round((total - entered) * 100) / 100)), ref: '' }])}>
            <Plus size={12} /> Split payment
          </button>
        )}
      </div>
      <div className="eye-total-box">
        <div className="row">
          <span>Gross</span>
          <span>{rupees(gross)}</span>
        </div>
        {disc > 0 && (
          <div className="row">
            <span>Discount</span>
            <span>- {rupees(disc)}</span>
          </div>
        )}
        <div className="row">
          <span>GST included</span>
          <span>{rupees(gst)}</span>
        </div>
        <div className="row">
          <span>Paying now</span>
          <span>{rupees(Math.min(entered, total))}</span>
        </div>
        {entered < total && (
          <div className="row" style={{ color: 'var(--orange-dark)' }}>
            <span>Balance (credit)</span>
            <span>{rupees(total - entered)}</span>
          </div>
        )}
        <div className="row big">
          <span>Total</span>
          <span>{rupees(total)}</span>
        </div>
      </div>
      <button className="eye-btn primary" style={{ justifyContent: 'center', padding: 12 }} disabled={busy || !patient || total <= 0} onClick={save}>
        <Printer size={15} /> Save bill & print
      </button>
    </div>
  );
};
