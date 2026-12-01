import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bot, Camera, ClipboardPlus, FileSignature, ImagePlus, Microscope, Printer, Trash2 } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { compressImage, eyeApi, niceDate, type EyePatient, type Investigation, type Side } from '../eyeApi';
import { useEye } from '../eyeCtx';

/** Sample pictures shipped with the demo (public/demo/eye, see CREDITS.txt). */
const SAMPLES = [
  { src: '/demo/eye/fundus-normal.jpg', label: 'Fundus — normal' },
  { src: '/demo/eye/fundus-npdr.jpg', label: 'Fundus — diabetic retinopathy' },
  { src: '/demo/eye/fundus-pdr.jpg', label: 'Fundus — proliferative DR' },
  { src: '/demo/eye/fundus-dme.jpg', label: 'Fundus — macular oedema' },
  { src: '/demo/eye/cataract.png', label: 'Slit lamp — cataract' },
  { src: '/demo/eye/pterygium.jpg', label: 'Slit lamp — pterygium' }
];

const URGENCY_TONE = { Routine: 'green', Soon: 'orange', Urgent: 'red' } as const;
const STATUS_TONE = { ordered: 'blue', done: 'orange', reported: 'green' } as const;

const printReport = (inv: Investigation) =>
  printDocument(
    `${inv.test} ${inv.patientName}`,
    `<style>body{font-family:Arial,sans-serif;color:#000;font-size:13px} h1{font-size:18px;margin:0} img{max-width:48%;margin:4px;border:1px solid #000} .muted{color:#444}</style>
     <h1>MediOS Eye Care — ${escapeHtml(inv.test)}</h1>
     <p><b>${escapeHtml(inv.patientName)}</b> · ${inv.age}/${escapeHtml(inv.sex)} · ${escapeHtml(inv.mrn)} · Eye: <b>${inv.eye}</b> · ${niceDate(inv.date)}</p>
     <div>${inv.images.map((s) => `<img src="${s.startsWith('data:') ? s : window.location.origin + s}">`).join('')}</div>
     ${inv.findings ? `<h3>Technician notes</h3><p>${escapeHtml(inv.findings)}</p>` : ''}
     <h3>Report</h3><p>${escapeHtml(inv.report || 'Pending').replace(/\n/g, '<br>')}</p>
     ${inv.reportedBy ? `<p style="margin-top:30px;text-align:right">Reported by <b>${escapeHtml(inv.reportedBy)}</b></p>` : ''}
     ${inv.aiRead && !inv.aiRead.sample ? `<p class="muted">An AI preliminary read was used as a draft and checked by the doctor.</p>` : ''}`
  );

