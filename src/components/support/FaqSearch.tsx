import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import { settingsService, supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SupportFaqView } from '../../types';
import { hasPlaceholder } from '../../utils/support';

/** A search settles for this long before the request goes out. */
const SEARCH_MS = 300;
const MIN_CHARS = 2;
/** The server takes at most this much search text. */
const QUERY_MAX = 80;

/** The details a hospital fact may name; the search route sends the text as stored, so the page fills them in (as the call agent does). */
type Facts = Record<string, string>;
let factsLoad: Promise<Facts> | null = null;
function loadFacts(): Promise<Facts> {
  if (!factsLoad) {
    factsLoad = Promise.all([supportService.settings().catch(() => null), settingsService.getSettings().catch(() => null)])
      .then(([cfg, all]) => ({
        visiting: cfg?.visitingHours ?? '',
        hospital: all?.hospital.name ?? '',
        hospitalPhone: all?.hospital.phone ?? '',
        address: all?.hospital.address ?? ''
      }))
      .catch(() => ({}));
    // A failed or empty read is tried again the next time a search opens.
    void factsLoad.then((f) => {
      if (!Object.values(f).some(Boolean)) factsLoad = null;
    });
  }
  return factsLoad;
}
const fillFacts = (text: string, facts: Facts): string =>
  text.replace(/\{(\w+)\}/g, (whole, key: string) => (Object.hasOwn(facts, key) && facts[key]) || whole);

interface FaqSearchProps {
  /** When given, each answer offers "Use this answer" with the English text (the dialog's "Answered on the spot"). */
  onUse?(text: string): void;
  /** The heading above the box; "Hospital facts" by default. */
  label?: string;
}

/**
 * Hospital facts: the approved answers that match what the caller asks (visiting, parking, timings...). Each is shown in
 * English and Tamil, with a "to check" pill while the Tamil has not been checked by a Tamil speaker. Copy answer copies
 * that language's text, so staff can paste it or read it out.
 */
export const FaqSearch: React.FC<FaqSearchProps> = ({ onUse, label = 'Hospital facts' }) => {
  const uid = useId();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<SupportFaqView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [facts, setFacts] = useState<Facts>({});
  const seq = useRef(0);
  const clearCopied = useRef<number | null>(null);
  const query = q.trim();
  const ready = query.length >= MIN_CHARS;

  useEffect(() => {
    const mine = ++seq.current;
    if (!ready) return;
    const timer = window.setTimeout(() => {
      supportService
        .searchFaqs(query)
        .then((next) => {
          if (seq.current !== mine) return;
          setRows(next);
          setError(null);
        })
        .catch((err) => seq.current === mine && setError(errorMessage(err)));
    }, SEARCH_MS);
    return () => window.clearTimeout(timer);
  }, [query, ready]);

  useEffect(() => {
    let alive = true;
    void loadFacts().then((f) => alive && setFacts(f));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (clearCopied.current !== null) window.clearTimeout(clearCopied.current);
    },
    []
  );

  const copy = async (key: string, text: string) => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      if (clearCopied.current !== null) window.clearTimeout(clearCopied.current);
      clearCopied.current = window.setTimeout(() => setCopied(null), 2000);
    } catch {
      setCopyError('Copying is not allowed in this browser. Select the text and copy it by hand.');
    }
  };

  return (
    <div className="sup-faq">
      <label className="form-label" htmlFor={`${uid}-q`}>
        {label}
      </label>
      <label className="rev-search">
        <Search size={14} aria-hidden="true" />
        <input
          id={`${uid}-q`}
          type="search"
          className="input-field"
          placeholder="visiting, parking, timings, bill…"
          value={q}
          maxLength={QUERY_MAX}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
        />
      </label>
      {copyError && (
        <p className="er-error" role="alert">
          {copyError}
        </p>
      )}
      {!ready ? (
        <p className="er-hint">Type a word the caller used. Only approved answers appear.</p>
      ) : error ? (
        <p className="er-error" role="alert">
          {error}
        </p>
      ) : !rows ? (
        <p className="er-hint">Searching…</p>
      ) : rows.length === 0 ? (
        <p className="er-hint">No approved answer matches. Take a ticket and ask a person.</p>
      ) : (
        <ul className="sup-faq-list" aria-label="Matching hospital facts">
          {rows.map((f) => (
            <li key={f.topic} className="sup-faq-item">
              <strong className="sup-faq-title">{f.title}</strong>
              {(['en', 'ta'] as const).map((lang) => {
                const text = fillFacts(lang === 'ta' ? f.ta : f.en, facts);
                const blocked = hasPlaceholder(text);
                if (!text) return null;
                const key = `${f.topic}:${lang}`;
                const name = lang === 'ta' ? 'Tamil' : 'English';
                return (
                  <div key={lang} className="sup-faq-text">
                    <div className="sup-faq-lang">
                      <span className="er-hint">{name}</span>
                      {lang === 'ta' && !f.taChecked && (
                        <span className="status-pill sm orange" data-tip="A Tamil speaker has not checked this text yet">
                          to check
                        </span>
                      )}
                    </div>
                    <p className="er-note" lang={lang}>
                      {text}
                    </p>
                    {blocked && (
                      <p className="er-hint">
                        A hospital detail (such as the phone, address or visiting hours) is not filled in Settings, so this answer can&apos;t be copied or used
                        yet.
                      </p>
                    )}
                    <div className="er-actions">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={blocked}
                        onClick={() => void copy(key, text)}
                        aria-label={`Copy the ${name} answer for ${f.title}`}
                      >
                        {copied === key ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}{' '}
                        {copied === key ? 'Copied' : 'Copy answer'}
                      </button>
                      {onUse && lang === 'en' && (
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          disabled={blocked}
                          onClick={() => onUse(text)}
                          aria-label={`Use the ${name} answer for ${f.title} as the answer given`}
                        >
                          Use this answer
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
