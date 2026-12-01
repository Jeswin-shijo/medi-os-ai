import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Glasses, PackageCheck, Printer, Truck } from 'lucide-react';
import { errorMessage } from '../services/api';
import { escapeHtml, printDocument } from '../utils/print';
import { dioptre, eyeApi, niceDate, rupees, todayIso, type EyeVisit, type GlassesRx, type OpticalOrder, type StockItem } from './eyeApi';
import { LensArt } from './eyeArt';
import { useEye } from './eyeCtx';

const TONE: Record<OpticalOrder['status'], string> = { ordered: 'blue', 'in-lab': 'orange', ready: 'green', delivered: '', cancelled: 'red' };
const NEXT: Partial<Record<OpticalOrder['status'], OpticalOrder['status']>> = { ordered: 'in-lab', 'in-lab': 'ready', ready: 'delivered' };

const RxTable: React.FC<{ rx: GlassesRx | null }> = ({ rx }) =>
  !rx ? null : (
    <table className="eye-table">
      <thead>
        <tr>
          <th />
          <th>SPH</th>
          <th>CYL</th>
          <th>AXIS</th>
          <th>ADD</th>
        </tr>
      </thead>
      <tbody>
        {(['re', 'le'] as const).map((e) => (
          <tr key={e}>
            <td><span className={`eye-side-tag ${e}`}>{e.toUpperCase()}</span></td>
            <td className="eye-num">{dioptre(rx[e]?.sph)}</td>
            <td className="eye-num">{dioptre(rx[e]?.cyl)}</td>
            <td className="eye-num">{rx[e]?.axis ?? ''}</td>
            <td className="eye-num">{rx[e]?.add ? dioptre(rx[e]!.add) : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );

/** The lab job card that goes with the frame. */
const printJobCard = (o: OpticalOrder) =>
  printDocument(
    o.orderNo,
    `<style>body{font-family:Arial,sans-serif;color:#000;font-size:13px} table{border-collapse:collapse;width:100%;margin:8px 0} td,th{border:1px solid #000;padding:5px}</style>
     <h2 style="margin:0">MediOS Eye Care — Optical job card</h2>
     <p><b>${o.orderNo}</b> · ${escapeHtml(o.patientName)} · ${escapeHtml(o.mrn)} · ${escapeHtml(o.phone)}</p>
     <table><tr><th></th><th>SPH</th><th>CYL</th><th>AXIS</th><th>ADD</th></tr>
     ${(['re', 'le'] as const).map((e) => `<tr><td><b>${e.toUpperCase()}</b></td><td>${dioptre(o.rx?.[e]?.sph)}</td><td>${dioptre(o.rx?.[e]?.cyl)}</td><td>${o.rx?.[e]?.axis ?? ''}</td><td>${o.rx?.[e]?.add ? dioptre(o.rx[e]!.add) : ''}</td></tr>`).join('')}</table>
     <p>PD: ${o.rx?.pd ?? ''} mm</p>
     <p>Frame: ${escapeHtml(o.frame)}<br>Lens: ${escapeHtml(o.lensType)} · ${escapeHtml(o.lensMaterial)} · ${escapeHtml(o.coatings.join(', '))}</p>
     <p>Total ${rupees(o.total)} · Advance ${rupees(o.advance)} · <b>Balance ${rupees(o.total - o.advance)}</b></p>
     <p>Delivery on: <b>${niceDate(o.dueDate)}</b></p>`,
    { size: 'A5' }
  );

export const OpticalOrders: React.FC = () => {
  const { visitId, toast, catalog, go } = useEye();
  const [orders, setOrders] = useState<OpticalOrder[]>([]);
  const [visits, setVisits] = useState<EyeVisit[]>([]);
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [visit, setVisit] = useState<EyeVisit | null>(null);
  const [form, setForm] = useState({ frame: '', frameStockId: '', framePrice: '', lensType: 'Single vision', lensMaterial: 'CR-39 (plastic)', coatings: ['Anti-reflection (ARC)'] as string[], lensPrice: '', advance: '', dueDate: '' });
  const [busy, setBusy] = useState(false);
  const [frames, setFrames] = useState<StockItem[]>([]);

  const load = useCallback(() => {
    eyeApi.optical().then(setOrders).catch((e) => toast(errorMessage(e), 'error'));
    eyeApi.visits().then(setVisits).catch(() => setVisits([]));
    eyeApi.stock('Frame').then(setFrames).catch(() => setFrames([]));
  }, [toast]);
  useEffect(() => {
    load();
  }, [load]);

  // Coming from the flow board with a visit: start its order.
  useEffect(() => {
    if (!visitId) return;
    eyeApi
      .visit(visitId)
      .then((d) => d.visit.glassesRx && setVisit(d.visit))
      .catch(() => undefined);
  }, [visitId]);

  const waitingRx = useMemo(() => visits.filter((v) => v.glassesRx && !orders.some((o) => o.visitId === v.id)), [visits, orders]);
  const shown = filter === 'open' ? orders.filter((o) => ['ordered', 'in-lab', 'ready'].includes(o.status)) : orders;
  const total = (Number(form.framePrice) || 0) + (Number(form.lensPrice) || 0);

  const create = async () => {
    if (!visit) return;
    setBusy(true);
    try {
      const o = await eyeApi.createOptical({
        patientId: visit.patientId,
        visitId: visit.id,
        frame: form.frame,
        frameStockId: form.frameStockId || undefined,
        framePrice: Number(form.framePrice) || 0,
        lensType: form.lensType,
        lensMaterial: form.lensMaterial,
        coatings: form.coatings,
        lensPrice: Number(form.lensPrice) || 0,
        advance: Number(form.advance) || 0,
        dueDate: form.dueDate || undefined
      });
      toast(`${o.orderNo} placed for ${o.patientName}`, 'success');
      if (visit.stage === 'optical') await eyeApi.moveStage(visit.id, 'billing');
      setVisit(null);
      setForm({ ...form, frame: '', frameStockId: '', framePrice: '', lensPrice: '', advance: '', dueDate: '' });
      load();
      printJobCard(o);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const advance = async (o: OpticalOrder) => {
    const next = NEXT[o.status];
    if (!next) return;
    const balance = o.total - o.advance;
    if (next === 'delivered' && balance > 0 && !window.confirm(`Collect balance ${rupees(balance)} from ${o.patientName} and deliver?`)) return;
    try {
      await eyeApi.opticalStatus(o.id, next, next === 'delivered');
      toast(`${o.orderNo} → ${next}${next === 'ready' ? ' (call the patient to collect)' : ''}`, 'success');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <div className="eye-grid side">
      <div className="eye-stack">
        <div className="eye-card">
          <h3>
            <Glasses size={16} /> Prescriptions to dispense <span className="eye-pill blue">{waitingRx.length}</span>
          </h3>
          <div className="eye-list">
            {waitingRx.length === 0 && <div className="eye-empty">No new glasses prescription today.</div>}
            {waitingRx.map((v) => (
              <button key={v.id} className={`eye-item${visit?.id === v.id ? ' selected' : ''}`} onClick={() => setVisit(v)}>
                <span className="eye-token">{v.token}</span>
                <div className="eye-item-main">
                  <b>{v.patientName}</b>
                  <small>
                    {v.glassesRx?.lensType} · RE {dioptre(v.glassesRx?.re?.sph)} LE {dioptre(v.glassesRx?.le?.sph)}
                  </small>
                </div>
              </button>
            ))}
          </div>
        </div>

        {visit && (
          <div className="eye-card">
            <h3>New spectacle order · {visit.patientName}</h3>
            <RxTable rx={visit.glassesRx} />
            <p className="eye-muted">PD {visit.glassesRx?.pd || '—'} mm · {visit.glassesRx?.use}</p>
            <div className="eye-form">
              <div className="eye-field full">
                <label htmlFor="op-frame-stock">Frame from the shelf</label>
                <select
                  id="op-frame-stock"
                  className="eye-select"
                  value={form.frameStockId}
                  onChange={(e) => {
                    const f = frames.find((x) => x.id === e.target.value);
                    setForm({ ...form, frameStockId: e.target.value, frame: f ? `${f.brand} ${f.name}` : '', framePrice: f ? String(f.price) : form.framePrice });
                  }}
                >
                  <option value="">Patient's own frame / type below</option>
                  {frames.map((f) => (
                    <option key={f.id} value={f.id} disabled={f.qty <= 0}>
                      {f.brand} {f.name} · {rupees(f.price)} · {f.qty} left
                    </option>
                  ))}
                </select>
              </div>
              <div className="eye-field full">
                <label htmlFor="op-frame">Frame description</label>
                <input id="op-frame" className="eye-input" placeholder="Brand, model, colour" value={form.frame} onChange={(e) => setForm({ ...form, frame: e.target.value, frameStockId: '' })} />
              </div>
              <div className="eye-field">
                <label htmlFor="op-fp">Frame price ₹</label>
                <input id="op-fp" className="eye-input" type="number" min={0} value={form.framePrice} onChange={(e) => setForm({ ...form, framePrice: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="op-lp">Lens price ₹ (pair)</label>
                <input id="op-lp" className="eye-input" type="number" min={0} value={form.lensPrice} onChange={(e) => setForm({ ...form, lensPrice: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="op-lt">Lens type</label>
                <select id="op-lt" className="eye-select" value={form.lensType} onChange={(e) => setForm({ ...form, lensType: e.target.value })}>
                  {catalog?.lensTypes.map((l) => <option key={l}>{l}</option>)}
                </select>
                <LensArt type={form.lensType} />
              </div>
              <div className="eye-field">
                <label htmlFor="op-lm">Material</label>
                <select id="op-lm" className="eye-select" value={form.lensMaterial} onChange={(e) => setForm({ ...form, lensMaterial: e.target.value })}>
                  {catalog?.lensMaterials.map((l) => <option key={l}>{l}</option>)}
                </select>
              </div>
              <div className="eye-field full">
                <label>Coatings</label>
                <div className="eye-chips">
                  {catalog?.lensCoatings.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`eye-chip${form.coatings.includes(c) ? ' on' : ''}`}
                      aria-pressed={form.coatings.includes(c)}
                      onClick={() => setForm({ ...form, coatings: form.coatings.includes(c) ? form.coatings.filter((x) => x !== c) : [...form.coatings, c] })}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className="eye-field">
                <label htmlFor="op-adv">Advance paid ₹</label>
                <input id="op-adv" className="eye-input" type="number" min={0} max={total} value={form.advance} onChange={(e) => setForm({ ...form, advance: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="op-due">Delivery date</label>
                <input id="op-due" className="eye-input" type="date" min={todayIso()} value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} />
              </div>
            </div>
            <div className="eye-row" style={{ marginTop: 12 }}>
              <b>Total {rupees(total)}</b>
              <span className="eye-muted">Balance {rupees(total - (Number(form.advance) || 0))}</span>
              <span className="eye-spacer" />
              <button className="eye-btn" onClick={() => setVisit(null)}>Cancel</button>
              <button className="eye-btn primary" disabled={busy || total <= 0} onClick={create}>
                <Printer size={14} /> Place order & print job card
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="eye-card">
        <h3>
          Orders
          <span className="eye-spacer" />
          <div className="eye-tabs" style={{ margin: 0 }}>
            <button className={filter === 'open' ? 'on' : ''} onClick={() => setFilter('open')}>Open</button>
            <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All</button>
          </div>
        </h3>
        {shown.length === 0 ? (
          <div className="eye-empty">No orders.</div>
        ) : (
          <div className="eye-table-wrap">
            <table className="eye-table">
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Patient</th>
                  <th>Lens</th>
                  <th>Total / balance</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {shown.map((o) => {
                  const late = o.status !== 'delivered' && o.dueDate && o.dueDate < todayIso();
                  return (
                    <tr key={o.id}>
                      <td className="eye-num">{o.orderNo}</td>
                      <td>
                        <button className="eye-btn sm" style={{ border: 0, background: 'none', padding: 0 }} onClick={() => go('records', { patientId: o.patientId })}>
                          <b>{o.patientName}</b>
                        </button>
                        <div className="eye-muted">{o.phone}</div>
                      </td>
                      <td>
                        {o.lensType}
                        <div className="eye-muted">{o.coatings.join(', ')}</div>
                      </td>
                      <td className="eye-num">
                        {rupees(o.total)}
                        {o.total - o.advance > 0 && <div style={{ color: 'var(--orange-dark)' }}>due {rupees(o.total - o.advance)}</div>}
                      </td>
                      <td className="eye-num" style={late ? { color: 'var(--red-dark)' } : undefined}>{niceDate(o.dueDate)}</td>
                      <td><span className={`eye-pill ${TONE[o.status]}`}>{o.status}</span></td>
                      <td>
                        <div className="eye-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                          {NEXT[o.status] && (
                            <button className="eye-btn sm" onClick={() => advance(o)}>
                              {NEXT[o.status] === 'delivered' ? <Truck size={12} /> : <PackageCheck size={12} />} {NEXT[o.status]}
                            </button>
                          )}
                          <button className="eye-icon-btn" onClick={() => printJobCard(o)} aria-label={`Print ${o.orderNo}`}>
                            <Printer size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
