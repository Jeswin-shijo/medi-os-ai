import type { DischargeSummaryView } from '../types';

// The summary editor's pure helpers (R38, R62): what is stored, what the doctor changed, and how a newer server version
// is taken in without anything changing unseen.

/** Section key to the text in its box; the course paragraph under `course`. */
export type SummaryTexts = Record<string, string>;

/** What the doctor is told whenever the editor takes in a version they had not seen. */
export const CHANGED_TEXT = 'This summary changed since you opened it. It has been reloaded: check it before signing.';

/** A section's text as stored: the course paragraph lives apart from the sections. */
export const stored = (s: DischargeSummaryView, key: string): string => (key === 'course' ? s.course.text : s.sections[key]) ?? '';

/** Every box's text, from a version of the summary. */
export const textsOf = (s: DischargeSummaryView): SummaryTexts => Object.fromEntries(s.layout.map((i) => [i.key, stored(s, i.key)]));

/** The sections whose text on screen differs from `s`. The server trims, so spaces at either end are no change. */
export const changedKeys = (s: DischargeSummaryView, texts: SummaryTexts): string[] => s.layout.map((i) => i.key).filter((k) => (texts[k] ?? '').trim() !== stored(s, k).trim());

/** The sections whose stored text differs between two versions (the same trimming as `changedKeys`). */
export const differingKeys = (a: DischargeSummaryView, b: DischargeSummaryView): string[] => b.layout.map((i) => i.key).filter((k) => stored(a, k).trim() !== stored(b, k).trim());

export const labelOf = (s: DischargeSummaryView, key: string): string => s.layout.find((i) => i.key === key)?.label ?? key;

/** "A", "A and B", "A, B and C". */
export const listOf = (items: string[]): string => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);

/** A box tall enough for its text (about 80 characters a line), from 2 to 14 lines. */
export const rowsFor = (text: string): number => Math.min(14, Math.max(2, text.split('\n').reduce((n, line) => n + 1 + Math.floor(line.length / 80), 0)));

/**
 * The newer version `fresh`, with the unsaved text kept in the sections the server did not change since `old`. A
 * section changed on both sides takes the server's text: the doctor reads it, and types again if they still want it.
 */
export function rebase(old: DischargeSummaryView, fresh: DischargeSummaryView, texts: SummaryTexts): { texts: SummaryTexts; kept: string[]; replaced: string[] } {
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

/** How the editor takes in a version from the server: the boxes' text, the sections to tag Changed, and what to say. */
export interface AdoptedVersion {
  texts: SummaryTexts;
  /** Sections whose text the server changed, other than the ones the action itself set out to change. */
  changed: string[];
  /** The CHANGED notice, naming what changed and what happened to the doctor's typing; null when nothing changed unseen. */
  notice: string | null;
}

/**
 * R62: take in `fresh` in place of `old` (the version the doctor was looking at), with their unsaved `texts`. `target`
 * names the sections the action itself changes (a save's own sections, Redraft's `course`): a difference there is the
 * action's answer, not news. Any other difference, or typing of the doctor's that the newer text replaced, is named in
 * the notice, so a version is never taken in silently.
 */
export function adoptVersion(old: DischargeSummaryView, fresh: DischargeSummaryView, texts: SummaryTexts, target: readonly string[] = []): AdoptedVersion {
  const { texts: next, kept, replaced } = rebase(old, fresh, texts);
  const lost = replaced.filter((k) => !target.includes(k));
  const changed = differingKeys(old, fresh).filter((k) => !target.includes(k));
  if (!changed.length && !lost.length) return { texts: next, changed, notice: null };
  const names = (keys: string[]) => listOf(keys.map((k) => labelOf(fresh, k)));
  const newer = changed.filter((k) => !lost.includes(k));
  const notice = [
    CHANGED_TEXT,
    newer.length ? `Newer text in ${names(newer)}, marked Changed.` : '',
    lost.length ? `Your changes to ${names(lost)} were replaced by the newer text, marked Changed.` : '',
    kept.length ? `Your changes to ${names(kept)} are kept, not saved yet.` : ''
  ]
    .filter(Boolean)
    .join(' ');
  return { texts: next, changed, notice };
}
