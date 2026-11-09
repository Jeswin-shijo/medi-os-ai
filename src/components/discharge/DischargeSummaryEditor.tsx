import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertTriangle, FileText, LockOpen, PenLine, Printer, Save, Sparkles } from 'lucide-react';
import { dischargeService } from '../../services';
import { ApiError, errorMessage } from '../../services/api';
import type { DischargeCourseSource, DischargeSummaryView } from '../../types';
import { dayAndTime } from '../../utils/beds';
import { canOrderDischarge } from '../../utils/discharge';
import { printSummary, summaryHeader } from '../../utils/dischargePrint';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

/** The longest text the server keeps in one section (or the course paragraph). */
const SECTION_MAX = 5000;
/** R38: the 409 code when the summary changed after the editor loaded it. */
const SUMMARY_CHANGED = 'SUMMARY_CHANGED';
const CHANGED_TEXT = 'This summary changed since you opened it. It has been reloaded: check it before signing.';

/** Section key to the text in its box; the course paragraph under `course`. */
type Texts = Record<string, string>;

/** A section's text as stored: the course paragraph lives apart from the sections. */
const stored = (s: DischargeSummaryView, key: string): string => (key === 'course' ? s.course.text : s.sections[key]) ?? '';
const textsOf = (s: DischargeSummaryView): Texts => Object.fromEntries(s.layout.map((i) => [i.key, stored(s, i.key)]));
/** The sections changed here and not saved yet. The server trims, so spaces at either end are no change. */
const changedKeys = (s: DischargeSummaryView, texts: Texts): string[] => s.layout.map((i) => i.key).filter((k) => (texts[k] ?? '').trim() !== stored(s, k).trim());
const labelOf = (s: DischargeSummaryView, key: string) => s.layout.find((i) => i.key === key)?.label ?? key;
/** "A", "A and B", "A, B and C". */
const listOf = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
/** A box tall enough for its text (about 80 characters a line), from 2 to 14 lines. */
const rowsFor = (text: string) => Math.min(14, Math.max(2, text.split('\n').reduce((n, line) => n + 1 + Math.floor(line.length / 80), 0)));

/**
 * The newer summary, with the unsaved text kept in the sections the server did not change meanwhile. A section changed
 * on both sides takes the server's text: the doctor reads it, and types again if they still want the change.
 */
function rebase(old: DischargeSummaryView, fresh: DischargeSummaryView, texts: Texts): { texts: Texts; kept: string[]; replaced: string[] } {
  const next = textsOf(fresh);
  const kept: string[] = [];
  const replaced: string[] = [];
  for (const key of changedKeys(old, texts)) {
    if (!(key in next)) continue;
    if (stored(fresh, key) === stored(old, key)) {
      next[key] = texts[key];
      kept.push(key);
    } else replaced.push(key);
  }
  return { texts: next, kept, replaced };
}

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
}

/**
 * The summary editor (design 4.4): one box per section of the kind, the course paragraph with where it came from and
 * Redraft, and Save, Sign, Edit and re-sign, and Print (A4). R38: it keeps the summary's `updatedAt` exactly as loaded
 * and sends it as `seen`; a save sends only the sections changed here. On 409 SUMMARY_CHANGED it loads the summary
 * again and says so, and never sends anything again by itself. Read only for those who cannot sign, once signed, and
 * after the patient has left.
 */
