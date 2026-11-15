import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CircleCheckBig, Phone, PhoneOff, Save, Siren, Stethoscope } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { patientService, supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CheckupChoiceView, CheckupDetail, SupportCareGroup } from '../../types';
import { dayAndTime } from '../../utils/beds';
import { displayDay } from '../../utils/clinicDate';
import { realDayAndTime } from '../../utils/coordinator';
import {
  CARDIAC_EXTRA_QUESTIONS,
  CARDIAC_ONLY_KEYS,
  CHECKUP_RESULT_LABEL,
  CHECKUP_STATE_LABEL,
  type CheckupQuestionView,
  canReviewSupport
} from '../../utils/support';
import { useErAction } from '../er/useErAction';

const NOTE_MAX = 500;
const QUESTION_MAX = 500;
const GROUP_LABEL: Record<SupportCareGroup, string> = { general: 'General', cardiac: 'Cardiac' };
const RESULT_TONE = { fine: 'green', 'needs-doctor': 'orange', 'sent-to-er': 'red' } as const;
const STATE_TONE: Record<string, string> = { scheduled: 'gray', due: 'blue', calling: 'purple', completed: 'green', 'not-reached': 'gray', skipped: 'gray' };

/** A text in the patient's language, with Tamil falling back to English as the server does. */
const inLanguage = (lang: 'en' | 'ta', en: string, ta: string): string => (lang === 'ta' && ta.trim() ? ta : en);

interface CheckupPanelProps {
  checkupId: string | null;
  role: string;
  /** useSupport's eventVersion: the panel reloads when it changes. */
  version: number;
  /** After a change made here: reload the list and the overview. */
  onChanged(): void;
  panelRef: React.RefObject<HTMLElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}

/** The panel beside the check-up table (layout A): empty until a check-up is chosen. */
export const CheckupPanel: React.FC<CheckupPanelProps> = ({ checkupId, role, version, onChanged, panelRef, headingRef }) => (
  <section ref={panelRef} className="medios-card er-panel" aria-label="Check-up call">
    {checkupId ? (
      <CheckupBody key={checkupId} checkupId={checkupId} role={role} version={version} onChanged={onChanged} headingRef={headingRef} />
    ) : (
      <>
        <h3 className="card-title">Check-up call</h3>
        <p className="data-empty">Select a check-up to call the patient, record the answers or review them.</p>
      </>
    )}
  </section>
);

const Field: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="sup-field">
    <dt className="er-hint">{label}</dt>
    <dd>{children}</dd>
  </div>
);

/** The patient's phone: from the loaded list, else fetched. Empty while unknown. */
function usePatientPhone(patientId: string): string {
  const { patients } = useApp();
  const known = patients.find((p) => p.id === patientId)?.phone;
  const [fetched, setFetched] = useState('');
  useEffect(() => {
    if (known) return;
    let alive = true;
    patientService
      .getPatientById(patientId)
      .then((p) => alive && setFetched(p.phone ?? ''))
      .catch(() => {
        // No number to show; the form still works.
      });
    return () => {
      alive = false;
    };
  }, [patientId, known]);
  return known ?? fetched;
}

const CheckupBody: React.FC<{
  checkupId: string;
  role: string;
  version: number;
  onChanged(): void;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}> = ({ checkupId, role, version, onChanged, headingRef }) => {
  const [c, setC] = useState<CheckupDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  /** An answer to a load that started before a newer one (or before an action) is dropped. */
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    supportService
      .checkup(checkupId)
      .then((next) => {
        if (seq.current !== mine) return;
        setC(next);
        setLoadError(null);
      })
      .catch((err) => seq.current === mine && setLoadError(errorMessage(err)));
  }, [checkupId, version, tries]);

  if (!c) {
    return loadError ? (
      <p className="data-empty" role="alert">
        {loadError}{' '}
        <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
          Try again
        </button>
      </p>
    ) : (
      <p className="data-empty">Loading the check-up…</p>
    );
  }
  /** The server's answer to an action is the check-up as it now stands. */
  const took = (next: CheckupDetail) => {
    seq.current++;
    setC(next);
    onChanged();
  };
  return <CheckupContent c={c} role={role} loadError={loadError} headingRef={headingRef} onResult={took} />;
};

