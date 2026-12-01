import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Calculator, FileText, Printer, Save, Syringe } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { eyeApi, niceDate, rupees, todayIso, type EyeSurgery, type StockItem } from '../eyeApi';
import { printConsent, printPostOp } from '../eyePrints';
import { useEye } from '../eyeCtx';

type Tab = 'pipeline' | 'today' | 'done' | 'all';
const STATUS_TONE: Record<EyeSurgery['status'], string> = { advised: '', scheduled: 'blue', 'pre-op': 'orange', 'in-ot': 'purple', done: 'green', cancelled: 'red' };

/**
 * SRK-II IOL power for a target refraction. An estimate to sanity-check the biometer's SRK/T value, not a replacement.
 * P = A1 − 2.5·AL − 0.9·Kavg, A adjusted by axial length; for a target R, P − R·(1.25 if P > 14 else 1).
 */
export function srk2(aConstant: number, al: number, k1: number, k2: number, target = 0): number | null {
  if (![aConstant, al, k1, k2].every((n) => Number.isFinite(n) && n > 0)) return null;
  const adj = al < 20 ? 3 : al < 21 ? 2 : al < 22 ? 1 : al < 24.5 ? 0 : -0.5;
  const p = aConstant + adj - 2.5 * al - 0.9 * ((k1 + k2) / 2);
  const power = p - target * (p > 14 ? 1.25 : 1);
  return Math.round(power * 2) / 2; // IOLs come in 0.5 D steps
}

const printOtList = (list: EyeSurgery[], day: string) =>
  printDocument(
    `OT list ${day}`,
    `<style>body{font-family:Arial,sans-serif;color:#000;font-size:12px} table{border-collapse:collapse;width:100%} td,th{border:1px solid #000;padding:5px;text-align:left} h1{font-size:18px}</style>
     <h1>MediOS Eye Care — OT list, ${niceDate(day)}</h1>
     <table><tr><th>Time</th><th>OT</th><th>Patient</th><th>Eye</th><th>Procedure</th><th>Anaesthesia</th><th>IOL</th><th>Surgeon</th></tr>
     ${list
       .map(
         (s) =>
           `<tr><td>${escapeHtml(s.time)}</td><td>${escapeHtml(s.theatre)}</td><td>${escapeHtml(s.patientName)}<br>${escapeHtml(s.mrn)} · ${s.age}/${escapeHtml(s.sex)}</td><td><b>${s.eye}</b></td><td>${escapeHtml(s.procedure)}</td><td>${escapeHtml(s.anaesthesia)}</td><td>${s.iol ? escapeHtml(`${s.iol.brand ?? ''} ${s.iol.power ?? ''} D`) : ''}</td><td>${escapeHtml(s.surgeon)}</td></tr>`
       )
       .join('')}</table>`,
    { size: 'A4' }
  );

