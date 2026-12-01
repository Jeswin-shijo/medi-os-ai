import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, CalendarDays, Clock, Contact, Eye, Glasses, IndianRupee, Package, PackageCheck, ShoppingCart, Store, Sun, TrendingUp, Users, type LucideIcon } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { dioptre, eyeApi, niceDate, pctChange, rupees, todayIso, type EyePatient, type Offer, type OpticalCustomer, type OpticalDashboard, type StockItem } from '../eyeApi';
import { ProductArt } from '../eyeArt2';
import { errorMessage as errMsg } from '../../services/api';
import { useEye } from '../eyeCtx';
import { BarChart, Donut, KpiTile, LineChart, Meter, Panel, Tabs } from '../eyeKit';
import { OpticalOrders } from '../OpticalOrders';
import { CartPanel, ItemGrid, PatientPicker, type CartLine } from '../SaleCart';

type Tab = 'dashboard' | 'counter' | 'orders' | 'customers' | 'frames' | 'lenses' | 'offers';
const OPTICAL_KINDS = ['Frame', 'Sunglass', 'Contact lens', 'Spectacle lens', 'Optical accessory'];
const KIND_ICON: Record<string, LucideIcon> = { Frame: Glasses, Sunglass: Sun, 'Contact lens': Contact, 'Spectacle lens': Eye, 'Optical accessory': Package };

/** Spectacles on a chart background, drawn. */
const GlassesBanner: React.FC<{ hospital?: string }> = ({ hospital }) => (
  <div className="eye-hero" style={{ minHeight: 200 }}>
    <svg viewBox="0 0 400 200" aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="lensG" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5fc8ff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#0a6cf0" stopOpacity="0.1" />
        </linearGradient>
      </defs>
      {['E', 'F P', 'T O Z', 'L P E D'].map((row, i) => (
        <text key={row} x="70" y={40 + i * 34} textAnchor="middle" fontSize={30 - i * 6} fontWeight="700" fill="#5fb6ff" opacity="0.18" letterSpacing="6">
          {row}
        </text>
      ))}
      <g transform="translate(30 95)">
        <rect x="0" y="0" width="120" height="78" rx="34" fill="url(#lensG)" stroke="#9fd4ff" strokeWidth="5" />
        <rect x="160" y="0" width="120" height="78" rx="34" fill="url(#lensG)" stroke="#9fd4ff" strokeWidth="5" />
        <path d="M120 26 Q140 10 160 26" fill="none" stroke="#9fd4ff" strokeWidth="5" />
        <path d="M0 20 L-25 10" stroke="#9fd4ff" strokeWidth="5" />
        <path d="M280 20 L305 10" stroke="#9fd4ff" strokeWidth="5" />
        <path d="M20 14 Q40 6 58 12" stroke="#fff" strokeWidth="3" opacity="0.6" fill="none" />
        <path d="M180 14 Q200 6 218 12" stroke="#fff" strokeWidth="3" opacity="0.6" fill="none" />
      </g>
    </svg>
    <div className="eye-hero-text" style={{ maxWidth: '45%' }}>
      <h2 style={{ fontStyle: 'italic' }}>Better Vision, Brighter Tomorrow</h2>
      {hospital && <p className="eye-muted" style={{ margin: 0 }}>{hospital} Opticals</p>}
    </div>
  </div>
);