const CheckupContent: React.FC<{
  c: CheckupDetail;
  role: string;
  loadError: string | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onResult(next: CheckupDetail): void;
}> = ({ c, role, loadError, headingRef, onResult }) => {
  const phone = usePatientPhone(c.patientId);
  const phoneHref = phone ? `tel:${phone.replace(/[^+\d]/g, '')}` : null;
  // A patient who rings back after a missed call, or after the last try, can be recorded by a person.
  const ringBack = (c.state === 'scheduled' && c.tries > 0) || c.state === 'not-reached';
  const editable = c.state === 'due' || c.state === 'calling' || ringBack;
  const stateText = c.state === 'completed' && c.result ? (c.reviewed ? 'Reviewed' : CHECKUP_RESULT_LABEL[c.result]) : CHECKUP_STATE_LABEL[c.state];
  const tone = c.state === 'completed' && c.result ? (c.reviewed ? 'green' : RESULT_TONE[c.result]) : (STATE_TONE[c.state] ?? 'gray');

  return (
    <div className="er-panel-body">
      <div className="er-panel-head">
        <div className="er-panel-title">
          <h3 className="card-title er-heading" tabIndex={-1} ref={headingRef}>
            {c.number} · {c.patientName}
          </h3>
          <span className={`status-pill sm ${tone}`}>{stateText}</span>
        </div>
        <p className="er-hint">
          {c.patientUhid} · left {dayAndTime(c.leftAt)} · {c.kind === 'against-advice' ? 'against advice' : 'went home'}
        </p>
      </div>

      {loadError && (
        <p className="er-error" role="alert">
          Showing the check-up as last loaded. {loadError}
        </p>
      )}

      <dl className="sup-fields">
        <Field label="Phone">
          {phoneHref ? (
            <a className="sup-tel" href={phoneHref} aria-label={`Call ${c.patientName} on ${phone}`}>
              <Phone size={12} aria-hidden="true" /> {phone}
            </a>
          ) : (
            <span className="er-sub">No number on file</span>
          )}
        </Field>
        <Field label="Language">{c.language === 'ta' ? 'Tamil' : 'English'}</Field>
        <Field label="Due day">{displayDay(c.dueDay)}</Field>
        <Field label="Tries">
          {c.tries} of 3
          {c.nextTryAt && (c.state === 'due' || c.state === 'scheduled') && c.tries > 0 ? (
            <span className="er-sub">Next try {dayAndTime(c.nextTryAt)}</span>
          ) : null}
        </Field>
      </dl>

      {editable ? (
        <CallForm key={c.id} c={c} ringBack={ringBack} onResult={onResult} />
      ) : c.state === 'completed' ? (
        <>
          <Recorded c={c} />
          <ReviewSection c={c} role={role} onResult={onResult} />
        </>
      ) : (
        <section className="er-section" aria-label="Status">
          <p className="er-hint">
            {c.state === 'scheduled'
              ? `Coming up: this check-up is due on ${displayDay(c.dueDay)}. It cannot be called before then.`
              : c.skipReason === 'deceased'
                ? 'Skipped: the patient has died.'
                : c.skipReason === 'do-not-contact'
                  ? 'Skipped: the patient asked not to be contacted.'
                  : 'Skipped: there is no usable phone number.'}
          </p>
        </section>
      )}
    </div>
  );
};

