import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarX, ClipboardList, IndianRupee, PackagePlus, Pill, Receipt, ShoppingCart, Store, TrendingUp } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, niceDate, rupees, todayIso, type EyePatient, type PharmacyRx, type PharmacyStats, type StockItem } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { Avatar, BarChart, KpiTile, Panel, Tabs } from '../eyeKit';
import { CartPanel, ItemGrid, PatientPicker, type CartLine } from '../SaleCart';

type Tab = 'dispense' | 'counter' | 'stock' | 'alerts';
const PHARMACY_KINDS = ['Drop', 'Tablet', 'Ointment', 'Pharmacy consumable'];

export const EyePharmacyScreen: React.FC = () => {
  const { toast } = useEye();
  const [tab, setTab] = useState<Tab>('dispense');
  const [queue, setQueue] = useState<PharmacyRx[]>([]);
  const [stats, setStats] = useState<PharmacyStats | null>(null);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [rx, setRx] = useState<PharmacyRx | null>(null);
  const [rxPatient, setRxPatient] = useState<EyePatient | null>(null);
  const [rxLines, setRxLines] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState<EyePatient | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [receive, setReceive] = useState<{ item: StockItem; qty: string; batch: string; expiry: string; price: string } | null>(null);

  const load = useCallback(() => {
    eyeApi.pharmacyQueue().then(setQueue).catch((e) => toast(errorMessage(e), 'error'));
    eyeApi.pharmacyStats().then(setStats).catch(() => undefined);
    eyeApi.stock().then((s) => setStock(s.filter((x) => PHARMACY_KINDS.includes(x.kind)))).catch(() => undefined);
  }, [toast]);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 30_000);
    return () => window.clearInterval(t);
  }, [load]);

  // Open a prescription: each drop pre-filled with its best shelf match.
  const openRx = async (r: PharmacyRx) => {
    setRx(r);
    setRxLines(r.lines.flatMap((l) => (l.candidates[0] && l.candidates[0].qty > 0 ? [{ stock: l.candidates[0], qty: 1, rate: l.candidates[0].price }] : [])));
    try {
      setRxPatient((await eyeApi.patient(r.patientId)).patient);
    } catch {
      setRxPatient(null);
    }
  };

  const addTo = (setter: (l: CartLine[]) => void, current: CartLine[]) => (s: StockItem) => {
    const i = current.findIndex((l) => l.stock.id === s.id);
    if (i >= 0) {
      if (current[i].qty >= s.qty) return toast(`Only ${s.qty} in stock`, 'warning');
      setter(current.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l)));
    } else setter([...current, { stock: s, qty: 1, rate: s.price }]);
  };

  const doReceive = async () => {
    if (!receive) return;
    try {
      await eyeApi.receiveStock(receive.item.id, { qty: Number(receive.qty) || 0, batch: receive.batch || undefined, expiry: receive.expiry || undefined, price: Number(receive.price) || undefined });
      toast(`${receive.qty} × ${receive.item.name} received`, 'success');
      setReceive(null);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const in60 = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + 60);
    return d.toISOString().slice(0, 10);
  }, []);

  return (
    <div className="eye-stack">
      <div className="eye-tiles">
        <KpiTile icon={IndianRupee} tone="green" label="Sales today" value={rupees(stats?.todaySales ?? 0)} sub={`${stats?.todayBills ?? 0} bills`} />
        <KpiTile icon={ClipboardList} tone="blue" label="Prescriptions to dispense" value={queue.length} sub="from today's consultations" onClick={() => setTab('dispense')} />
        <KpiTile icon={TrendingUp} tone="purple" label="Sales · last 30 days" value={rupees(stats?.monthSales ?? 0)} />
        <KpiTile icon={AlertTriangle} tone="orange" label="Low stock" value={stats?.lowStock.length ?? 0} sub="at or below reorder level" onClick={() => setTab('alerts')} />
        <KpiTile icon={CalendarX} tone="red" label="Expiring ≤ 60 days" value={stats?.expiring.length ?? 0} sub={`stock value ${rupees(stats?.stockValue ?? 0)}`} onClick={() => setTab('alerts')} />
      </div>

      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { id: 'dispense', label: `Dispense prescriptions (${queue.length})` },
          { id: 'counter', label: 'Counter sale' },
          { id: 'stock', label: 'Stock & receiving' },
          { id: 'alerts', label: 'Expiry & reorder' }
        ]}
      />

      {tab === 'dispense' && (
        <div className="eye-grid side">
          <Panel title="Prescriptions waiting" icon={ClipboardList} live>
            <div className="eye-list">
              {queue.length === 0 && <div className="eye-empty">Every prescription today is dispensed.</div>}
              {queue.map((r) => (
                <button key={r.id} className={`eye-item${rx?.id === r.id ? ' selected' : ''}`} onClick={() => openRx(r)}>
                  <span className="eye-token">{r.token}</span>
                  <div className="eye-item-main">
                    <b>{r.patientName}</b>
                    <small>
                      {r.lines.length} item{r.lines.length > 1 ? 's' : ''} · {r.examBy || r.doctor}
                    </small>
                  </div>
                </button>
              ))}
            </div>
          </Panel>
          {!rx ? (
            <Panel title="Dispense" icon={Pill}>
              <div className="eye-empty">Pick a prescription. Each drop is matched to the shelf with its batch and expiry.</div>
            </Panel>
          ) : (
            <div className="eye-grid c2" style={{ alignItems: 'start' }}>
              <Panel title={`Prescription · token ${rx.token}`} icon={Pill}>
                <div className="eye-row" style={{ flexWrap: 'nowrap', marginBottom: 10 }}>
                  <Avatar name={rx.patientName} photo={rxPatient?.photo} size={40} />
                  <div>
                    <b>{rx.patientName}</b>
                    <div className="eye-muted">
                      {rx.mrn} · {rx.age}/{rx.sex?.[0]} · {rx.examBy || rx.doctor}
                    </div>
                    {rxPatient?.allergies && <span className="eye-pill red">Allergy: {rxPatient.allergies}</span>}
                  </div>
                </div>
                <div className="eye-list">
                  {rx.lines.map((l, i) => (
                    <div key={i} className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                      <b>{l.drop.name}</b>
                      <small className="eye-muted">
                        {l.drop.eye} · {l.drop.frequency} · {l.drop.duration}
                      </small>
                      {l.candidates.length === 0 ? (
                        <span className="eye-pill red">Not on the shelf — use counter search</span>
                      ) : (
                        <select
                          className="eye-select"
                          value={rxLines.find((x) => l.candidates.some((c) => c.id === x.stock.id))?.stock.id ?? ''}
                          onChange={(e) => {
                            const s = l.candidates.find((c) => c.id === e.target.value);
                            const rest = rxLines.filter((x) => !l.candidates.some((c) => c.id === x.stock.id));
                            setRxLines(s ? [...rest, { stock: s, qty: 1, rate: s.price }] : rest);
                          }}
                          aria-label={`Shelf item for ${l.drop.name}`}
                        >
                          <option value="">Do not dispense</option>
                          {l.candidates.map((c) => (
                            <option key={c.id} value={c.id} disabled={c.qty <= 0}>
                              {c.brand} {c.name} · {rupees(c.price)} · {c.qty} left{c.expiry ? ` · exp ${c.expiry}` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  ))}
                </div>
                <div className="eye-section-title" style={{ marginTop: 12 }}>
                  Add another item
                </div>
                <ItemGrid stock={stock} onAdd={addTo(setRxLines, rxLines)} placeholder="Search drops, tablets, shields" />
              </Panel>
              <Panel title="Bill" icon={Receipt}>
                <CartPanel
                  lines={rxLines}
                  setLines={setRxLines}
                  patient={rxPatient}
                  category="Pharmacy"
                  visitId={rx.id}
                  onSaved={() => {
                    setRx(null);
                    load();
                  }}
                />
              </Panel>
            </div>
          )}
        </div>
      )}

      {tab === 'counter' && (
        <div className="eye-grid c2" style={{ alignItems: 'start' }}>
          <Panel title="Items" icon={Store}>
            <ItemGrid stock={stock} onAdd={addTo(setLines, lines)} placeholder="Search drops, tablets, shields" />
          </Panel>
          <Panel title="Counter bill" icon={ShoppingCart}>
            <PatientPicker value={customer} onChange={setCustomer} />
            <div style={{ marginTop: 10 }}>
              <CartPanel lines={lines} setLines={setLines} patient={customer} category="Pharmacy" onSaved={() => load()} />
            </div>
          </Panel>
        </div>
      )}

      {tab === 'stock' && (
        <Panel title="Pharmacy stock" icon={PackagePlus}>
          <div className="eye-table-wrap">
            <table className="eye-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Type</th>
                  <th>Batch</th>
                  <th>Expiry</th>
                  <th>MRP</th>
                  <th>In stock</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {stock.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <b>{s.name}</b>
                      <div className="eye-muted">
                        {s.brand} {s.sku ? `· ${s.sku}` : ''}
                      </div>
                    </td>
                    <td>{s.kind}</td>
                    <td className="eye-num">{s.batch || '—'}</td>
                    <td style={{ color: s.expiry && s.expiry <= in60 ? 'var(--red-dark)' : undefined }}>{s.expiry ? niceDate(s.expiry) : '—'}</td>
                    <td className="eye-num">{rupees(s.price)}</td>
                    <td>
                      <span className={`eye-pill ${s.qty === 0 ? 'red' : s.qty <= s.reorderLevel ? 'orange' : 'green'}`}>{s.qty}</span>
                    </td>
                    <td>
                      <button className="eye-btn sm" onClick={() => setReceive({ item: s, qty: '10', batch: '', expiry: '', price: String(s.price) })}>
                        <PackagePlus size={12} /> Receive
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {tab === 'alerts' && stats && (
        <div className="eye-grid c3" style={{ alignItems: 'start' }}>
          <Panel title="Reorder now" icon={AlertTriangle}>
            {stats.lowStock.length === 0 ? (
              <div className="eye-empty">Everything is above its reorder level.</div>
            ) : (
              <div className="eye-list">
                {stats.lowStock.map((s) => (
                  <div key={s.id} className="eye-item">
                    <div className="eye-item-main">
                      <b>{s.name}</b>
                      <small>
                        {s.brand} · reorder at {s.reorderLevel}
                      </small>
                    </div>
                    <span className={`eye-pill ${s.qty === 0 ? 'red' : 'orange'}`}>{s.qty} left</span>
                    <button className="eye-btn sm" onClick={() => setReceive({ item: s, qty: String(Math.max(10, s.reorderLevel * 2)), batch: '', expiry: '', price: String(s.price) })}>
                      Receive
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Panel>
          <Panel title="Expiring within 60 days" icon={CalendarX}>
            {stats.expiring.length === 0 ? (
              <div className="eye-empty">Nothing expiring soon.</div>
            ) : (
              <div className="eye-list">
                {stats.expiring.map((s) => (
                  <div key={s.id} className="eye-item">
                    <div className="eye-item-main">
                      <b>{s.name}</b>
                      <small>
                        Batch {s.batch || '—'} · {s.qty} units
                      </small>
                    </div>
                    <span className={`eye-pill ${s.expiry < todayIso() ? 'red' : 'orange'}`}>{niceDate(s.expiry)}</span>
                  </div>
                ))}
              </div>
            )}
            <p className="eye-muted">Dispense these first (first-expiry, first-out) or return to the supplier.</p>
          </Panel>
          <Panel title="Top items · 30 days" icon={TrendingUp}>
            {stats.topItems.length ? <BarChart ariaLabel="Most dispensed items, last 30 days" data={stats.topItems.map((t) => ({ label: t.label.split(' ').slice(1, 3).join(' '), value: t.qty }))} height={180} /> : <div className="eye-empty">No sales yet.</div>}
          </Panel>
        </div>
      )}

      {receive && (
        <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="rcv-t" onClick={(e) => e.target === e.currentTarget && setReceive(null)}>
          <div className="eye-modal">
            <h2 id="rcv-t">Receive stock · {receive.item.name}</h2>
            <p className="eye-muted">Now {receive.item.qty} on the shelf.</p>
            <div className="eye-form">
              <div className="eye-field">
                <label htmlFor="rcv-q">Quantity received</label>
                <input id="rcv-q" className="eye-input" type="number" min={1} value={receive.qty} onChange={(e) => setReceive({ ...receive, qty: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="rcv-b">Batch no.</label>
                <input id="rcv-b" className="eye-input" value={receive.batch} onChange={(e) => setReceive({ ...receive, batch: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="rcv-e">Expiry</label>
                <input id="rcv-e" className="eye-input" type="date" min={todayIso()} value={receive.expiry} onChange={(e) => setReceive({ ...receive, expiry: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="rcv-p">MRP ₹</label>
                <input id="rcv-p" className="eye-input" type="number" min={0} value={receive.price} onChange={(e) => setReceive({ ...receive, price: e.target.value })} />
              </div>
            </div>
            <div className="eye-modal-actions">
              <button className="eye-btn" onClick={() => setReceive(null)}>
                Cancel
              </button>
              <button className="eye-btn primary" disabled={!(Number(receive.qty) > 0)} onClick={doReceive}>
                <PackagePlus size={14} /> Add to stock
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
