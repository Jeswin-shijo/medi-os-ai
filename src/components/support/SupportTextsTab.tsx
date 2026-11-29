import React, { useEffect, useId, useRef, useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SupportFaqView, SupportTemplateView } from '../../types';
import { TEMPLATE_GROUPS, TRIGGER_LABEL } from '../../utils/support';
import { useErAction } from '../er/useErAction';
import { realDayAndTime } from '../../utils/coordinator';

const TEXT_MAX = 1000;
const TITLE_MAX = 80;
const KEYWORD_MAX = 30;
const KEYWORDS_MAX = 20;
const TOPIC_RE = /^[a-z0-9-]{2,40}$/;

/** "a, b, c" to a clean list; blanks and repeats are dropped. */
const parseKeywords = (text: string): string[] =>
  Array.from(
    new Set(
      text
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean)
    )
  );
const keywordsProblem = (list: string[]): string | null =>
  list.length > KEYWORDS_MAX
    ? `Use at most ${KEYWORDS_MAX} keywords.`
    : list.some((k) => k.length > KEYWORD_MAX)
      ? `Each keyword is at most ${KEYWORD_MAX} letters.`
      : null;

interface SupportTextsTabProps {
  version: number;
  /** After a change made here: reload the overview (its "Tamil still to check" insight counts these). */
  onChanged(): void;
}

/** Templates & FAQs (admin): the family-update texts, preparation instructions, warning signs and emergency line, and the hospital facts. */
export const SupportTextsTab: React.FC<SupportTextsTabProps> = ({ version, onChanged }) => {
  const [templates, setTemplates] = useState<SupportTemplateView[] | null>(null);
  const [faqs, setFaqs] = useState<SupportFaqView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [adding, setAdding] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    Promise.all([supportService.templates(), supportService.faqs()])
      .then(([t, f]) => {
        if (seq.current !== mine) return;
        setTemplates(t);
        setFaqs(f);
        setError(null);
      })
      .catch((err) => seq.current === mine && setError(errorMessage(err)));
  }, [version, tries]);

  if (!templates || !faqs) {
    return (
      <section className="medios-card" aria-label="Templates and FAQs">
        {error ? (
          <p className="data-empty" role="alert">
            {error}{' '}
            <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          </p>
        ) : (
          <p className="data-empty">Loading the texts…</p>
        )}
      </section>
    );
  }

  const savedTemplate = (next: SupportTemplateView) => {
    setTemplates((cur) => cur && cur.map((t) => (t.key === next.key ? next : t)));
    onChanged();
  };
  const savedFaq = (next: SupportFaqView) => {
    setFaqs((cur) => cur && cur.map((f) => (f.topic === next.topic ? next : f)));
    onChanged();
  };

  return (
    <div className="bagent-overview sup-body sup-texts">
      {error && (
        <p className="er-error" role="alert">
          Showing the texts as last loaded. {error}
        </p>
      )}
      <p className="er-hint">
        Words in {'{braces}'} are filled in from the record when a message is made. A text that is not approved is never used: the update is held instead.
      </p>
      {TEMPLATE_GROUPS.map((g) => {
        const rows = templates.filter((t) => g.test(t.key, t.trigger));
        if (rows.length === 0) return null;
        return (
          <section key={g.id} className="medios-card bagent-card" aria-label={g.title}>
            <div className="card-header-row">
              <h3 className="card-title">
                {g.title} ({rows.length})
              </h3>
            </div>
            <div className="sup-text-list">
              {rows.map((t) => (
                <TextEditor
                  key={t.key}
                  title={t.key}
                  feeds={t.trigger ? `Feeds: ${TRIGGER_LABEL[t.trigger]}` : `Feeds: ${g.feeds}`}
                  value={t}
                  updatedByName={t.updatedByName}
                  updatedAt={t.updatedAt}
                  onSave={(patch) => supportService.saveTemplate(t.key, { en: patch.en, ta: patch.ta, approved: patch.approved, taChecked: patch.taChecked })}
                  onSaved={savedTemplate}
                />
              ))}
            </div>
          </section>
        );
      })}

      <section className="medios-card bagent-card" aria-label="Hospital facts">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Hospital facts ({faqs.length})</h3>
            <span className="bagent-hint">Answers read out to callers</span>
          </div>
          <button type="button" className="btn-secondary btn-sm" aria-pressed={adding} onClick={() => setAdding((a) => !a)}>
            <Plus size={14} aria-hidden="true" /> Add topic
          </button>
        </div>
        {adding && (
          <AddFaqForm
            existing={faqs.map((f) => f.topic)}
            onClose={() => setAdding(false)}
            onAdded={(f) => {
              setFaqs((cur) => (cur ? [...cur, f] : [f]));
              setAdding(false);
              onChanged();
            }}
          />
        )}
        <div className="sup-text-list">
          {faqs.map((f) => (
            <TextEditor
              key={f.topic}
              title={f.topic}
              feeds="Feeds: answers to callers' questions"
              value={f}
              faq
              updatedByName={f.updatedByName}
              updatedAt={f.updatedAt}
              onSave={(patch) => supportService.saveFaq(f.topic, patch)}
              onSaved={savedFaq}
            />
          ))}
        </div>
      </section>
    </div>
  );
};