/** What was recorded on a finished check-up: each answer, the question text, the rating and the review. */
const Recorded: React.FC<{ c: CheckupDetail }> = ({ c }) => {
  const asked = c.questions.filter((q) => q.key !== 'rating' && c.answers[q.key]);
  return (
    <section className="er-section" aria-label="Answers">
      <h4 className="er-section-title">Answers</h4>
      {c.emergency.length > 0 && (
        <p className="sup-emergency" role="note">
          <Siren size={14} aria-hidden="true" />{' '}
          <span>
            Emergency answer to: {c.emergency.map((k) => c.questions.find((q) => q.key === k)?.en ?? k).join(' / ')}
            <span className="er-hint lab-block">The patient was told to come to the ER.</span>
          </span>
        </p>
      )}
      <ul className="sup-answers">
        {asked.map((q) => {
          const choice = q.choices.find((x) => x.key === c.answers[q.key]);
          return (
            <li key={q.key} className="sup-answer">
              <span className="er-hint">{q.en}</span>
              <span className={choice?.level === 'emergency' ? 'er-late' : choice?.level === 'worrying' ? 'sup-warn-text' : ''}>
                {choice?.en ?? c.answers[q.key]}
              </span>
            </li>
          );
        })}
        {c.questionText && (
          <li className="sup-answer">
            <span className="er-hint">The patient&apos;s question</span>
            <span>{c.questionText}</span>
          </li>
        )}
        {c.rating !== null && (
          <li className="sup-answer">
            <span className="er-hint">Rating</span>
            <span>{c.rating} / 5</span>
          </li>
        )}
      </ul>
      <p className="er-hint">
        {c.at ? `Recorded ${realDayAndTime(c.at)}` : 'Recorded'} {c.agentCall ? 'by the call agent' : c.byName ? `by ${c.byName}` : ''}
      </p>
      {c.review && (
        <p className="er-ok-line">
          <CircleCheckBig size={13} aria-hidden="true" /> Reviewed by {c.review.byName || 'a doctor'} {realDayAndTime(c.review.at)}: {c.review.note}
        </p>
      )}
    </section>
  );
};

const ReviewSection: React.FC<{ c: CheckupDetail; role: string; onResult(next: CheckupDetail): void }> = ({ c, role, onResult }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [note, setNote] = useState('');
  if (c.reviewed || (c.result !== 'needs-doctor' && c.result !== 'sent-to-er') || !canReviewSupport(role)) return null;
  const ok = note.trim().length > 0;
  return (
    <section className="er-section" aria-label="Review">
      <h4 className="er-section-title">Mark reviewed</h4>
      <form
        className="er-inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ok) return;
          void run('review', () => supportService.reviewCheckup(c.id, note.trim())).then((next) => next && onResult(next));
        }}
      >
        <label className="form-label" htmlFor={`${uid}-note`}>
          What was done *
        </label>
        <textarea id={`${uid}-note`} className="input-field sup-text" rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} />
        <span className="er-hint">
          {note.length} / {NOTE_MAX} · for example, the patient was called back or told to come in
        </span>
        {error && (
          <p className="er-error" role="alert">
            {error}
          </p>
        )}
        <div className="er-actions">
          <button type="submit" className="btn-primary btn-sm" disabled={busy !== null || !ok}>
            <Stethoscope size={13} aria-hidden="true" /> {busy ? 'Saving…' : 'Mark reviewed'}
          </button>
        </div>
      </form>
    </section>
  );
};

/** The questions for the chosen list: the detail's own list, or that list with the two cardiac questions added or taken away. */
function questionsFor(c: CheckupDetail, group: SupportCareGroup): CheckupQuestionView[] {
  const own: CheckupQuestionView[] = c.questions.filter((q) => q.key !== 'rating');
  if (group === c.group) return own;
  if (group === 'general') return own.filter((q) => !CARDIAC_ONLY_KEYS.includes(q.key));
  const at = own.findIndex((q) => q.key === 'symptoms') + 1;
  return [...own.slice(0, at), ...CARDIAC_EXTRA_QUESTIONS, ...own.slice(at)];
}

