import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, Clock, DoorOpen, Droplets, Eye, Grid3x3, Hourglass, MonitorSmartphone, NotebookPen, Palette, Printer, Save, ScanEye, Sparkles, Stethoscope, Users, Zap } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { eyeApi, minutesSince, pctChange, PRIORITY_LABEL, PRIORITY_TONE, STAGE_LABEL, timeOf, type EyePatient, type EyeStage, type EyeVisit, type ScreeningStats, type Workup } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { iopHigh, OcGrid, setPath } from '../eyeUi';
import { VisionChart } from '../VisionChart';
import { EyeAnatomy, RefractionDiagram } from '../eyeArt';
import { Avatar, KpiTile, Panel } from '../eyeKit';

type W = Workup & { amsler?: { re?: string; le?: string } };

const denom = (va?: string) => {
  const m = /^6\/(\d+)/.exec(va ?? '');
  return m ? Number(m[1]) : va && /CF|HM|PL|\/60/.test(va) ? 120 : null;
};

/** What the numbers say, instantly (rules, not AI): normal, see a doctor, or urgent. */
function screen(w: W, p: EyePatient | null) {
  const flags: string[] = [];
  const good: string[] = [];
  const st: { level: 'normal' | 'review' | 'urgent' } = { level: 'normal' };
  const bump = (l: 'review' | 'urgent') => {
    st.level = l === 'urgent' || st.level === 'urgent' ? 'urgent' : 'review';
  };
  for (const e of ['re', 'le'] as const) {
    const u = denom(w.va?.[e]?.unaided);
    const ph = denom(w.va?.[e]?.pinhole);
    const side = e === 're' ? 'Right eye' : 'Left eye';
    if (u != null && u >= 60) {
      flags.push(`${side}: very poor vision (${w.va?.[e]?.unaided})`);
      bump('urgent');
    } else if (u != null && u > 9) {
      if (ph != null && ph < u) flags.push(`${side}: ${w.va?.[e]?.unaided} improves to ${w.va?.[e]?.pinhole} with pinhole — refractive error, needs refraction`);
      else flags.push(`${side}: ${w.va?.[e]?.unaided}${ph ? `, no better with pinhole` : ''} — media or retinal cause, doctor to examine`);
      bump('review');
    }
    const iop = Number(w.iop?.[e]);
    if (Number.isFinite(iop) && iop > 30) {
      flags.push(`${side}: IOP ${iop} mmHg — very high`);
      bump('urgent');
    } else if (iopHigh(iop)) {
      flags.push(`${side}: IOP ${iop} mmHg — glaucoma suspect`);
      bump('review');
    }
    if (w.amsler?.[e] && w.amsler[e] !== 'Normal') {
      flags.push(`${side}: Amsler grid ${w.amsler[e]!.toLowerCase()} — check the macula`);
      bump('review');
    }
  }
  const worst = Math.max(denom(w.va?.re?.unaided) ?? 0, denom(w.va?.le?.unaided) ?? 0);
  if (worst && worst <= 9) good.push(`Visual acuity is good (6/${worst} or better)`);
  if (w.iop && !iopHigh(w.iop.re) && !iopHigh(w.iop.le) && (w.iop.re || w.iop.le)) good.push('IOP within normal range');
  if (w.colorVision && /defect|deficien/i.test(w.colorVision)) {
    flags.push(`Colour vision: ${w.colorVision}`);
    bump('review');
  } else if (w.colorVision) good.push('Colour vision normal');
  if (p?.systemic.includes('Diabetes')) {
    flags.push('Diabetic — dilated retina check needed');
    bump('review');
  } else if (!flags.length) good.push('No signs of retinal risk recorded');
  if ((p?.age ?? 0) >= 40 && !w.va?.re?.near && !w.va?.le?.near) flags.push('Age 40+: check near vision (presbyopia)');
  const level = st.level;
  const advice = level === 'urgent' ? 'Send to the doctor now (priority: urgent).' : level === 'review' ? (p?.systemic.includes('Diabetes') || (p?.age ?? 0) >= 50 ? 'Dilate, then doctor examination.' : 'Doctor examination today.') : 'Routine follow-up in 12 months.';
  return { level, flags, good, advice };
}

