import React, { useCallback, useEffect, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import { BellRing, CalendarCheck2, ClipboardPlus, Eye, FileText, FlaskConical, History, Image as ImageIcon, Microscope, NotebookPen, Phone, Pill, Printer, Syringe, Users, Zap } from 'lucide-react';
import { errorMessage } from '../services/api';
import { dioptre, eyeApi, niceDate, rxLine, type Diagnosis, type Drop, type EyePatient, type EyeSurgery, type EyeVisit, type Exam, type GlassesRx, type Investigation, type PatientFile } from './eyeApi';
import { doctorsOf, useEye } from './eyeCtx';
import { Panel } from './eyeKit';

export type ConsultTab = 'overview' | 'exam' | 'diagnostics' | 'images' | 'rx' | 'surgery' | 'followup';

/** The patient's file and tests, loaded once per consultation. */
export function usePatientWorkspace(patientId?: string) {
  const [file, setFile] = useState<PatientFile | null>(null);
  const [tests, setTests] = useState<Investigation[]>([]);
  const reload = useCallback(() => {
    if (!patientId) return;
    eyeApi.patient(patientId).then(setFile).catch(() => setFile(null));
    eyeApi.investigations({ patientId }).then(setTests).catch(() => setTests([]));
  }, [patientId]);
  useEffect(() => {
    setFile(null);
    setTests([]);
    reload();
  }, [reload]);
  return { file, tests, reload };
}

const TEST_TABS = [
  { id: 'Fundus', match: /fundus/i },
  { id: 'OCT', match: /oct/i },
  { id: 'Visual Field', match: /field/i },
  { id: 'Slit Lamp', match: /slit/i }
];

/** The image viewer from the mockup: one tab per kind of test, the newest picture first. */
export const ImageViewer: React.FC<{ tests: Investigation[]; onOpen: () => void }> = ({ tests, onOpen }) => {
  const withImages = tests.filter((t) => t.images.length);
  const [kind, setKind] = useState(TEST_TABS.find((k) => withImages.some((t) => k.match.test(t.test)))?.id ?? 'Fundus');
  const shown = withImages.filter((t) => TEST_TABS.find((k) => k.id === kind)!.match.test(t.test));
  const t = shown[0];
  const [zoom, setZoom] = useState(100);
  return (
    <div>
      <div className="eye-tabs" role="tablist" style={{ marginBottom: 8 }}>
        {TEST_TABS.map((k) => (
          <button key={k.id} role="tab" aria-selected={kind === k.id} className={kind === k.id ? 'on' : ''} onClick={() => setKind(k.id)}>
            {k.id}
          </button>
        ))}
      </div>
      {t ? (
        <>
          <div style={{ overflow: 'auto', maxHeight: 240, borderRadius: 12, background: '#000' }}>
            <img src={t.images[0]} alt={`${t.test} ${t.eye}`} className="eye-photo" style={{ maxHeight: 'none', width: `${zoom}%`, maxWidth: 'none', border: 0 }} />
          </div>
          <div className="eye-row" style={{ marginTop: 6 }}>
            <button className="eye-icon-btn" onClick={() => setZoom((z) => Math.max(100, z - 25))} aria-label="Zoom out">
              <ZoomOut size={14} />
            </button>
            <button className="eye-icon-btn" onClick={() => setZoom((z) => Math.min(300, z + 25))} aria-label="Zoom in">
              <ZoomIn size={14} />
            </button>
            <select className="eye-select" style={{ width: 84 }} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Zoom">
              {[100, 150, 200, 300].map((z) => (
                <option key={z} value={z}>
                  {z}%
                </option>
              ))}
            </select>
            <span className="eye-pill">{t.eye}</span>
            <span className="eye-muted">
              {t.test} · {niceDate(t.date)}
            </span>
            {t.aiRead && !t.aiRead.sample && <span className={`eye-pill ${t.aiRead.urgency === 'Urgent' ? 'red' : t.aiRead.urgency === 'Soon' ? 'orange' : 'green'}`}>AI: {t.aiRead.grading.slice(0, 40)}</span>}
            <span className="eye-spacer" />
            <button className="eye-btn sm" onClick={onOpen}>
              View full report
            </button>
          </div>
        </>
      ) : (
        <div className="eye-empty">
          <ImageIcon size={20} />
          <p>No {kind} image for this patient yet.</p>
        </div>
      )}
    </div>
  );
};

export const ConsultOverview: React.FC<{
  visit: EyeVisit;
  patient: EyePatient;
  file: PatientFile | null;
  tests: Investigation[];
  exam: Exam;
  dx: Diagnosis[];
  drops: Drop[];
  rx: GlassesRx | null;
  advice: string;
  followUp: string;
  ai: React.ReactNode;
  onTab: (t: ConsultTab) => void;
  onBookSurgery: () => void;
  onPrintRx: () => void;
  reload?: () => void;
}> = ({ visit, patient, file, tests, exam, dx, drops, rx, advice, followUp, ai, onTab, onBookSurgery, onPrintRx, reload }) => {
  const { go, catalog, staff, toast } = useEye();
  const [plan, setPlan] = useState(false);
  const [sp, setSp] = useState({ procedure: '', eye: 'RE' as 'RE' | 'LE', date: '', surgeon: visit.doctor });
  const lastMeds = (file?.visits ?? []).find((v) => v.id !== visit.id && v.drops.length)?.drops ?? [];
  const w = visit.workup;
  const past = (file?.visits ?? []).filter((v) => v.id !== visit.id);
  const surgeries = file?.surgeries ?? [];
  const nextSurgery = surgeries.find((s) => ['advised', 'scheduled', 'pre-op'].includes(s.status));
  const row = (label: string, re: React.ReactNode, le: React.ReactNode) => (
    <tr>
      <td className="eye-muted">{label}</td>
      <td style={{ textAlign: 'center' }}>{re || '—'}</td>
      <td style={{ textAlign: 'center' }}>{le || '—'}</td>
    </tr>
  );
  return (
    <div className="eye-stack">
      <div className="eye-grid c2" style={{ alignItems: 'start' }}>
        <Panel title="Ocular Examination" icon={Eye}>
          <table className="eye-table">
            <thead>
              <tr>
                <th />
                <th style={{ textAlign: 'center' }}>
                  <span className="eye-side-tag re">Right Eye (OD)</span>
                </th>
                <th style={{ textAlign: 'center' }}>
                  <span className="eye-side-tag le">Left Eye (OS)</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {row('Visual acuity', w?.va?.re?.unaided, w?.va?.le?.unaided)}
              {row('Refraction', w?.subjective?.re ? rxLine(w.subjective.re) : w?.autoRef?.re ? rxLine(w.autoRef.re) : '', w?.subjective?.le ? rxLine(w.subjective.le) : w?.autoRef?.le ? rxLine(w.autoRef.le) : '')}
              {row('IOP (mmHg)', w?.iop?.re != null ? String(w.iop.re) : '', w?.iop?.le != null ? String(w.iop.le) : '')}
              {row('Anterior segment', exam.anterior?.re?.lens || exam.anterior?.re?.cornea, exam.anterior?.le?.lens || exam.anterior?.le?.cornea)}
              {row('Posterior segment', exam.fundus?.re?.disc || exam.fundus?.re?.macula, exam.fundus?.le?.disc || exam.fundus?.le?.macula)}
            </tbody>
          </table>
          <button className="eye-btn sm" style={{ marginTop: 8 }} onClick={() => onTab('exam')}>
            Open examination
          </button>
        </Panel>
        <Panel title="Images & Reports" icon={ImageIcon}>
          <ImageViewer tests={tests} onOpen={() => go('investigations', { patientId: patient.id })} />
        </Panel>
      </div>
      {ai}

      <div className="eye-dash-4">
        <Panel title="Patient History" icon={History} action={<button className="eye-btn sm" onClick={() => go('records', { patientId: patient.id })}>View all</button>}>
          <div className="eye-list">
            <div className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
              <span className="eye-muted">Previous visit</span>
              <b>{past[0] ? `${niceDate(past[0].date)} · ${past[0].department}` : 'First visit'}</b>
            </div>
            <div className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
              <span className="eye-muted">Surgery history</span>
              <b>{surgeries.filter((s) => s.status === 'done').map((s) => `${s.procedure.split(' + ')[0]} ${s.eye}`).join(', ') || 'Nil'}</b>
            </div>
            <div className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
              <span className="eye-muted">Allergies</span>
              <b>{patient.allergies || 'None known'}</b>
            </div>
            <div className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
              <span className="eye-muted">Systemic</span>
              <b>{patient.systemic.join(', ') || 'None'}</b>
            </div>
            <div className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
              <span className="eye-muted">Current medications</span>
              <b style={{ textAlign: 'right' }}>{lastMeds.length ? lastMeds.map((d) => d.name.replace(/ eye drops| \(.*\)/g, '')).join(', ') : 'None'}</b>
            </div>
            <div className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
              <span className="eye-muted">Eye history</span>
              <b style={{ textAlign: 'right' }}>{patient.ocularHistory || '—'}</b>
            </div>
          </div>
        </Panel>
        <Panel title="Diagnosis & Treatment Plan" icon={FileText}>
          <div className="eye-section-title">Diagnosis</div>
          {dx.length ? (
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13.5 }}>
              {dx.map((d) => (
                <li key={d.name + d.eye}>
                  {d.name} — {d.eye}
                </li>
              ))}
            </ul>
          ) : (
            <p className="eye-muted">Not yet recorded.</p>
          )}
          <div className="eye-section-title" style={{ marginTop: 8 }}>
            Plan
          </div>
          <p style={{ margin: 0, fontSize: 13 }}>{advice || <span className="eye-muted">Write the plan in Follow-up.</span>}</p>
        </Panel>
        <Panel title="Prescription" icon={Pill} action={<button className="eye-btn sm" onClick={() => onTab('rx')}>Details</button>}>
          {drops.length ? (
            <table className="eye-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Dosage</th>
                  <th>Duration</th>
                </tr>
              </thead>
              <tbody>
                {drops.map((d) => (
                  <tr key={d.name}>
                    <td>{d.name.replace(' eye drops', '')}</td>
                    <td>{d.frequency}</td>
                    <td>{d.duration}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="eye-muted">No medicine.</p>
          )}
          {rx && <p className="eye-muted" style={{ margin: '6px 0' }}>Glasses: RE {rxLine(rx.re)} · LE {rxLine(rx.le)}</p>}
          <button className="eye-btn primary sm" onClick={onPrintRx}>
            <Printer size={12} /> Print prescription
          </button>
        </Panel>
        <Panel
          title="Surgery Planning"
          icon={Syringe}
          action={
            !nextSurgery && (
              <label className="eye-switch" title="Plan a surgery">
                <input type="checkbox" checked={plan} onChange={(e) => setPlan(e.target.checked)} aria-label="Plan a surgery" />
                <span />
              </label>
            )
          }
        >
          {!nextSurgery && plan ? (
            <div className="eye-form" style={{ gridTemplateColumns: '1fr' }}>
              <div className="eye-field">
                <label htmlFor="sp-proc">Procedure</label>
                <select id="sp-proc" className="eye-select" value={sp.procedure} onChange={(e) => setSp({ ...sp, procedure: e.target.value })}>
                  <option value="">Choose…</option>
                  {catalog?.procedures.map((p) => (
                    <option key={p.name}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div className="eye-chips">
                {(['RE', 'LE'] as const).map((e) => (
                  <button key={e} className={`eye-chip${sp.eye === e ? ' on' : ''}`} onClick={() => setSp({ ...sp, eye: e })}>
                    {e === 'RE' ? 'Right eye (OD)' : 'Left eye (OS)'}
                  </button>
                ))}
              </div>
              <div className="eye-field">
                <label htmlFor="sp-date">Date</label>
                <input id="sp-date" className="eye-input" type="date" min={new Date().toISOString().slice(0, 10)} value={sp.date} onChange={(e) => setSp({ ...sp, date: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="sp-sur">Surgeon</label>
                <select id="sp-sur" className="eye-select" value={sp.surgeon} onChange={(e) => setSp({ ...sp, surgeon: e.target.value })}>
                  <option value="">—</option>
                  {doctorsOf(staff).map((d) => (
                    <option key={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <button
                className="eye-btn green"
                style={{ justifyContent: 'center' }}
                disabled={!sp.procedure}
                onClick={async () => {
                  try {
                    await eyeApi.createSurgery({ patientId: visit.patientId, visitId: visit.id, eye: sp.eye, procedure: sp.procedure, date: sp.date, surgeon: sp.surgeon });
                    toast(`${sp.procedure} (${sp.eye}) planned${sp.date ? ` for ${niceDate(sp.date)}` : ''}`, 'success');
                    setPlan(false);
                    reload?.();
                  } catch (e) {
                    toast(errorMessage(e), 'error');
                  }
                }}
              >
                ✓ Confirm Surgery Plan
              </button>
            </div>
          ) : nextSurgery ? (
            <div className="eye-list">
              {[
                ['Procedure', nextSurgery.procedure],
                ['Eye', nextSurgery.eye === 'RE' ? 'Right eye (OD)' : 'Left eye (OS)'],
                ['Date', nextSurgery.date ? `${niceDate(nextSurgery.date)} ${nextSurgery.time}` : 'Not booked'],
                ['Surgeon', nextSurgery.surgeon || '—'],
                ['Status', nextSurgery.status]
              ].map(([k, v]) => (
                <div key={k} className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                  <span className="eye-muted">{k}</span>
                  <b>{v}</b>
                </div>
              ))}
              <button className="eye-btn green sm" onClick={() => go('surgery')}>
                Open surgery plan
              </button>
            </div>
          ) : (
            <>
              <p className="eye-muted">No surgery planned.</p>
              <button className="eye-btn sm" onClick={onBookSurgery}>
                <Syringe size={12} /> Plan surgery
              </button>
            </>
          )}
        </Panel>
      </div>

      <div className="eye-dash-3 eye-consult-row" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.6fr) minmax(0,1fr)' }}>
        <Panel title="Follow-up Schedule" icon={CalendarCheck2}>
          {followUp ? (
            <div className="eye-row" style={{ flexWrap: 'nowrap', gap: 14 }}>
              <div className="eye-item" style={{ flexDirection: 'column', alignItems: 'center', padding: '8px 14px' }}>
                <b style={{ fontSize: 26 }}>{new Date(`${followUp}T12:00:00`).getDate()}</b>
                <span>{new Date(`${followUp}T12:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span>
              </div>
              <div>
                <b style={{ color: '#3ef0b8' }}>Next review</b>
                <div className="eye-muted">{Math.round((new Date(`${followUp}T12:00:00`).getTime() - Date.now()) / 86400000)} days from today</div>
                <span className="eye-pill green">
                  <BellRing size={11} /> Reminder enabled
                </span>
              </div>
            </div>
          ) : (
            <p className="eye-muted">No review date yet.</p>
          )}
          <button className="eye-btn sm" style={{ marginTop: 8 }} onClick={() => onTab('followup')}>
            {followUp ? 'Reschedule' : 'Set next visit'}
          </button>
        </Panel>
        <Panel title="Quick Actions" icon={Zap}>
          <div className="eye-quick">
            <button className="eye-quick-btn" onClick={() => onTab('exam')}>
              <NotebookPen size={24} /> Add note
            </button>
            <button className="eye-quick-btn" onClick={() => onTab('diagnostics')}>
              <FlaskConical size={24} /> Order diagnostics
            </button>
            <button className="eye-quick-btn" onClick={onBookSurgery}>
              <Syringe size={24} /> Schedule surgery
            </button>
            <button className="eye-quick-btn" onClick={onPrintRx}>
              <FileText size={24} /> Send report
            </button>
            {patient.phone ? (
              <a className="eye-quick-btn" href={`tel:${patient.phone}`} style={{ textDecoration: 'none' }}>
                <Phone size={24} /> Call patient
              </a>
            ) : (
              <button className="eye-quick-btn" disabled>
                <Phone size={24} /> No phone
              </button>
            )}
          </div>
        </Panel>
        <Panel title="Patient Summary" icon={Users}>
          {[
            ['Total visits', file?.visits.length ?? '—'],
            ['Last visit', past[0] ? niceDate(past[0].date) : '—'],
            ['Next visit', followUp ? niceDate(followUp) : '—'],
            ['Spectacle orders', file?.opticalOrders.length ?? '—'],
            ['Insurance', patient.insuranceScheme || 'Self pay']
          ].map(([k, v]) => (
            <div key={k as string} className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13, padding: '3px 0' }}>
              <span className="eye-muted">{k}</span>
              <b>{v}</b>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  );
};

/** Tests for this patient: order new ones, see status and AI urgency. */
export const DiagnosticsTab: React.FC<{ visit: EyeVisit; tests: Investigation[]; reload: () => void }> = ({ visit, tests, reload }) => {
  const { catalog, toast, go } = useEye();
  const [eye, setEye] = useState<'RE' | 'LE' | 'BE'>('BE');
  const order = async (test: string) => {
    try {
      await eyeApi.createInvestigation({ patientId: visit.patientId, visitId: visit.id, test, eye });
      toast(`${test} (${eye}) ordered`, 'success');
      reload();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };
  return (
    <div className="eye-grid c2" style={{ alignItems: 'start' }}>
      <Panel title="Order a test" icon={ClipboardPlus}>
        <div className="eye-chips" style={{ marginBottom: 10 }}>
          {(['RE', 'LE', 'BE'] as const).map((e) => (
            <button key={e} className={`eye-chip${eye === e ? ' on' : ''}`} onClick={() => setEye(e)}>
              {e}
            </button>
          ))}
        </div>
        <div className="eye-quick" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
          {catalog?.investigationTests.map((t) => (
            <button key={t} className="eye-quick-btn" onClick={() => order(t)}>
              <Microscope size={22} />
              {t}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="This patient's tests" icon={FlaskConical} action={<button className="eye-btn sm" onClick={() => go('investigations', { patientId: visit.patientId })}>Open diagnostics</button>}>
        {tests.length === 0 ? (
          <div className="eye-empty">No tests yet.</div>
        ) : (
          <div className="eye-list">
            {tests.map((t) => (
              <div key={t.id} className="eye-item">
                {t.images[0] ? <img src={t.images[0]} alt="" className="eye-thumb" /> : <span className="eye-thumb eye-thumb-empty">—</span>}
                <div className="eye-item-main">
                  <b>{t.test}</b>
                  <small>
                    {t.eye} · {niceDate(t.date)} · {t.report ? t.report.slice(0, 60) : 'no report yet'}
                  </small>
                </div>
                <span className={`eye-pill ${t.status === 'reported' ? 'green' : t.status === 'done' ? 'orange' : 'blue'}`}>{t.status}</span>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};

/** Every image this patient has, with the AI's read when there is one. */
export const ImagesTab: React.FC<{ tests: Investigation[] }> = ({ tests }) => {
  const { go } = useEye();
  const withImages = tests.filter((t) => t.images.length);
  return withImages.length === 0 ? (
    <div className="eye-card">
      <div className="eye-empty">No images yet. Order a fundus photo or OCT in Diagnostics.</div>
    </div>
  ) : (
    <div className="eye-grid c3">
      {withImages.map((t) => (
        <Panel key={t.id} title={`${t.test} · ${t.eye}`} icon={ImageIcon}>
          <img src={t.images[0]} alt={t.test} className="eye-photo" style={{ maxHeight: 220 }} />
          <p className="eye-muted" style={{ margin: '6px 0' }}>{niceDate(t.date)}</p>
          {t.aiRead && (
            <div className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <span className={`eye-pill ${t.aiRead.urgency === 'Urgent' ? 'red' : t.aiRead.urgency === 'Soon' ? 'orange' : 'green'}`}>AI · {t.aiRead.urgency}</span>
              <small>{t.aiRead.impression}</small>
            </div>
          )}
          {t.report && <p style={{ fontSize: 12.5 }}>{t.report.slice(0, 200)}</p>}
          <button className="eye-btn sm" onClick={() => go('investigations', { patientId: t.patientId })}>
            Open
          </button>
        </Panel>
      ))}
    </div>
  );
};

/** The patient's surgeries: planned and done. */
export const SurgeryTab: React.FC<{ surgeries: EyeSurgery[]; onBook: () => void }> = ({ surgeries, onBook }) => {
  const { go } = useEye();
  return (
    <Panel title="Surgery plan" icon={Syringe} action={<button className="eye-btn sm primary" onClick={onBook}>Plan surgery</button>}>
      {surgeries.length === 0 ? (
        <div className="eye-empty">No surgery for this patient.</div>
      ) : (
        <div className="eye-list">
          {surgeries.map((s) => (
            <button key={s.id} className="eye-item" onClick={() => go('surgery')}>
              <span className={`eye-side-tag ${s.eye.toLowerCase()}`}>{s.eye}</span>
              <div className="eye-item-main">
                <b>{s.procedure}</b>
                <small>
                  {s.date ? `${niceDate(s.date)} ${s.time}` : 'date not booked'} · {s.surgeon} {s.iol?.power ? `· IOL ${s.iol.power} D` : ''}
                </small>
              </div>
              <span className={`eye-pill ${s.status === 'done' ? 'green' : s.status === 'pre-op' ? 'orange' : 'blue'}`}>{s.status}</span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
};

export const dioptreLine = (rx: GlassesRx | null) => (rx ? `RE ${dioptre(rx.re?.sph)} · LE ${dioptre(rx.le?.sph)}` : '');
