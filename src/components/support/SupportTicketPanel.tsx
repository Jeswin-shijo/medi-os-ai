import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, CircleCheckBig, Clock, MessageSquareText, Phone, Send, UserRound } from 'lucide-react';
import { supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SupportTicketDetail, SupportTicketType } from '../../types';
import { useNow } from '../../hooks/useNow';
import { ago, realDayAndTime, timeLeft } from '../../utils/coordinator';
import {
  CHANNEL_LABEL,
  PRIORITY_LABEL,
  TEXT_MAX,
  PLACEHOLDER_REFUSAL,
  hasPlaceholder,
  PRIORITY_TONE,
  SHOWN_TONE,
  SOURCE_LABEL,
  TICKET_TYPES,
  TICKET_TYPE_LABEL
} from '../../utils/support';
import { Transcript } from '../common/callAgentUi';
import { useErAction } from '../er/useErAction';
import { FaqSearch } from './FaqSearch';

const NOTE_MAX = 500;

interface SupportTicketPanelProps {
  ticketId: string | null;
  /** useSupport's eventVersion: the panel reloads when it changes (it already shows the route's own answers after an action). */
  version: number;
  /** After a change made here: reload the list and the overview. */
  onChanged(): void;
  panelRef: React.RefObject<HTMLElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}

type Form = 'note' | 'hand-on' | 'resolve' | null;

