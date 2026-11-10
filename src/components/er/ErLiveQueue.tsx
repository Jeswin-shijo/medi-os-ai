import React, { useEffect, useMemo, useState } from 'react';
import { Ambulance, ClockAlert, Hospital, Plus, TriangleAlert, UserRound, type LucideIcon } from 'lucide-react';
import type { ErMode, ErVisit, TriageColour } from '../../types';
import { displayTime } from '../../utils/clinicDate';
import { COLOUR_LABEL, COLOUR_MEANING, MODE_LABEL, STATUS_LABEL, STATUS_SHORT, STATUS_TONE, TRIAGE_COLOURS, boardOrder, dueText, nextDeadline } from '../../utils/er';
import { useMediaQuery } from '../../hooks/useMediaQuery';

export type QueueFilter = 'all' | 'untriaged' | TriageColour;

const MODE_ICON: Record<ErMode, LucideIcon> = { 'walk-in': UserRound, ambulance: Ambulance, referred: Hospital };
/** Phones and narrow tablets show this many rows first. */
const SHORT_LIST = 8;
/** A deadline this close shows the amber clock. */
const SOON_MIN = 5;

interface ErLiveQueueProps {
  /** null while the board loads. */
  visits: ErVisit[] | null;
  error: string | null;
  onRetry(): void;
  complaintLabels: Record<string, string>;
  filter: QueueFilter;
  onFilter(next: QueueFilter): void;
  onOpen(visit: ErVisit): void;
  onViewAll(): void;
  /** Shown when this person may register arrivals. */
  onArrive?: () => void;
}

const ageSex = (v: ErVisit): string => {
  const sex = v.patientGender ? v.patientGender[0].toUpperCase() : '';
  if (v.patientAge === null && !sex) return '—';
  return `${v.patientAge ?? '?'} / ${sex || '?'}`;
};