/** The form for a call made by hand. An emergency answer stops it: the emergency line, then Save. */
const CallForm: React.FC<{ c: CheckupDetail; ringBack: boolean; onResult(next: CheckupDetail): void }> = ({ c, ringBack, onResult }) => {
  const uid = useId();
  const { busy, error, run, setError } = useErAction();
  const [group, setGroup] = useState<SupportCareGroup>(c.group);
  const [answers, setAnswers] = useState<Record<string, string>>(() => ({ ...c.answers }));
  const [questionText, setQuestionText] = useState(c.questionText);
  const [rating, setRating] = useState<number | null>(c.rating);
  const calling = c.state === 'calling';
  const lang = c.language;

  const all = useMemo(() => questionsFor(c, group), [c, group]);
  // Questions are shown in order up to and including the first emergency answer; the rest are hidden.
  const stop = all.findIndex((q) => q.choices.find((x) => x.key === answers[q.key])?.level === 'emergency');
  const shown = stop === -1 ? all : all.slice(0, stop + 1);
  const chosen = (q: CheckupQuestionView): CheckupChoiceView | undefined => q.choices.find((x) => x.key === answers[q.key]);
  const emergency = stop !== -1;
  const worrying = shown.map((q) => chosen(q)).filter((x): x is CheckupChoiceView => x?.level === 'worrying');
  const asks = answers.question === 'yes' && shown.some((q) => q.key === 'question');
  const missing = shown.filter((q) => !chosen(q));
  const complete = missing.length === 0;
  const textOk = !asks || (questionText.trim().length > 0 && questionText.length <= QUESTION_MAX);
  // An emergency answer saves at once (R22): earlier questions left unanswered are sent as not asked.
  const ready = !calling && (complete || emergency) && textOk;
  const followUp = c.followUp;

  const pick = (key: string, choice: string) => {
    setError(null);
    setAnswers((a) => ({ ...a, [key]: choice }));
  };
  const switchGroup = (next: SupportCareGroup) => {
    setError(null);
    setGroup(next);
    const keep = new Set(questionsFor(c, next).map((q) => q.key));
    setAnswers((a) => Object.fromEntries(Object.entries(a).filter(([k]) => keep.has(k))));
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const body = Object.fromEntries(shown.filter((q) => chosen(q)).map((q) => [q.key, answers[q.key]]));
    void run('save', () =>
      supportService.submitCheckup(c.id, {
        group,
        answers: body,
        questionText: asks ? questionText.trim() : undefined,
        rating: emergency ? undefined : (rating ?? undefined)
      })
    ).then((next) => next && onResult(next));
  };

  return (
    <form className="sup-call" onSubmit={save} noValidate aria-label="Check-up call form">
      <section className="er-section" aria-label="The call">
        <div className="er-section-head">
          <h4 className="er-section-title">The call</h4>
        </div>
        {calling && (
          <p className="sup-warn" role="status">
            <Phone size={14} aria-hidden="true" /> The agent is on this call now.
          </p>
        )}
        {ringBack && (
          <p className="er-hint" role="note">
            {c.state === 'not-reached' ? 'Not reached after three tries.' : 'The last call was not answered.'} If the patient rang back, record their answers
            now.
          </p>
        )}
        <p className="er-hint">
          Read each question in {lang === 'ta' ? 'Tamil' : 'English'} and choose what the patient says.
          {lang === 'ta' ? ' The English is under each question.' : ''}
        </p>
        <div>
          <label className="form-label" htmlFor={`${uid}-group`}>
            Question list
          </label>
          <select
            id={`${uid}-group`}
            className="input-field sup-group"
            value={group}
            disabled={calling || busy !== null}
            onChange={(e) => switchGroup(e.target.value as SupportCareGroup)}
          >
            {(Object.keys(GROUP_LABEL) as SupportCareGroup[]).map((g) => (
              <option key={g} value={g}>
                {GROUP_LABEL[g]}
                {g === c.group ? ' (this patient)' : ''}
              </option>
            ))}
          </select>
        </div>

        {shown.map((q) => (
          <fieldset key={`${group}-${q.key}`} className="sup-q" disabled={calling || busy !== null}>
            <legend>
              <span className="sup-q-text">{inLanguage(lang, q.en, q.ta)}</span>
              {lang === 'ta' && <span className="er-sub lab-block">{q.en}</span>}
            </legend>
            <div className="sup-choices">
              {q.choices.map((x) => (
                <label key={x.key} className={`sup-choice is-${x.level}${answers[q.key] === x.key ? ' is-on' : ''}`}>
                  <input type="radio" name={`${uid}-${q.key}`} value={x.key} checked={answers[q.key] === x.key} onChange={() => pick(q.key, x.key)} />
                  <span>
                    {inLanguage(lang, x.en, x.ta)}
                    {lang === 'ta' && x.ta.trim() && x.en !== x.ta && <span className="er-sub lab-block">{x.en}</span>}
                  </span>
                </label>
              ))}
            </div>
            {q.key === 'followup' && answers.followup === 'no' && (
              <p className="er-hint sup-readout">
                {followUp
                  ? `Read out: your follow-up is on ${followUp.date}${followUp.time ? ` at ${followUp.time}` : ''}${followUp.doctor ? ` with ${followUp.doctor}` : ''}.`
                  : 'No follow-up is booked yet. Tell the patient to read the discharge summary.'}
              </p>
            )}
            {q.key === 'question' && asks && (
              <div className="sup-qtext">
                <label className="form-label" htmlFor={`${uid}-qtext`}>
                  The patient&apos;s question *
                </label>
                <textarea
                  id={`${uid}-qtext`}
                  className="input-field sup-text"
                  rows={3}
                  maxLength={QUESTION_MAX}
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  aria-invalid={!textOk}
                />
                <span className="er-hint">
                  {questionText.length} / {QUESTION_MAX}
                </span>
              </div>
            )}
          </fieldset>
        ))}

        {emergency ? (
          <div className="sup-emergency" role="alert">
            <Siren size={16} aria-hidden="true" />
            <div>
              <strong>Emergency. Tell the patient now:</strong>
              <p className="sup-emergency-line">{c.emergencyLine.text}</p>
              {lang === 'ta' && c.emergencyLine.en !== c.emergencyLine.text && <p className="sup-emergency-en">{c.emergencyLine.en}</p>}
              <p className="er-hint">Then save. The duty doctor is alerted at once.</p>
            </div>
          </div>
        ) : (
          worrying.length > 0 && (
            <p className="sup-warn" role="status">
              <AlertTriangle size={14} aria-hidden="true" /> Needs doctor: {worrying.map((x) => x.short ?? x.en).join('; ')}.
            </p>
          )
        )}

        {!emergency && (
          <fieldset className="sup-q" disabled={calling || busy !== null}>
            <legend>
              <span className="sup-q-text">
                {inLanguage(lang, 'How would you rate your stay, 1 to 5? (optional)', 'உங்கள் மருத்துவமனை அனுபவத்தை 1 முதல் 5 வரை மதிப்பிடுங்கள். (விருப்பம்)')}
              </span>
              {lang === 'ta' && <span className="er-sub lab-block">How would you rate your stay, 1 to 5? (optional)</span>}
            </legend>
            <div className="sup-choices">
              {[1, 2, 3, 4, 5].map((n) => (
                <label key={n} className={`sup-choice is-ok${rating === n ? ' is-on' : ''}`}>
                  <input type="radio" name={`${uid}-rating`} value={n} checked={rating === n} onChange={() => setRating(n)} />
                  <span>{n}</span>
                </label>
              ))}
              {rating !== null && (
                <button type="button" className="text-link" onClick={() => setRating(null)}>
                  Clear rating
                </button>
              )}
            </div>
          </fieldset>
        )}

        {error && (
          <p className="er-error" role="alert">
            {error}
          </p>
        )}
        <div className="er-actions">
          <button type="submit" className="btn-primary btn-sm" disabled={!ready || busy !== null}>
            <Save size={13} aria-hidden="true" /> {busy === 'save' ? 'Saving…' : 'Save the answers'}
          </button>
          {!emergency && !ringBack && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={calling || busy !== null}
              onClick={() => void run('no-answer', () => supportService.checkupNoAnswer(c.id)).then((next) => next && onResult(next))}
            >
              <PhoneOff size={13} aria-hidden="true" /> {busy === 'no-answer' ? 'Saving…' : 'No answer'}
            </button>
          )}
        </div>
        {!ready && !calling && !complete && !emergency && (
          <p className="er-hint" role="status">
            {missing.length === 1
              ? `Answer "${inLanguage('en', missing[0].en, '')}" to save.`
              : `Answer these to save: ${missing.map((q) => `"${q.en}"`).join('; ')}.`}
          </p>
        )}
      </section>
    </form>
  );
};
