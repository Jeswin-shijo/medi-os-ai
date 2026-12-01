import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Eye, FlaskConical, Glasses, Image as ImageIcon, Pill, Plus, Printer, Receipt, Save, Stethoscope, Syringe, Trash2, Users } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { dioptre, eyeApi, niceDate, rxLine, STAGE_LABEL, todayIso, type Diagnosis, type Drop, type EyePatient, type EyeStage, type EyeVisit, type Exam, type GlassesRx, type Side } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { iopHigh, OcGrid, setPath } from '../eyeUi';
import { VisitPicker } from './VisitPicker';
import { AiAssistPanel } from '../AiAssistPanel';
import { EyeAnatomy, FundusDiagram, type AnatomyPart } from '../eyeArt';
import { Avatar } from '../eyeKit';
import { ConsultOverview, DiagnosticsTab, ImagesTab, SurgeryTab, usePatientWorkspace, type ConsultTab } from '../ConsultTabs';

const PART: Record<string, AnatomyPart> = { lids: 'lids', conjunctiva: 'conjunctiva', cornea: 'cornea', ac: 'ac', pupil: 'pupil', lens: 'lens', disc: 'disc', macula: 'macula', vessels: 'retina', periphery: 'retina' };
/** "CDR 0.7, inferior notch" → 0.7 */
const cdrOf = (t?: string) => {
  const m = /(?:cdr|c\/d)\s*:?\s*(0?\.\d+)/i.exec(t ?? '');
  return m ? parseFloat(m[1]) : null;
};

const SIDES: Side[] = ['RE', 'LE', 'BE'];

const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** The OPD prescription the patient takes home: diagnosis, drops, glasses power and next visit. Paper, black on white. */
function printPrescription(v: EyeVisit, p: EyePatient, doctor: string) {
  const rx = v.glassesRx;
  const row = (eye: 're' | 'le') =>
    `<tr><td><b>${eye === 're' ? 'RE (OD)' : 'LE (OS)'}</b></td><td>${dioptre(rx?.[eye]?.sph)}</td><td>${dioptre(rx?.[eye]?.cyl)}</td><td>${rx?.[eye]?.axis ?? ''}</td><td>${rx?.[eye]?.add ? dioptre(rx[eye]!.add) : ''}</td></tr>`;
  const html = `
  <style>
    body{font-family:Arial,sans-serif;color:#000;font-size:13px}
    h1{font-size:20px;margin:0} .muted{color:#444} table{border-collapse:collapse;width:100%;margin:6px 0 12px}
    td,th{border:1px solid #000;padding:5px 7px;text-align:left} h2{font-size:14px;margin:14px 0 4px;border-bottom:1px solid #000}
    .head{display:flex;justify-content:space-between;border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:10px}
  </style>
  <div class="head"><div><h1>MediOS Eye Care</h1><div class="muted">Eye Hospital · OPD Prescription</div></div>
  <div style="text-align:right"><b>${escapeHtml(doctor)}</b><div class="muted">${niceDate(v.date)} · Token ${v.token}</div></div></div>
  <div><b>${escapeHtml(p.name)}</b> · ${p.age} / ${escapeHtml(p.sex)} · ${escapeHtml(p.mrn)} ${p.phone ? '· ' + escapeHtml(p.phone) : ''}</div>
  ${p.allergies ? `<div><b>Allergy:</b> ${escapeHtml(p.allergies)}</div>` : ''}
  <h2>Vision</h2>
  <table><tr><th></th><th>Unaided</th><th>Pinhole</th><th>Best corrected</th><th>IOP (mmHg)</th></tr>
  ${(['re', 'le'] as const)
    .map(
      (e) =>
        `<tr><td><b>${e.toUpperCase()}</b></td><td>${escapeHtml(v.workup?.va?.[e]?.unaided ?? '')}</td><td>${escapeHtml(v.workup?.va?.[e]?.pinhole ?? '')}</td><td>${escapeHtml(String(v.workup?.subjective?.[e]?.va ?? ''))}</td><td>${v.workup?.iop?.[e] ?? ''}</td></tr>`
    )
    .join('')}</table>
  <h2>Diagnosis</h2>
  <div>${v.diagnoses.map((d) => `${escapeHtml(d.name)} (${d.eye})`).join('<br>') || '—'}</div>
  ${
    v.drops.length
      ? `<h2>Medicines</h2><table><tr><th>Medicine</th><th>Eye</th><th>How often</th><th>For</th></tr>${v.drops
          .map((d) => `<tr><td>${escapeHtml(d.name)}${d.instructions ? `<br><i>${escapeHtml(d.instructions)}</i>` : ''}</td><td>${d.eye}</td><td>${escapeHtml(d.frequency)}</td><td>${escapeHtml(d.duration)}</td></tr>`)
          .join('')}</table><div class="muted">Wash hands. Keep 5 minutes between two different drops. Do not touch the bottle tip to the eye.</div>`
      : ''
  }
  ${
    rx
      ? `<h2>Spectacle prescription</h2><table><tr><th></th><th>Sphere</th><th>Cylinder</th><th>Axis</th><th>Add</th></tr>${row('re')}${row('le')}</table>
         <div>PD: ${rx.pd ?? ''} mm · Lens: ${escapeHtml(rx.lensType ?? '')} · ${escapeHtml(rx.use ?? '')}</div>`
      : ''
  }
  ${v.advice ? `<h2>Advice</h2><div>${escapeHtml(v.advice).replace(/\n/g, '<br>')}</div>` : ''}
  ${v.followUpDate ? `<h2>Next visit</h2><div><b>${niceDate(v.followUpDate)}</b></div>` : ''}
  <div style="margin-top:40px;text-align:right">Signature<br><b>${escapeHtml(doctor)}</b></div>`;
  printDocument(`Prescription ${p.name}`, html);
}