/** A pseudo-Ishihara plate: the number is drawn in warm dots among green dots. */
const IshiharaPlate: React.FC<{ value: string }> = ({ value }) => {
  const dots = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 200;
    c.height = 200;
    const g = c.getContext('2d');
    if (!g) return [];
    g.font = 'bold 120px Arial';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(value, 100, 106);
    const img = g.getImageData(0, 0, 200, 200).data;
    let s = value.charCodeAt(0) * 97;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    const out: { x: number; y: number; rr: number; fill: string }[] = [];
    for (let i = 0; i < 900; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 92;
      const x = 100 + Math.cos(a) * d;
      const y = 100 + Math.sin(a) * d;
      const inside = img[(Math.round(y) * 200 + Math.round(x)) * 4 + 3] > 0;
      const warm = ['#e8743b', '#f0a24a', '#d9603a', '#f2b35c'];
      const cool = ['#7cae58', '#9cc46a', '#5f9a4c', '#b6cf7a'];
      out.push({ x, y, rr: 2.2 + r() * 2.8, fill: (inside ? warm : cool)[Math.floor(r() * 4)] });
    }
    return out;
  }, [value]);
  return (
    <svg viewBox="0 0 200 200" width={180} height={180} role="img" aria-label="Colour vision plate">
      <circle cx="100" cy="100" r="98" fill="#f6efe2" />
      {dots.map((d, i) => (
        <circle key={i} cx={d.x} cy={d.y} r={d.rr} fill={d.fill} />
      ))}
    </svg>
  );
};

const AmslerGrid: React.FC = () => (
  <svg viewBox="0 0 200 200" width={200} height={200} role="img" aria-label="Amsler grid" style={{ background: '#fff', borderRadius: 6 }}>
    {Array.from({ length: 21 }, (_, i) => (
      <g key={i}>
        <line x1={i * 10} y1="0" x2={i * 10} y2="200" stroke="#000" strokeWidth="0.8" />
        <line x1="0" y1={i * 10} x2="200" y2={i * 10} stroke="#000" strokeWidth="0.8" />
      </g>
    ))}
    <circle cx="100" cy="100" r="3.5" fill="#000" />
  </svg>
);

/** Small chart preview, like the projector the patient reads. */
const ChartPreview: React.FC = () => (
  <svg viewBox="0 0 160 190" role="img" aria-label="Vision chart preview" style={{ width: '100%', maxWidth: 170, height: 'auto', background: '#fff', borderRadius: 10 }}>
    {['E', 'F P', 'T O Z', 'L P E D', 'P E C F D', 'E D F C Z P'].map((row, i) => (
      <text key={row} x="80" y={34 + i * 28 - i * i * 0.8} textAnchor="middle" fontFamily="Arial Black, Arial" fontWeight="900" fontSize={38 - i * 6} fill="#000" letterSpacing={i * 1.2}>
        {row}
      </text>
    ))}
  </svg>
);

