import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Star, Banknote, FileText, IndianRupee, Plus, Printer, Receipt, RotateCcw, Search, ShieldCheck, Sparkles, Trash2, Wallet } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { eyeApi, niceDate, rupees, todayIso, type BillItem, type BillingSummary, type EyeBill, type EyePatient, type EyeVisit } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { Avatar, BarChart, Donut, KpiTile, Panel, Tabs } from '../eyeKit';
import { printBill } from '../eyePrints';

type Tab = 'new' | 'bills' | 'close';
const MODES = ['Cash', 'UPI', 'Card'];
const CAT_TONE: Record<string, string> = { OPD: 'blue', Pharmacy: 'green', Optical: 'purple', Surgery: 'orange' };

const printDayClose = (s: BillingSummary, hospital: string) =>
  printDocument(
    `Day close ${s.date}`,
    `<style>body{font-family:Arial,sans-serif;color:#000;font-size:13px} table{border-collapse:collapse;width:100%;margin:8px 0} td,th{border-bottom:1px solid #999;padding:5px;text-align:left} .r{text-align:right}</style>
     <h2 style="margin:0">${escapeHtml(hospital)} — Day close</h2><p>${niceDate(s.date)} · ${s.count} bills</p>
     <table><tr><th>Billed</th><td class="r">${rupees(s.billed)}</td></tr><tr><th>Collected</th><td class="r">${rupees(s.collected)}</td></tr>
     <tr><th>Discounts</th><td class="r">${rupees(s.discount)}</td></tr><tr><th>GST included</th><td class="r">${rupees(s.gst)}</td></tr><tr><th>Refunds</th><td class="r">${rupees(s.refunded)}</td></tr></table>
     <h3>By payment mode</h3><table>${s.byMode.map((m) => `<tr><td>${escapeHtml(m.mode)}</td><td class="r">${rupees(m.amount)}</td></tr>`).join('')}</table>
     <h3>By counter</h3><table>${s.byCategory.map((m) => `<tr><td>${escapeHtml(m.name)}</td><td class="r">${rupees(m.amount)}</td></tr>`).join('')}</table>
     <h3>Dues outstanding</h3><table>${s.dues.map((d) => `<tr><td>${escapeHtml(d.billNo)}</td><td>${escapeHtml(d.patientName)}</td><td>${d.date}</td><td class="r">${rupees(d.due)}</td></tr>`).join('') || '<tr><td>None</td></tr>'}</table>
     <p style="margin-top:30px">Cashier: ____________ &nbsp;&nbsp; Accounts: ____________</p>`
  );

