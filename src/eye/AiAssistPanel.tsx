import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bot, CheckCircle2, ClipboardPlus, Plus, Sparkles } from 'lucide-react';
import { errorMessage } from '../services/api';
import { eyeApi, type Diagnosis, type EyeAssist } from './eyeApi';
import { useEye } from './eyeCtx';
import { RobotArt } from './eyeArt2';

const TONE = { High: 'red', Medium: 'orange', Low: '' } as const;

/**
 * The AI's second opinion on this visit. It sees only the findings (no name, MRN or phone); the doctor decides.
 * Differentials can be added to the diagnosis list, suggested tests ordered, advice copied into the plan.
 */
export const AiAssistPanel: React.FC<{
  visitId: string;
  patientId: string;
  onAddDiagnosis: (d: Diagnosis) => void;
  onUseAdvice: (text: string) => void;
  /** Saves the form first so the AI reads what is on screen. */
  beforeRun: () => Promise<unknown>;
  /** The last saved second opinion for this visit, shown straight away. */
  initial?: EyeAssist | null;
}> = ({ visitId, patientId, onAddDiagnosis, onUseAdvice, beforeRun, initial }) => {
  const { toast, catalog } = useEye();
  const [res, setRes] = useState<EyeAssist | null>(initial ?? null);
  const [more, setMore] = useState(false);
  useEffect(() => {
    setRes(initial ?? null);
  }, [visitId, initial]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await beforeRun();
      setRes(await eyeApi.aiAssist(visitId));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const order = async (text: string) => {
    const t = text.toLowerCase();
    const test = catalog?.investigationTests.find((x) => {
      const k = x.toLowerCase();
      return (t.includes('rnfl') && k.includes('rnfl')) || (t.includes('oct') && t.includes('macula') && k.includes('oct macula')) || (t.includes('field') && k.includes('field')) || (t.includes('fundus') && t.includes('photo') && k.includes('fundus')) || (t.includes('b-scan') && k.includes('b-scan')) || (t.includes('biometry') && k.includes('biometry')) || (t.includes('topograph') && k.includes('topography')) || ((t.includes('ffa') || t.includes('angiograph')) && k.includes('ffa'));
    });
    if (!test) return toast('This test is not in the investigation list; order it on paper or add it in Investigations', 'info');
    try {
      await eyeApi.createInvestigation({ patientId, visitId, test, eye: 'BE' });
      toast(`${test} ordered`, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <div className="eye-card eye-ai-card">
      <h3>
        <Sparkles size={16} /> AI Clinical Copilot
        <span className="eye-pill green">● Powered by JESA AI</span>
        <button className="eye-btn sm primary eye-card-action" disabled={busy} onClick={run}>
          <Bot size={13} /> {busy ? 'Thinking…' : res ? 'Ask again' : 'Ask AI'}
        </button>
      </h3>
      {busy && (
        <div className="eye-ai-thinking" role="status">
          <span />
          <span />
          <span /> Reading vision, IOP, refraction and examination…
        </div>
      )}
      {error && <div className="eye-alert red">{error}</div>}
      {!res && !busy && !error && <p className="eye-muted">After the work-up and your examination, ask for a differential, red flags, tests and patient advice in Tamil.</p>}
      {res && !busy && (
        <div className="eye-stack" style={{ gap: 10 }}>
          {res.sample && <div className="eye-alert">SAMPLE — the AI service is not connected; this is placeholder text.</div>}
          <div className="eye-row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start', gap: 12 }}>
            <p className="eye-bubble" style={{ fontSize: 13.5 }}>{res.summary}</p>
            <div style={{ flexShrink: 0 }}>
              <RobotArt size={70} />
            </div>
          </div>
          <div>
            <div className="eye-section-title">Suggestions</div>
            {res.plan.slice(0, 4).map((p) => (
              <div key={p} className="eye-row" style={{ gap: 8, fontSize: 13, flexWrap: 'nowrap', alignItems: 'flex-start', padding: '2px 0' }}>
                <CheckCircle2 size={15} color="var(--green-emerald)" style={{ flexShrink: 0, marginTop: 2 }} /> {p}
              </div>
            ))}
            <button className="eye-btn sm" style={{ marginTop: 6 }} onClick={() => setMore(!more)} aria-expanded={more}>
              {more ? 'Hide details' : 'Diagnoses, tests & Tamil advice'}
            </button>
          </div>
          {more && res.redFlags.length > 0 && (
            <div className="eye-alert red">
              <AlertTriangle size={13} style={{ verticalAlign: -2 }} /> <b>Red flags</b>
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {res.redFlags.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          {more && (<>
          <div>
            <div className="eye-section-title">Possible diagnoses</div>
            <div className="eye-list">
              {res.differentials.map((d) => (
                <div key={d.name + d.eye} className="eye-item" style={{ alignItems: 'flex-start' }}>
                  <span className={`eye-pill ${TONE[d.likelihood]}`}>{d.likelihood}</span>
                  <div className="eye-item-main" style={{ whiteSpace: 'normal' }}>
                    <b style={{ whiteSpace: 'normal' }}>
                      {d.name} <span className={`eye-side-tag ${d.eye === 'LE' ? 'le' : 're'}`}>{d.eye}</span>
                    </b>
                    <small style={{ whiteSpace: 'normal' }}>{d.why}</small>
                  </div>
                  <button
                    className="eye-btn sm"
                    onClick={() => {
                      onAddDiagnosis({ name: d.name, eye: d.eye, code: catalog?.diagnoses.find((x) => x.name.toLowerCase() === d.name.toLowerCase())?.code ?? '' });
                      toast(`${d.name} added to the diagnosis`, 'success');
                    }}
                  >
                    <Plus size={12} /> Add
                  </button>
                </div>
              ))}
            </div>
          </div>
          <div className="eye-grid c2" style={{ gap: 10 }}>
            <div>
              <div className="eye-section-title">Suggested tests</div>
              <div className="eye-list">
                {res.investigations.map((t) => (
                  <div key={t} className="eye-item" style={{ padding: '7px 10px' }}>
                    <div className="eye-item-main" style={{ whiteSpace: 'normal' }}>{t}</div>
                    <button className="eye-icon-btn" onClick={() => order(t)} aria-label={`Order ${t}`} title="Order this test">
                      <ClipboardPlus size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="eye-section-title">Plan</div>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.6 }}>
                {res.plan.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </div>
          </div>
          <div className="eye-grid c2" style={{ gap: 10 }}>
            <div className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="eye-section-title" style={{ margin: 0 }}>Tell the patient (English)</div>
              <p style={{ margin: 0, fontSize: 13 }}>{res.adviceEnglish}</p>
              <button className="eye-btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => onUseAdvice(res.adviceEnglish)}>Use as advice</button>
            </div>
            <div className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="eye-section-title" style={{ margin: 0 }}>நோயாளிக்கு (தமிழ்)</div>
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6 }}>{res.adviceTamil}</p>
              <button className="eye-btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => onUseAdvice(res.adviceTamil)}>Use as advice</button>
            </div>
          </div>
          </>)}
          <p className="eye-muted" style={{ margin: 0 }}>
            {res.model} · {(res.latencyMs / 1000).toFixed(1)} s · A suggestion for the doctor to verify, not a diagnosis.
          </p>
        </div>
      )}
    </div>
  );
};