export const DischargeSummaryEditor: React.FC<DischargeSummaryEditorProps> = ({ orderId, patientName, role, orderOpen, onClose, onChanged }) => {
  const uid = useId();
  const [summary, setSummary] = useState<DischargeSummaryView | null>(null);
  const [texts, setTexts] = useState<Texts>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  /** What the doctor is told after a reload (R38). */
  const [notice, setNotice] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'unlock' | 'discard' | null>(null);
  /** Where the last refusal shows: beside Redraft, or above the footer. */
  const [errorAt, setErrorAt] = useState<'redraft' | 'footer'>('footer');
  const { busy, error, run } = useErAction();
  const bodyRef = useRef<HTMLDivElement>(null);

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

  /** Show what the server now holds, and let the panel or list read it again. */
  const commit = (next: DischargeSummaryView) => {
    setSummary(next);
    setTexts(textsOf(next));
    onChanged(next);
  };

  /**
   * Runs a change. On 409 the summary is loaded again (keeping unsaved text the server did not touch): for
   * SUMMARY_CHANGED the doctor is told and nothing is sent again; for another 409 (signed meanwhile, say) the server's
   * own message shows.
   */
  const guarded = async <T,>(old: DischargeSummaryView, mine: Texts, change: () => Promise<T>): Promise<T | null> => {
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
      const next = rebase(old, fresh, mine);
      setSummary(fresh);
      setTexts(next.texts);
      onChanged(fresh);
      if (!changed) throw err;
      const kept = next.kept.length ? ` Your changes to ${listOf(next.kept.map((k) => labelOf(fresh, k)))} are kept, not saved yet.` : '';
      const lost = next.replaced.length ? ` Your changes to ${listOf(next.replaced.map((k) => labelOf(fresh, k)))} were replaced by the newer text.` : '';
      setNotice(`${CHANGED_TEXT}${kept}${lost}`);
      return null;
    }
  };

  /** PUT the sections changed since `base` was loaded, with `seen` = its updatedAt. */
  const saveChanges = (base: DischargeSummaryView, mine: Texts) => {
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
    const [base, mine] = [summary, texts];
    setErrorAt('footer');
    setNotice(null);
    const saved = await run('save', () => guarded(base, mine, () => saveChanges(base, mine)));
    if (saved) commit(saved);
  };

  /** Sign what is on screen: unsaved changes are saved first, then that version is signed (its `seen`). */
  const sign = async () => {
    if (!summary) return;
    const [start, mine] = [summary, texts];
    setErrorAt('footer');
    setNotice(null);
    const result = await run('sign', async () => {
      let base = start;
      if (changedKeys(start, mine).length) {
        const saved = await guarded(start, mine, () => saveChanges(start, mine));
        if (!saved) return null;
        // The save stands even if the signature below is refused.
        commit(saved);
        base = saved;
      }
      return guarded(base, textsOf(base), () => dischargeService.signSummary(orderId, base.updatedAt));
    });
    if (result) commit(result);
  };

  /** Edit and re-sign: the signed version is kept and its document archived; the summary waits for a signature again. */
  const unlock = async () => {
    if (!summary) return;
    const base = summary;
    setConfirm(null);
    setErrorAt('footer');
    setNotice(null);
    const next = await run('unlock', () => guarded(base, textsOf(base), () => dischargeService.unlockSummary(orderId)));
    if (next) commit(next);
  };

  /** The course paragraph written again from the record (the AI, or the rules' template with the AI off). */
  const redraft = async () => {
    if (!summary) return;
    const [base, mine] = [summary, texts];
    setErrorAt('redraft');
    setNotice(null);
    const next = await run('redraft', () => guarded(base, mine, () => dischargeService.redraftCourse(orderId)));
    if (!next) return;
    // Unsaved text in the other sections stays; the course box takes the new paragraph, as asked.
    setSummary(next);
    setTexts({ ...rebase(base, next, mine).texts, course: stored(next, 'course') });
    onChanged(next);
  };

  const print = async () => {
    if (!summary) return;
    const shown = summary;
    setErrorAt('footer');
    await run('print', async () => printSummary(shown, await summaryHeader()));
  };

  /** Closing with unsaved changes asks first (Escape, the backdrop and the close button too). */
  const requestClose = () => {
    if (dirty.length) setConfirm('discard');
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
                    <div key={item.key} className={`dis-sum-section${dirty.includes(item.key) ? ' is-changed' : ''}`}>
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
                        {dirty.includes(item.key) && <span className="dis-sum-unsaved">Unsaved</span>}
                        {isCourse && canRedraft && (
                          <button type="button" className="btn-secondary btn-sm dis-sum-redraft" disabled={isBusy} onClick={() => void redraft()}>
                            <Sparkles size={13} aria-hidden="true" /> {busy === 'redraft' ? 'Redrafting…' : 'Redraft'}
                          </button>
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
      {error && errorAt === 'footer' && (
        <p className="er-error dis-sum-error" role="alert">
          {error}
        </p>
      )}
      <div className="modal-footer dis-sum-footer">
        {confirm === 'discard' ? (
          <>
            <span className="dis-sum-foot-text">Close without saving your changes?</span>
            <button type="button" className="btn-secondary" autoFocus onClick={() => setConfirm(null)}>
              Keep editing
            </button>
            <button type="button" className="btn-danger-soft" onClick={onClose}>
              Close without saving
            </button>
          </>
        ) : confirm === 'unlock' ? (
          <>
            <span className="dis-sum-foot-text">
              Edit and re-sign? The signed version is kept and its document archived. The patient cannot leave until it is signed again.
            </span>
            <button type="button" className="btn-secondary" autoFocus onClick={() => setConfirm(null)}>
              Not now
            </button>
            <button type="button" className="btn-primary" onClick={() => void unlock()}>
              <LockOpen size={15} aria-hidden="true" /> Edit and re-sign
            </button>
          </>
        ) : (
          <>
            {footText && <span className="dis-sum-foot-text">{footText}</span>}
            <button type="button" className="btn-secondary" disabled={!summary || isBusy || dirty.length > 0} onClick={() => void print()}>
              <Printer size={15} aria-hidden="true" /> {busy === 'print' ? 'Printing…' : 'Print'}
            </button>
            {canUnlock && (
              <button type="button" className="btn-secondary" disabled={isBusy} onClick={() => setConfirm('unlock')}>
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
          </>
        )}
      </div>
    </LabDialogShell>
  );
};
