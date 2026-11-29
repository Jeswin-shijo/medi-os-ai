import React, { useEffect, useRef, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SupportFeedbackView, SupportOverview } from '../../types';
import { tableMin } from '../../utils/layout';
import { BAND_TONE, ratingBand } from '../../utils/support';
import { RowTime } from '../agents/RowTime';
import { RecordFeedbackDialog } from './RecordFeedbackDialog';

const LOAD_MS = 250;
const DAYS = 30;
const LIMIT = 200;
const ASPECT_LABEL: Record<string, string> = { communication: 'Communication', staff: 'Staff', waiting: 'Waiting', facilities: 'Facilities' };

interface SupportFeedbackTabProps {
  version: number;
  /** After a change made here: reload the overview. */
  onChanged(): void;
  /** The overview's 7-day figures. */
  satisfaction: SupportOverview['satisfaction'] | null;
  /** "Complaint": open the ticket it made on Inquiries & Tickets. */
  onOpenTicket(ticketId: string): void;
}

/** Feedback & Complaints: the 7-day summary, the ratings of the last 30 days (a complaint links to its ticket) and Record feedback. */
export const SupportFeedbackTab: React.FC<SupportFeedbackTabProps> = ({ version, onChanged, satisfaction, onOpenTicket }) => {
  const [complaints, setComplaints] = useState(false);
  const [rows, setRows] = useState<SupportFeedbackView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [recording, setRecording] = useState(false);
  const seq = useRef(0);
  const loaded = useRef(false);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = window.setTimeout(
      () => {
        supportService
          .feedback({ days: DAYS, complaintsOnly: complaints, limit: LIMIT })
          .then((next) => {
            if (seq.current !== mine) return;
            loaded.current = true;
            setRows(next);
            setError(null);
          })
          .catch((err) => seq.current === mine && setError(errorMessage(err)));
      },
      loaded.current ? LOAD_MS : 0
    );
    return () => window.clearTimeout(timer);
  }, [complaints, version, tries]);

  const aspects = (satisfaction?.aspects ?? []).filter((a) => a.count > 0 && a.average !== null);
  const avg = satisfaction?.average ?? null;

  return (
    <div className="bagent-overview sup-body">
      <section className="medios-card bagent-card sup-summary" aria-label="Seven-day summary">
        <div className="card-header-row">
          <h3 className="card-title">Last 7 days</h3>
        </div>
        {!satisfaction || avg === null ? (
          <p className="data-empty">No ratings in the last 7 days.</p>
        ) : (
          <div className="sup-summary-body">
            <div>
              <span className="sup-summary-num">{avg.toFixed(1)}</span>
              <span className="er-sub"> / 5 average</span>
              <span className={`status-pill sm ${BAND_TONE[ratingBand(avg)]}`}>{ratingBand(avg)}</span>
            </div>
            <div className="er-sub">
              {satisfaction.count} {satisfaction.count === 1 ? 'rating' : 'ratings'}
            </div>
            {aspects.length > 0 && (
              <ul className="sup-aspects" aria-label="Average by aspect">
                {aspects.map((a) => (
                  <li key={a.key}>
                    <span className="er-sub">{ASPECT_LABEL[a.key] ?? a.label}</span> <strong>{(a.average ?? 0).toFixed(1)}</strong>
                    <span className="er-sub"> ({a.count})</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="medios-card bagent-card sup-feedback" aria-label="Feedback">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Feedback &amp; Complaints{rows ? ` (${rows.length})` : ''}</h3>
            <span className="bagent-hint">Last {DAYS} days, newest first</span>
          </div>
          <button type="button" className="btn-primary btn-sm" onClick={() => setRecording(true)}>
            <ThumbsUp size={14} aria-hidden="true" /> Record feedback
          </button>
        </div>
        <div className="bagent-filters sup-subfilters" role="group" aria-label="Show">
          <button type="button" className={`chip-btn${!complaints ? ' active' : ''}`} aria-pressed={!complaints} onClick={() => setComplaints(false)}>
            All
          </button>
          <button type="button" className={`chip-btn${complaints ? ' active' : ''}`} aria-pressed={complaints} onClick={() => setComplaints(true)}>
            Complaints only
          </button>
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
            <p className="data-empty">Loading the feedback…</p>
          )
        ) : rows.length === 0 ? (
          <p className="data-empty">{complaints ? 'No complaints in this period.' : 'No feedback yet.'}</p>
        ) : (
          <div className="table-scroll" style={tableMin(620)}>
            <table className="data-table er-table sup-table sup-static">
              <thead>
                <tr>
                  <th scope="col">When</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Rating</th>
                  <th scope="col">Comment</th>
                  <th scope="col">
                    <span className="sr-only">Complaint</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => {
                  const aspectText = Object.entries(f.aspects)
                    .map(([k, v]) => `${ASPECT_LABEL[k] ?? k} ${v}`)
                    .join(' · ');
                  return (
                    <tr key={f.id} className="sup-fb-row">
                      <td>
                        <RowTime iso={f.at} className="er-name" />
                        <span className="er-sub lab-block">{f.source === 'call' ? 'Check-up call' : 'Desk'}</span>
                      </td>
                      <td>
                        {f.patientName ? (
                          <>
                            <span className="er-name">{f.patientName}</span>
                            <span className="er-sub lab-block">{f.patientUhid}</span>
                          </>
                        ) : (
                          <span className="er-sub">Not named</span>
                        )}
                      </td>
                      <td>
                        <span className={`status-pill sm ${BAND_TONE[f.band]}`}>
                          {f.band} · {f.overall}/5
                        </span>
                        {aspectText && <span className="er-sub lab-block">{aspectText}</span>}
                      </td>
                      <td className="sup-comment">{f.comment || <span className="er-sub">No comment</span>}</td>
                      <td>
                        {f.complaint &&
                          (f.ticketId ? (
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => onOpenTicket(f.ticketId as string)}
                              aria-label={`Open the complaint ticket for ${f.patientName || 'this feedback'}`}
                            >
                              Complaint
                            </button>
                          ) : (
                            <span className="status-pill sm red">Complaint</span>
                          ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {recording && (
        <RecordFeedbackDialog
          onClose={() => setRecording(false)}
          onDone={() => {
            setTries((n) => n + 1);
            onChanged();
          }}
        />
      )}
    </div>
  );
};