export const EyeBillingScreen: React.FC = () => {
  const { visitId, toast, catalog, settings } = useEye();
  const today = todayIso();
  const [tab, setTab] = useState<Tab>('new');
  const [summary, setSummary] = useState<BillingSummary | null>(null);
  const [bills, setBills] = useState<EyeBill[]>([]);
  const [day, setDay] = useState(today);
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [visits, setVisits] = useState<EyeVisit[]>([]);
  const [visit, setVisit] = useState<EyeVisit | null>(null);
  const [patient, setPatient] = useState<EyePatient | null>(null);
  const [items, setItems] = useState<(BillItem & { why?: string })[]>([]);
  const [already, setAlready] = useState<string[]>([]);
  const [pick, setPick] = useState('');
  const [custom, setCustom] = useState({ label: '', amount: '' });
  const [discount, setDiscount] = useState('');
  const [reason, setReason] = useState('');
  const [scheme, setScheme] = useState('');
  const [claimNo, setClaimNo] = useState('');
  const [payments, setPayments] = useState<{ mode: string; amount: string; ref: string }[]>([{ mode: 'Cash', amount: '', ref: '' }]);
  const [busy, setBusy] = useState(false);
  const [feedbackFor, setFeedbackFor] = useState<{ patientId: string; visitId: string; name: string } | null>(null);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [action, setAction] = useState<{ kind: 'collect' | 'refund'; bill: EyeBill; amount: string; mode: string; text: string } | null>(null);

  const load = useCallback(() => {
    eyeApi.billingSummary(day).then(setSummary).catch((e) => toast(errorMessage(e), 'error'));
    eyeApi.bills(day).then(setBills).catch(() => undefined);
    eyeApi.visits().then(setVisits).catch(() => undefined);
  }, [day, toast]);
  useEffect(() => {
    load();
  }, [load]);

  const start = useCallback(
    async (v: EyeVisit) => {
      setVisit(v);
      setDiscount('');
      setReason('');
      try {
        const [s, file] = await Promise.all([eyeApi.billSuggest(v.id), eyeApi.patient(v.patientId)]);
        setItems(s.items.map((i) => ({ ...i, qty: 1, rate: i.amount })));
        setAlready(s.alreadyBilled);
        setScheme(s.insuranceScheme);
        setClaimNo('');
        setPatient(file.patient);
      } catch (e) {
        toast(errorMessage(e), 'error');
      }
    },
    [toast]
  );
  useEffect(() => {
    if (!visitId) return;
    eyeApi
      .visit(visitId)
      .then((d) => {
        if (d.visit.date === today) void start(d.visit);
      })
      .catch(() => undefined);
  }, [visitId, start, today]);

  const gross = items.reduce((s, i) => s + (Number(i.amount) || 0), 0);
  const disc = Math.min(gross, Number(discount) || 0);
  const total = gross - disc;
  const entered = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  useEffect(() => {
    setPayments((ps) => (ps.length === 1 ? [{ ...ps[0], amount: total ? String(total) : '' }] : ps));
  }, [total]);

  const waiting = visits.filter((v) => v.stage === 'billing');
  const others = visits.filter((v) => v.stage !== 'billing' && (!q || `${v.patientName} ${v.mrn} ${v.token}`.toLowerCase().includes(q.toLowerCase())));

  const save = async () => {
    if (!visit) return;
    setBusy(true);
    try {
      const b = await eyeApi.createBill({
        patientId: visit.patientId,
        visitId: visit.id,
        category: 'OPD',
        items: items.map((i) => ({ label: i.label, category: i.category, amount: Number(i.amount) || 0, qty: 1, rate: Number(i.amount) || 0 })),
        discount: disc,
        discountReason: reason,
        insuranceScheme: scheme,
        claimNo,
        payments: payments.filter((p) => Number(p.amount) > 0).map((p) => ({ mode: p.mode, amount: Number(p.amount), ref: p.ref }))
      });
      toast(`${b.billNo} · ${rupees(b.total)} · ${b.status}${b.status === 'paid' && visit.stage === 'billing' ? ' — visit complete' : ''}`, 'success');
      printBill(b, settings?.hospitalName);
      setFeedbackFor({ patientId: visit.patientId, visitId: visit.id, name: visit.patientName });
      setStars(0);
      setComment('');
      setVisit(null);
      setItems([]);
      setPayments([{ mode: 'Cash', amount: '', ref: '' }]);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const doAction = async () => {
    if (!action) return;
    try {
      const b = action.kind === 'collect' ? await eyeApi.payBillSplit(action.bill.id, Number(action.amount) || 0, action.mode, action.text) : await eyeApi.refundBill(action.bill.id, { amount: Number(action.amount) || 0, reason: action.text, paymentMode: action.mode });
      toast(action.kind === 'collect' ? `${b.billNo} now ${b.status}` : `Refunded ${rupees(Number(action.amount))} on ${b.billNo}`, 'success');
      setAction(null);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const shownBills = useMemo(() => bills.filter((b) => (!cat || b.category === cat) && (!q || `${b.billNo} ${b.patientName} ${b.mrn}`.toLowerCase().includes(q.toLowerCase()))), [bills, cat, q]);
  const dueTotal = summary?.dues.reduce((s, d) => s + d.due, 0) ?? 0;

  return (
    <div className="eye-stack">
      <div className="eye-tiles">
        <KpiTile icon={Receipt} tone="blue" label={day === today ? 'Billed today' : `Billed ${niceDate(day)}`} value={rupees(summary?.billed ?? 0)} sub={`${summary?.count ?? 0} bills`} />
        <KpiTile icon={Wallet} tone="green" label="Collected" value={rupees(summary?.collected ?? 0)} sub={summary?.byMode.map((m) => `${m.mode.split(' ')[0]} ${rupees(m.amount)}`).slice(0, 2).join(' · ')} />
        <KpiTile icon={AlertTriangle} tone="orange" label="Dues outstanding" value={rupees(dueTotal)} sub={`${summary?.dues.length ?? 0} bills, all days`} onClick={() => setTab('close')} />
        <KpiTile icon={FileText} tone="purple" label="GST included" value={rupees(summary?.gst ?? 0)} sub={`discounts ${rupees(summary?.discount ?? 0)}`} />
        <KpiTile icon={RotateCcw} tone="red" label="Refunds" value={rupees(summary?.refunded ?? 0)} />
      </div>

      <div className="eye-row">
        <Tabs<Tab>
          value={tab}
          onChange={setTab}
          options={[
            { id: 'new', label: `New OPD bill (${waiting.length} waiting)` },
            { id: 'bills', label: 'All bills' },
            { id: 'close', label: 'Day close' }
          ]}
        />
        <span className="eye-spacer" />
        <input className="eye-input" type="date" style={{ width: 170 }} value={day} max={today} onChange={(e) => setDay(e.target.value || today)} aria-label="Day" />
      </div>

      {tab === 'new' && (
        <div className="eye-grid side">
          <div className="eye-stack">
            <Panel title="Waiting at billing" icon={Receipt} live>
              <div className="eye-list">
                {waiting.length === 0 && <div className="eye-empty">No one at the billing desk.</div>}
                {waiting.map((v) => (
                  <button key={v.id} className={`eye-item${visit?.id === v.id ? ' selected' : ''}`} onClick={() => start(v)}>
                    <span className="eye-token">{v.token}</span>
                    <div className="eye-item-main">
                      <b>{v.patientName}</b>
                      <small>
                        {v.mrn} · {v.visitType} · {v.department}
                      </small>
                    </div>
                  </button>
                ))}
              </div>
            </Panel>
            <Panel title="Any visit today" icon={Search}>
              <input className="eye-input" placeholder="Name, UHID or token" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find visit" />
              <div className="eye-list" style={{ marginTop: 8, maxHeight: 260, overflowY: 'auto' }}>
                {others.slice(0, 12).map((v) => (
                  <button key={v.id} className={`eye-item${visit?.id === v.id ? ' selected' : ''}`} onClick={() => start(v)}>
                    <span className="eye-token">{v.token}</span>
                    <div className="eye-item-main">
                      <b>{v.patientName}</b>
                      <small>{v.stage}</small>
                    </div>
                  </button>
                ))}
              </div>
            </Panel>
          </div>

          {!visit ? (
            <Panel title="Bill" icon={Receipt}>
              <div className="eye-empty">Pick a patient. The bill fills itself from what was done at the visit — consultation, refraction, dilation and every test ordered.</div>
            </Panel>
          ) : (
            <div className="eye-grid c2" style={{ alignItems: 'start' }}>
              <Panel title={`Bill · token ${visit.token}`} icon={Sparkles}>
                <div className="eye-row" style={{ flexWrap: 'nowrap', marginBottom: 10 }}>
                  <Avatar name={visit.patientName} photo={patient?.photo} size={42} />
                  <div>
                    <b>{visit.patientName}</b>
                    <div className="eye-muted">
                      {visit.mrn} · {visit.visitType} · {visit.department}
                    </div>
                  </div>
                </div>
                {already.length > 0 && <div className="eye-alert" style={{ marginBottom: 8 }}>Already billed for this visit: {already.join(', ')}</div>}
                <div className="eye-list">
                  {items.length === 0 && <div className="eye-empty">Nothing left to bill. Add an item below.</div>}
                  {items.map((i, idx) => (
                    <div key={`${i.label}-${idx}`} className="eye-item">
                      <div className="eye-item-main">
                        <b>{i.label}</b>
                        <small>{i.why ? `Auto: ${i.why}` : i.category}</small>
                      </div>
                      <input className="eye-input" style={{ width: 96, textAlign: 'right' }} type="number" min={0} value={i.amount} onChange={(e) => setItems(items.map((x, j) => (j === idx ? { ...x, amount: Number(e.target.value) || 0 } : x)))} aria-label={`${i.label} amount`} />
                      <button className="eye-icon-btn" onClick={() => setItems(items.filter((_, j) => j !== idx))} aria-label={`Remove ${i.label}`}>
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="eye-row" style={{ marginTop: 10 }}>
                  <select className="eye-select" style={{ flex: 1 }} value={pick} onChange={(e) => setPick(e.target.value)} aria-label="Add from price list">
                    <option value="">Add from price list…</option>
                    {catalog?.priceList
                      .filter((p) => p.amount > 0)
                      .map((p) => (
                        <option key={p.label} value={p.label}>
                          {p.label} — {rupees(p.amount)}
                        </option>
                      ))}
                  </select>
                  <button
                    className="eye-btn sm"
                    disabled={!pick}
                    onClick={() => {
                      const p = catalog?.priceList.find((x) => x.label === pick);
                      if (p) setItems([...items, { label: p.label, category: p.category, amount: p.amount }]);
                      setPick('');
                    }}
                  >
                    <Plus size={12} /> Add
                  </button>
                </div>
                <div className="eye-row" style={{ marginTop: 6 }}>
                  <input className="eye-input" style={{ flex: 2 }} placeholder="Other charge" value={custom.label} onChange={(e) => setCustom({ ...custom, label: e.target.value })} aria-label="Other charge" />
                  <input className="eye-input" style={{ width: 90 }} type="number" min={0} placeholder="₹" value={custom.amount} onChange={(e) => setCustom({ ...custom, amount: e.target.value })} aria-label="Other charge amount" />
                  <button
                    className="eye-btn sm"
                    disabled={!custom.label.trim() || !(Number(custom.amount) > 0)}
                    onClick={() => {
                      setItems([...items, { label: custom.label.trim(), category: 'Other', amount: Number(custom.amount) }]);
                      setCustom({ label: '', amount: '' });
                    }}
                  >
                    <Plus size={12} />
                  </button>
                </div>
              </Panel>

              <Panel title="Payment" icon={Banknote}>
                <div className="eye-form">
                  <div className="eye-field">
                    <label htmlFor="bl-disc">Discount ₹</label>
                    <input id="bl-disc" className="eye-input" type="number" min={0} value={discount} onChange={(e) => setDiscount(e.target.value)} />
                  </div>
                  <div className="eye-field">
                    <label htmlFor="bl-reason">Reason {disc > 0 && disc >= gross * 0.2 ? '*' : ''}</label>
                    <input id="bl-reason" className="eye-input" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Senior citizen, staff, camp…" />
                  </div>
                  <div className="eye-field">
                    <label htmlFor="bl-scheme">
                      <ShieldCheck size={11} /> Insurance / scheme
                    </label>
                    <select id="bl-scheme" className="eye-select" value={scheme} onChange={(e) => setScheme(e.target.value)}>
                      <option value="">Self pay</option>
                      {(settings?.insuranceSchemes ?? []).map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="eye-field">
                    <label htmlFor="bl-claim">Claim / pre-auth no.</label>
                    <input id="bl-claim" className="eye-input" value={claimNo} onChange={(e) => setClaimNo(e.target.value)} disabled={!scheme} />
                  </div>
                </div>
                <div className="eye-section-title" style={{ marginTop: 12 }}>
                  Payments
                </div>
                {payments.map((p, i) => (
                  <div key={i} className="eye-row" style={{ marginBottom: 6, flexWrap: 'nowrap' }}>
                    <select className="eye-select" style={{ width: 120 }} value={p.mode} onChange={(e) => setPayments(payments.map((x, j) => (j === i ? { ...x, mode: e.target.value } : x)))} aria-label="Payment mode">
                      {[...MODES, ...(scheme ? [`Insurance (${scheme})`] : [])].map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                    <input className="eye-input" type="number" min={0} style={{ flex: 1 }} value={p.amount} onChange={(e) => setPayments(payments.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} aria-label="Amount" />
                    {p.mode !== 'Cash' && <input className="eye-input" style={{ flex: 1 }} placeholder="Ref / UTR" value={p.ref} onChange={(e) => setPayments(payments.map((x, j) => (j === i ? { ...x, ref: e.target.value } : x)))} aria-label="Reference" />}
                    {payments.length > 1 && (
                      <button className="eye-icon-btn" onClick={() => setPayments(payments.filter((_, j) => j !== i))} aria-label="Remove payment">
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                ))}
                {payments.length < 3 && (
                  <button className="eye-btn sm" onClick={() => setPayments([...payments, { mode: 'UPI', amount: String(Math.max(0, total - entered)), ref: '' }])}>
                    <Plus size={12} /> Split payment
                  </button>
                )}
                <div className="eye-total-box" style={{ marginTop: 10 }}>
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
                    <span>Paying now</span>
                    <span>{rupees(Math.min(entered, total))}</span>
                  </div>
                  {entered < total && (
                    <div className="row" style={{ color: 'var(--orange-dark)' }}>
                      <span>Balance due</span>
                      <span>{rupees(total - entered)}</span>
                    </div>
                  )}
                  <div className="row big">
                    <span>Total</span>
                    <span>{rupees(total)}</span>
                  </div>
                </div>
                <button className="eye-btn primary" style={{ width: '100%', justifyContent: 'center', marginTop: 10, padding: 12 }} disabled={busy || !items.length || total <= 0} onClick={save}>
                  <Printer size={15} /> Save & print bill
                </button>
                <p className="eye-muted" style={{ marginBottom: 0 }}>Paid in full closes the visit. Medical services carry no GST.</p>
              </Panel>
            </div>
          )}
        </div>
      )}

      {tab === 'bills' && (
        <Panel title={`Bills · ${niceDate(day)}`} icon={Receipt}>
          <div className="eye-row" style={{ marginBottom: 10 }}>
            <input className="eye-input" style={{ flex: 1, minWidth: 180 }} placeholder="Bill no, name or UHID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search bills" />
            <div className="eye-chips">
              {['', 'OPD', 'Pharmacy', 'Optical', 'Surgery'].map((c) => (
                <button key={c || 'all'} className={`eye-chip${cat === c ? ' on' : ''}`} onClick={() => setCat(c)}>
                  {c || 'All'}
                </button>
              ))}
            </div>
          </div>
          {shownBills.length === 0 ? (
            <div className="eye-empty">No bills.</div>
          ) : (
            <div className="eye-table-wrap">
              <table className="eye-table">
                <thead>
                  <tr>
                    <th>Bill</th>
                    <th>Counter</th>
                    <th>Patient</th>
                    <th>Items</th>
                    <th>Total</th>
                    <th>Paid</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shownBills.map((b) => (
                    <tr key={b.id}>
                      <td className="eye-num">{b.billNo}</td>
                      <td>
                        <span className={`eye-pill ${CAT_TONE[b.category] ?? ''}`}>{b.category}</span>
                      </td>
                      <td>
                        <b>{b.patientName}</b>
                        <div className="eye-muted">{b.mrn}</div>
                      </td>
                      <td style={{ maxWidth: 260 }}>{b.items.map((i) => i.label).join(', ')}</td>
                      <td className="eye-num">
                        {rupees(b.total)}
                        {b.discount > 0 && <div className="eye-muted">−{rupees(b.discount)}</div>}
                      </td>
                      <td className="eye-num">
                        {rupees(b.paid)}
                        <div className="eye-muted">{b.paymentMode}</div>
                        {b.refunded > 0 && <div style={{ color: 'var(--red-dark)' }}>refund {rupees(b.refunded)}</div>}
                      </td>
                      <td>
                        <span className={`eye-pill ${b.status === 'paid' ? 'green' : b.status === 'partial' ? 'orange' : 'red'}`}>{b.status}</span>
                      </td>
                      <td>
                        <div className="eye-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                          {b.status !== 'paid' && (
                            <button className="eye-btn sm green" onClick={() => setAction({ kind: 'collect', bill: b, amount: String(b.total - b.paid), mode: 'Cash', text: '' })}>
                              Collect
                            </button>
                          )}
                          {b.paid - (b.refunded ?? 0) > 0 && (
                            <button className="eye-btn sm" onClick={() => setAction({ kind: 'refund', bill: b, amount: '', mode: 'Cash', text: '' })}>
                              Refund
                            </button>
                          )}
                          <button className="eye-icon-btn" onClick={() => printBill(b, settings?.hospitalName)} aria-label={`Print ${b.billNo}`}>
                            <Printer size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === 'close' && summary && (
        <div className="eye-stack">
          <div className="eye-grid c3" style={{ alignItems: 'start' }}>
            <Panel title="Collection by mode" icon={Wallet}>
              {summary.byMode.length ? <Donut ariaLabel="Money collected by payment mode" money data={summary.byMode.map((m) => ({ label: m.mode, value: m.amount }))} /> : <div className="eye-empty">Nothing collected.</div>}
            </Panel>
            <Panel title="Billed by counter" icon={IndianRupee}>
              {summary.byCategory.length ? <BarChart ariaLabel="Billed amount by counter" money colorByIndex data={summary.byCategory.map((c) => ({ label: c.name, value: c.amount }))} /> : <div className="eye-empty">No bills.</div>}
            </Panel>
            <Panel
              title="Day close"
              icon={FileText}
              action={
                <button className="eye-btn sm primary" onClick={() => printDayClose(summary, settings?.hospitalName ?? 'Eye Hospital')}>
                  <Printer size={12} /> Print
                </button>
              }
            >
              {[
                ['Bills', summary.count],
                ['Billed', rupees(summary.billed)],
                ['Collected', rupees(summary.collected)],
                ['Discounts', rupees(summary.discount)],
                ['GST included', rupees(summary.gst)],
                ['Refunds', rupees(summary.refunded)]
              ].map(([k, v]) => (
                <div key={k as string} className="eye-row" style={{ justifyContent: 'space-between', padding: '5px 0', fontSize: 13.5 }}>
                  <span className="eye-muted">{k}</span>
                  <b>{v}</b>
                </div>
              ))}
            </Panel>
          </div>
          <Panel title="Dues outstanding (all days)" icon={AlertTriangle}>
            {summary.dues.length === 0 ? (
              <div className="eye-empty">No dues.</div>
            ) : (
              <table className="eye-table">
                <thead>
                  <tr>
                    <th>Bill</th>
                    <th>Patient</th>
                    <th>Date</th>
                    <th>Counter</th>
                    <th>Due</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.dues.map((d) => (
                    <tr key={d.id}>
                      <td className="eye-num">{d.billNo}</td>
                      <td>
                        {d.patientName} <span className="eye-muted">{d.mrn}</span>
                      </td>
                      <td>{niceDate(d.date)}</td>
                      <td>{d.category}</td>
                      <td className="eye-num" style={{ color: 'var(--orange-dark)' }}>
                        {rupees(d.due)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
      )}

      {feedbackFor && (
        <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="fb-t" onClick={(e) => e.target === e.currentTarget && setFeedbackFor(null)}>
          <div className="eye-modal" style={{ textAlign: 'center' }}>
            <h2 id="fb-t">How was your visit, {feedbackFor.name}?</h2>
            <p className="eye-muted">உங்கள் அனுபவம் எப்படி இருந்தது? Ask the patient to tap the stars.</p>
            <div className="eye-row" style={{ justifyContent: 'center', gap: 6, margin: '12px 0' }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} className="eye-icon-btn" style={{ width: 52, height: 52, borderColor: n <= stars ? '#f6c82e' : undefined }} onClick={() => setStars(n)} aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-pressed={n <= stars}>
                  <Star size={28} fill={n <= stars ? '#f6c82e' : 'none'} color={n <= stars ? '#f6c82e' : 'var(--text-muted)'} />
                </button>
              ))}
            </div>
            <input className="eye-input" placeholder="Anything to tell us? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} aria-label="Comment" />
            <div className="eye-modal-actions">
              <button className="eye-btn" onClick={() => setFeedbackFor(null)}>
                Skip
              </button>
              <button
                className="eye-btn primary"
                disabled={!stars}
                onClick={async () => {
                  try {
                    await eyeApi.addFeedback({ patientId: feedbackFor.patientId, visitId: feedbackFor.visitId, rating: stars, comment, source: 'Billing desk' });
                    toast('Thank you — feedback saved', 'success');
                  } catch (e) {
                    toast(errorMessage(e), 'error');
                  }
                  setFeedbackFor(null);
                }}
              >
                Save feedback
              </button>
            </div>
          </div>
        </div>
      )}

      {action && (
        <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="ba-t" onClick={(e) => e.target === e.currentTarget && setAction(null)}>
          <div className="eye-modal">
            <h2 id="ba-t">
              {action.kind === 'collect' ? 'Collect balance' : 'Refund'} · {action.bill.billNo}
            </h2>
            <p className="eye-muted">
              {action.bill.patientName} · total {rupees(action.bill.total)} · paid {rupees(action.bill.paid)}
              {action.bill.refunded ? ` · refunded ${rupees(action.bill.refunded)}` : ''}
            </p>
            <div className="eye-form">
              <div className="eye-field">
                <label htmlFor="ba-amt">Amount ₹</label>
                <input id="ba-amt" className="eye-input" type="number" min={0} value={action.amount} onChange={(e) => setAction({ ...action, amount: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="ba-mode">Mode</label>
                <select id="ba-mode" className="eye-select" value={action.mode} onChange={(e) => setAction({ ...action, mode: e.target.value })}>
                  {MODES.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </div>
              <div className="eye-field full">
                <label htmlFor="ba-text">{action.kind === 'collect' ? 'Reference (optional)' : 'Reason *'}</label>
                <input id="ba-text" className="eye-input" value={action.text} onChange={(e) => setAction({ ...action, text: e.target.value })} />
              </div>
            </div>
            <div className="eye-modal-actions">
              <button className="eye-btn" onClick={() => setAction(null)}>
                Cancel
              </button>
              <button className={`eye-btn ${action.kind === 'refund' ? 'danger' : 'primary'}`} disabled={!(Number(action.amount) > 0) || (action.kind === 'refund' && !action.text.trim())} onClick={doAction}>
                {action.kind === 'collect' ? 'Collect' : 'Refund'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
