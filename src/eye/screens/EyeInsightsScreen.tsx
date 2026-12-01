import React, { useState } from 'react';
import { AlertTriangle, Bot, CheckCircle2, ListChecks, Microscope, Printer, Sparkles, Stethoscope, BookOpenText } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { eyeApi, type AiBrief } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { Panel } from '../eyeKit';

/** The AI's operations brief for the medical director, from today's counts (no patient identities). */
export const EyeInsightsScreen: React.FC = () => {
  const { toast, go, settings } = useEye();
  const [brief, setBrief] = useState<AiBrief | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      setBrief(await eyeApi.brief());
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const print = () =>
    brief &&
    printDocument(
      'AI operations brief',
      `<style>body{font-family:Arial,sans-serif;color:#000;font-size:13px} li{margin:4px 0}</style>
       <h2 style="margin:0">${escapeHtml(settings?.hospitalName ?? 'Eye Hospital')} — operations brief</h2><p>${new Date(brief.at).toLocaleString('en-IN')}</p>
       <h3>${escapeHtml(brief.headline)}</h3>
       <h4>Going well</h4><ul>${brief.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
       <h4>Risks</h4><ul>${brief.risks.map((h) => `<li>${escapeHtml(h)}</li>`).join('') || '<li>None</li>'}</ul>
       <h4>Actions</h4><ol>${brief.actions.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ol>
       <p style="color:#555">Drafted by AI from aggregated counts; no patient identities were used.</p>`
    );

  return (
    <div className="eye-stack">
      <Panel
        title="Today's operations brief"
        icon={Sparkles}
        className="eye-ai-card"
        action={
          <span className="eye-row" style={{ gap: 6 }}>
            {brief && (
              <button className="eye-btn sm" onClick={print}>
                <Printer size={12} /> Print
              </button>
            )}
            <button className="eye-btn sm primary" disabled={busy} onClick={run}>
              <Bot size={13} /> {busy ? 'Reading the day…' : brief ? 'Refresh brief' : 'Write the brief'}
            </button>
          </span>
        }
      >
        {busy && (
          <div className="eye-ai-thinking" role="status">
            <span />
            <span />
            <span /> Looking at the queue, OT list, tests, stock and the last 7 days…
          </div>
        )}
        {!brief && !busy && <p className="eye-muted">The AI reads today's numbers — OPD by stage, waits, priorities, OT readiness, pending tests, stock alerts and the last week — and writes what is going well, the risks, and what to do in the next hours. Only counts go to the AI, never names.</p>}
        {brief && !busy && (
          <div className="eye-stack" style={{ gap: 12 }}>
            {brief.sample && <div className="eye-alert">SAMPLE — the AI service is not connected.</div>}
            <h2 style={{ margin: 0, fontSize: 19, color: 'var(--text-primary)' }}>{brief.headline}</h2>
            <div className="eye-grid c3" style={{ alignItems: 'start' }}>
              <div className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="eye-section-title" style={{ color: 'var(--green-dark)' }}>
                  <CheckCircle2 size={13} /> Going well
                </div>
                <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>
                  {brief.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </div>
              <div className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="eye-section-title" style={{ color: 'var(--orange-dark)' }}>
                  <AlertTriangle size={13} /> Risks
                </div>
                {brief.risks.length ? (
                  <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>
                    {brief.risks.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="eye-muted">None flagged.</p>
                )}
              </div>
              <div className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="eye-section-title" style={{ color: 'var(--blue-text)' }}>
                  <ListChecks size={13} /> Do next
                </div>
                <ol style={{ margin: 0, paddingLeft: 18, lineHeight: 1.6 }}>
                  {brief.actions.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ol>
              </div>
            </div>
            <p className="eye-muted" style={{ margin: 0 }}>
              {brief.model} · {new Date(brief.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · from counts only
            </p>
          </div>
        )}
      </Panel>

      <div className="eye-grid c3">
        {[
          { icon: Stethoscope, title: 'AI second opinion', text: 'At every consultation: differentials, red flags, tests to order, and what to tell the patient in Tamil.', to: 'consult' as const },
          { icon: Microscope, title: 'AI image reading', text: 'Fundus, OCT and slit-lamp photos: diabetic retinopathy grade, cup-disc ratio, cataract grade, urgency.', to: 'investigations' as const },
          { icon: BookOpenText, title: 'AI patient leaflets', text: 'Simple Tamil + English leaflets for each condition and surgery, ready to print.', to: 'education' as const }
        ].map((c) => {
          const Icon = c.icon;
          return (
            <button key={c.title} className="eye-card eye-ai-card" style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }} onClick={() => go(c.to)}>
              <h3>
                <Icon size={17} /> {c.title}
              </h3>
              <p className="eye-muted" style={{ margin: 0 }}>{c.text}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
};
