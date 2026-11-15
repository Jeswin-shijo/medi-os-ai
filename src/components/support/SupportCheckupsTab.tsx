import React, { useEffect, useRef, useState } from 'react';
import { supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CheckupRow, CheckupTab, SupportOverview } from '../../types';
import { displayDay } from '../../utils/clinicDate';
import { split, tableMin } from '../../utils/layout';
import { CHECKUP_RESULT_LABEL, CHECKUP_STATE_LABEL, CHECKUP_TAB_LABEL, checkupTabOf } from '../../utils/support';
import { RowTime } from '../agents/RowTime';
import { CheckupPanel } from './CheckupCallForm';

const LOAD_MS = 250;
const TABS = Object.keys(CHECKUP_TAB_LABEL) as CheckupTab[];
const RESULT_TONE = { fine: 'green', 'needs-doctor': 'orange', 'sent-to-er': 'red' } as const;
const STATE_TONE: Record<string, string> = { scheduled: 'gray', due: 'blue', calling: 'purple', completed: 'green', 'not-reached': 'gray', skipped: 'gray' };

const isTab = (v: string | null | undefined): v is CheckupTab => !!v && (TABS as string[]).includes(v);

interface SupportCheckupsTabProps {
  role: string;
  version: number;
  eventVersion: number;
  /** After a change made here: reload the overview. */
  onChanged(): void;
  /** The overview's figures: the counts of the lists it knows. */
  counts: SupportOverview['checkups'] | null;
  /** The list an insight opened the tab with; null when the tab was chosen by hand. */
  filter: string | null;
  /** A check-up another screen asked this page to open ("Open check-up"). */
  staged: string | null;
}

/**
 * Check-up Calls (layout A): the six lists with their counts, and the chosen check-up's call form beside the table.
 * To do, Needs doctor, Sent to ER and Coming up use the overview's counts; Done and Not reached show the length of
 * their list once it has been loaded (the overview has no figure for them).
 */
export const SupportCheckupsTab: React.FC<SupportCheckupsTabProps> = ({ role, version, eventVersion, onChanged, counts, filter, staged }) => {
  const [list, setList] = useState<CheckupTab>(isTab(filter) ? filter : 'to-do');
  const [rows, setRows] = useState<CheckupRow[] | null>(null);
  const [lengths, setLengths] = useState<Partial<Record<CheckupTab, number>>>({});
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(staged);
  const [focusTick, setFocusTick] = useState(() => (staged ? 1 : 0));
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const seq = useRef(0);
  const loaded = useRef(false);

  // A staged check-up opens on the list it is in.
  useEffect(() => {
    if (!staged) return;
    let alive = true;
    supportService
      .checkup(staged)
      .then((d) => alive && !isTab(filter) && setList(checkupTabOf(d)))
      .catch(() => {
        // The panel shows the error itself.
      });
    return () => {
      alive = false;
    };
    // Once, for the check-up the page opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staged]);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = window.setTimeout(
      () => {
        supportService
          .checkups(list)
          .then((next) => {
            if (seq.current !== mine) return;
            loaded.current = true;
            setRows(next);
            setLengths((l) => ({ ...l, [list]: next.length }));
            setError(null);
          })
          .catch((err) => seq.current === mine && setError(errorMessage(err)));
      },
      loaded.current ? LOAD_MS : 0
    );
    return () => window.clearTimeout(timer);
  }, [list, version, tries]);

  useEffect(() => {
    if (focusTick === 0) return;
    const frame = window.requestAnimationFrame(() => {
      if (window.matchMedia('(max-width: 1100px)').matches) panelRef.current?.scrollIntoView({ block: 'start' });
      headingRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusTick]);

  const countOf = (t: CheckupTab): number | undefined =>
    t === 'to-do'
      ? counts?.due
      : t === 'needs-doctor'
        ? counts?.needsDoctor
        : t === 'sent-to-er'
          ? counts?.sentToEr
          : t === 'coming-up'
            ? counts?.comingUp
            : lengths[t];
  const choose = (t: CheckupTab) => {
    if (t === list) return;
    setRows(null);
    setError(null);
    setList(t);
  };
  const select = (id: string) => {
    setSelectedId(id);
    setFocusTick((n) => n + 1);
  };

  return (
    <div className="bagent-overview sup-body">
      <div className="split er-split" style={split('minmax(340px, 480px)')}>
        <section className="medios-card bagent-card sup-tickets" aria-label="Check-up calls">
          <div className="card-header-row">
            <div className="bagent-title-group">
              <h3 className="card-title">Check-up Calls{rows ? ` (${rows.length})` : ''}</h3>
              <span className="bagent-hint">{CHECKUP_TAB_LABEL[list]}</span>
            </div>
          </div>
          <div className="bagent-filters sup-subfilters" role="group" aria-label="Check-up lists">
            {TABS.map((t) => {
              const n = countOf(t);
              return (
                <button key={t} type="button" className={`chip-btn${list === t ? ' active' : ''}`} aria-pressed={list === t} onClick={() => choose(t)}>
                  {CHECKUP_TAB_LABEL[t]}
                  {n !== undefined ? ` (${n})` : ''}
                </button>
              );
            })}
          </div>
          {rows && error && (
            <p className="er-error" role="alert">
              Showing the list as last loaded. {error}
            </p>
          )}
          {!rows ? (
            error ? (
              <p className="data-empty" role="alert">
                {error}{' '}
                <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
                  Try again
                </button>
              </p>
            ) : (
              <p className="data-empty">Loading the check-ups…</p>
            )
          ) : rows.length === 0 ? (
            <p className="data-empty">No check-up calls in {CHECKUP_TAB_LABEL[list]}.</p>
          ) : (
            <div className="table-scroll" style={tableMin(420)}>
              <table className="data-table er-table sup-table">
                <thead>
                  <tr>
                    <th scope="col">Check-up</th>
                    <th scope="col">Patient</th>
                    <th scope="col">Due</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const selected = r.id === selectedId;
                    const text =
                      r.state === 'completed' && r.result ? (r.reviewed ? 'Reviewed' : CHECKUP_RESULT_LABEL[r.result]) : CHECKUP_STATE_LABEL[r.state];
                    const tone = r.state === 'completed' && r.result ? (r.reviewed ? 'green' : RESULT_TONE[r.result]) : (STATE_TONE[r.state] ?? 'gray');
                    return (
                      <tr key={r.id} className={`er-row${selected ? ' selected' : ''}`} onClick={() => select(r.id)}>
                        <td>
                          <button
                            type="button"
                            className="er-select"
                            aria-pressed={selected}
                            onClick={(e) => {
                              e.stopPropagation();
                              select(r.id);
                            }}
                          >
                            <span className="er-name">{r.number}</span>
                            <span className="er-sub">{r.group === 'cardiac' ? 'Cardiac' : 'General'}</span>
                          </button>
                        </td>
                        <td>
                          <span className="er-name">{r.patientName}</span>
                          <span className="er-sub lab-block">{r.patientUhid}</span>
                        </td>
                        <td>
                          {displayDay(r.dueDay)}
                          {r.tries > 0 && <span className="er-sub lab-block">Tried {r.tries}×</span>}
                          {r.state === 'completed' && r.at && <RowTime iso={r.at} className="er-sub" />}
                        </td>
                        <td>
                          <span className={`status-pill sm ${tone}`}>{text}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <CheckupPanel
          checkupId={selectedId}
          role={role}
          version={eventVersion}
          onChanged={() => {
            setTries((n) => n + 1);
            onChanged();
          }}
          panelRef={panelRef}
          headingRef={headingRef}
        />
      </div>
    </div>
  );
};