interface Draft {
  title?: string;
  keywords?: string[];
  en: string;
  ta: string;
  approved: boolean;
  taChecked: boolean;
}

interface TextEditorProps<T extends SupportTemplateView | SupportFaqView> {
  title: string;
  feeds: string;
  value: T;
  /** A hospital fact: it has a title and keywords of its own. */
  faq?: boolean;
  updatedByName: string;
  updatedAt: string;
  onSave(patch: Draft): Promise<T>;
  onSaved(next: T): void;
}

/** One template or fact: English and Tamil, Approved, "Tamil checked by St. Mary's", and its own Save with the server's refusal inline. */
function TextEditor<T extends SupportTemplateView | SupportFaqView>({
  title,
  feeds,
  value,
  faq,
  updatedByName,
  updatedAt,
  onSave,
  onSaved
}: TextEditorProps<T>) {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const faqValue = faq ? (value as SupportFaqView) : null;
  const [factTitle, setFactTitle] = useState(faqValue?.title ?? '');
  const [keywords, setKeywords] = useState((faqValue?.keywords ?? []).join(', '));
  const [en, setEn] = useState(value.en);
  const [ta, setTa] = useState(value.ta);
  const [approved, setApproved] = useState(value.approved);
  const [taChecked, setTaChecked] = useState(value.taChecked);
  const [justSaved, setJustSaved] = useState(false);

  const list = parseKeywords(keywords);
  const problem = faq ? keywordsProblem(list) : null;
  const titleOk = !faq || factTitle.trim().length > 0;
  const dirty =
    en !== value.en ||
    ta !== value.ta ||
    approved !== value.approved ||
    taChecked !== value.taChecked ||
    (faqValue !== null && (factTitle.trim() !== faqValue.title || list.join('|') !== faqValue.keywords.join('|')));
  const ok = dirty && !problem && titleOk && en.trim().length > 0;

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    setJustSaved(false);
    void run('save', () => onSave({ en, ta, approved, taChecked, ...(faq ? { title: factTitle.trim(), keywords: list } : {}) })).then((next) => {
      if (!next) return;
      setEn(next.en);
      setTa(next.ta);
      setApproved(next.approved);
      setTaChecked(next.taChecked);
      if (faq) {
        const f = next as unknown as SupportFaqView;
        setFactTitle(f.title);
        setKeywords(f.keywords.join(', '));
      }
      setJustSaved(true);
      onSaved(next);
    });
  };

  return (
    <form className="sup-text-edit" onSubmit={save} noValidate aria-label={`Edit ${title}`}>
      <div className="sup-text-head">
        <strong className="sup-text-key">{title}</strong>
        <span className="er-sub">{feeds}</span>
      </div>
      {faq && (
        <div className="cols-2">
          <div>
            <label className="form-label" htmlFor={`${uid}-title`}>
              Title
            </label>
            <input
              id={`${uid}-title`}
              type="text"
              className="input-field"
              maxLength={TITLE_MAX}
              value={factTitle}
              onChange={(e) => setFactTitle(e.target.value)}
              aria-invalid={!titleOk}
            />
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-kw`}>
              Keywords (comma-separated)
            </label>
            <input
              id={`${uid}-kw`}
              type="text"
              className="input-field"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              aria-invalid={!!problem}
            />
            {problem && <span className="er-late">{problem}</span>}
          </div>
        </div>
      )}
      <div className="cols-2">
        <div>
          <label className="form-label" htmlFor={`${uid}-en`}>
            English
          </label>
          <textarea id={`${uid}-en`} className="input-field sup-text" rows={4} maxLength={TEXT_MAX} value={en} onChange={(e) => setEn(e.target.value)} />
          <span className="er-hint">
            {en.length} / {TEXT_MAX}
          </span>
        </div>
        <div>
          <label className="form-label" htmlFor={`${uid}-ta`}>
            Tamil
          </label>
          <textarea id={`${uid}-ta`} className="input-field sup-text" rows={4} maxLength={TEXT_MAX} value={ta} onChange={(e) => setTa(e.target.value)} />
          <span className="er-hint">
            {ta.length} / {TEXT_MAX}
          </span>
        </div>
      </div>
      <div className="sup-text-foot">
        <label className="sup-check">
          <input type="checkbox" checked={approved} onChange={(e) => setApproved(e.target.checked)} /> Approved
        </label>
        <label className="sup-check">
          <input type="checkbox" checked={taChecked} onChange={(e) => setTaChecked(e.target.checked)} /> Tamil checked by St. Mary&apos;s
        </label>
        <button type="submit" className="btn-primary btn-sm" disabled={!ok || busy !== null}>
          <Save size={13} aria-hidden="true" /> {busy ? 'Saving…' : 'Save'}
        </button>
        {justSaved && !dirty && <span className="er-ok-line">Saved</span>}
      </div>
      {updatedByName && (
        <p className="er-hint">
          Last changed by {updatedByName}, {realDayAndTime(updatedAt)}
        </p>
      )}
      {error && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

const AddFaqForm: React.FC<{ existing: string[]; onClose(): void; onAdded(f: SupportFaqView): void }> = ({ existing, onClose, onAdded }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [topic, setTopic] = useState('');
  const [title, setTitle] = useState('');
  const [keywords, setKeywords] = useState('');
  const [en, setEn] = useState('');
  const [ta, setTa] = useState('');
  const list = parseKeywords(keywords);
  const problem = keywordsProblem(list);
  const topicOk = TOPIC_RE.test(topic);
  const taken = existing.includes(topic);
  const ok = topicOk && !taken && title.trim().length > 0 && en.trim().length > 0 && !problem;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ok) return;
    void run('add', () => supportService.addFaq({ topic, title: title.trim(), keywords: list, en, ta: ta || undefined })).then((f) => f && onAdded(f));
  };

  return (
    <form className="er-inline-form sup-add" onSubmit={submit} noValidate aria-label="Add a topic">
      <div className="cols-2">
        <div>
          <label className="form-label" htmlFor={`${uid}-topic`}>
            Topic key *
          </label>
          <input
            id={`${uid}-topic`}
            type="text"
            className="input-field"
            maxLength={40}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            aria-invalid={topic !== '' && (!topicOk || taken)}
            autoFocus
          />
          <span className={topic !== '' && (!topicOk || taken) ? 'er-late' : 'er-hint'}>
            {taken ? 'That topic already exists.' : '2 to 40 lowercase letters, digits or dashes, for example lift-timings'}
          </span>
        </div>
        <div>
          <label className="form-label" htmlFor={`${uid}-title`}>
            Title *
          </label>
          <input id={`${uid}-title`} type="text" className="input-field" maxLength={TITLE_MAX} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
      </div>
      <div>
        <label className="form-label" htmlFor={`${uid}-kw`}>
          Keywords (comma-separated)
        </label>
        <input id={`${uid}-kw`} type="text" className="input-field" value={keywords} onChange={(e) => setKeywords(e.target.value)} aria-invalid={!!problem} />
        {problem && <span className="er-late">{problem}</span>}
      </div>
      <div className="cols-2">
        <div>
          <label className="form-label" htmlFor={`${uid}-en`}>
            English *
          </label>
          <textarea id={`${uid}-en`} className="input-field sup-text" rows={3} maxLength={TEXT_MAX} value={en} onChange={(e) => setEn(e.target.value)} />
          <span className="er-hint">
            {en.length} / {TEXT_MAX}
          </span>
        </div>
        <div>
          <label className="form-label" htmlFor={`${uid}-ta`}>
            Tamil
          </label>
          <textarea id={`${uid}-ta`} className="input-field sup-text" rows={3} maxLength={TEXT_MAX} value={ta} onChange={(e) => setTa(e.target.value)} />
          <span className="er-hint">
            {ta.length} / {TEXT_MAX}
          </span>
        </div>
      </div>
      {error && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
      <div className="er-actions">
        <button type="submit" className="btn-primary btn-sm" disabled={!ok || busy !== null}>
          {busy ? 'Adding…' : 'Add topic'}
        </button>
        <button type="button" className="btn-secondary btn-sm" onClick={onClose} disabled={busy !== null}>
          Cancel
        </button>
      </div>
    </form>
  );
};
