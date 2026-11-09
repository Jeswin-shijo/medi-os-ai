import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, FileText, LockOpen, PenLine, Printer, Save, Sparkles } from 'lucide-react';
import { dischargeService } from '../../services';
import { ApiError, errorMessage } from '../../services/api';
import type { DischargeCourseSource, DischargeSummaryView } from '../../types';
import { dayAndTime } from '../../utils/beds';
import { canOrderDischarge } from '../../utils/discharge';
import { printSummary, summaryHeader } from '../../utils/dischargePrint';
import { CHANGED_TEXT, adoptVersion, changedKeys, rowsFor, stored, textsOf, type SummaryTexts } from '../../utils/dischargeSummary';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

/** The longest text the server keeps in one section (or the course paragraph). */
const SECTION_MAX = 5000;
/** R38: the 409 code when the summary changed after the editor loaded it. */
const SUMMARY_CHANGED = 'SUMMARY_CHANGED';

/** Where the course paragraph came from (R40): SAMPLE only for the AI's canned sample; the rules' template is never called AI. */
const CourseSource: React.FC<{ source?: DischargeCourseSource }> = ({ source }) => {
  if (source === 'ai-sample') return <span className="status-pill sm purple">SAMPLE</span>;
  if (source === 'ai') return <span className="status-pill sm purple">AI draft</span>;
  if (source === 'staff') return <span className="er-hint">Written by hand</span>;
  if (source === 'rules') return <span className="er-hint">From the record</span>;
  return null;
};

interface DischargeSummaryEditorProps {
  orderId: string;
  patientName: string;
  role: string;
  /** The order is still in progress: the summary can be edited, signed, and unlocked again. */
  orderOpen: boolean;
  onClose(): void;
  /** After a save, a signature, an unlock, a redraft or a reload: the panel or the list reads it again. */
  onChanged(summary: DischargeSummaryView): void;
  /** A refusal other than SUMMARY_CHANGED (the order cancelled, or the patient gone, say): the opener checks the order. */
  onRefused?(): void;
}

/**
 * The summary editor (design 4.4): one box per section of the kind, the course paragraph with where it came from and
 * Redraft, and Save, Sign, Edit and re-sign, and Print (A4). R38: it keeps the summary's `updatedAt` exactly as loaded
 * and sends it as `seen`; a save sends only the sections changed here. R62: every newer version it takes in goes
 * through `adopt`, which tags and names whatever changed beyond the action's own sections, so nothing changes unseen;
 * on 409 SUMMARY_CHANGED it loads the summary again, says so, and sends nothing again by itself. Read only for those
 * who cannot sign, once signed, and after the patient has left.
 */