export const EyeConsultScreen: React.FC = () => {
  const { visitId, go, toast, catalog } = useEye();
  const [data, setData] = useState<{ visit: EyeVisit; previous: EyeVisit | null; patient: EyePatient } | null>(null);
  const [exam, setExam] = useState<Exam>({});
  const [dx, setDx] = useState<Diagnosis[]>([]);
  const [drops, setDrops] = useState<Drop[]>([]);
  const [rx, setRx] = useState<GlassesRx | null>(null);
  const [advice, setAdvice] = useState('');
  const [followUp, setFollowUp] = useState('');
  const [surgeryAdvised, setSurgeryAdvised] = useState(false);
  const [dxPick, setDxPick] = useState({ name: '', eye: 'BE' as Side });
  const [dropPick, setDropPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [part, setPart] = useState<AnatomyPart>(null);
  const [tab, setTab] = useState<ConsultTab>('overview');
  const workspace = usePatientWorkspace(data?.visit.patientId);
  const [surgeryForm, setSurgeryForm] = useState<{ eye: 'RE' | 'LE'; procedure: string; date: string } | null>(null);

  const load = useCallback(
    (id: string) =>
      eyeApi
        .visit(id)
        .then((d) => {
          setData(d);
          const v = d.visit;
          setExam(v.exam ?? {});
          setDx(v.diagnoses ?? []);
          setDrops(v.drops ?? []);
          // The glasses power starts from the optometrist's subjective refraction.
          const s = v.workup?.subjective;
          setRx(v.glassesRx ?? (s?.re || s?.le ? { re: { ...s?.re }, le: { ...s?.le }, pd: '', lensType: s?.re?.add || s?.le?.add ? 'Bifocal (D-top)' : 'Single vision', use: 'Constant wear' } : null));
          setAdvice(v.advice ?? '');
          setFollowUp(v.followUpDate ?? '');
          setSurgeryAdvised(!!v.surgeryAdvised);
        })
        .catch((e) => toast(errorMessage(e), 'error')),
    [toast]
  );

  useEffect(() => {
    if (visitId) load(visitId);
    else setData(null);
  }, [visitId, load]);

  const save = async (next?: EyeStage) => {
    if (!data) return null;
    setBusy(true);
    try {
      const glassesRx = rx ? Object.fromEntries(Object.entries(rx).map(([k, v]) => [k, v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([kk]) => kk !== 'va')) : v])) : null;
      const v = await eyeApi.saveExam(data.visit.id, { exam, diagnoses: dx, drops, glassesRx, advice, followUpDate: followUp, surgeryAdvised, next });
      toast(next ? `Saved. Token ${v.token} → ${STAGE_LABEL[next]}` : 'Consultation saved', 'success');
      if (next) go('flow');
      else load(v.id);
      return v;
    } catch (e) {
      toast(errorMessage(e), 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const bookSurgery = async () => {
    if (!data || !surgeryForm) return;
    try {
      await eyeApi.createSurgery({ patientId: data.visit.patientId, visitId: data.visit.id, eye: surgeryForm.eye, procedure: surgeryForm.procedure, date: surgeryForm.date, surgeon: data.visit.doctor });
      setSurgeryAdvised(true);
      setSurgeryForm(null);
      toast(`${surgeryForm.procedure} (${surgeryForm.eye}) added to the surgery list`, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const w = data?.visit.workup;

  return (
    <div className="eye-grid eye-consult-grid">
      <VisitPicker stages={['doctor', 'dilation']} title="Waiting for the doctor" target="consult" />

      {!data ? (
        <div className="eye-card">
          <div className="eye-empty">
            <Stethoscope size={20} />
            <p>Pick a patient on the left to examine.</p>
          </div>
        </div>
      ) : (
        <div className="eye-stack">
          <div className="eye-consult-head">
            <Avatar name={data.visit.patientName} photo={data.patient.photo} size={78} />
            <div className="eye-consult-name">
              <b>{data.visit.patientName}</b>
              <div className="eye-row" style={{ gap: 8 }}>
                <span className="eye-pill">UHID : {data.visit.mrn}</span>
                <span>
                  Age : {data.visit.age} Y | {data.visit.sex}
                </span>
              </div>
              <div className="eye-row" style={{ gap: 6, marginTop: 4 }}>
                {data.patient.systemic.map((s) => (
                  <span key={s} className="eye-pill orange">
                    {s}
                  </span>
                ))}
                {data.patient.allergies && <span className="eye-pill red">Allergy: {data.patient.allergies}</span>}
              </div>
            </div>
            <div className="eye-consult-cell">
              <CalendarDays size={26} />
              <div>
                <small>Last visit</small>
                <b>{workspace.file?.visits.find((v) => v.id !== data.visit.id) ? niceDate(workspace.file.visits.find((v) => v.id !== data.visit.id)!.date) : 'First visit'}</b>
              </div>
            </div>
            <div className="eye-consult-cell">
              <Eye size={26} />
              <div>
                <small>Department</small>
                <b>{data.visit.department}</b>
              </div>
            </div>
            <div className="eye-consult-cell">
              <Stethoscope size={26} />
              <div>
                <small>Consulting doctor</small>
                <b>{data.visit.doctor || 'Not assigned'}</b>
              </div>
            </div>
            <div className="eye-consult-cell" style={{ flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
              <span className={`eye-pill ${data.visit.queueStatus === 'in-progress' ? 'green' : 'blue'}`} style={{ fontSize: 13, padding: '4px 10px' }}>
                {data.visit.queueStatus === 'in-progress' ? '● In consultation' : STAGE_LABEL[data.visit.stage]}
              </span>
              <span>Room : {data.visit.room || '—'}</span>
              {data.visit.queueStatus !== 'in-progress' && (
                <button className="eye-btn sm green" onClick={() => eyeApi.queueAction(data.visit.id, { action: 'start' }).then(() => load(data.visit.id)).catch((e) => toast(errorMessage(e), 'error'))}>
                  Start consultation
                </button>
              )}
            </div>
          </div>

          <div className="eye-tabs eye-consult-tabs" role="tablist">
            {(
              [
                ['overview', 'Clinical Overview', Eye],
                ['exam', 'Examination', Users],
                ['diagnostics', 'Diagnostics', FlaskConical],
                ['images', 'Images & Reports', ImageIcon],
                ['rx', 'Prescription', Pill],
                ['surgery', 'Surgery Plan', Syringe],
                ['followup', 'Follow-up', CalendarDays]
              ] as [ConsultTab, string, React.ElementType][]
            ).map(([id, label, Icon]) => (
              <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>

          {tab === 'overview' && (
            <ConsultOverview
              visit={data.visit}
              patient={data.patient}
              file={workspace.file}
              tests={workspace.tests}
              exam={exam}
              dx={dx}
              drops={drops}
              rx={rx}
              advice={advice}
              followUp={followUp}
              onTab={setTab}
              reload={workspace.reload}
              onBookSurgery={() => setSurgeryForm({ eye: 'RE', procedure: catalog?.procedures[0]?.name ?? '', date: '' })}
              onPrintRx={async () => {
                const v = await save();
                if (v) printPrescription(v, data.patient, v.examBy || v.doctor);
              }}
              ai={
                <AiAssistPanel
                  visitId={data.visit.id}
                  patientId={data.visit.patientId}
                  initial={data.visit.aiAssist ?? null}
                  beforeRun={() => save()}
                  onAddDiagnosis={(d) => setDx((cur) => (cur.some((x) => x.name === d.name && x.eye === d.eye) ? cur : [...cur, d]))}
                  onUseAdvice={(t) => setAdvice((cur) => (cur ? `${cur}\n${t}` : t))}
                />
              }
            />
          )}
          {tab === 'diagnostics' && <DiagnosticsTab visit={data.visit} tests={workspace.tests} reload={workspace.reload} />}
          {tab === 'images' && <ImagesTab tests={workspace.tests} />}
          {tab === 'surgery' && <SurgeryTab surgeries={workspace.file?.surgeries ?? []} onBook={() => setSurgeryForm({ eye: 'RE', procedure: catalog?.procedures[0]?.name ?? '', date: '' })} />}

          {tab === 'exam' && (
          <div className="eye-card">
            <h3>Optometry findings {data.visit.workupBy && <span className="eye-muted">by {data.visit.workupBy}</span>}</h3>
            {!w ? (
              <div className="eye-empty">No work-up recorded yet.</div>
            ) : (
              <div className="eye-table-wrap">
                <table className="eye-table">
                  <thead>
                    <tr>
                      <th />
                      <th>UCVA</th>
                      <th>Pinhole</th>
                      <th>BCVA</th>
                      <th>Near</th>
                      <th>IOP</th>
                      <th>Auto-ref</th>
                      <th>Subjective</th>
                      <th>K1 / K2</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(['re', 'le'] as const).map((e) => (
                      <tr key={e}>
                        <td><span className={`eye-side-tag ${e}`}>{e.toUpperCase()}</span></td>
                        <td className="eye-num">{w.va?.[e]?.unaided || '—'}</td>
                        <td className="eye-num">{w.va?.[e]?.pinhole || '—'}</td>
                        <td className="eye-num">{w.subjective?.[e]?.va || w.va?.[e]?.withGlasses || '—'}</td>
                        <td className="eye-num">{w.va?.[e]?.near || '—'}</td>
                        <td className="eye-num" style={iopHigh(w.iop?.[e]) ? { color: 'var(--red-dark)', fontWeight: 700 } : undefined}>{w.iop?.[e] ?? '—'}</td>
                        <td className="eye-num">{rxLine(w.autoRef?.[e])}</td>
                        <td className="eye-num">{rxLine(w.subjective?.[e])}</td>
                        <td className="eye-num">{w.keratometry?.[e] ? `${w.keratometry[e]!.k1 ?? ''} / ${w.keratometry[e]!.k2 ?? ''}` : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {w?.notes && <p className="eye-muted">Note: {w.notes}</p>}
          </div>
          )}

          {tab === 'exam' && (
          <div className="eye-grid c2">
            <div className="eye-card" onFocusCapture={(e) => setPart(PART[(e.target as HTMLElement).id?.split('-').pop() ?? ''] ?? null)}>
              <h3>Slit lamp — anterior segment</h3>
              <div style={{ maxWidth: 340, margin: '0 auto 6px' }}>
                <EyeAnatomy highlight={part} cloudyLens={/cataract|ns grade|opaci/i.test(`${exam.anterior?.re?.lens ?? ''} ${exam.anterior?.le?.lens ?? ''}`)} />
              </div>
              <OcGrid
                idPrefix="ex"
                value={exam}
                onChange={(p, v) => setExam((c) => setPath(c, p, v))}
                rows={[
                  { label: 'Lids / adnexa', path: 'anterior.{eye}.lids', placeholder: 'Normal' },
                  { label: 'Conjunctiva', path: 'anterior.{eye}.conjunctiva', placeholder: 'Quiet' },
                  { label: 'Cornea', path: 'anterior.{eye}.cornea', placeholder: 'Clear' },
                  { label: 'Anterior chamber', path: 'anterior.{eye}.ac', placeholder: 'Normal depth, quiet' },
                  { label: 'Iris / pupil', path: 'anterior.{eye}.pupil', placeholder: 'RRR' },
                  { label: 'Lens', path: 'anterior.{eye}.lens', placeholder: 'Clear / NS grade…' }
                ]}
              />
            </div>
            <div className="eye-card" onFocusCapture={(e) => setPart(PART[(e.target as HTMLElement).id?.split('-').pop() ?? ''] ?? null)}>
              <h3>Fundus (dilated)</h3>
              <div className="eye-row" style={{ justifyContent: 'center', gap: 16, marginBottom: 6 }}>
                {(['re', 'le'] as const).map((e) => {
                  const drNames = dx.filter((d) => d.eye === e.toUpperCase() || d.eye === 'BE').map((d) => d.name.toLowerCase()).join(' ');
                  return <FundusDiagram key={e} eye={e} size={150} cdr={cdrOf(exam.fundus?.[e]?.disc)} dr={/proliferative diabetic/.test(drNames) && !/non-proliferative/.test(drNames) ? 'pdr' : /retinopathy|npdr/.test(drNames) ? 'npdr' : 'none'} />;
                })}
              </div>
              <OcGrid
                idPrefix="ex"
                value={exam}
                onChange={(p, v) => setExam((c) => setPath(c, p, v))}
                rows={[
                  { label: 'Optic disc / CDR', path: 'fundus.{eye}.disc', placeholder: 'CDR 0.3, healthy rim' },
                  { label: 'Macula', path: 'fundus.{eye}.macula', placeholder: 'Foveal reflex present' },
                  { label: 'Vessels', path: 'fundus.{eye}.vessels', placeholder: 'Normal' },
                  { label: 'Periphery', path: 'fundus.{eye}.periphery', placeholder: 'Attached' }
                ]}
              />
              <div className="eye-row" style={{ marginTop: 6 }}>
                <button className="eye-btn sm" onClick={() => setExam((c) => ({ ...c, anterior: { re: { lids: 'Normal', conjunctiva: 'Quiet', cornea: 'Clear', ac: 'Normal depth, quiet', pupil: 'RRR', lens: 'Clear' }, le: { lids: 'Normal', conjunctiva: 'Quiet', cornea: 'Clear', ac: 'Normal depth, quiet', pupil: 'RRR', lens: 'Clear' } } }))}>
                  Anterior normal
                </button>
                <button className="eye-btn sm" onClick={() => setExam((c) => ({ ...c, fundus: { re: { disc: 'CDR 0.3, healthy', macula: 'FR present', vessels: 'Normal', periphery: 'Attached' }, le: { disc: 'CDR 0.3, healthy', macula: 'FR present', vessels: 'Normal', periphery: 'Attached' } } }))}>
                  Fundus normal
                </button>
              </div>
            </div>
          </div>
          )}

          {(tab === 'exam' || tab === 'rx') && (
          <div className="eye-grid c2">
            <div className="eye-card">
              <h3>Diagnosis</h3>
              <div className="eye-row">
                <input className="eye-input" style={{ flex: 1, minWidth: 160 }} list="eye-dx-list" placeholder="Search diagnosis" value={dxPick.name} onChange={(e) => setDxPick({ ...dxPick, name: e.target.value })} aria-label="Diagnosis" />
                <datalist id="eye-dx-list">
                  {catalog?.diagnoses.map((d) => (
                    <option key={d.name} value={d.name} />
                  ))}
                </datalist>
                <select className="eye-select" style={{ width: 70 }} value={dxPick.eye} onChange={(e) => setDxPick({ ...dxPick, eye: e.target.value as Side })} aria-label="Which eye">
                  {SIDES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <button
                  className="eye-btn sm primary"
                  disabled={!dxPick.name.trim()}
                  onClick={() => {
                    const code = catalog?.diagnoses.find((d) => d.name === dxPick.name)?.code ?? '';
                    setDx([...dx, { name: dxPick.name.trim(), eye: dxPick.eye, code }]);
                    setDxPick({ name: '', eye: dxPick.eye });
                  }}
                >
                  <Plus size={12} /> Add
                </button>
              </div>
              <div className="eye-list" style={{ marginTop: 10 }}>
                {dx.length === 0 && <div className="eye-empty">No diagnosis yet.</div>}
                {dx.map((d, i) => (
                  <div key={`${d.name}-${i}`} className="eye-item">
                    <span className={`eye-side-tag ${d.eye === 'LE' ? 'le' : 're'}`}>{d.eye}</span>
                    <div className="eye-item-main">
                      <b>{d.name}</b>
                      {d.code && <small>ICD-10 {d.code}</small>}
                    </div>
                    <button className="eye-icon-btn" onClick={() => setDx(dx.filter((_, j) => j !== i))} aria-label={`Remove ${d.name}`}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="eye-card">
              <h3>Eye drops & medicines</h3>
              <div className="eye-row">
                <select className="eye-select" style={{ flex: 1, minWidth: 160 }} value={dropPick} onChange={(e) => setDropPick(e.target.value)} aria-label="Medicine">
                  <option value="">Choose a medicine…</option>
                  {catalog?.drops.map((d) => (
                    <option key={d.name}>{d.name}</option>
                  ))}
                </select>
                <button
                  className="eye-btn sm primary"
                  disabled={!dropPick}
                  onClick={() => {
                    const c = catalog?.drops.find((d) => d.name === dropPick);
                    setDrops([...drops, { name: dropPick, eye: 'BE', frequency: c?.frequency ?? '', duration: c?.duration ?? '', instructions: '' }]);
                    setDropPick('');
                  }}
                >
                  <Plus size={12} /> Add
                </button>
              </div>
              <div className="eye-list" style={{ marginTop: 10 }}>
                {drops.length === 0 && <div className="eye-empty">No medicine prescribed.</div>}
                {drops.map((d, i) => {
                  const upd = (patch: Partial<Drop>) => setDrops(drops.map((x, j) => (j === i ? { ...x, ...patch } : x)));
                  return (
                    <div key={`${d.name}-${i}`} className="eye-item" style={{ flexWrap: 'wrap' }}>
                      <div className="eye-item-main" style={{ flexBasis: '100%' }}>
                        <b>{d.name}</b>
                      </div>
                      <select className="eye-select" style={{ width: 70 }} value={d.eye} onChange={(e) => upd({ eye: e.target.value as Side })} aria-label="Eye">
                        {SIDES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                      <input className="eye-input" style={{ flex: 2, minWidth: 120 }} value={d.frequency} onChange={(e) => upd({ frequency: e.target.value })} aria-label="How often" />
                      <input className="eye-input" style={{ flex: 1, minWidth: 80 }} value={d.duration} onChange={(e) => upd({ duration: e.target.value })} aria-label="Duration" />
                      <button className="eye-icon-btn" onClick={() => setDrops(drops.filter((_, j) => j !== i))} aria-label={`Remove ${d.name}`}>
                        <Trash2 size={13} />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          )}

          {(tab === 'rx' || tab === 'followup' || tab === 'surgery') && (
          <div className="eye-grid c2">
            <div className="eye-card">
              <h3>
                <Glasses size={16} /> Spectacle prescription
                {!rx && (
                  <button className="eye-btn sm eye-card-action" onClick={() => setRx({ re: {}, le: {}, pd: '', lensType: 'Single vision', use: 'Constant wear' })}>
                    <Plus size={12} /> Add glasses
                  </button>
                )}
                {rx && (
                  <button className="eye-btn sm eye-card-action" onClick={() => setRx(null)}>
                    No glasses
                  </button>
                )}
              </h3>
              {!rx ? (
                <div className="eye-empty">No glasses prescribed at this visit.</div>
              ) : (
                <>
                  <OcGrid
                    idPrefix="rx"
                    value={rx}
                    onChange={(p, v) => setRx((c) => setPath(c, p, v))}
                    rows={[
                      { label: 'Sphere', path: '{eye}.sph', kind: 'number', step: 0.25 },
                      { label: 'Cylinder', path: '{eye}.cyl', kind: 'number', step: 0.25 },
                      { label: 'Axis °', path: '{eye}.axis', kind: 'number', step: 5 },
                      { label: 'Near add', path: '{eye}.add', kind: 'number', step: 0.25 }
                    ]}
                  />
                  <div className="eye-form" style={{ marginTop: 8 }}>
                    <div className="eye-field">
                      <label htmlFor="rx-pd">PD (mm)</label>
                      <input id="rx-pd" className="eye-input" type="number" value={rx.pd ?? ''} onChange={(e) => setRx({ ...rx, pd: e.target.value })} />
                    </div>
                    <div className="eye-field">
                      <label htmlFor="rx-type">Lens</label>
                      <select id="rx-type" className="eye-select" value={rx.lensType ?? ''} onChange={(e) => setRx({ ...rx, lensType: e.target.value })}>
                        {catalog?.lensTypes.map((l) => (
                          <option key={l}>{l}</option>
                        ))}
                      </select>
                    </div>
                    <div className="eye-field full">
                      <label htmlFor="rx-use">Use</label>
                      <select id="rx-use" className="eye-select" value={rx.use ?? ''} onChange={(e) => setRx({ ...rx, use: e.target.value })}>
                        <option>Constant wear</option>
                        <option>Distance only</option>
                        <option>Reading only</option>
                        <option>Computer / screen</option>
                      </select>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="eye-card">
              <h3>Plan</h3>
              <div className="eye-field">
                <label htmlFor="cs-advice">Advice to patient</label>
                <textarea id="cs-advice" className="eye-textarea" value={advice} onChange={(e) => setAdvice(e.target.value)} placeholder="e.g. Cataract surgery RE advised; control sugar; avoid rubbing eyes" />
              </div>
              <div className="eye-field" style={{ marginTop: 10 }}>
                <label htmlFor="cs-fu">Next visit</label>
                <div className="eye-row">
                  <input id="cs-fu" className="eye-input" type="date" min={todayIso()} value={followUp} onChange={(e) => setFollowUp(e.target.value)} style={{ width: 170 }} />
                  {[
                    ['1 wk', 7],
                    ['1 mo', 30],
                    ['3 mo', 90],
                    ['6 mo', 180],
                    ['1 yr', 365]
                  ].map(([l, n]) => (
                    <button key={l} className="eye-chip" onClick={() => setFollowUp(addDays(n as number))}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>
              <div className="eye-row" style={{ marginTop: 12 }}>
                <label className="eye-row" style={{ gap: 6, fontSize: 13 }}>
                  <input type="checkbox" checked={surgeryAdvised} onChange={(e) => setSurgeryAdvised(e.target.checked)} /> Surgery advised
                </label>
                <span className="eye-spacer" />
                <button className="eye-btn sm" onClick={() => setSurgeryForm({ eye: 'RE', procedure: catalog?.procedures[0]?.name ?? '', date: '' })}>
                  <Syringe size={12} /> Book surgery
                </button>
              </div>
            </div>
          </div>
          )}

          <div className="eye-card eye-row">
            <span className="eye-muted">{data.visit.examBy ? `Saved by ${data.visit.examBy}` : 'Not saved yet'}</span>
            <span className="eye-spacer" />
            <button
              className="eye-btn"
              disabled={busy}
              onClick={async () => {
                const v = await save();
                if (v) printPrescription(v, data.patient, v.examBy || v.doctor);
              }}
            >
              <Printer size={14} /> Save & print Rx
            </button>
            <button className="eye-btn" disabled={busy} onClick={() => save()}>
              <Save size={14} /> Save
            </button>
            <button className="eye-btn" disabled={busy} onClick={() => save('counselling')}>
              <Users size={14} /> To counselling
            </button>
            <button className="eye-btn" disabled={busy || !rx} onClick={() => save('optical')} title={rx ? '' : 'Write a glasses prescription first'}>
              <Glasses size={14} /> To optical
            </button>
            <button className="eye-btn primary" disabled={busy} onClick={() => save('billing')}>
              <Receipt size={14} /> To billing
            </button>
          </div>
        </div>
      )}

      {surgeryForm && data && (
        <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="eye-book-title" onClick={(e) => e.target === e.currentTarget && setSurgeryForm(null)}>
          <div className="eye-modal">
            <h2 id="eye-book-title">Book surgery for {data.visit.patientName}</h2>
            <div className="eye-form">
              <div className="eye-field">
                <label>Eye</label>
                <div className="eye-chips">
                  {(['RE', 'LE'] as const).map((e) => (
                    <button key={e} className={`eye-chip${surgeryForm.eye === e ? ' on' : ''}`} aria-pressed={surgeryForm.eye === e} onClick={() => setSurgeryForm({ ...surgeryForm, eye: e })}>
                      {e === 'RE' ? 'Right (RE)' : 'Left (LE)'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="eye-field">
                <label htmlFor="bk-date">Date (leave empty to book later)</label>
                <input id="bk-date" className="eye-input" type="date" min={todayIso()} value={surgeryForm.date} onChange={(e) => setSurgeryForm({ ...surgeryForm, date: e.target.value })} />
              </div>
              <div className="eye-field full">
                <label htmlFor="bk-proc">Procedure</label>
                <select id="bk-proc" className="eye-select" value={surgeryForm.procedure} onChange={(e) => setSurgeryForm({ ...surgeryForm, procedure: e.target.value })}>
                  {catalog?.procedures.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name} — ₹{p.price.toLocaleString('en-IN')}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="eye-modal-actions">
              <button className="eye-btn" onClick={() => setSurgeryForm(null)}>Cancel</button>
              <button className="eye-btn primary" onClick={bookSurgery}>
                <Syringe size={14} /> Add to surgery list
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