/** The Overview's queue (mockup: "Live ER Patient Queue"): everyone in the ER, most urgent first; a row opens the visit. */
export const ErLiveQueue: React.FC<ErLiveQueueProps> = ({ visits, error, onRetry, complaintLabels, filter, onFilter, onOpen, onViewAll, onArrive }) => {
  // Deadlines pass with the clock, not only with data: re-check every 30 seconds.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const narrow = useMediaQuery('(max-width: 900px)');
  const [all, setAll] = useState(false);

  const sorted = useMemo(() => (visits ? [...visits].sort(boardOrder) : []), [visits]);
  const matches = (v: ErVisit, f: QueueFilter) => (f === 'all' ? true : f === 'untriaged' ? v.colour === null : v.colour === f);
  const countOf = (f: QueueFilter) => sorted.filter((v) => matches(v, f)).length;
  const shown = sorted.filter((v) => matches(v, filter));
  const rows = narrow && !all ? shown.slice(0, SHORT_LIST) : shown;
  const untriaged = countOf('untriaged');
  const chips: { id: QueueFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    ...TRIAGE_COLOURS.map((c) => ({ id: c as QueueFilter, label: COLOUR_MEANING[c] })),
    ...(untriaged > 0 || filter === 'untriaged' ? [{ id: 'untriaged' as QueueFilter, label: 'Not triaged' }] : [])
  ];

  return (
    <section className="medios-card bagent-card er-card er-lq" aria-label="Live ER patient queue">
      <div className="card-header-row">
        <h3 className="card-title">Live ER Patient Queue{visits ? ` (${visits.length})` : ''}</h3>
        <div className="er-card-actions">
          {onArrive && (
            <button type="button" className="btn-outline-blue btn-sm" onClick={onArrive}>
              <Plus size={14} aria-hidden="true" />
              New arrival
            </button>
          )}
          <button type="button" className="text-link" onClick={onViewAll}>
            View all
          </button>
        </div>
      </div>
      <div className="bagent-filters er-lq-chips" role="group" aria-label="Filter by triage colour">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`chip-btn er-chip${c.id !== 'all' ? ` is-${c.id}` : ''}${filter === c.id ? ' active' : ''}`}
            aria-pressed={filter === c.id}
            onClick={() => onFilter(c.id)}
          >
            {c.label} {visits ? `(${countOf(c.id)})` : ''}
          </button>
        ))}
      </div>
      {!visits ? (
        error ? (
          <p className="data-empty" role="alert">
            {error}{' '}
            <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
              Try again
            </button>
          </p>
        ) : (
          <p className="data-empty">Loading the ER queue…</p>
        )
      ) : shown.length === 0 ? (
        <p className="data-empty">{sorted.length ? 'Nobody in the ER at this colour.' : 'Nobody is in the ER. New arrivals show up here.'}</p>
      ) : (
        <>
          <div className="er-lq-scroll">
            <table className="er-lq-table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Patient</th>
                  <th scope="col" className="er-lq-age">
                    Age/Sex
                  </th>
                  <th scope="col">Chief complaint</th>
                  <th scope="col">Triage</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="er-lq-flag" aria-label="Deadline" />
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => {
                  const next = nextDeadline(v, now);
                  const soon = !v.overdue && next !== null && next.minutes >= 0 && next.minutes <= SOON_MIN;
                  const ModeIcon = MODE_ICON[v.mode];
                  const complaint = v.complaintText || complaintLabels[v.complaint] || v.complaint;
                  return (
                    <tr key={v.id} className={v.overdue ? 'is-late' : undefined} onClick={() => onOpen(v)}>
                      <td className="er-lq-time">{displayTime(new Date(v.arrivedAt))}</td>
                      <td className="er-lq-patient">
                        <button
                          type="button"
                          className="er-lq-open"
                          aria-label={`Open ${v.patientName}'s visit: ${v.colour ? COLOUR_LABEL[v.colour] : 'not triaged'}, ${STATUS_LABEL[v.status]}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpen(v);
                          }}
                        >
                          <ModeIcon size={15} strokeWidth={2} className={`er-lq-mode${v.colour ? ` is-${v.colour}` : ''}`} aria-hidden="true" data-tip={MODE_LABEL[v.mode]} />
                          <span className="er-lq-name" data-tip={`${v.patientName}${v.detailsPending ? ' · details pending' : ` · ${v.patientUhid}`} · ${ageSex(v)}`}>
                            {v.patientName}
                          </span>
                        </button>
                      </td>
                      <td className="er-lq-age">{ageSex(v)}</td>
                      <td className="er-lq-complaint">
                        <span>{complaint}</span>
                      </td>
                      <td>{v.colour ? <span className={`tri-tag is-${v.colour}`}>{COLOUR_LABEL[v.colour]}</span> : <span className="tri-tag is-none">Not yet</span>}</td>
                      <td>
                        <span className={`status-pill sm ${STATUS_TONE[v.status]} er-lq-status`}>{STATUS_SHORT[v.status]}</span>
                      </td>
                      <td className="er-lq-flag">
                        {v.overdue ? (
                          <span className="er-lq-late" role="img" aria-label={next ? `${next.label}: ${dueText(next.minutes)}` : 'Past the time target'} data-tip={next ? `${next.label}: ${dueText(next.minutes)}` : 'Past the time target'}>
                            <TriangleAlert size={15} strokeWidth={2.2} aria-hidden="true" />
                          </span>
                        ) : soon && next ? (
                          <span className="er-lq-soon" role="img" aria-label={`${next.label}: ${dueText(next.minutes)}`} data-tip={`${next.label}: ${dueText(next.minutes)}`}>
                            <ClockAlert size={15} strokeWidth={2.2} aria-hidden="true" />
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {narrow && shown.length > SHORT_LIST && (
            <div className="co-card-foot">
              <button type="button" className="text-link" aria-expanded={all} onClick={() => setAll((v) => !v)}>
                {all ? 'Show fewer' : `Show all ${shown.length}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