export const EyeInvestigationsScreen: React.FC = () => {
  const { toast, catalog, patientId } = useEye();
  const [list, setList] = useState<Investigation[]>([]);
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [sel, setSel] = useState<Investigation | null>(null);
  const [big, setBig] = useState(0);
  const [report, setReport] = useState('');
  const [busy, setBusy] = useState<'' | 'upload' | 'ai' | 'save'>('');
  const [order, setOrder] = useState<{ q: string; results: EyePatient[]; patient: EyePatient | null; test: string; eye: Side }>({ q: '', results: [], patient: null, test: '', eye: 'BE' });
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(
    (keep?: string) =>
      eyeApi
        .investigations(patientId ? { patientId } : {})
        .then((l) => {
          setList(l);
          const again = keep ? l.find((x) => x.id === keep) : null;
          if (again) {
            setSel(again);
            setReport(again.report);
          }
        })
        .catch((e) => toast(errorMessage(e), 'error')),
    [toast, patientId]
  );
  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!order.q.trim()) return;
    const t = window.setTimeout(() => eyeApi.patients(order.q).then((r) => setOrder((o) => ({ ...o, results: r.slice(0, 6) }))).catch(() => undefined), 250);
    return () => window.clearTimeout(t);
  }, [order.q]);

  const shown = useMemo(() => (filter === 'pending' ? list.filter((x) => x.status !== 'reported') : list), [list, filter]);

  const pick = (x: Investigation) => {
    setSel(x);
    setBig(0);
    setReport(x.report);
  };

  const setImages = async (images: string[]) => {
    if (!sel) return;
    setBusy('upload');
    try {
      const x = await eyeApi.updateInvestigation(sel.id, { images });
      setSel(x);
      load(x.id);
      toast('Image saved', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy('');
    }
  };

  const upload = async (files: FileList | null) => {
    if (!sel || !files?.length) return;
    try {
      const added = await Promise.all([...files].slice(0, 3 - sel.images.length).map((f) => compressImage(f)));
      await setImages([...sel.images, ...added].slice(0, 3));
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const aiRead = async () => {
    if (!sel) return;
    setBusy('ai');
    try {
      const x = await eyeApi.aiRead(sel.id);
      setSel(x);
      load(x.id);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy('');
    }
  };

  const sign = async () => {
    if (!sel) return;
    setBusy('save');
    try {
      const x = await eyeApi.updateInvestigation(sel.id, { report });
      toast(x.status === 'reported' ? 'Report signed' : 'Saved', 'success');
      load(x.id);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy('');
    }
  };

  const placeOrder = async () => {
    if (!order.patient || !order.test) return;
    try {
      const x = await eyeApi.createInvestigation({ patientId: order.patient.id, test: order.test, eye: order.eye });
      toast(`${x.test} ordered for ${x.patientName}`, 'success');
      setOrder({ q: '', results: [], patient: null, test: '', eye: 'BE' });
      await load(x.id);
      pick(x);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const ai = sel?.aiRead;

  return (
    <div className="eye-grid side">
      <div className="eye-stack">
        <div className="eye-card">
          <h3>
            <Microscope size={16} /> Tests
            <span className="eye-spacer" />
            <div className="eye-tabs" style={{ margin: 0 }}>
              <button className={filter === 'pending' ? 'on' : ''} onClick={() => setFilter('pending')}>Pending</button>
              <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All</button>
            </div>
          </h3>
          <div className="eye-list" style={{ maxHeight: 420, overflowY: 'auto' }}>
            {shown.length === 0 && <div className="eye-empty">No tests.</div>}
            {shown.map((x) => (
              <button key={x.id} className={`eye-item${sel?.id === x.id ? ' selected' : ''}`} onClick={() => pick(x)}>
                {x.images[0] ? <img src={x.images[0]} alt="" className="eye-thumb" /> : <span className="eye-thumb eye-thumb-empty"><Camera size={14} /></span>}
                <div className="eye-item-main">
                  <b>{x.patientName}</b>
                  <small>
                    {x.test} · {x.eye}
                  </small>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-end' }}>
                  <span className={`eye-pill ${STATUS_TONE[x.status]}`}>{x.status}</span>
                  {x.aiRead && !x.aiRead.sample && <span className={`eye-pill ${URGENCY_TONE[x.aiRead.urgency]}`}>AI: {x.aiRead.urgency}</span>}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="eye-card">
          <h3>
            <ClipboardPlus size={16} /> Order a test
          </h3>
          {order.patient ? (
            <div className="eye-item">
              <div className="eye-item-main">
                <b>{order.patient.name}</b>
                <small>{order.patient.mrn}</small>
              </div>
              <button className="eye-btn sm" onClick={() => setOrder({ ...order, patient: null })}>Change</button>
            </div>
          ) : (
            <>
              <input className="eye-input" placeholder="Patient name, MRN or phone" value={order.q} onChange={(e) => setOrder({ ...order, q: e.target.value })} aria-label="Find patient" />
              <div className="eye-list" style={{ marginTop: 6 }}>
                {order.q &&
                  order.results.map((p) => (
                    <button key={p.id} className="eye-item" onClick={() => setOrder({ ...order, patient: p, results: [] })}>
                      <div className="eye-item-main">
                        <b>{p.name}</b>
                        <small>{p.mrn}</small>
                      </div>
                    </button>
                  ))}
              </div>
            </>
          )}
          <div className="eye-row" style={{ marginTop: 8 }}>
            <select className="eye-select" style={{ flex: 1 }} value={order.test} onChange={(e) => setOrder({ ...order, test: e.target.value })} aria-label="Test">
              <option value="">Choose test…</option>
              {catalog?.investigationTests.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            <select className="eye-select" style={{ width: 70 }} value={order.eye} onChange={(e) => setOrder({ ...order, eye: e.target.value as Side })} aria-label="Eye">
              <option>RE</option>
              <option>LE</option>
              <option>BE</option>
            </select>
            <button className="eye-btn sm primary" disabled={!order.patient || !order.test} onClick={placeOrder}>
              Order
            </button>
          </div>
        </div>
      </div>

      {!sel ? (
        <div className="eye-card">
          <div className="eye-empty">
            <Microscope size={20} />
            <p>Pick a test to add photos (fundus camera, OCT print, slit-lamp phone photo), get the AI read and sign the report.</p>
          </div>
        </div>
      ) : (
        <div className="eye-stack">
          <div className="eye-patient-strip">
            <span className={`eye-side-tag ${sel.eye === 'LE' ? 'le' : 're'}`}>{sel.eye}</span>
            <div>
              <b>{sel.test}</b>
              <div className="eye-muted">
                {sel.patientName} · {sel.age}/{sel.sex} · {sel.mrn} · ordered {niceDate(sel.date)} by {sel.orderedBy}
              </div>
            </div>
            <span className="eye-spacer" />
            <span className={`eye-pill ${STATUS_TONE[sel.status]}`}>{sel.status}</span>
            <button className="eye-btn sm" onClick={() => printReport(sel)}>
              <Printer size={12} /> Print
            </button>
          </div>

          <div className="eye-grid c2">
            <div className="eye-card">
              <h3>Images</h3>
              {sel.images.length ? (
                <>
                  <img src={sel.images[big] ?? sel.images[0]} alt={`${sel.test} ${sel.eye}`} className="eye-photo" />
                  <div className="eye-row" style={{ marginTop: 8 }}>
                    {sel.images.map((src, i) => (
                      <div key={i} style={{ position: 'relative' }}>
                        <button className={`eye-thumb-btn${i === big ? ' on' : ''}`} onClick={() => setBig(i)} aria-label={`Image ${i + 1}`}>
                          <img src={src} alt="" className="eye-thumb" />
                        </button>
                        <button className="eye-thumb-del" onClick={() => setImages(sel.images.filter((_, j) => j !== i))} aria-label={`Remove image ${i + 1}`}>
                          <Trash2 size={10} />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="eye-empty">
                  <Camera size={20} />
                  <p>No image yet.</p>
                </div>
              )}
              {sel.images.length < 3 && (
                <div className="eye-row" style={{ marginTop: 10 }}>
                  <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple hidden onChange={(e) => upload(e.target.files)} />
                  <button className="eye-btn sm primary" disabled={busy === 'upload'} onClick={() => fileRef.current?.click()}>
                    <ImagePlus size={13} /> {busy === 'upload' ? 'Saving…' : 'Upload / camera'}
                  </button>
                  <select className="eye-select" style={{ flex: 1, minWidth: 150 }} value="" onChange={(e) => e.target.value && setImages([...sel.images, e.target.value])} aria-label="Use a sample photo">
                    <option value="">Use a sample photo…</option>
                    {SAMPLES.map((s) => (
                      <option key={s.src} value={s.src}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="eye-card eye-ai-card">
              <h3>
                <Bot size={16} /> AI image read
                <button className="eye-btn sm primary eye-card-action" disabled={!sel.images.length || busy === 'ai'} onClick={aiRead}>
                  {busy === 'ai' ? 'Reading…' : ai ? 'Read again' : 'Read with AI'}
                </button>
              </h3>
              {busy === 'ai' && (
                <div className="eye-ai-thinking" role="status">
                  <span />
                  <span />
                  <span /> Looking at the disc, macula, vessels…
                </div>
              )}
              {!ai && busy !== 'ai' && <p className="eye-muted">The AI looks at the photo and drafts findings, a grade (e.g. diabetic retinopathy stage, cup-disc ratio, cataract grade) and how urgent it is. The doctor checks and signs.</p>}
              {ai && busy !== 'ai' && (
                <div className="eye-stack" style={{ gap: 10 }}>
                  {ai.sample && <div className="eye-alert">SAMPLE — the AI service is not connected.</div>}
                  <div className="eye-row">
                    <span className={`eye-pill ${URGENCY_TONE[ai.urgency]}`}>{ai.urgency}</span>
                    <span className="eye-pill purple">{ai.imageType}</span>
                    <span className="eye-pill">Quality: {ai.imageQuality}</span>
                  </div>
                  <div>
                    <div className="eye-section-title">Grade</div>
                    <b>{ai.grading}</b>
                  </div>
                  <div>
                    <div className="eye-section-title">Findings</div>
                    <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.55 }}>
                      {ai.findings.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="eye-section-title">Impression</div>
                    <p style={{ margin: 0, fontSize: 13 }}>{ai.impression}</p>
                  </div>
                  <div>
                    <div className="eye-section-title">Confidence {ai.confidence}%</div>
                    <div className="eye-bar">
                      <i style={{ width: `${ai.confidence}%`, background: ai.confidence >= 70 ? 'var(--chart-green)' : 'var(--chart-orange)' }} />
                    </div>
                  </div>
                  {ai.limitations.length > 0 && <p className="eye-muted" style={{ margin: 0 }}>Limits: {ai.limitations.join(' · ')}</p>}
                  <button className="eye-btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setReport(`${ai.grading !== 'Not applicable' ? ai.grading + '. ' : ''}${ai.impression}\n\nFindings:\n- ${ai.findings.join('\n- ')}`)}>
                    Copy into report
                  </button>
                  <p className="eye-muted" style={{ margin: 0 }}>{ai.model} · a draft for the doctor, not a diagnosis</p>
                </div>
              )}
            </div>
          </div>

          <div className="eye-card">
            <h3>
              <FileSignature size={16} /> Doctor's report
            </h3>
            <textarea className="eye-textarea" style={{ minHeight: 120 }} value={report} onChange={(e) => setReport(e.target.value)} placeholder="Your report (the AI read can be copied in and edited)" aria-label="Report" />
            <div className="eye-row" style={{ marginTop: 10 }}>
              <span className="eye-muted">{sel.reportedBy ? `Signed by ${sel.reportedBy}` : 'Not signed yet'}</span>
              <span className="eye-spacer" />
              <button className="eye-btn primary" disabled={busy === 'save' || !report.trim()} onClick={sign}>
                <FileSignature size={14} /> Sign report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
