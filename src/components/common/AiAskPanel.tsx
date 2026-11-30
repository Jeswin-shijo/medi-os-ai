import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Mic, MicOff, Send } from 'lucide-react';
import { assistantService } from '../../services';
import { errorMessage } from '../../services/api';
import { useSpeechInput, type SpeechLang } from '../../hooks/useSpeechInput';
import type { AssistContext, AssistResult } from '../../types';
import { SampleBadge } from './SampleBadge';

interface AiAskPanelProps {
  context: AssistContext;
  /** The patient the questions are about; omit for general questions. */
  uhid?: string;
  /** What is on screen now (note, medicines), read when a question is sent. */
  getDraft?: () => string;
  reportId?: string;
  /** Starter questions shown as chips before the first answer. */
  starters?: string[];
  placeholder?: string;
  /** Asked once when the panel opens (e.g. "Explain this result"). */
  autoAsk?: string;
  /** Change to ask autoAsk again (e.g. a button outside the panel asking the same question twice). */
  autoAskKey?: number;
  /** When given, each suggestion gets an "Add" button that passes its text. */
  onApply?: (text: string) => void;
  applyLabel?: string;
  /** Smaller type for narrow side panels. */
  compact?: boolean;
}

const LANG_LABEL: Record<SpeechLang, string> = { 'en-IN': 'EN', 'ta-IN': 'தமிழ்' };

/**
 * A suggestion that talks about the note instead of being note text ("Note that the medicine list
 * shows…", "Keep the Subjective as…", "Consider adding…") is advice for the doctor. It stays visible
 * but gets no "Add" button, so it cannot be pasted into the patient's record.
 */
const META_COMMENT =
  /^(note that|note:|please\b|remember\b|make sure|ensure (that|the)|keep (the|this)|consider (adding|documenting|recording|including|mentioning)|you (may|might|should|can|could)|add (a|an|the)\b|document (the|any|whether)|record (the|any|whether)|mention\b|include\b)|\b(the|this) (subjective|objective|assessment|plan|note|section)\b/i;
const isNoteText = (p: string) => !META_COMMENT.test(p.trim());

/**
 * Ask the clinical assistant by typing or speaking (English or Tamil). Answers come from the
 * server's AI using the patient's record; the panel says plainly when it is SAMPLE text or when
 * the AI was unavailable, and never acts on its own.
 */