export const EyeOpticalScreen: React.FC = () => {
  const { toast, settings, go } = useEye();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [d, setD] = useState<OpticalDashboard | null>(null);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [customer, setCustomer] = useState<EyePatient | null>(null);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [trendRange, setTrendRange] = useState<'week' | 'month'>('week');
  const [offers, setOffers] = useState<Offer[]>([]);
  const [customers, setCustomers] = useState<OpticalCustomer[]>([]);
  const [custQ, setCustQ] = useState('');
  const [newOffer, setNewOffer] = useState({ name: '', appliesTo: 'Sunglass', percent: '10', to: '' });

  const load = useCallback(() => {
    eyeApi.opticalDashboard().then(setD).catch((e) => toast(errorMessage(e), 'error'));
    eyeApi.stock().then((s) => setStock(s.filter((x) => OPTICAL_KINDS.includes(x.kind)))).catch(() => undefined);
    eyeApi.offers().then(setOffers).catch(() => undefined);
  }, [toast]);
  useEffect(() => {
    if (tab !== 'customers') return;
    const t = window.setTimeout(() => eyeApi.opticalCustomers(custQ || undefined).then(setCustomers).catch(() => undefined), 250);
    return () => window.clearTimeout(t);
  }, [tab, custQ]);

  // Running offers apply themselves to the counter bill; the cashier can still change the discount.
  const today = todayIso();
  const running = useMemo(() => offers.filter((o) => o.active && (!o.from || o.from <= today) && (!o.to || o.to >= today)), [offers, today]);
  const autoDiscount = useMemo(() => {
    let amount = 0;
    const names = new Set<string>();
    for (const l of lines) {
      const best = running.filter((o) => o.appliesTo === l.stock.kind || o.appliesTo === 'All optical').sort((a, b) => b.percent - a.percent)[0];
      if (best) {
        amount += (l.qty * l.rate * best.percent) / 100;
        names.add(`${best.name}`);
      }
    }
    return { amount: Math.round(amount), reason: names.size ? `Offer: ${[...names].join(', ')}` : '' };
  }, [lines, running]);
  useEffect(() => {
    load();
  }, [load, tab]);

  const add = (s: StockItem) => {
    const i = lines.findIndex((l) => l.stock.id === s.id);
    if (i >= 0) {
      if (lines[i].qty >= s.qty) return toast(`Only ${s.qty} in stock`, 'warning');
      setLines(lines.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l)));
    } else setLines([...lines, { stock: s, qty: 1, rate: s.price }]);
  };

  return (
    <div className="eye-stack">
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { id: 'dashboard', label: 'Dashboard' },
          { id: 'counter', label: 'Sales & Billing' },
          { id: 'orders', label: `Spectacle orders${d ? ` (${d.inLab + d.readyOrders} open)` : ''}` },
          { id: 'customers', label: 'Customers' },
          { id: 'frames', label: 'Frame Inventory' },
          { id: 'lenses', label: 'Lens Inventory' },
          { id: 'offers', label: `Offers & Discounts (${running.length})` }
        ]}
      />

      {tab === 'dashboard' && !d && <div className="eye-empty">Loading…</div>}
      {tab === 'dashboard' && d && (
        <>
          <div className="eye-tiles">
            <KpiTile icon={Users} tone="blue" label="Total Customers" value={d.kpis.customers.toLocaleString('en-IN')} delta={pctChange(d.kpis.customers, d.prev.customers)} sub="vs 30 days ago" onClick={() => setTab('customers')} />
            <KpiTile icon={IndianRupee} tone="green" label="Sales · last 30 days" value={rupees(d.kpis.monthSales)} delta={pctChange(d.kpis.monthSales, d.prev.monthSales)} sub="vs previous 30 days" />
            <KpiTile icon={CalendarDays} tone="purple" label="Appointments Today" value={d.kpis.appointmentsToday} sub="optical & contact lens" onClick={() => go('appointments')} />
            <KpiTile icon={Glasses} tone="orange" label="Frames Sold · 30 days" value={d.kpis.framesSold} delta={pctChange(d.kpis.framesSold, d.prev.framesSold)} sub={`${d.readyOrders} ready · ${d.inLab} in lab`} onClick={() => setTab('orders')} />
          </div>

          <div className="eye-dash-3" style={{ gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr)' }}>
            <Panel
              title="Sales Trend"
              icon={TrendingUp}
              action={
                <Tabs<'week' | 'month'>
                  value={trendRange}
                  onChange={setTrendRange}
                  options={[
                    { id: 'week', label: 'This week' },
                    { id: 'month', label: '30 days' }
                  ]}
                />
              }
            >
              {trendRange === 'week' ? (
                <LineChart ariaLabel="Optical sales per day, last 7 days" area money labels={d.trend.map((t) => new Date(`${t.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short' }))} series={[{ name: 'Sales', values: d.trend.map((t) => t.amount) }]} />
              ) : (
                <LineChart ariaLabel="Optical sales per day, last 30 days" area money labels={d.trend30.map((t) => new Date(`${t.date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }))} series={[{ name: 'Sales', values: d.trend30.map((t) => t.amount) }]} />
              )}
            </Panel>
            <Panel title="Services" icon={Store}>
              <div className="eye-quick" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
                <button className="eye-quick-btn" onClick={() => setTab('orders')}>
                  <Glasses size={30} /> Frame selection
                </button>
                <button className="eye-quick-btn" onClick={() => go('workup')}>
                  <Eye size={30} /> Eye test
                </button>
                <button className="eye-quick-btn" onClick={() => setTab('counter')}>
                  <Contact size={30} /> Contact lenses
                </button>
                <button className="eye-quick-btn" onClick={() => setTab('counter')}>
                  <Sun size={30} /> Sunglasses
                </button>
              </div>
            </Panel>
            <Panel title="Upcoming Appointments" icon={Clock}>
              {d.appointments.length === 0 ? (
                <div className="eye-empty">No optical bookings today.</div>
              ) : (
                <div className="eye-list">
                  {d.appointments.map((a) => (
                    <div key={a.id} className="eye-item">
                      <b className="eye-num" style={{ width: 52 }}>
                        {a.time}
                      </b>
                      <div className="eye-item-main">
                        <b>{a.patientName}</b>
                        <small>{a.reason || a.department}</small>
                      </div>
                      <span className={`eye-pill ${a.status === 'completed' ? 'blue' : a.status === 'confirmed' ? 'green' : 'orange'}`}>{a.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>

          <div className="eye-dash-3" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr)' }}>
            <Panel title="Customer Queue" icon={Users} action={<button className="eye-btn sm" onClick={() => setTab('orders')}>Orders</button>}>
              {d.queue.length === 0 ? (
                <div className="eye-empty">No one at the optical counter.</div>
              ) : (
                <table className="eye-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Customer</th>
                      <th>Prescription</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.queue.map((v) => (
                      <tr key={v.id} style={{ cursor: 'pointer' }} onClick={() => setTab('orders')}>
                        <td>
                          <span className="eye-token">{v.token}</span>
                        </td>
                        <td>
                          <b>{v.patientName}</b>
                          <div className="eye-muted">{v.mrn}</div>
                        </td>
                        <td className="eye-num">{v.glassesRx ? `RE ${dioptre(v.glassesRx.re?.sph)} · LE ${dioptre(v.glassesRx.le?.sph)}` : 'Frame / lens check'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
            <GlassesBanner hospital={settings?.hospitalName} />
            <Panel title="Alerts & Notifications" icon={AlertTriangle}>
              {d.lowStock.length === 0 && d.readyOrders === 0 && !d.offers.length && !d.newArrivals.length ? (
                <div className="eye-empty">All clear.</div>
              ) : (
                <div style={{ maxHeight: 230, overflowY: 'auto' }}>
                  {d.readyOrders > 0 && (
                    <button className="eye-alert-row" onClick={() => setTab('orders')}>
                      <span className="eye-alert-ic good">✓</span>
                      <span>
                        <b>{d.readyOrders} spectacle order{d.readyOrders > 1 ? 's' : ''} ready</b>
                        <small>Call the patients to collect</small>
                      </span>
                    </button>
                  )}
                  {d.offers.map((o) => (
                    <button key={o.id} className="eye-alert-row" onClick={() => setTab('offers')}>
                      <span className="eye-alert-ic warning">%</span>
                      <span>
                        <b>Offer: {o.name}</b>
                        <small>{o.percent}% off {o.appliesTo.toLowerCase()}{o.to ? ` · till ${niceDate(o.to)}` : ''}</small>
                      </span>
                    </button>
                  ))}
                  {d.newArrivals.length > 0 && (
                    <button className="eye-alert-row" onClick={() => setTab('frames')}>
                      <span className="eye-alert-ic info">i</span>
                      <span>
                        <b>New collection arrived</b>
                        <small>{d.newArrivals.map((n) => `${n.brand} ${n.name}`).join(', ')}</small>
                      </span>
                    </button>
                  )}
                  {d.lowStock.map((s) => (
                    <button key={s.id} className="eye-alert-row" onClick={() => setTab(s.kind === 'Frame' ? 'frames' : 'lenses')}>
                      <span className={`eye-alert-ic ${s.qty === 0 ? 'critical' : 'warning'}`}>!</span>
                      <span>
                        <b>Low stock: {s.name}</b>
                        <small>
                          {s.brand} · only {s.qty} left
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </Panel>
          </div>

          <div className="eye-dash-4">
            <Panel title="Inventory Status" icon={Package}>
              {d.inventory.map((i) => {
                const max = Math.max(...d.inventory.map((x) => x.qty), 1);
                return <Meter key={i.kind} icon={KIND_ICON[i.kind]} label={`${i.kind} · ${i.qty}`} pct={Math.round((i.qty / max) * 100)} />;
              })}
              <p className="eye-muted" style={{ margin: '6px 0 0' }}>Bars are relative to the largest shelf.</p>
            </Panel>
            <Panel title="Top Selling Products" icon={PackageCheck}>
              {d.topProducts.length === 0 ? (
                <div className="eye-empty">No sales yet.</div>
              ) : (
                <div className="eye-list">
                  {d.topProducts.map((p, i) => (
                    <div key={p.label} className="eye-item">
                      <span className="eye-token" style={{ width: 26, height: 26 }}>
                        {i + 1}
                      </span>
                      <ProductArt label={p.label} size={30} />
                      <div className="eye-item-main">
                        <b>{p.label}</b>
                      </div>
                      <b className="eye-num">{p.qty} sold</b>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
            <Panel title="Sales by Category" icon={BarChart3} action={<span className="eye-muted">30 days</span>}>
              {d.byCategory.length ? <Donut ariaLabel="Optical sales by category, last 30 days" money size={130} data={d.byCategory.map((c) => ({ label: c.name, value: c.amount }))} /> : <div className="eye-empty">No sales yet.</div>}
            </Panel>
            <Panel title="Revenue Overview" icon={IndianRupee} action={<span className="eye-muted">4 weeks</span>}>
              <BarChart ariaLabel="Optical revenue by week, last 4 weeks" money data={d.revenueByWeek.map((w) => ({ label: w.week, value: w.amount }))} height={170} />
            </Panel>
          </div>
        </>
      )}

      {tab === 'orders' && <OpticalOrders />}

      {tab === 'counter' && (
        <div className="eye-grid c2" style={{ alignItems: 'start' }}>
          <Panel title="Frames, sunglasses, contact lenses & accessories" icon={Store}>
            <ItemGrid stock={stock.filter((s) => s.kind !== 'Spectacle lens')} onAdd={add} placeholder="Search brand, model or SKU" />
          </Panel>
          <Panel title="Optical invoice" icon={ShoppingCart}>
            <PatientPicker value={customer} onChange={setCustomer} />
            <div style={{ marginTop: 10 }}>
              {running.length > 0 && (
                <div className="eye-alert green" style={{ marginBottom: 8 }}>
                  % Running offers: {running.map((o) => `${o.name} (${o.percent}% ${o.appliesTo})`).join(' · ')} — applied automatically.
                </div>
              )}
              <CartPanel lines={lines} setLines={setLines} patient={customer} category="Optical" onSaved={() => load()} autoDiscount={autoDiscount} />
            </div>
          </Panel>
        </div>
      )}


      {tab === 'frames' && (
        <Panel title="Frame & sunglass inventory" icon={Package}>
          <div className="eye-pos-grid" style={{ maxHeight: 'none', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
            {stock
              .filter((s) => ['Frame', 'Sunglass'].includes(s.kind))
              .map((s) => (
                <div key={s.id} className="eye-pos-item" style={{ cursor: 'default' }}>
                  <div style={{ display: 'grid', placeItems: 'center', minHeight: 50 }}>
                    <ProductArt kind={s.kind} label={s.name} size={44} />
                  </div>
                  <small>
                    {s.kind} · {s.sku || '—'}
                  </small>
                  <b>
                    {s.brand} {s.name}
                  </b>
                  <span className="eye-row" style={{ justifyContent: 'space-between' }}>
                    <b style={{ color: '#3ef0b8' }}>{rupees(s.price)}</b>
                    <span className={`eye-pill ${s.qty === 0 ? 'red' : s.qty <= s.reorderLevel ? 'orange' : 'green'}`}>{s.qty} in stock</span>
                  </span>
                  <small>GST {s.gstRate ?? 0}% · reorder at {s.reorderLevel}</small>
                </div>
              ))}
          </div>
          <p className="eye-muted">Receive stock and add items in Inventory.</p>
        </Panel>
      )}

      {tab === 'lenses' && (
        <Panel title="Lens, contact lens & accessory inventory" icon={Package}>
          <div className="eye-pos-grid" style={{ maxHeight: 'none', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))' }}>
            {stock
              .filter((s) => ['Spectacle lens', 'Contact lens', 'Optical accessory'].includes(s.kind))
              .map((s) => (
                <div key={s.id} className="eye-pos-item" style={{ cursor: 'default' }}>
                  <div style={{ display: 'grid', placeItems: 'center', minHeight: 50 }}>
                    <ProductArt kind={s.kind} label={s.name} size={44} />
                  </div>
                  <small>
                    {s.kind} · {s.sku || '—'}
                  </small>
                  <b>
                    {s.brand} {s.name}
                  </b>
                  <span className="eye-row" style={{ justifyContent: 'space-between' }}>
                    <b style={{ color: '#3ef0b8' }}>{rupees(s.price)}</b>
                    <span className={`eye-pill ${s.qty === 0 ? 'red' : s.qty <= s.reorderLevel ? 'orange' : 'green'}`}>{s.qty} in stock</span>
                  </span>
                  <small>GST {s.gstRate ?? 0}% · reorder at {s.reorderLevel}</small>
                </div>
              ))}
          </div>
          <p className="eye-muted">Receive stock and add items in Inventory.</p>
        </Panel>
      )}

      {tab === 'customers' && (
        <Panel title="Optical customers" icon={Users}>
          <input className="eye-input" style={{ marginBottom: 10 }} placeholder="Name, UHID or phone" value={custQ} onChange={(e) => setCustQ(e.target.value)} aria-label="Search customers" />
          <div className="eye-table-wrap">
            <table className="eye-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Spectacle orders</th>
                  <th>Counter purchases</th>
                  <th>Total spent</th>
                  <th>Last purchase</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {customers.map((c) => (
                  <tr key={c.patientId}>
                    <td>
                      <b>{c.name}</b>
                      <div className="eye-muted">{c.mrn}</div>
                    </td>
                    <td className="eye-num">{c.phone || '—'}</td>
                    <td>
                      {c.orders}
                      {c.openOrders > 0 && <span className="eye-pill orange" style={{ marginLeft: 6 }}>{c.openOrders} open</span>}
                    </td>
                    <td>{c.purchases}</td>
                    <td className="eye-num">{rupees(c.spent)}</td>
                    <td>{niceDate(c.last)}</td>
                    <td>
                      <button className="eye-btn sm" onClick={() => go('records', { patientId: c.patientId })}>
                        Record
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {customers.length === 0 && <div className="eye-empty">No customers found.</div>}
        </Panel>
      )}

      {tab === 'offers' && (
        <div className="eye-grid side">
          <Panel title="New offer" icon={IndianRupee}>
            <div className="eye-form" style={{ gridTemplateColumns: '1fr' }}>
              <div className="eye-field">
                <label htmlFor="of-name">Offer name</label>
                <input id="of-name" className="eye-input" value={newOffer.name} onChange={(e) => setNewOffer({ ...newOffer, name: e.target.value })} placeholder="Diwali sunglass sale" />
              </div>
              <div className="eye-field">
                <label htmlFor="of-kind">Applies to</label>
                <select id="of-kind" className="eye-select" value={newOffer.appliesTo} onChange={(e) => setNewOffer({ ...newOffer, appliesTo: e.target.value })}>
                  {[...OPTICAL_KINDS, 'All optical'].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </div>
              <div className="eye-field">
                <label htmlFor="of-pct">Discount %</label>
                <input id="of-pct" className="eye-input" type="number" min={1} max={90} value={newOffer.percent} onChange={(e) => setNewOffer({ ...newOffer, percent: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="of-to">Ends on</label>
                <input id="of-to" className="eye-input" type="date" min={today} value={newOffer.to} onChange={(e) => setNewOffer({ ...newOffer, to: e.target.value })} />
              </div>
            </div>
            <button
              className="eye-btn primary"
              style={{ marginTop: 10 }}
              disabled={!newOffer.name.trim() || !(Number(newOffer.percent) > 0)}
              onClick={async () => {
                try {
                  await eyeApi.createOffer({ name: newOffer.name, appliesTo: newOffer.appliesTo, percent: Number(newOffer.percent), to: newOffer.to });
                  toast('Offer is live', 'success');
                  setNewOffer({ name: '', appliesTo: 'Sunglass', percent: '10', to: '' });
                  load();
                } catch (e) {
                  toast(errMsg(e), 'error');
                }
              }}
            >
              Start offer
            </button>
          </Panel>
          <Panel title="Offers & discounts" icon={IndianRupee}>
            <div className="eye-list">
              {offers.length === 0 && <div className="eye-empty">No offers yet.</div>}
              {offers.map((o) => {
                const live = running.some((r) => r.id === o.id);
                return (
                  <div key={o.id} className="eye-item">
                    <span className="eye-token" style={{ width: 48 }}>{o.percent}%</span>
                    <div className="eye-item-main">
                      <b>{o.name}</b>
                      <small>
                        {o.appliesTo} · {o.from ? niceDate(o.from) : 'now'} → {o.to ? niceDate(o.to) : 'no end'}
                      </small>
                    </div>
                    <span className={`eye-pill ${live ? 'green' : ''}`}>{live ? 'Running' : o.active ? 'Scheduled / ended' : 'Stopped'}</span>
                    <button
                      className="eye-btn sm"
                      onClick={async () => {
                        try {
                          await eyeApi.updateOffer(o.id, { active: !o.active });
                          load();
                        } catch (e) {
                          toast(errMsg(e), 'error');
                        }
                      }}
                    >
                      {o.active ? 'Stop' : 'Restart'}
                    </button>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
};
