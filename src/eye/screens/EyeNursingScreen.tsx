import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertTriangle, BedDouble, CheckCircle2, ClipboardCheck, Clock, Droplets, HeartPulse, LogOut, NotebookPen, Printer, Syringe, Timer, Users } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, timeOf, type NursingBoard, type NursingRow } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { Avatar, KpiTile, Panel } from '../eyeKit';
import { printPostOp } from '../eyePrints';

const COLUMNS: { id: NursingRow['nursingStage']; label: string; tone: string }[] = [
  { id: 'pre-op', label: 'Pre-op preparation', tone: 'orange' },
  { id: 'ready', label: 'Ready for OT', tone: 'blue' },
  { id: 'in-ot', label: 'In OT', tone: 'purple' },
  { id: 'recovery', label: 'Recovery', tone: 'cyan' },
  { id: 'discharged', label: 'Discharged', tone: 'green' }
];
const QUICK_DROPS = ['Tropicamide + Phenylephrine (dilating)', 'Moxifloxacin 0.5%', 'Prednisolone acetate 1%', 'Proparacaine (anaesthetic)', 'Timolol 0.5%'];

/** Nursing OS: the eye day-care ward, from arrival to discharge, and the OPD dilation hall. */
export const EyeNursingScreen: React.FC = () => {
  const { toast, settings } = useEye();
  const [b, setB] = useState<NursingBoard | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [vitals, setVitals] = useState({ bp: '', pulse: '', rbs: '' });
  const [note, setNote] = useState('');
  const [, tick] = useState(0);

  const load = useCallback(() => eyeApi.nursing().then(setB).catch((e) => toast(errorMessage(e), 'error')), [toast]);
  useEffect(() => {
    load();
    const a = window.setInterval(load, 30_000);
    const c = window.setInterval(() => tick((x) => x + 1), 20_000);
    return () => {
      window.clearInterval(a);
      window.clearInterval(c);
    };
  }, [load]);

  const row = b?.rows.find((r) => r.id === sel) ?? null;
  const update = async (body: Parameters<typeof eyeApi.nursingUpdate>[1], msg: string) => {
    if (!row) return;
    try {
      await eyeApi.nursingUpdate(row.id, body);
      toast(msg, 'success');
      await load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  if (!b) return <div className="eye-empty">Loading the ward…</div>;
  const k = b.kpis;
  const n = row?.nursing ?? {};
  const dilatingDrops = (n.drops ?? []).filter((d) => /tropic|phenyl|dilat/i.test(d.drug));
  const lastDilate = dilatingDrops[dilatingDrops.length - 1];
  const nextDilateIn = lastDilate && dilatingDrops.length < 3 ? Math.max(0, 10 - Math.round((Date.now() - new Date(lastDilate.at).getTime()) / 60000)) : null;

  return (
    <div className="eye-stack">
      <div className="eye-tiles">
        <KpiTile icon={BedDouble} tone="blue" label="Day-care patients" value={k.total} sub="today's surgeries + yesterday's not discharged" />
        <KpiTile icon={ClipboardCheck} tone="orange" label="Pre-op preparation" value={k.preOp} sub={`${k.ready} ready for OT`} />
        <KpiTile icon={Syringe} tone="purple" label="In OT" value={k.inOt} />
        <KpiTile icon={HeartPulse} tone="cyan" label="In recovery" value={k.recovery} sub="post-op care before discharge" />
        <KpiTile icon={Droplets} tone="green" label="OPD dilating" value={k.dilating} sub={`${k.discharged} discharged today`} />
      </div>

      <div className="eye-board" style={{ gridTemplateColumns: 'repeat(5, minmax(200px, 1fr))' }}>
        {COLUMNS.map((c) => {
          const items = b.rows.filter((r) => r.nursingStage === c.id);
          return (
            <section key={c.id} className="eye-col" aria-label={c.label}>
              <div className="eye-col-head">
                <span className={`eye-pill ${c.tone}`}>{c.label}</span>
                <span>{items.length}</span>
              </div>
              {items.length === 0 && <div className="eye-muted" style={{ textAlign: 'center', padding: 10 }}>—</div>}
              {items.map((r) => (
                <button key={r.id} className={`eye-ticket${sel === r.id ? ' ready' : ''}${r.flags.some((f) => /BP|RBS/.test(f)) ? ' late' : ''}`} onClick={() => setSel(r.id)} style={{ textAlign: 'left', color: 'inherit', font: 'inherit', cursor: 'pointer' }}>
                  <div className="eye-ticket-top">
                    <Avatar name={r.patientName} size={28} />
                    <b>{r.patientName}</b>
                    <span className={`eye-side-tag ${r.eye.toLowerCase()}`}>{r.eye}</span>
                  </div>
                  <div className="eye-muted">
                    {r.time || '—'} · {r.procedure.split(' + ')[0]} · {r.theatre}
                  </div>
                  {c.id === 'pre-op' || c.id === 'ready' ? (
                    <div className="eye-bar">
                      <i style={{ width: `${(r.preDone / b.checklists.pre.length) * 100}%`, background: 'var(--chart-orange)' }} />
                    </div>
                  ) : c.id === 'recovery' ? (
                    <div className="eye-bar">
                      <i style={{ width: `${(r.postDone / b.checklists.post.length) * 100}%`, background: 'var(--chart-green)' }} />
                    </div>
                  ) : null}
                  {r.lastVitals && (
                    <small className="eye-muted">
                      BP {r.lastVitals.bp || '—'} · P {r.lastVitals.pulse ?? '—'} · RBS {r.lastVitals.rbs ?? '—'}
                    </small>
                  )}
                  {r.flags.map((f) => (
                    <span key={f} className={`eye-pill ${/BP|RBS/.test(f) ? 'red' : 'orange'}`}>
                      {f}
                    </span>
                  ))}
                </button>
              ))}
            </section>
          );
        })}
      </div>

      <div className="eye-grid" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', alignItems: 'start' }}>
        {!row ? (
          <Panel title="Patient" icon={Users}>
            <div className="eye-empty">Pick a patient on the board to do the checklist, record vitals and drops, and discharge.</div>
          </Panel>
        ) : (
          <Panel title={`${row.patientName} · ${row.procedure} (${row.eye})`} icon={ClipboardCheck} action={<span className="eye-pill blue">{COLUMNS.find((c) => c.id === row.nursingStage)?.label}</span>}>
            <div className="eye-row" style={{ marginBottom: 10 }}>
              <Avatar name={row.patientName} size={44} />
              <div>
                <b>{row.patientName}</b>
                <div className="eye-muted">
                  {row.mrn} · {row.age}/{row.sex} · {row.surgeon} · {row.anaesthesia} · {row.theatre} {row.time}
                </div>
              </div>
              <span className="eye-spacer" />
              {row.systemic.map((s) => (
                <span key={s} className="eye-pill orange">
                  {s}
                </span>
              ))}
            </div>
            {row.flags.length > 0 && (
              <div className="eye-alert red" style={{ marginBottom: 10 }}>
                <AlertTriangle size={13} style={{ verticalAlign: -2 }} /> {row.flags.join(' · ')}
              </div>
            )}
            <div className="eye-grid c2" style={{ alignItems: 'start' }}>
              <div>
                <div className="eye-section-title">Pre-op checklist</div>
                <div className="eye-list">
                  {b.checklists.pre.map((c) => (
                    <label key={c.key} className="eye-item" style={{ cursor: 'pointer', padding: '7px 10px' }}>
                      <input type="checkbox" checked={!!n.checks?.[c.key]} onChange={(e) => update({ checks: { [c.key]: e.target.checked } }, `${c.label}: ${e.target.checked ? 'done' : 'undone'}`)} />
                      <span>{c.label}</span>
                    </label>
                  ))}
                </div>
                <div className="eye-section-title" style={{ marginTop: 10 }}>
                  Post-op care
                </div>
                <div className="eye-list">
                  {b.checklists.post.map((c) => (
                    <label key={c.key} className="eye-item" style={{ cursor: row.status === 'done' ? 'pointer' : 'not-allowed', padding: '7px 10px', opacity: row.status === 'done' ? 1 : 0.5 }}>
                      <input type="checkbox" disabled={row.status !== 'done'} checked={!!n.checks?.[c.key]} onChange={(e) => update({ checks: { [c.key]: e.target.checked } }, `${c.label}: ${e.target.checked ? 'done' : 'undone'}`)} />
                      <span>{c.label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="eye-stack" style={{ gap: 10 }}>
                <div>
                  <div className="eye-section-title">
                    <HeartPulse size={13} /> Vitals
                  </div>
                  <div className="eye-row" style={{ flexWrap: 'nowrap' }}>
                    <input className="eye-input" placeholder="BP 130/80" value={vitals.bp} onChange={(e) => setVitals({ ...vitals, bp: e.target.value })} aria-label="Blood pressure" />
                    <input className="eye-input" style={{ width: 80 }} placeholder="Pulse" inputMode="numeric" value={vitals.pulse} onChange={(e) => setVitals({ ...vitals, pulse: e.target.value })} aria-label="Pulse" />
                    <input className="eye-input" style={{ width: 80 }} placeholder="RBS" inputMode="numeric" value={vitals.rbs} onChange={(e) => setVitals({ ...vitals, rbs: e.target.value })} aria-label="Random blood sugar" />
                    <button
                      className="eye-btn sm primary"
                      disabled={!vitals.bp && !vitals.pulse && !vitals.rbs}
                      onClick={() => update({ vitals: { bp: vitals.bp || undefined, pulse: Number(vitals.pulse) || undefined, rbs: Number(vitals.rbs) || undefined } }, 'Vitals recorded').then(() => setVitals({ bp: '', pulse: '', rbs: '' }))}
                    >
                      Save
                    </button>
                  </div>
                  <div className="eye-list" style={{ marginTop: 6 }}>
                    {[...(n.vitals ?? [])].reverse().map((v, i) => {
                      const [sys, dia] = String(v.bp ?? '').split('/').map(Number);
                      const bad = sys >= 160 || dia >= 100 || Number(v.rbs) >= 200;
                      return (
                        <div key={i} className="eye-row" style={{ fontSize: 12.5, justifyContent: 'space-between', color: bad ? 'var(--red-dark)' : undefined }}>
                          <span>{timeOf(v.at)}</span>
                          <span>
                            BP {v.bp || '—'} · P {v.pulse ?? '—'} · RBS {v.rbs ?? '—'}
                          </span>
                          <span className="eye-muted">{v.by}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div>
                  <div className="eye-section-title">
                    <Droplets size={13} /> Drops given
                  </div>
                  {nextDilateIn !== null && (
                    <div className={`eye-alert ${nextDilateIn === 0 ? 'green' : ''}`} style={{ marginBottom: 6 }}>
                      <Timer size={13} style={{ verticalAlign: -2 }} /> Dilating drop {dilatingDrops.length}/3 given — {nextDilateIn === 0 ? 'next drop due now' : `next in ${nextDilateIn} min`}
                    </div>
                  )}
                  <div className="eye-chips">
                    {QUICK_DROPS.map((d) => (
                      <button key={d} className="eye-chip" onClick={() => update({ drop: d }, `${d} given`)}>
                        + {d.split(' (')[0]}
                      </button>
                    ))}
                  </div>
                  <div className="eye-list" style={{ marginTop: 6 }}>
                    {[...(n.drops ?? [])].reverse().map((d, i) => (
                      <div key={i} className="eye-row" style={{ fontSize: 12.5, justifyContent: 'space-between' }}>
                        <span>{timeOf(d.at)}</span>
                        <span>{d.drug}</span>
                        <span className="eye-muted">{d.by}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="eye-section-title">
                    <NotebookPen size={13} /> Nursing notes
                  </div>
                  <div className="eye-row" style={{ flexWrap: 'nowrap' }}>
                    <input className="eye-input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Anxious, counselled; attender present" aria-label="Nursing note" />
                    <button className="eye-btn sm" disabled={!note.trim()} onClick={() => update({ note }, 'Note added').then(() => setNote(''))}>
                      Add
                    </button>
                  </div>
                  {[...(n.notes ?? [])].reverse().map((x, i) => (
                    <p key={i} style={{ fontSize: 12.5, margin: '4px 0' }}>
                      <span className="eye-muted">{timeOf(x.at)} · {x.by}:</span> {x.text}
                    </p>
                  ))}
                </div>
              </div>
            </div>
            <div className="eye-row" style={{ marginTop: 12 }}>
              <button className="eye-btn" onClick={() => printPostOp(row)}>
                <Printer size={13} /> Post-op instructions (Tamil + English)
              </button>
              <span className="eye-spacer" />
              {row.nursingStage === 'recovery' && (
                <button className="eye-btn green" onClick={() => update({ discharge: true }, `${row.patientName} discharged`)}>
                  <LogOut size={13} /> Discharge
                </button>
              )}
              {n.dischargedAt && (
                <span className="eye-pill green">
                  <CheckCircle2 size={11} /> Discharged {timeOf(n.dischargedAt)} by {n.dischargedBy}
                </span>
              )}
            </div>
          </Panel>
        )}

        <Panel title="OPD dilation hall" icon={Droplets} live>
          {b.dilation.length === 0 ? (
            <div className="eye-empty">No one dilating now.</div>
          ) : (
            <div className="eye-list">
              {b.dilation.map((v) => {
                const m = v.dilatedAt ? Math.round((Date.now() - new Date(v.dilatedAt).getTime()) / 60000) : 0;
                return (
                  <div key={v.id} className="eye-item">
                    <span className="eye-token">{v.token}</span>
                    <div className="eye-item-main">
                      <b>{v.patientName}</b>
                      <small>
                        {v.department} · {v.doctor}
                      </small>
                    </div>
                    <span className={`eye-pill ${m >= 30 ? 'green' : 'orange'}`}>
                      <Clock size={11} /> {m >= 30 ? `ready (${m} min)` : `${30 - m} min left`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          <p className="eye-muted" style={{ marginBottom: 0 }}>
            <Activity size={12} style={{ verticalAlign: -2 }} /> Ready patients appear on the doctor's queue automatically. {settings?.hospitalName}
          </p>
        </Panel>
      </div>
    </div>
  );
};