export const AiAskPanel: React.FC<AiAskPanelProps> = ({
  context,
  uhid,
  getDraft,
  reportId,
  starters = [],
  placeholder = 'Ask AI… (type or tap the mic)',
  autoAsk,
  autoAskKey,
  onApply,
  applyLabel = 'Add',
  compact = false
}) => {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AssistResult | null>(null);
  const [asked, setAsked] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lang, setLang] = useState<SpeechLang>('ta-IN');
  const [applied, setApplied] = useState<string[]>([]);
  const seq = useRef(0);
  const speech = useSpeechInput(
    (spoken) => setText((t) => (t.trim() ? `${t.trim()} ${spoken}` : spoken)),
    (message) => setError(message)
  );

  const ask = async (q: string) => {
    const question = q.trim();
    if (!question) return;
    const id = ++seq.current;
    setBusy(true);
    setError(null);
    setAsked(question);
    try {
      const res = await assistantService.ask({ question, context, uhid, reportId, draft: getDraft?.() || undefined });
      if (id !== seq.current) return;
      setResult(res);
      setApplied([]);
      setText('');
    } catch (err) {
      if (id !== seq.current) return;
      setError(errorMessage(err));
    } finally {
      if (id === seq.current) setBusy(false);
    }
  };

  // A new patient or report starts a fresh conversation (and re-runs the automatic question).
  useEffect(() => {
    seq.current += 1;
    setResult(null);
    setError(null);
    setAsked('');
    setBusy(false);
    if (autoAsk) void ask(autoAsk);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uhid, reportId, autoAsk, autoAskKey]);

  const fs = compact ? 11 : 12.5;
  const chip: React.CSSProperties = {
    fontSize: compact ? 10.5 : 11.5,
    padding: '4px 9px',
    borderRadius: 999,
    border: '1px solid var(--blue-border)',
    background: 'var(--blue-light)',
    color: 'var(--blue-text)',
    cursor: 'pointer',
    textAlign: 'left'
  };
  const chips = result ? result.suggestedQuestions : starters;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: fs, minWidth: 0 }}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (speech.listening) speech.stop();
          void ask(text);
        }}
        style={{ display: 'flex', gap: 6, alignItems: 'center' }}
      >
        <input
          className="input-field"
          value={speech.listening && speech.interim ? `${text} ${speech.interim}`.trim() : text}
          onChange={(e) => setText(e.target.value)}
          placeholder={speech.listening ? 'Listening… speak now' : placeholder}
          aria-label="Question for the AI assistant"
          maxLength={1000}
          style={{ flex: 1, minWidth: 0, height: compact ? 32 : 36, fontSize: fs }}
        />
        {speech.supported && (
          <>
            <button
              type="button"
              onClick={() => setLang((l) => (l === 'ta-IN' ? 'en-IN' : 'ta-IN'))}
              title="Language you will speak in (Tamil also understands English words)"
              aria-label={`Voice language: ${lang === 'ta-IN' ? 'Tamil' : 'English'}. Click to switch.`}
              className="btn-secondary"
              style={{ height: compact ? 32 : 36, padding: '0 8px', fontSize: 11, flexShrink: 0 }}
            >
              {LANG_LABEL[lang]}
            </button>
            <button
              type="button"
              onClick={() => (speech.listening ? speech.stop() : speech.start(lang))}
              aria-label={speech.listening ? 'Stop listening' : 'Speak your question'}
              title={speech.listening ? 'Stop listening' : 'Speak your question'}
              className="btn-secondary"
              style={{
                height: compact ? 32 : 36,
                width: compact ? 32 : 36,
                padding: 0,
                justifyContent: 'center',
                flexShrink: 0,
                ...(speech.listening ? { background: 'var(--red-light)', color: 'var(--red-dark)', borderColor: 'var(--red-rose)' } : {})
              }}
            >
              {speech.listening ? <MicOff size={16} /> : <Mic size={16} />}
            </button>
          </>
        )}
        <button
          type="submit"
          className="btn-primary"
          disabled={busy || !text.trim()}
          aria-label="Ask"
          style={{ height: compact ? 32 : 36, width: compact ? 34 : 38, padding: 0, justifyContent: 'center', flexShrink: 0 }}
        >
          <Send size={15} />
        </button>
      </form>

      {chips.length > 0 && !busy && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {chips.map((q) => (
            <button key={q} type="button" style={chip} onClick={() => void ask(q)}>
              {q}
            </button>
          ))}
        </div>
      )}

      <div aria-live="polite" style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        {busy && <p style={{ color: 'var(--text-secondary)' }}>Thinking about “{asked}”…</p>}
        {error && (
          <p role="alert" style={{ color: 'var(--red-dark)' }}>
            {error}
          </p>
        )}
        {result && !busy && (
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
              padding: compact ? '8px 10px' : '10px 12px',
              borderRadius: 8,
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              lineHeight: compact ? '16px' : '19px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)', fontSize: compact ? 10.5 : 11.5 }}>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Q: {asked}</span>
              {result.source === 'sample' && <SampleBadge />}
              {result.source === 'record' && <span className="status-pill sm orange">AI unavailable</span>}
            </div>
            <p style={{ whiteSpace: 'pre-line', color: 'var(--text-primary)' }}>{result.answer}</p>
            {result.reason && <p style={{ color: 'var(--orange-amber)', fontSize: compact ? 10.5 : 11.5 }}>{result.reason}</p>}
            {result.points.length > 0 && (
              <ul style={{ display: 'flex', flexDirection: 'column', gap: 4, listStyle: 'none', padding: 0, margin: 0 }}>
                {result.points.map((p) => (
                  <li key={p} style={{ display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                    <span style={{ color: 'var(--blue-text)', lineHeight: 'inherit' }}>•</span>
                    <span style={{ flex: 1, minWidth: 0 }}>{p}</span>
                    {onApply && result.source !== 'sample' && isNoteText(p) && (
                      <button
                        type="button"
                        className="btn-secondary"
                        style={{ height: 22, padding: '0 8px', fontSize: 10.5, flexShrink: 0, gap: 4 }}
                        disabled={applied.includes(p)}
                        onClick={() => {
                          onApply(p);
                          setApplied((a) => [...a, p]);
                        }}
                      >
                        {applied.includes(p) ? <Check size={11} /> : null}
                        {applied.includes(p) ? 'Added' : applyLabel}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {result.cautions.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '7px 9px', borderRadius: 6, background: 'var(--red-light)', color: 'var(--red-dark)' }}>
                {result.cautions.map((c) => (
                  <div key={c} style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                    <AlertTriangle size={13} style={{ flexShrink: 0, marginTop: 2 }} />
                    <span>{c}</span>
                  </div>
                ))}
              </div>
            )}
            <p style={{ color: 'var(--text-muted)', fontSize: compact ? 9.5 : 10.5 }}>AI suggestions support, not replace, clinical judgement.</p>
          </div>
        )}
      </div>
    </div>
  );
};