/** The panel beside the table (layout A): empty until a ticket is chosen. */
export const SupportTicketPanel: React.FC<SupportTicketPanelProps> = ({ ticketId, version, onChanged, panelRef, headingRef }) => (
  <section ref={panelRef} className="medios-card er-panel" aria-label="Ticket">
    {ticketId ? (
      <TicketBody key={ticketId} ticketId={ticketId} version={version} onChanged={onChanged} headingRef={headingRef} />
    ) : (
      <>
        <h3 className="card-title">Ticket</h3>
        <p className="data-empty">Select a ticket to read it, answer it or hand it on.</p>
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

const TicketBody: React.FC<{ ticketId: string; version: number; onChanged(): void; headingRef: React.RefObject<HTMLHeadingElement | null> }> = ({
  ticketId,
  version,
  onChanged,
  headingRef
}) => {
  const uid = useId();
  const now = useNow();
  const [t, setT] = useState<SupportTicketDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const { busy, error, setError, run } = useErAction();
  const [form, setForm] = useState<Form>(null);
  const [note, setNote] = useState('');
  const [handType, setHandType] = useState<SupportTicketType | ''>('');
  const [handNote, setHandNote] = useState('');
  const [resolution, setResolution] = useState('');
  /** An answer to a load that started before a newer one (or before an action) is dropped. */
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    supportService
      .ticket(ticketId)
      .then((next) => {
        if (seq.current !== mine) return;
        setT(next);
        setLoadError(null);
      })
      .catch((err) => seq.current === mine && setLoadError(errorMessage(err)));
  }, [ticketId, version, tries]);

  /** An action: the server's answer is the ticket as it now stands; its refusal shows inline and the form stays. */
  const act = async (name: string, fn: () => Promise<SupportTicketDetail>): Promise<boolean> => {
    const next = await run(name, fn);
    if (!next) return false;
    seq.current++;
    setT(next);
    setForm(null);
    onChanged();
    return true;
  };

  const open = (f: Exclude<Form, null>) => {
    setError(null);
    setForm((cur) => (cur === f ? null : f));
  };

  if (!t) {
    return loadError ? (
      <p className="data-empty" role="alert">
        {loadError}{' '}
        <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
          Try again
        </button>
      </p>
    ) : (
      <p className="data-empty">Loading the ticket…</p>
    );
  }

  const resolved = t.state === 'resolved';
  const unanswered = !resolved && !t.roundAnsweredAt;
  const left = unanswered ? timeLeft(t.dueAt, now) : null;
  const phoneHref = t.callerPhone ? `tel:${t.callerPhone.replace(/[^+\d]/g, '')}` : null;

  return (
    <div className="er-panel-body">
      <div className="er-panel-head">
        <div className="er-panel-title">
          <h3 className="card-title er-heading" tabIndex={-1} ref={headingRef}>
            {t.number} · {TICKET_TYPE_LABEL[t.ticketType] ?? t.typeLabel}
          </h3>
          <span className={`status-pill sm ${SHOWN_TONE[t.shown] ?? 'gray'}`}>{t.shown}</span>
          <span className={`status-pill sm ${PRIORITY_TONE[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>
        </div>
        <p className="er-hint">
          Opened {realDayAndTime(t.openedAt)} by {t.openedByName || 'the agent'}
          {t.round > 1 ? ` · round ${t.round}` : ''}
        </p>
      </div>

      {loadError && (
        <p className="er-error" role="alert">
          Showing the ticket as last loaded. {loadError}
        </p>
      )}

      <dl className="sup-fields">
        <Field label="Caller">
          <span className="sup-who">
            <UserRound size={13} aria-hidden="true" /> {t.callerName || 'Unknown caller'}
          </span>
          {phoneHref && (
            <a className="sup-tel" href={phoneHref} aria-label={`Call ${t.callerName || 'the caller'} on ${t.callerPhone}`}>
              <Phone size={12} aria-hidden="true" /> {t.callerPhone}
            </a>
          )}
        </Field>
        <Field label="Patient">
          {t.patientName ? (
            <>
              {t.patientName} <span className="er-sub">· {t.patientUhid}</span>
            </>
          ) : (
            <span className="er-ok">Not a registered patient</span>
          )}
        </Field>
        <Field label="Owner">{t.ownerLabel}</Field>
        <Field label="Source">
          {SOURCE_LABEL[t.source] ?? t.source} <span className="er-sub">· {CHANNEL_LABEL[t.channel] ?? t.channel}</span>
        </Field>
        <Field label="Clock">
          {resolved ? (
            <span className="er-ok-line">
              <CircleCheckBig size={13} aria-hidden="true" /> Resolved {t.resolvedAt ? ago(t.resolvedAt, now) : ''}
              {t.resolvedByName ? ` by ${t.resolvedByName}` : ''}
            </span>
          ) : left ? (
            <span className={left.late ? 'er-late' : 'ph-due'} data-tip="Time left to the first response of this round">
              {left.late ? <AlertTriangle size={13} aria-hidden="true" /> : <Clock size={12} aria-hidden="true" />} {left.text}
            </span>
          ) : (
            <span className="er-ok">Answered {t.roundAnsweredAt ? ago(t.roundAnsweredAt, now) : ''}</span>
          )}
        </Field>
        {t.onTheSpot && <Field label="Filed">Answered on the spot</Field>}
      </dl>

      <section className="er-section" aria-label="Question">
        <h4 className="er-section-title">Question</h4>
        <p className="er-note">{t.question}</p>
      </section>

      {resolved && t.resolution && (
        <section className="er-section" aria-label="Resolution">
          <h4 className="er-section-title">Resolution</h4>
          <p className="er-note">{t.resolution}</p>
        </section>
      )}

      <section className="er-section" aria-label="Notes">
        <h4 className="er-section-title">Notes</h4>
        {t.notes.length === 0 ? (
          <p className="er-hint">No notes yet. The first note, change of state or resolution is the first response.</p>
        ) : (
          <ul className="sup-notes">
            {t.notes.map((n, i) => (
              <li key={i} className="sup-note">
                <span className="er-hint">
                  {n.byName || 'Agent'} · {realDayAndTime(n.at)}
                  {n.kind !== 'note' && <span className="sup-kind"> · {n.kind.replace(/-/g, ' ')}</span>}
                </span>
                <span className="er-note">{n.text}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {t.transcript.length > 0 && (
        <section className="er-section" aria-label="Call transcript">
          <h4 className="er-section-title">Call transcript</h4>
          <Transcript lines={t.transcript} />
        </section>
      )}

      <section className="er-section" aria-label="Actions">
        <h4 className="er-section-title">Respond</h4>
        {error && (
          <p className="er-error" role="alert">
            {error}
          </p>
        )}
        {resolved ? (
          <p className="er-hint">This ticket is resolved.</p>
        ) : (
          <>
            <div className="er-actions">
              <button type="button" className="btn-secondary btn-sm" aria-pressed={form === 'note'} onClick={() => open('note')} disabled={busy !== null}>
                <MessageSquareText size={13} aria-hidden="true" /> Add note
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={busy !== null || t.state === 'in-progress'}
                onClick={() => void act('state', () => supportService.setTicketState(t.id, 'in-progress'))}
              >
                In progress
              </button>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={busy !== null || t.state === 'waiting'}
                onClick={() => void act('state', () => supportService.setTicketState(t.id, 'waiting'))}
              >
                Waiting on caller
              </button>
              <button type="button" className="btn-secondary btn-sm" aria-pressed={form === 'hand-on'} onClick={() => open('hand-on')} disabled={busy !== null}>
                <Send size={13} aria-hidden="true" /> Hand on
              </button>
              <button type="button" className="btn-primary btn-sm" aria-pressed={form === 'resolve'} onClick={() => open('resolve')} disabled={busy !== null}>
                <CircleCheckBig size={13} aria-hidden="true" /> Resolve
              </button>
            </div>

            {form === 'note' && (
              <form
                className="er-inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!note.trim()) return;
                  void act('note', () => supportService.addNote(t.id, note.trim())).then((ok) => ok && setNote(''));
                }}
              >
                <label className="form-label" htmlFor={`${uid}-note`}>
                  Note *
                </label>
                <textarea
                  id={`${uid}-note`}
                  className="input-field sup-text"
                  rows={3}
                  maxLength={TEXT_MAX}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  autoFocus
                />
                <span className="er-hint">
                  {note.length} / {TEXT_MAX}
                </span>
                <div className="er-actions">
                  <button type="submit" className="btn-primary btn-sm" disabled={busy !== null || !note.trim()}>
                    {busy === 'note' ? 'Saving…' : 'Add note'}
                  </button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setForm(null)} disabled={busy !== null}>
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {form === 'hand-on' && (
              <form
                className="er-inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!handType) return;
                  void act('hand-on', () => supportService.handOn(t.id, handType, handNote.trim() || undefined)).then((ok) => {
                    if (ok) {
                      setHandType('');
                      setHandNote('');
                    }
                  });
                }}
              >
                <label className="form-label" htmlFor={`${uid}-type`}>
                  Hand on as *
                </label>
                <select id={`${uid}-type`} className="input-field" value={handType} onChange={(e) => setHandType(e.target.value as SupportTicketType | '')}>
                  <option value="">Choose a type…</option>
                  {TICKET_TYPES.map((type) => (
                    <option key={type} value={type} disabled={type === t.ticketType}>
                      {TICKET_TYPE_LABEL[type]}
                      {type === t.ticketType ? ' (current)' : ''}
                    </option>
                  ))}
                </select>
                <span className="er-hint">The owner of that type gets it, with a new clock. Handing on is not a first response.</span>
                <label className="form-label" htmlFor={`${uid}-hnote`}>
                  Note
                </label>
                <input
                  id={`${uid}-hnote`}
                  type="text"
                  className="input-field"
                  maxLength={NOTE_MAX}
                  value={handNote}
                  onChange={(e) => setHandNote(e.target.value)}
                />
                <div className="er-actions">
                  <button type="submit" className="btn-primary btn-sm" disabled={busy !== null || !handType}>
                    {busy === 'hand-on' ? 'Handing on…' : 'Hand on'}
                  </button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setForm(null)} disabled={busy !== null}>
                    Cancel
                  </button>
                </div>
              </form>
            )}

            {form === 'resolve' && (
              <form
                className="er-inline-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!resolution.trim()) return;
                  if (hasPlaceholder(resolution)) {
                    setError(PLACEHOLDER_REFUSAL);
                    return;
                  }
                  void act('resolve', () => supportService.resolveTicket(t.id, resolution.trim())).then((ok) => ok && setResolution(''));
                }}
              >
                <label className="form-label" htmlFor={`${uid}-res`}>
                  Resolution *
                </label>
                <textarea
                  id={`${uid}-res`}
                  className="input-field sup-text"
                  rows={3}
                  maxLength={TEXT_MAX}
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  autoFocus
                />
                <span className="er-hint">
                  {resolution.length} / {TEXT_MAX} · what the caller was told or what was done
                </span>
                <div className="er-actions">
                  <button type="submit" className="btn-primary btn-sm" disabled={busy !== null || !resolution.trim()}>
                    {busy === 'resolve' ? 'Resolving…' : 'Resolve ticket'}
                  </button>
                  <button type="button" className="btn-secondary btn-sm" onClick={() => setForm(null)} disabled={busy !== null}>
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </section>

      <section className="er-section" aria-label="Hospital facts">
        <FaqSearch />
      </section>
    </div>
  );
};