export const EyeSurgeryScreen: React.FC = () => {
  const { toast, catalog } = useEye();
  const [list, setList] = useState<EyeSurgery[]>([]);
  const [tab, setTab] = useState<Tab>('pipeline');
  const [sel, setSel] = useState<EyeSurgery | null>(null);
  const [draft, setDraft] = useState<EyeSurgery | null>(null);
  const [review, setReview] = useState({ label: 'Day 1', va: '', iop: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [iolShelf, setIolShelf] = useState<StockItem[] | null>(null);
  const today = todayIso();

  const load = useCallback(
    (keepId?: string) =>
      eyeApi
        .surgeries()
        .then((l) => {
          setList(l);
          const again = keepId ? l.find((s) => s.id === keepId) : null;
          if (again) {
            setSel(again);
            setDraft(again);
          }
        })
        .catch((e) => toast(errorMessage(e), 'error')),
    [toast]
  );
  useEffect(() => {
    load();
  }, [load]);

  const shown = useMemo(() => {
    if (tab === 'pipeline') return list.filter((s) => ['advised', 'scheduled', 'pre-op', 'in-ot'].includes(s.status));
    if (tab === 'today') return list.filter((s) => s.date === today && s.status !== 'cancelled');
    if (tab === 'done') return list.filter((s) => s.status === 'done').reverse();
    return list;
  }, [list, tab, today]);

  const pick = (s: EyeSurgery) => {
    setSel(s);
    setDraft(s);
  };

  const update = async (patch: Record<string, unknown>, msg = 'Saved') => {
    if (!sel) return;
    setBusy(true);
    try {
      await eyeApi.updateSurgery(sel.id, patch);
      toast(msg, 'success');
      await load(sel.id);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const saveDetails = () =>
    draft &&
    update({
      date: draft.date,
      time: draft.time,
      theatre: draft.theatre,
      surgeon: draft.surgeon,
      anaesthesia: draft.anaesthesia,
      biometry: draft.biometry ?? {},
      iol: draft.iol ?? {},
      checklist: draft.checklist ?? {},
      preOpNotes: draft.preOpNotes,
      operativeNotes: draft.operativeNotes,
      complications: draft.complications,
      packagePrice: draft.packagePrice
    });

  const bio = draft?.biometry ?? {};
  const n = (v: unknown) => parseFloat(String(v ?? ''));
  const suggested = srk2(n(bio.aConstant), n(bio.al), n(bio.k1), n(bio.k2), Number.isFinite(n(bio.target)) ? n(bio.target) : 0);
  const checksDone = catalog?.preOpChecks.filter((c) => draft?.checklist?.[c.key]).length ?? 0;
  const setBio = (k: string, v: string) => draft && setDraft({ ...draft, biometry: { ...(draft.biometry ?? {}), [k]: v === '' ? '' : Number(v) } });
  const setIol = (k: string, v: string | number) => draft && setDraft({ ...draft, iol: { ...(draft.iol ?? {}), [k]: v } });

  const chosenPower = Number(draft?.iol?.power);
  useEffect(() => {
    if (!Number.isFinite(chosenPower) || !chosenPower) return setIolShelf(null);
    eyeApi.iolStock(chosenPower).then(setIolShelf).catch(() => setIolShelf(null));
  }, [chosenPower]);

  const todays = list.filter((s) => s.date === today && s.status !== 'cancelled');

  return (
    <div className="eye-stack">
      <div className="eye-row">
        <div className="eye-tabs" role="tablist" style={{ margin: 0 }}>
          {(
            [
              ['pipeline', 'Pipeline'],
              ['today', `Today (${todays.length})`],
              ['done', 'Operated'],
              ['all', 'All']
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>
        <span className="eye-spacer" />
        <button className="eye-btn sm" disabled={!todays.length} onClick={() => printOtList(todays, today)}>
          <Printer size={13} /> Print today's OT list
        </button>
      </div>

      <div className="eye-grid side">
        <div className="eye-card">
          <h3>
            <Syringe size={16} /> Surgeries <span className="eye-pill">{shown.length}</span>
          </h3>
          <div className="eye-list">
            {shown.length === 0 && <div className="eye-empty">Nothing here.</div>}
            {shown.map((s) => (
              <button key={s.id} className={`eye-item${sel?.id === s.id ? ' selected' : ''}`} onClick={() => pick(s)}>
                <span className={`eye-side-tag ${s.eye.toLowerCase()}`}>{s.eye}</span>
                <div className="eye-item-main">
                  <b>{s.patientName}</b>
                  <small>
                    {s.procedure} · {s.date ? `${niceDate(s.date)} ${s.time}` : 'date not booked'}
                  </small>
                </div>
                <span className={`eye-pill ${STATUS_TONE[s.status]}`}>{s.status}</span>
              </button>
            ))}
          </div>
        </div>

        {!draft || !sel ? (
          <div className="eye-card">
            <div className="eye-empty">Pick a surgery to book the date, record biometry and IOL, and run the pre-op checklist.</div>
          </div>
        ) : (
          <div className="eye-stack">
            <div className="eye-patient-strip">
              <span className={`eye-side-tag ${sel.eye.toLowerCase()}`}>{sel.eye}</span>
              <div>
                <b>{sel.patientName}</b>
                <div className="eye-muted">
                  {sel.mrn} · {sel.age}/{sel.sex} · {sel.procedure} · package {rupees(sel.packagePrice)}
                </div>
              </div>
              <span className="eye-spacer" />
              <span className={`eye-pill ${STATUS_TONE[sel.status]}`}>{sel.status}</span>
              <button className="eye-btn sm" onClick={() => printConsent(sel)}>
                <FileText size={12} /> Consent (Tamil + English)
              </button>
              <button className="eye-btn sm" onClick={() => printPostOp(sel)}>
                <Printer size={12} /> Post-op instructions
              </button>
            </div>

            <div className="eye-card eye-row">
              <span className="eye-muted">Move to:</span>
              {sel.status === 'advised' && <span className="eye-muted">book a date below, then save</span>}
              {sel.status === 'scheduled' && (
                <button className="eye-btn sm" disabled={busy} onClick={() => update({ status: 'pre-op' }, 'Patient admitted for pre-op')}>
                  Admit / pre-op
                </button>
              )}
              {(sel.status === 'pre-op' || sel.status === 'scheduled') && (
                <button className="eye-btn sm primary" disabled={busy} onClick={() => update({ status: 'in-ot', checklist: draft.checklist }, 'Shifted to OT')}>
                  Shift to OT
                </button>
              )}
              {sel.status === 'in-ot' && (
                <button className="eye-btn sm green" disabled={busy} onClick={() => update({ status: 'done', operativeNotes: draft.operativeNotes, complications: draft.complications }, 'Surgery completed')}>
                  <CheckCircle2 size={13} /> Mark done
                </button>
              )}
              {!['done', 'cancelled'].includes(sel.status) && (
                <button className="eye-btn sm danger" disabled={busy} onClick={() => update({ status: 'cancelled' }, 'Surgery cancelled')}>
                  Cancel
                </button>
              )}
            </div>

            <div className="eye-grid c2">
              <div className="eye-card">
                <h3>Booking</h3>
                <div className="eye-form">
                  <div className="eye-field">
                    <label htmlFor="sx-date">Date</label>
                    <input id="sx-date" className="eye-input" type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
                  </div>
                  <div className="eye-field">
                    <label htmlFor="sx-time">Time</label>
                    <input id="sx-time" className="eye-input" type="time" value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} />
                  </div>
                  <div className="eye-field">
                    <label htmlFor="sx-ot">Theatre</label>
                    <select id="sx-ot" className="eye-select" value={draft.theatre} onChange={(e) => setDraft({ ...draft, theatre: e.target.value })}>
                      <option value="">—</option>
                      <option>OT 1</option>
                      <option>OT 2</option>
                      <option>Injection room</option>
                      <option>Laser room</option>
                    </select>
                  </div>
                  <div className="eye-field">
                    <label htmlFor="sx-an">Anaesthesia</label>
                    <select id="sx-an" className="eye-select" value={draft.anaesthesia} onChange={(e) => setDraft({ ...draft, anaesthesia: e.target.value })}>
                      <option value="">—</option>
                      <option>Topical</option>
                      <option>Peribulbar</option>
                      <option>Retrobulbar</option>
                      <option>Local</option>
                      <option>General</option>
                    </select>
                  </div>
                  <div className="eye-field">
                    <label htmlFor="sx-surgeon">Surgeon</label>
                    <input id="sx-surgeon" className="eye-input" value={draft.surgeon} onChange={(e) => setDraft({ ...draft, surgeon: e.target.value })} />
                  </div>
                  <div className="eye-field">
                    <label htmlFor="sx-price">Package ₹</label>
                    <input id="sx-price" className="eye-input" type="number" value={draft.packagePrice} onChange={(e) => setDraft({ ...draft, packagePrice: Number(e.target.value) || 0 })} />
                  </div>
                </div>
              </div>

              <div className="eye-card">
                <h3>
                  Pre-op checklist <span className={`eye-pill ${checksDone === catalog?.preOpChecks.length ? 'green' : 'orange'}`}>{checksDone}/{catalog?.preOpChecks.length}</span>
                </h3>
                <div className="eye-list">
                  {catalog?.preOpChecks.map((c) => (
                    <label key={c.key} className="eye-item" style={{ cursor: 'pointer' }}>
                      <input type="checkbox" checked={!!draft.checklist?.[c.key]} onChange={(e) => setDraft({ ...draft, checklist: { ...(draft.checklist ?? {}), [c.key]: e.target.checked } })} />
                      <span>{c.label}</span>
                    </label>
                  ))}
                </div>
                <p className="eye-muted">The patient cannot be shifted to OT until every check is ticked.</p>
              </div>
            </div>

            {/cataract|phaco|sics|iol/i.test(sel.procedure) && (
              <div className="eye-card">
                <h3>
                  <Calculator size={16} /> Biometry & IOL power
                </h3>
                <div className="eye-form" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))' }}>
                  {[
                    ['al', 'Axial length (mm)', 0.01],
                    ['k1', 'K1 (D)', 0.25],
                    ['k2', 'K2 (D)', 0.25],
                    ['acd', 'ACD (mm)', 0.01],
                    ['aConstant', 'A-constant', 0.1],
                    ['target', 'Target refraction', 0.25]
                  ].map(([k, label, step]) => (
                    <div key={k as string} className="eye-field">
                      <label htmlFor={`bio-${k}`}>{label}</label>
                      <input id={`bio-${k}`} className="eye-input" type="number" step={step as number} value={(bio[k as string] as number | string) ?? ''} onChange={(e) => setBio(k as string, e.target.value)} />
                    </div>
                  ))}
                  <div className="eye-field">
                    <label htmlFor="bio-formula">Formula</label>
                    <select id="bio-formula" className="eye-select" value={String(bio.formula ?? '')} onChange={(e) => draft && setDraft({ ...draft, biometry: { ...bio, formula: e.target.value } })}>
                      <option value="">—</option>
                      <option>SRK/T</option>
                      <option>SRK II</option>
                      <option>Barrett Universal II</option>
                      <option>Hoffer Q</option>
                      <option>Haigis</option>
                    </select>
                  </div>
                </div>
                <div className="eye-alert green" style={{ marginTop: 12 }}>
                  {suggested != null ? (
                    <>
                      SRK-II estimate: <b>{suggested.toFixed(1)} D</b> for target {Number.isFinite(n(bio.target)) ? n(bio.target) : 0} D.{' '}
                      <button className="eye-btn sm" onClick={() => setIol('power', suggested)}>
                        Use this power
                      </button>{' '}
                      <span className="eye-muted">Cross-check with the biometer's formula before ordering the lens.</span>
                    </>
                  ) : (
                    'Enter axial length, K1, K2 and A-constant to estimate the IOL power.'
                  )}
                </div>
                <div className="eye-form" style={{ marginTop: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
                  <div className="eye-field">
                    <label htmlFor="iol-type">IOL type</label>
                    <select id="iol-type" className="eye-select" value={String(draft.iol?.type ?? '')} onChange={(e) => setIol('type', e.target.value)}>
                      <option value="">—</option>
                      <option>PMMA rigid</option>
                      <option>Foldable hydrophilic</option>
                      <option>Foldable hydrophobic</option>
                      <option>Toric</option>
                      <option>Multifocal</option>
                      <option>EDOF</option>
                    </select>
                  </div>
                  <div className="eye-field">
                    <label htmlFor="iol-brand">Brand / model</label>
                    <input id="iol-brand" className="eye-input" value={String(draft.iol?.brand ?? '')} onChange={(e) => setIol('brand', e.target.value)} placeholder="Aurolab, Alcon…" />
                  </div>
                  <div className="eye-field">
                    <label htmlFor="iol-power">Power (D)</label>
                    <input id="iol-power" className="eye-input" type="number" step={0.5} value={String(draft.iol?.power ?? '')} onChange={(e) => setIol('power', e.target.value === '' ? '' : Number(e.target.value))} />
                  </div>
                  {iolShelf && (
                    <div className="eye-field full">
                      <label>IOL shelf for {chosenPower} D</label>
                      {iolShelf.filter((x) => x.qty > 0).length === 0 ? (
                        <div className="eye-alert red">Not in stock — order this power before the surgery date.</div>
                      ) : (
                        <div className="eye-chips">
                          {iolShelf.map((x) => (
                            <button key={x.id} className={`eye-chip${x.qty ? '' : ' off'}`} disabled={!x.qty} onClick={() => setIol('brand', `${x.brand} ${x.name}`)} title="Use this lens">
                              {x.brand} {x.name.split(' (')[0]} · <b>{x.qty}</b> left
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="eye-card">
              <h3>Notes</h3>
              <div className="eye-form">
                <div className="eye-field">
                  <label htmlFor="sx-pre">Pre-op notes</label>
                  <textarea id="sx-pre" className="eye-textarea" value={draft.preOpNotes} onChange={(e) => setDraft({ ...draft, preOpNotes: e.target.value })} />
                </div>
                <div className="eye-field">
                  <label htmlFor="sx-op">Operative notes</label>
                  <textarea id="sx-op" className="eye-textarea" value={draft.operativeNotes} onChange={(e) => setDraft({ ...draft, operativeNotes: e.target.value })} />
                </div>
                <div className="eye-field full">
                  <label htmlFor="sx-comp">Complications</label>
                  <input id="sx-comp" className="eye-input" value={draft.complications} onChange={(e) => setDraft({ ...draft, complications: e.target.value })} placeholder="None" />
                </div>
              </div>
              <div className="eye-row" style={{ marginTop: 12 }}>
                <span className="eye-spacer" />
                <button className="eye-btn primary" disabled={busy} onClick={saveDetails}>
                  <Save size={14} /> Save surgery
                </button>
              </div>
            </div>

            {sel.status === 'done' && (
              <div className="eye-card">
                <h3>Post-op reviews</h3>
                <div className="eye-list">
                  {sel.reviews.length === 0 && <div className="eye-empty">No review yet.</div>}
                  {sel.reviews.map((r, i) => (
                    <div key={i} className="eye-item">
                      <span className="eye-pill blue">{r.label}</span>
                      <div className="eye-item-main">
                        <b>
                          VA {r.va || '—'} · IOP {r.iop || '—'}
                        </b>
                        <small>
                          {niceDate(r.date)} · {r.notes} · {r.by}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="eye-row" style={{ marginTop: 10 }}>
                  <select className="eye-select" style={{ width: 110 }} value={review.label} onChange={(e) => setReview({ ...review, label: e.target.value })} aria-label="Review">
                    {['Day 1', 'Week 1', 'Month 1', 'Month 3'].map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                  </select>
                  <input className="eye-input" style={{ width: 90 }} placeholder="VA" value={review.va} onChange={(e) => setReview({ ...review, va: e.target.value })} aria-label="Visual acuity" />
                  <input className="eye-input" style={{ width: 80 }} placeholder="IOP" value={review.iop} onChange={(e) => setReview({ ...review, iop: e.target.value })} aria-label="IOP" />
                  <input className="eye-input" style={{ flex: 1, minWidth: 140 }} placeholder="Findings" value={review.notes} onChange={(e) => setReview({ ...review, notes: e.target.value })} aria-label="Findings" />
                  <button
                    className="eye-btn sm primary"
                    disabled={busy}
                    onClick={async () => {
                      try {
                        await eyeApi.addReview(sel.id, review);
                        toast(`${review.label} review recorded`, 'success');
                        setReview({ label: 'Week 1', va: '', iop: '', notes: '' });
                        load(sel.id);
                      } catch (e) {
                        toast(errorMessage(e), 'error');
                      }
                    }}
                  >
                    Add review
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