export const DischargeSummaryEditor: React.FC<DischargeSummaryEditorProps> = ({ orderId, patientName, role, orderOpen, onClose, onChanged, onRefused }) => {
  const uid = useId();
  const [summary, setSummary] = useState<DischargeSummaryView | null>(null);
  const [texts, setTexts] = useState<SummaryTexts>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  /** What the doctor is told after taking in a version they had not seen (R38, R62). */
  const [notice, setNotice] = useState<string | null>(null);
  /** The sections that version changed: tagged Changed, as "Unsaved" tags the doctor's own (M4). */
  const [serverChanged, setServerChanged] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<'unlock' | 'discard' | null>(null);
  /** Where the last refusal shows: beside Redraft, or above the footer. */
  const [errorAt, setErrorAt] = useState<'redraft' | 'footer'>('footer');
  const { busy, error, run } = useErAction();
  const bodyRef = useRef<HTMLDivElement>(null);
  const unlockRef = useRef<HTMLButtonElement>(null);
  /** What had focus when an inline confirm opened: it gets it back when the confirm is dismissed (M5). */
  const confirmOpener = useRef<HTMLElement | null>(null);

  // The summary exists before this opens (the panel offers it only then), so this read never starts a draft by itself.
  useEffect(() => {
    let alive = true;
    dischargeService
      .summary(orderId)
      .then((s) => {
        if (!alive) return;
        setSummary(s);
        setTexts(textsOf(s));
        setLoadError(null);
      })
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [orderId, tries]);

  // Focus moves into the dialog once the summary shows (the shell found nothing to focus while it loaded).
  const loaded = !!summary;
  useEffect(() => {
    const body = bodyRef.current;
    if (loaded && body && !body.closest('[role="dialog"]')?.contains(document.activeElement)) body.focus({ preventScroll: true });
  }, [loaded]);

  const canSign = canOrderDischarge(role);
  const signed = !!summary?.signedAt;
  const archived = !!summary?.archivedAt;
  const editable = !!summary && canSign && orderOpen && !signed && !archived;

  // Signing, or Edit and re-sign, swaps the boxes for the text (or back): start again from the top.
  useEffect(() => {
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  }, [editable]);

  const canUnlock = !!summary && canSign && orderOpen && signed && !archived;
  // R40: a paragraph staff wrote is theirs; the server refuses to redraft it (409, its message shown beside Redraft).
  const canRedraft = editable && summary?.course.source !== 'staff';
  const dirty = summary && editable ? changedKeys(summary, texts) : [];
  const isBusy = busy !== null;
  const focusBody = () => window.requestAnimationFrame(() => bodyRef.current?.focus({ preventScroll: true }));

  /**
   * R62, the one way a server version replaces the one on screen. `old` is the version the doctor was looking at and
   * `mine` their boxes; `target` names the sections the action itself changes. Anything else that differs is tagged
   * Changed and named in the notice (with what became of the doctor's typing); `force` says so even when no text
   * differs (the server reported SUMMARY_CHANGED). True when the doctor was told.
   */
  const adopt = (old: DischargeSummaryView, fresh: DischargeSummaryView, mine: SummaryTexts, { target = [] as readonly string[], force = false } = {}): boolean => {
    const taken = adoptVersion(old, fresh, mine, target);
    const told = taken.notice ?? (force ? CHANGED_TEXT : null);
    setSummary(fresh);
    setTexts(taken.texts);
    setServerChanged(taken.changed);
    if (told) setNotice(told);
    onChanged(fresh);
    return told !== null;
  };

  /**
   * Runs a change. On 409 the summary is loaded again and taken in through `adopt`: for SUMMARY_CHANGED the doctor is
   * told and nothing is sent again; for another 409 (signed meanwhile, the order closed) the doctor is told what changed,
   * the opener checks the order, and the server's own message shows.
   */
  const guarded = async <T,>(old: DischargeSummaryView, mine: SummaryTexts, change: () => Promise<T>): Promise<T | null> => {
    try {
      return await change();
    } catch (err) {
      if (!(err instanceof ApiError) || err.status !== 409) throw err;
      const changed = err.code === SUMMARY_CHANGED;
      let fresh: DischargeSummaryView;
      try {
        fresh = await dischargeService.summary(orderId);
      } catch {
        if (changed) throw new Error('This summary changed since you opened it, and it could not be loaded again. Close it and open it again.');
        throw err;
      }
      adopt(old, fresh, mine, { force: changed });
      if (changed) return null;
      onRefused?.();
      throw err;
    }
  };

  /** PUT the sections changed since `base` was loaded, with `seen` = its updatedAt. */
  const saveChanges = (base: DischargeSummaryView, mine: SummaryTexts) => {
    const sections: Record<string, string> = {};
    let course: string | undefined;
    for (const key of changedKeys(base, mine)) {
      if (key === 'course') course = mine[key];
      else sections[key] = mine[key];
    }
    return dischargeService.saveSummary(orderId, {
      ...(Object.keys(sections).length ? { sections } : {}),
      ...(course !== undefined ? { course } : {}),
      seen: base.updatedAt
    });
  };

  const save = async () => {
    if (!summary || !dirty.length) return;
    const [base, mine, own] = [summary, texts, dirty];
    setErrorAt('footer');
    setNotice(null);
    const saved = await run('save', () => guarded(base, mine, () => saveChanges(base, mine)));
    // The save's own sections are its answer; anything else that differs (a refresh landing with it) is news.
    if (saved) adopt(base, saved, mine, { target: own });
  };

  /**
   * Sign. Unsaved changes are saved first (against the loaded `seen`). The save's answer is then compared with the
   * boxes on screen: if any section differs (the record refreshed one between the save and its answer, I2), the newer
   * text is shown, tagged and named, and nothing is signed: the doctor reads it and presses Sign again. Otherwise the
   * signature carries that version's `updatedAt` as `seen`, so the server refuses (409) if anything changed since. That
   * is how a doctor signs only the text they had on screen.
   */
  const sign = async () => {
    if (!summary) return;
    const [start, mine, own] = [summary, texts, dirty];
    setErrorAt('footer');
    setNotice(null);
    const result = await run('sign', async () => {
      let base = start;
      if (own.length) {
        const saved = await guarded(start, mine, () => saveChanges(start, mine));
        if (!saved) return null;
        // The save stands even if nothing is signed below.
        const unseen = changedKeys(saved, mine).length > 0;
        adopt(start, saved, mine, { target: own, force: unseen });
        if (unseen) return null;
        base = saved;
      }
      const signedVersion = await guarded(base, textsOf(base), () => dischargeService.signSummary(orderId, base.updatedAt));
      return signedVersion ? { base, signedVersion } : null;
    });
    if (!result) return;
    adopt(result.base, result.signedVersion, textsOf(result.base));
    // Sign has gone with the boxes: focus waits on the dialog.
    focusBody();
  };

  /** Edit and re-sign: the signed version is kept and its document archived; the summary waits for a signature again. */
  const unlock = async () => {
    if (!summary) return;
    const base = summary;
    setConfirm(null);
    setErrorAt('footer');
    setNotice(null);
    const next = await run('unlock', () => guarded(base, textsOf(base), () => dischargeService.unlockSummary(orderId)));
    if (next) adopt(base, next, textsOf(base));
    focusBody();
  };

  /**
   * The course paragraph written again from the record (the AI, or the rules' template with the AI off). The route
   * takes no `seen`, so its answer may hold someone else's change too: it is taken in through `adopt` with `course` as
   * the target, so any other difference is tagged and named, and the doctor's untouched typing stays.
   */
  const redraft = async () => {
    if (!summary) return;
    const [base, mine] = [summary, texts];
    setErrorAt('redraft');
    setNotice(null);
    const next = await run('redraft', () => guarded(base, mine, () => dischargeService.redraftCourse(orderId)));
    if (next) adopt(base, next, mine, { target: ['course'] });
  };

  /** An inline confirm opens; dismissing it gives focus back to what opened it (M5). */
  const openConfirm = (kind: 'unlock' | 'discard') => {
    confirmOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setConfirm(kind);
  };
  const dismissConfirm = () => {
    const kind = confirm;
    setConfirm(null);
    window.requestAnimationFrame(() => {
      // Edit and re-sign comes back as a new button; anything else (the close button, a box) stayed where it was.
      const back = kind === 'unlock' ? unlockRef.current : confirmOpener.current;
      (back?.isConnected ? back : bodyRef.current)?.focus({ preventScroll: true });
    });
  };

  const print = async () => {
    if (!summary) return;
    const shown = summary;
    setErrorAt('footer');
    await run('print', async () => printSummary(shown, await summaryHeader()));
  };

  /** Closing with unsaved changes asks first (Escape, the backdrop and the close button too). */
  const requestClose = () => {
    if (dirty.length) openConfirm('discard');
    else onClose();
  };

  const state = !summary ? null : archived ? { label: 'Archived', tone: 'gray' } : signed ? { label: 'Signed', tone: 'green' } : summary.reopened ? { label: 'Re-opened', tone: 'orange' } : { label: 'Draft', tone: 'orange' };
  const earlier = summary?.versionCount ? ` · ${summary.versionCount === 1 ? 'one earlier signed version' : `${summary.versionCount} earlier signed versions`} kept` : '';
  const facts = !summary
    ? ''
    : archived
      ? `Archived ${dayAndTime(summary.archivedAt!)}: the order was cancelled after it was signed.`
      : signed
        ? `Signed by ${summary.signedBy?.name ?? 'a doctor'}, ${dayAndTime(summary.signedAt!)}${earlier}`
        : `Drafted ${dayAndTime(summary.draftedAt)}${earlier}`;
  const footText = editable
    ? dirty.length
      ? `Unsaved changes in ${dirty.length === 1 ? 'one section' : `${dirty.length} sections`}.`
      : "Signing locks it and saves it to the patient's Documents."
    : summary && !signed && !archived
      ? canSign
        ? 'The order is closed: the summary can no longer be changed.'
        : 'A doctor signs it.'
      : '';

  return (
    <LabDialogShell title={summary?.title ?? 'Discharge summary'} icon={<FileText size={18} color="var(--blue-text)" aria-hidden="true" />} busy={isBusy} onClose={requestClose} className="dis-sum-dialog">
      <div ref={bodyRef} tabIndex={-1} className="modal-body admit-body dis-sum-body">
        {!summary ? (
          loadError ? (
            <div role="alert" className="data-empty">
              <p>{loadError}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
                Try again
              </button>
            </div>
          ) : (
            <p className="data-empty" role="status">
              Loading the summary…
            </p>
          )
        ) : (
          <>
            <div className="admit-patient dis-sum-head">
              <div>
                <div className="admit-patient-name">{patientName}</div>
                <div className="admit-patient-detail">{facts}</div>
              </div>
              {state && <span className={`status-pill sm ${state.tone}`}>{state.label}</span>}
            </div>
            {editable ? (
              <div className="dis-sum-sections">
                {summary.layout.map((item) => {
                  const id = `${uid}-${item.key}`;
                  const value = texts[item.key] ?? '';
                  const isCourse = item.key === 'course';
                  return (
                    <div key={item.key} className={`dis-sum-section${dirty.includes(item.key) ? ' is-changed' : ''}${serverChanged.includes(item.key) ? ' is-server-changed' : ''}`}>
                      <div className="dis-sum-label">
                        <label htmlFor={id} className="form-label">
                          {item.label}
                        </label>
                        {isCourse && <CourseSource source={summary.course.source} />}
                        {!isCourse && summary.edited.includes(item.key) && (
                          <span className="er-hint" data-tip="Changed by hand: it no longer follows the record">
                            Edited
                          </span>
                        )}
                        {item.key === 'note' && <span className="er-hint">Never sent to the AI</span>}
                        {serverChanged.includes(item.key) && <span className="dis-sum-changed">Changed</span>}
                        {dirty.includes(item.key) && <span className="dis-sum-unsaved">Unsaved</span>}
                        {isCourse && canRedraft && (
                          <span className="dis-sum-redraft">
                            {/* M3: a new draft would replace the doctor's own typing in this box. */}
                            {dirty.includes('course') && <span className="er-hint">Save or undo your edit to redraft</span>}
                            <button type="button" className="btn-secondary btn-sm" disabled={isBusy || dirty.includes('course')} onClick={() => void redraft()}>
                              <Sparkles size={13} aria-hidden="true" /> {busy === 'redraft' ? 'Redrafting…' : 'Redraft'}
                            </button>
                          </span>
                        )}
                      </div>
                      <textarea
                        id={id}
                        className="input-field dis-sum-text"
                        rows={rowsFor(value)}
                        maxLength={SECTION_MAX}
                        value={value}
                        readOnly={isBusy}
                        onChange={(e) => setTexts((t) => ({ ...t, [item.key]: e.target.value }))}
                      />
                      {isCourse && error && errorAt === 'redraft' && (
                        <p className="er-error" role="alert">
                          {error}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="dis-sum-read">
                {summary.layout.map((item) => {
                  const text = stored(summary, item.key).trim();
                  if (!text) return null;
                  return (
                    <section key={item.key} className="dis-sum-read-section">
                      <h4 className="dis-sum-read-title">
                        {item.label}
                        {item.key === 'course' && <CourseSource source={summary.course.source} />}
                        {serverChanged.includes(item.key) && <span className="dis-sum-changed">Changed</span>}
                      </h4>
                      <p className="dis-sum-read-text">{text}</p>
                    </section>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
      {/* Outside the scrolling sections, so it shows wherever the doctor had scrolled to. */}
      {notice && (
        <div className="admit-notice is-warn dis-sum-notice" role="alert">
          <AlertTriangle size={16} aria-hidden="true" />
          <div className="admit-notice-body">
            <p>{notice}</p>
          </div>
        </div>
      )}
      {/* A refused Redraft shows beside Redraft while the boxes show; once they are gone (signed, or the order closed meanwhile), here (W-M4). */}
      {error && (errorAt === 'footer' || !editable) && (
        <p className="er-error dis-sum-error" role="alert">
          {error}
        </p>
      )}
      <div className="modal-footer dis-sum-footer">
        {/* Each set is keyed, so a confirm mounts fresh (its autoFocus takes) instead of reusing the buttons it replaces. */}
        {confirm === 'discard' ? (
          <React.Fragment key="discard">
            <span className="dis-sum-foot-text">Close without saving your changes?</span>
            <button type="button" className="btn-secondary" autoFocus onClick={dismissConfirm}>
              Keep editing
            </button>
            <button type="button" className="btn-danger-soft" onClick={onClose}>
              Close without saving
            </button>
          </React.Fragment>
        ) : confirm === 'unlock' ? (
          <React.Fragment key="unlock">
            <span className="dis-sum-foot-text">
              Edit and re-sign? The signed version is kept and its document archived. The patient cannot leave until it is signed again.
            </span>
            <button type="button" className="btn-secondary" autoFocus onClick={dismissConfirm}>
              Not now
            </button>
            <button type="button" className="btn-primary" onClick={() => void unlock()}>
              <LockOpen size={15} aria-hidden="true" /> Edit and re-sign
            </button>
          </React.Fragment>
        ) : (
          <React.Fragment key="actions">
            {footText && <span className="dis-sum-foot-text">{footText}</span>}
            <button type="button" className="btn-secondary" disabled={!summary || isBusy || dirty.length > 0} onClick={() => void print()}>
              <Printer size={15} aria-hidden="true" /> {busy === 'print' ? 'Printing…' : 'Print'}
            </button>
            {canUnlock && (
              <button ref={unlockRef} type="button" className="btn-secondary" disabled={isBusy} onClick={() => openConfirm('unlock')}>
                <LockOpen size={15} aria-hidden="true" /> {busy === 'unlock' ? 'Unlocking…' : 'Edit and re-sign'}
              </button>
            )}
            {editable ? (
              <>
                <button type="button" className="btn-secondary" disabled={isBusy || !dirty.length} onClick={() => void save()}>
                  <Save size={15} aria-hidden="true" /> {busy === 'save' ? 'Saving…' : 'Save'}
                </button>
                <button type="button" className="btn-primary" disabled={isBusy} onClick={() => void sign()}>
                  <PenLine size={15} aria-hidden="true" /> {busy === 'sign' ? 'Signing…' : dirty.length ? 'Save and sign' : 'Sign'}
                </button>
              </>
            ) : (
              <button type="button" className="btn-secondary" onClick={onClose}>
                Close
              </button>
            )}
          </React.Fragment>
        )}
      </div>
    </LabDialogShell>
  );
};