export const EyeWorkupScreen: React.FC = () => {
  const { visitId, go, toast, settings } = useEye();
  const [visits, setVisits] = useState<EyeVisit[]>([]);
  const [data, setData] = useState<{ visit: EyeVisit; previous: EyeVisit | null; patient: EyePatient } | null>(null);
  const [w, setW] = useState<W>({});
  const [busy, setBusy] = useState(false);
  const [chart, setChart] = useState(false);
  const [modal, setModal] = useState<'amsler' | 'colour' | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [stats, setStats] = useState<ScreeningStats | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteText, setNoteText] = useState('');
  const detailsRef = useRef<HTMLDivElement>(null);

  const loadList = useCallback(() => {
    eyeApi.screeningStats().then(setStats).catch(() => undefined);
    return eyeApi.visits().then(setVisits).catch((e) => toast(errorMessage(e), 'error'));
  }, [toast]);
  useEffect(() => {
    loadList();
    const t = window.setInterval(loadList, 20_000);
    return () => window.clearInterval(t);
  }, [loadList]);

  const load = useCallback(
    (id: string) =>
      eyeApi
        .visit(id)
        .then((d) => {
          setData(d);
          setW((d.visit.workup as W) ?? {});
        })
        .catch((e) => toast(errorMessage(e), 'error')),
    [toast]
  );
  useEffect(() => {
    if (visitId) load(visitId);
    else setData(null);
  }, [visitId, load]);

  const on = (path: string, v: unknown) => setW((cur) => setPath(cur, path, v));
  const insight = useMemo(() => screen(w, data?.patient ?? null), [w, data?.patient]);

  const save = async (next?: EyeStage) => {
    if (!data) return null;
    setBusy(true);
    try {
      const v = await eyeApi.saveWorkup(data.visit.id, w, next);
      if (next && insight.level === 'urgent') await eyeApi.queueAction(v.id, { action: 'priority', priority: 'urgent' }).catch(() => undefined);
      toast(next ? `Saved. Token ${v.token} → ${STAGE_LABEL[next]}` : 'Screening saved', 'success');
      loadList();
      if (!next) load(v.id);
      return v;
    } catch (e) {
      toast(errorMessage(e), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const saveAndNext = async () => {
    const next: EyeStage = insight.level === 'normal' ? 'doctor' : /Dilate/.test(insight.advice) ? 'dilation' : 'doctor';
    const v = await save(next);
    if (!v) return;
    try {
      const n = await eyeApi.callNext({ stage: 'vision' });
      toast(`Next: token ${n.token} — ${n.patientName}`, 'info');
      go('workup', { visitId: n.id });
    } catch {
      toast('No one else is waiting for screening', 'info');
      go('workup', { visitId: '' });
    }
  };

  const orderTest = async (test: string) => {
    if (!data) return;
    try {
      await eyeApi.createInvestigation({ patientId: data.visit.patientId, visitId: data.visit.id, test, eye: 'BE' });
      toast(`${test} ordered`, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const printReport = () => {
    if (!data) return;
    const v = data.visit;
    const row = (label: string, re: unknown, le: unknown) => `<tr><td>${label}</td><td>${escapeHtml(String(re ?? '—'))}</td><td>${escapeHtml(String(le ?? '—'))}</td></tr>`;
    printDocument(
      `Screening ${v.patientName}`,
      `<style>body{font-family:Arial,sans-serif;color:#000;font-size:13px} table{border-collapse:collapse;width:100%} td,th{border:1px solid #000;padding:5px}</style>
       <h2 style="margin:0">${escapeHtml(settings?.hospitalName ?? 'Eye Hospital')} — Vision screening</h2>
       <p><b>${escapeHtml(v.patientName)}</b> · ${escapeHtml(v.mrn)} · ${v.age}/${escapeHtml(v.sex)} · Token ${v.token} · ${new Date().toLocaleString('en-IN')}</p>
       <table><tr><th></th><th>Right eye (OD)</th><th>Left eye (OS)</th></tr>
       ${row('Unaided vision', w.va?.re?.unaided, w.va?.le?.unaided)}${row('Pinhole', w.va?.re?.pinhole, w.va?.le?.pinhole)}${row('Near', w.va?.re?.near, w.va?.le?.near)}
       ${row('IOP (mmHg)', w.iop?.re, w.iop?.le)}${row('Auto-ref', w.autoRef?.re ? `${w.autoRef.re.sph ?? ''} / ${w.autoRef.re.cyl ?? ''} × ${w.autoRef.re.axis ?? ''}` : '', w.autoRef?.le ? `${w.autoRef.le.sph ?? ''} / ${w.autoRef.le.cyl ?? ''} × ${w.autoRef.le.axis ?? ''}` : '')}
       ${row('Amsler grid', w.amsler?.re, w.amsler?.le)}</table>
       <p>Colour vision: ${escapeHtml(w.colorVision ?? 'not tested')}</p>
       <p><b>Result:</b> ${insight.level === 'normal' ? 'Screening normal' : insight.level === 'urgent' ? 'URGENT — see doctor now' : 'Needs doctor review'}<br>${insight.flags.map(escapeHtml).join('<br>')}</p>
       <p><b>Recommendation:</b> ${escapeHtml(insight.advice)}</p><p>Optometrist: ${escapeHtml(v.workupBy || '')}</p>`
    );
  };

  const queue = visits.filter((v) => v.stage === 'vision');
  const listed = showAll ? visits.filter((v) => v.stage !== 'done') : queue;
  const completed = visits.filter((v) => v.workup).length;
  const inProgress = queue.filter((v) => v.queueStatus === 'called' || v.queueStatus === 'in-progress').length;
  const prev = data?.previous?.workup ?? undefined;
  const highIop = iopHigh(w.iop?.re) || iopHigh(w.iop?.le);
  const pct = visits.length ? Math.round((completed / visits.length) * 100) : 0;

  return (
    <div className="eye-stack">
      <div className="eye-tiles">
        <KpiTile icon={Users} tone="blue" label="Today's Screening" value={visits.length} delta={stats ? pctChange(visits.length, stats.prev.today) : null} sub="patients checked in" />
        <KpiTile icon={CheckCircle2} tone="green" label="Completed" value={completed} delta={stats ? pctChange(completed, stats.prev.completed) : null} sub={`${pct}% of today`} />
        <KpiTile icon={Clock} tone="orange" label="In Progress" value={inProgress} sub="called to a refraction room" />
        <KpiTile icon={Hourglass} tone="purple" label="Pending" value={queue.length - inProgress} sub="waiting for the vision test" />
      </div>

      <div className="eye-grid" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', alignItems: 'start' }}>
        <Panel
          title="Screening Queue"
          icon={ScanEye}
          live
          action={
            <button className="eye-btn sm" onClick={() => setShowAll(!showAll)} aria-pressed={showAll}>
              {showAll ? 'Screening only' : 'All patients'}
            </button>
          }
        >
          {listed.length === 0 ? (
            <div className="eye-empty">No one waiting for screening.</div>
          ) : (
            <div className="eye-table-wrap" style={{ maxHeight: 330, overflowY: 'auto' }}>
              <table className="eye-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Patient name</th>
                    <th>UHID</th>
                    <th>Age/Sex</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {listed.map((v) => (
                    <tr key={v.id} className={data?.visit.id === v.id ? 'selected' : ''} style={{ cursor: 'pointer' }} onClick={() => go('workup', { visitId: v.id })}>
                      <td>
                        <span className="eye-token" style={{ width: 30, height: 30 }}>
                          {v.token}
                        </span>
                      </td>
                      <td>
                        <b>{v.patientName}</b>
                        <div className="eye-muted">{v.complaint.slice(0, 40)}</div>
                      </td>
                      <td className="eye-num">{v.mrn}</td>
                      <td>
                        {v.age} / {v.sex?.[0]}
                      </td>
                      <td>
                        <span className={`eye-pill ${PRIORITY_TONE[v.priority]}`}>{PRIORITY_LABEL[v.priority]}</span>
                      </td>
                      <td>
                        {v.stage === 'vision' ? (
                          v.queueStatus === 'waiting' ? (
                            <span className="eye-pill blue">Waiting {minutesSince(v.queuedAt)}m</span>
                          ) : (
                            <span className="eye-pill green">● In progress</span>
                          )
                        ) : (
                          <span className="eye-pill">{STAGE_LABEL[v.stage]}</span>
                        )}
                      </td>
                      <td>
                        <button className="eye-btn sm">View</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Live Vision Test" icon={MonitorSmartphone} live>
          <div className="eye-row" style={{ flexWrap: 'nowrap', alignItems: 'stretch', gap: 12 }}>
            <button onClick={() => setChart(true)} style={{ border: 0, padding: 0, background: 'none', cursor: 'pointer', flex: 1 }} aria-label="Open the full vision chart">
              <ChartPreview />
            </button>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, textAlign: 'center' }}>
              {data ? (
                <>
                  <Avatar name={data.visit.patientName} photo={data.patient.photo} size={84} />
                  <b>{data.visit.patientName}</b>
                  <span className="eye-muted">
                    Token {data.visit.token} · {data.visit.age}/{data.visit.sex?.[0]}
                  </span>
                </>
              ) : (
                <span className="eye-muted">Pick a patient from the queue</span>
              )}
              <button className="eye-btn sm primary" onClick={() => setChart(true)}>
                <MonitorSmartphone size={12} /> Full-screen chart
              </button>
            </div>
          </div>
        </Panel>
      </div>

      {data && (
        <div ref={detailsRef} className="eye-stack">
          <div className="eye-patient-strip">
            <Avatar name={data.visit.patientName} photo={data.patient.photo} size={40} />
            <div>
              <b>{data.visit.patientName}</b>
              <div className="eye-muted">
                {data.visit.mrn} · {data.visit.age}/{data.visit.sex} · {data.visit.visitType} · {data.visit.department} · {data.visit.complaint || 'no complaint noted'}
              </div>
            </div>
            <span className="eye-spacer" />
            {data.patient.systemic.map((s) => (
              <span key={s} className="eye-pill orange">
                {s}
              </span>
            ))}
            {data.patient.allergies && <span className="eye-pill red">Allergy: {data.patient.allergies}</span>}
            <span className="eye-pill blue">{STAGE_LABEL[data.visit.stage]}</span>
          </div>

          <div className="eye-grid" style={{ gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr)', alignItems: 'start' }}>
            <Panel title="Screening Details" icon={ClipboardCheck}>
              <div className="eye-section-title">Visual acuity</div>
              <OcGrid
                idPrefix="wu"
                value={w}
                previous={prev}
                onChange={on}
                rows={[
                  { label: 'Unaided (UCVA)', path: 'va.{eye}.unaided', kind: 'snellen' },
                  { label: 'Pinhole', path: 'va.{eye}.pinhole', kind: 'snellen' },
                  { label: 'With glasses', path: 'va.{eye}.withGlasses', kind: 'snellen' },
                  { label: 'Near vision', path: 'va.{eye}.near', kind: 'near' }
                ]}
              />
              <div className="eye-section-title" style={{ marginTop: 10 }}>
                Refraction (auto)
              </div>
              <OcGrid
                idPrefix="wu"
                value={w}
                previous={prev}
                onChange={on}
                rows={[
                  { label: 'Sphere', path: 'autoRef.{eye}.sph', kind: 'number', step: 0.25 },
                  { label: 'Cylinder', path: 'autoRef.{eye}.cyl', kind: 'number', step: 0.25 },
                  { label: 'Axis °', path: 'autoRef.{eye}.axis', kind: 'number', step: 5 }
                ]}
              />
              <div className="eye-section-title" style={{ marginTop: 10 }}>
                IOP (mmHg)
              </div>
              <OcGrid idPrefix="wu" value={w} previous={prev} onChange={on} rows={[{ label: 'IOP', path: 'iop.{eye}', kind: 'number', step: 1 }]} />
              <div className="eye-form" style={{ marginTop: 6 }}>
                <div className="eye-field">
                  <label htmlFor="wu-iop-method">IOP method</label>
                  <select id="wu-iop-method" className="eye-select" value={w.iop?.method ?? ''} onChange={(e) => on('iop.method', e.target.value)}>
                    <option value="">—</option>
                    <option>NCT</option>
                    <option>Applanation</option>
                    <option>Schiotz</option>
                    <option>iCare</option>
                  </select>
                </div>
                <div className="eye-field">
                  <label htmlFor="wu-cv">Colour vision</label>
                  <select id="wu-cv" className="eye-select" value={w.colorVision ?? ''} onChange={(e) => on('colorVision', e.target.value)}>
                    <option value="">Not tested</option>
                    <option>Normal both eyes</option>
                    <option>Red-green deficiency</option>
                    <option>Defective — refer</option>
                  </select>
                </div>
                <div className="eye-field full">
                  <label htmlFor="wu-notes">Remarks</label>
                  <textarea id="wu-notes" className="eye-textarea" value={w.notes ?? ''} onChange={(e) => on('notes', e.target.value)} placeholder="No abnormality detected" />
                </div>
              </div>
              {highIop && (
                <div className="eye-alert red" style={{ marginTop: 10 }}>
                  <AlertTriangle size={13} style={{ verticalAlign: -2 }} /> IOP above 21 mmHg — flag for glaucoma evaluation.
                </div>
              )}
            </Panel>

            <div className="eye-stack">
              <Panel title="Test Options" icon={Grid3x3}>
                <div className="eye-quick" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                  <button className="eye-quick-btn" onClick={() => setChart(true)}>
                    <Eye size={24} /> Visual acuity
                  </button>
                  <button className="eye-quick-btn" onClick={() => document.getElementById('wu-subjective-re-sph')?.focus()}>
                    <ScanEye size={24} /> Refraction
                  </button>
                  <button className="eye-quick-btn" onClick={() => document.getElementById('wu-iop-re')?.focus()}>
                    <Zap size={24} /> IOP
                  </button>
                  <button className="eye-quick-btn" onClick={() => setModal('colour')}>
                    <Palette size={24} /> Colour vision
                  </button>
                  <button className="eye-quick-btn" onClick={() => setModal('amsler')}>
                    <Grid3x3 size={24} /> Amsler grid
                  </button>
                  <button className="eye-quick-btn" onClick={() => orderTest('Fundus photograph')}>
                    <Sparkles size={24} /> Fundus photo
                  </button>
                  <button className="eye-quick-btn" onClick={() => orderTest('OCT macula')}>
                    <ScanEye size={24} /> OCT scan
                  </button>
                  <button className="eye-quick-btn" onClick={() => orderTest('Visual field (perimetry)')}>
                    <Eye size={24} /> Visual field
                  </button>
                  <button className="eye-quick-btn" onClick={() => go('investigations')}>
                    <ArrowRight size={24} /> More tests
                  </button>
                </div>
              </Panel>
              <Panel title="Subjective refraction (glasses)" icon={ScanEye}>
                <div style={{ maxWidth: 320, margin: '0 auto 6px' }}>
                  <RefractionDiagram sph={w.subjective?.re?.sph ?? w.autoRef?.re?.sph} cyl={w.subjective?.re?.cyl ?? w.autoRef?.re?.cyl} />
                </div>
                <OcGrid
                  idPrefix="wu"
                  value={w}
                  previous={prev}
                  onChange={on}
                  rows={[
                    { label: 'Sphere', path: 'subjective.{eye}.sph', kind: 'number', step: 0.25 },
                    { label: 'Cylinder', path: 'subjective.{eye}.cyl', kind: 'number', step: 0.25 },
                    { label: 'Axis °', path: 'subjective.{eye}.axis', kind: 'number', step: 5 },
                    { label: 'Near add', path: 'subjective.{eye}.add', kind: 'number', step: 0.25 },
                    { label: 'Best VA', path: 'subjective.{eye}.va', kind: 'snellen' }
                  ]}
                />
                <div className="eye-section-title" style={{ marginTop: 8 }}>
                  Keratometry
                </div>
                <OcGrid
                  idPrefix="wu"
                  value={w}
                  onChange={on}
                  rows={[
                    { label: 'K1 (D)', path: 'keratometry.{eye}.k1', kind: 'number', step: 0.25 },
                    { label: 'K2 (D)', path: 'keratometry.{eye}.k2', kind: 'number', step: 0.25 }
                  ]}
                />
              </Panel>
            </div>

            <div className="eye-stack">
              <Panel title="Screening Insights" icon={Sparkles} className="eye-ai-card">
                <div className={`eye-alert ${insight.level === 'normal' ? 'green' : insight.level === 'urgent' ? 'red' : ''}`} style={{ fontSize: 17, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  {insight.level === 'normal' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
                  {insight.level === 'normal' ? 'Screening Normal' : insight.level === 'urgent' ? 'Urgent — see doctor now' : 'Needs doctor review'}
                </div>
                <div className="eye-list" style={{ marginTop: 8 }}>
                  {insight.good.map((g) => (
                    <div key={g} className="eye-row" style={{ gap: 6, fontSize: 13, flexWrap: 'nowrap' }}>
                      <CheckCircle2 size={14} color="var(--green-emerald)" /> {g}
                    </div>
                  ))}
                  {insight.flags.map((f) => (
                    <div key={f} className="eye-row" style={{ gap: 6, fontSize: 13, flexWrap: 'nowrap', alignItems: 'flex-start' }}>
                      <AlertTriangle size={14} color="var(--orange-amber)" style={{ flexShrink: 0, marginTop: 2 }} /> {f}
                    </div>
                  ))}
                </div>
                <div className="eye-item" style={{ marginTop: 10, flexDirection: 'column', alignItems: 'stretch' }}>
                  <small className="eye-muted">Recommendation</small>
                  <b>{insight.advice}</b>
                </div>
                <p className="eye-muted" style={{ marginBottom: 0 }}>Instant rules on the numbers entered; the doctor's AI second opinion is in Consultation.</p>
              </Panel>
              <Panel title="Quick Actions" icon={Zap}>
                <div className="eye-grid c2" style={{ gap: 6 }}>
                  <button className="eye-btn green" style={{ justifyContent: 'center' }} disabled={busy} onClick={saveAndNext}>
                    <ArrowRight size={13} /> Save & next patient
                  </button>
                  <button className="eye-btn" style={{ justifyContent: 'center' }} onClick={printReport}>
                    <Printer size={13} /> Print report
                  </button>
                  <button className="eye-btn" style={{ justifyContent: 'center' }} disabled={busy} onClick={() => save()}>
                    <Save size={13} /> Save
                  </button>
                  <button className="eye-btn" style={{ justifyContent: 'center' }} disabled={busy} onClick={() => save('dilation')}>
                    <Droplets size={13} /> Save & dilate
                  </button>
                  <button className="eye-btn" style={{ justifyContent: 'center' }} onClick={() => setNoteOpen(true)}>
                    <NotebookPen size={13} /> Add note
                  </button>
                  <button className="eye-btn primary" style={{ justifyContent: 'center' }} disabled={busy} onClick={() => save('doctor').then((v) => v && go('queue'))}>
                    <Stethoscope size={13} /> Refer to doctor
                  </button>
                </div>
              </Panel>
              <div style={{ maxWidth: 300, margin: '0 auto' }}>
                <EyeAnatomy highlight={highIop ? 'ac' : null} showLabels={false} title="IOP is the fluid pressure inside the front of the eye" />
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="eye-card eye-row" style={{ gap: 14 }}>
        <b>Screening progress</b>
        <div className="eye-bar" style={{ flex: 1, height: 10 }}>
          <i style={{ width: `${pct}%`, background: 'linear-gradient(90deg, #00a888, #3ef0b8)' }} />
        </div>
        <b className="eye-num">{pct}%</b>
        <span className="eye-muted">
          Today {visits.length} · Completed {completed} · Pending {queue.length}
        </span>
        <span className="eye-pill green">
          <DoorOpen size={11} /> Screening unit: {data?.visit.room && /^R-/.test(data.visit.room) ? data.visit.room : 'R-1 / R-2'}
        </span>
      </div>

      {chart && (
        <VisionChart
          onClose={() => setChart(false)}
          onPick={
            data
              ? (v) => {
                  const [eye, acuity] = v.split(':');
                  on(`va.${eye}.unaided`, acuity);
                  toast(`${eye.toUpperCase()} unaided vision set to ${acuity}`, 'success');
                }
              : undefined
          }
        />
      )}

      {noteOpen && data && (
        <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="sn-t" onClick={(e) => e.target === e.currentTarget && setNoteOpen(false)}>
          <div className="eye-modal">
            <h2 id="sn-t">Note · {data.visit.patientName}</h2>
            {(data.visit.notes ?? []).map((n, i) => (
              <p key={i} className="eye-muted" style={{ margin: '2px 0' }}>
                {timeOf(n.at)} · {n.by}: {n.text}
              </p>
            ))}
            <textarea className="eye-textarea" autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} aria-label="Note" placeholder="e.g. Uncooperative child, repeat VA after rest" />
            <div className="eye-modal-actions">
              <button className="eye-btn" onClick={() => setNoteOpen(false)}>
                Cancel
              </button>
              <button
                className="eye-btn primary"
                disabled={!noteText.trim()}
                onClick={async () => {
                  try {
                    await eyeApi.addNote(data.visit.id, noteText);
                    toast('Note added', 'success');
                    setNoteText('');
                    setNoteOpen(false);
                    load(data.visit.id);
                  } catch (e) {
                    toast(errorMessage(e), 'error');
                  }
                }}
              >
                Save note
              </button>
            </div>
          </div>
        </div>
      )}

      {modal && data && (
        <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="tst-t" onClick={(e) => e.target === e.currentTarget && setModal(null)}>
          <div className="eye-modal" style={{ textAlign: 'center' }}>
            <h2 id="tst-t">{modal === 'amsler' ? 'Amsler grid (macula test)' : 'Colour vision plate'}</h2>
            <p className="eye-muted">
              {modal === 'amsler'
                ? 'Cover one eye, keep the reading glasses on, look at the centre dot. Are any lines wavy, blurred or missing?'
                : 'Ask the patient to read the number. A person with normal colour vision reads 74.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', margin: '10px 0' }}>{modal === 'amsler' ? <AmslerGrid /> : <IshiharaPlate value="74" />}</div>
            {modal === 'amsler' ? (
              (['re', 'le'] as const).map((e) => (
                <div key={e} className="eye-row" style={{ justifyContent: 'center', marginBottom: 6 }}>
                  <span className={`eye-side-tag ${e}`}>{e.toUpperCase()}</span>
                  {['Normal', 'Wavy lines', 'Missing area'].map((r) => (
                    <button key={r} className={`eye-chip${w.amsler?.[e] === r ? ' on' : ''}`} onClick={() => on(`amsler.${e}`, r)}>
                      {r}
                    </button>
                  ))}
                </div>
              ))
            ) : (
              <div className="eye-row" style={{ justifyContent: 'center' }}>
                {['Normal both eyes', 'Red-green deficiency', 'Defective — refer'].map((r) => (
                  <button key={r} className={`eye-chip${w.colorVision === r ? ' on' : ''}`} onClick={() => on('colorVision', r)}>
                    {r}
                  </button>
                ))}
              </div>
            )}
            <div className="eye-modal-actions">
              <button className="eye-btn primary" onClick={() => setModal(null)}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
