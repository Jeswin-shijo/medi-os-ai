import React, { useState } from 'react';
import { Mic, MicOff, Send } from 'lucide-react';
import { useSpeechInput, type SpeechLang } from '../../hooks/useSpeechInput';
import { useApp } from '../../context/appContextCore';
import { coordinatorService } from '../../services';
import { errorMessage } from '../../services/api';
import type { ChatAnswer } from '../../types';

interface AskBoxProps {
  /** True for the roles that may raise a bed request (admin, doctor). */
  canRequest: boolean;
  onOpenCase(caseId: string): void;
  onOpenRequestForm(patient: { id: string; uhid: string }): void;
}

/** Ask the Coordinator in plain words. It never acts by itself: an action shows as a button you press. */
export const AskBox: React.FC<AskBoxProps> = ({ canRequest, onOpenCase, onOpenRequestForm }) => {
  const { openBedRequest } = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<ChatAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<SpeechLang>('ta-IN');
  const speech = useSpeechInput(
    (spoken) => setText((t) => (t.trim() ? `${t.trim()} ${spoken}` : spoken)),
    (message) => setError(message)
  );

  const ask = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = text.trim();
    if (!question || busy) return;
    setBusy(true);
    setError(null);
    try {
      setAnswer(await coordinatorService.ask(question));
    } catch (err) {
      setAnswer(null);
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const action = answer?.action;
  // Only admins and doctors raise bed requests; everyone else is told who can.
  const cannotOpen = action?.screen === 'bed-request-form' && !canRequest;
  const open = () => {
    if (!action) return;
    const p = action.params;
    if (action.screen === 'bed-request-form') onOpenRequestForm({ id: p.patientId, uhid: p.uhid });
    else if (action.screen === 'case') onOpenCase(p.caseId);
    else if (action.screen === 'bed-agent-request') openBedRequest(p.requestId ?? p.id);
  };

  return (
    <section className="medios-card bagent-card co-card co-ask" aria-label="Ask the Coordinator">
      <form className="co-ask-form" onSubmit={(e) => void ask(e)}>
        <input
          className="input-field co-ask-input"
          type="text"
          value={speech.listening && speech.interim ? `${text} ${speech.interim}`.trim() : text}
          maxLength={500}
          placeholder={speech.listening ? 'Listening… speak now' : 'Ask Coordinator Agent… (type or speak)'}
          aria-label="Ask Coordinator Agent"
          onChange={(e) => setText(e.target.value)}
        />
        {speech.supported && (
          <>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setLang((l) => (l === 'ta-IN' ? 'en-IN' : 'ta-IN'))}
              aria-label={`Voice language: ${lang === 'ta-IN' ? 'Tamil' : 'English'}. Click to switch.`}
              title="Language you will speak in"
              style={{ padding: '0 8px', fontSize: 11, flexShrink: 0 }}
            >
              {lang === 'ta-IN' ? 'தமிழ்' : 'EN'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => (speech.listening ? speech.stop() : speech.start(lang))}
              aria-label={speech.listening ? 'Stop listening' : 'Speak your question'}
              style={{ padding: '0 9px', flexShrink: 0, ...(speech.listening ? { background: 'var(--red-light)', color: 'var(--red-dark)' } : {}) }}
            >
              {speech.listening ? <MicOff size={16} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
            </button>
          </>
        )}
        <button type="submit" className="btn-primary co-ask-send" disabled={busy || !text.trim()} aria-label="Ask">
          <Send size={16} aria-hidden="true" />
        </button>
      </form>
      <p className="co-ask-hint">e.g. {canRequest ? '"Allocate bed for MHK202500323" · ' : ''}"Show agent workload" · "Pending approvals"</p>
      <div className="co-ask-out" aria-live="polite">
        {busy && <p className="co-ask-wait">Thinking…</p>}
        {error && (
          <p className="admit-error" role="alert">
            {error}
          </p>
        )}
        {answer && (
          <div className="co-answer">
            {answer.sample && <span className="status-pill sm gray">SAMPLE</span>}
            <p className="co-answer-text">{answer.answer}</p>
            {action &&
              (cannotOpen ? (
                <p className="co-ask-note">A doctor or admin can raise this request.</p>
              ) : (
                <button type="button" className="btn-secondary btn-sm" onClick={open}>
                  Open
                </button>
              ))}
          </div>
        )}
      </div>
    </section>
  );
};
