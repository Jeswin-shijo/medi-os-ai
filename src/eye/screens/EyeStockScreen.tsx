import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Minus, PackagePlus, Plus } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, niceDate, rupees, type StockItem } from '../eyeApi';
import { useEye } from '../eyeCtx';

type Kind = StockItem['kind'];

/** IOLs by power (what the surgeon needs on the day), and the drops and consumables. */
export const EyeStockScreen: React.FC = () => {
  const { toast } = useEye();
  const [items, setItems] = useState<StockItem[]>([]);
  const [kind, setKind] = useState<Kind>('IOL');
  const [form, setForm] = useState({ name: '', brand: '', power: '', qty: '', reorderLevel: '', price: '' });

  const load = useCallback(() => eyeApi.stock().then(setItems).catch((e) => toast(errorMessage(e), 'error')), [toast]);
  useEffect(() => {
    load();
  }, [load]);

  const adjust = async (it: StockItem, delta: number) => {
    try {
      await eyeApi.adjustStock(it.id, delta);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const add = async () => {
    try {
      await eyeApi.createStock({ kind, name: form.name, brand: form.brand, power: Number(form.power) || 0, qty: Number(form.qty) || 0, reorderLevel: Number(form.reorderLevel) || 0, price: Number(form.price) || 0 });
      toast(`${form.name} added`, 'success');
      setForm({ name: '', brand: '', power: '', qty: '', reorderLevel: '', price: '' });
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const iols = items.filter((i) => i.kind === 'IOL');
  const powers = useMemo(() => [...new Set(iols.map((i) => i.power))].sort((a, b) => a - b), [iols]);
  const models = useMemo(() => [...new Set(iols.map((i) => `${i.brand}|${i.name}`))], [iols]);
  const low = items.filter((i) => i.qty <= i.reorderLevel);
  const value = items.reduce((s, i) => s + i.qty * i.price, 0);
  const tone = (it?: StockItem) => (!it ? '' : it.qty === 0 ? 'red' : it.qty <= it.reorderLevel ? 'orange' : 'green');

  return (
    <div className="eye-stack">
      <div className="eye-grid k4">
        <div className="eye-card eye-kpi">
          <div className="eye-kpi-icon tone-blue">IOL</div>
          <div>
            <b>{iols.reduce((s, i) => s + i.qty, 0)}</b>
            <small>Lenses on the shelf · {powers.length} powers</small>
          </div>
        </div>
        <div className="eye-card eye-kpi">
          <div className="eye-kpi-icon tone-orange">!</div>
          <div>
            <b>{low.length}</b>
            <small>At or below reorder level</small>
          </div>
        </div>
        <div className="eye-card eye-kpi">
          <div className="eye-kpi-icon tone-cyan">Rx</div>
          <div>
            <b>{items.filter((i) => i.kind === 'Drop').reduce((s, i) => s + i.qty, 0)}</b>
            <small>Eye-drop bottles</small>
          </div>
        </div>
        <div className="eye-card eye-kpi">
          <div className="eye-kpi-icon tone-green">₹</div>
          <div>
            <b>{rupees(value)}</b>
            <small>Stock value</small>
          </div>
        </div>
      </div>

      <div className="eye-tabs" role="tablist">
        {(['IOL', 'Drop', 'Tablet', 'Ointment', 'Frame', 'Sunglass', 'Contact lens', 'Spectacle lens', 'Optical accessory', 'Consumable'] as Kind[]).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
            {k === 'IOL' ? 'IOL lenses (by power)' : k === 'Drop' ? 'Eye drops' : k === 'Consumable' ? 'OT consumables' : k} ({items.filter((i) => i.kind === k).length})
          </button>
        ))}
      </div>

      {kind === 'IOL' ? (
        <div className="eye-card">
          <h3>IOL power chart</h3>
          <p className="eye-muted" style={{ marginTop: 0 }}>Each cell is lenses in stock at that power. A lens comes off automatically when its surgery is marked done. Use − / + to issue or receive.</p>
          <div className="eye-table-wrap">
            <table className="eye-table eye-power-grid">
              <thead>
                <tr>
                  <th>Lens</th>
                  {powers.map((p) => (
                    <th key={p} className="eye-num">{p.toFixed(1)} D</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {models.map((m) => {
                  const [brand, name] = m.split('|');
                  return (
                    <tr key={m}>
                      <td>
                        <b>{brand}</b>
                        <div className="eye-muted">{name}</div>
                      </td>
                      {powers.map((p) => {
                        const it = iols.find((i) => i.brand === brand && i.name === name && i.power === p);
                        return (
                          <td key={p} style={{ textAlign: 'center' }}>
                            {it ? (
                              <div className="eye-cell">
                                <span className={`eye-pill ${tone(it)}`}>{it.qty}</span>
                                <div className="eye-cell-actions">
                                  <button className="eye-icon-btn" onClick={() => adjust(it, -1)} disabled={!it.qty} aria-label={`Issue one ${brand} ${p} D`}>
                                    <Minus size={11} />
                                  </button>
                                  <button className="eye-icon-btn" onClick={() => adjust(it, 1)} aria-label={`Receive one ${brand} ${p} D`}>
                                    <Plus size={11} />
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <span className="eye-muted">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="eye-card">
          <div className="eye-table-wrap">
            <table className="eye-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Brand</th>
                  <th>In stock</th>
                  <th>Reorder at</th>
                  <th>Price</th>
                  <th>Expiry</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items
                  .filter((i) => i.kind === kind)
                  .map((it) => (
                    <tr key={it.id}>
                      <td><b>{it.name}</b></td>
                      <td>{it.brand}</td>
                      <td><span className={`eye-pill ${tone(it)}`}>{it.qty}</span></td>
                      <td className="eye-num">{it.reorderLevel}</td>
                      <td className="eye-num">{rupees(it.price)}</td>
                      <td>{niceDate(it.expiry)}</td>
                      <td>
                        <div className="eye-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                          <button className="eye-btn sm" onClick={() => adjust(it, -1)} disabled={!it.qty}>Issue 1</button>
                          <button className="eye-btn sm" onClick={() => adjust(it, 10)}>+10 received</button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="eye-card">
        <h3>
          <PackagePlus size={16} /> Add {kind === 'IOL' ? 'an IOL power' : kind === 'Consumable' ? 'an OT consumable' : kind.toLowerCase()}
        </h3>
        <div className="eye-form" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))' }}>
          <div className="eye-field">
            <label htmlFor="st-name">Name</label>
            <input id="st-name" className="eye-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="eye-field">
            <label htmlFor="st-brand">Brand</label>
            <input id="st-brand" className="eye-input" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
          </div>
          {kind === 'IOL' && (
            <div className="eye-field">
              <label htmlFor="st-power">Power (D)</label>
              <input id="st-power" className="eye-input" type="number" step={0.5} value={form.power} onChange={(e) => setForm({ ...form, power: e.target.value })} />
            </div>
          )}
          <div className="eye-field">
            <label htmlFor="st-qty">Quantity</label>
            <input id="st-qty" className="eye-input" type="number" min={0} value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} />
          </div>
          <div className="eye-field">
            <label htmlFor="st-re">Reorder at</label>
            <input id="st-re" className="eye-input" type="number" min={0} value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: e.target.value })} />
          </div>
          <div className="eye-field">
            <label htmlFor="st-price">Price ₹</label>
            <input id="st-price" className="eye-input" type="number" min={0} value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
          </div>
        </div>
        <div className="eye-row" style={{ marginTop: 10 }}>
          <span className="eye-spacer" />
          <button className="eye-btn primary" disabled={!form.name.trim()} onClick={add}>
            <PackagePlus size={14} /> Add
          </button>
        </div>
      </div>
    </div>
  );
};
