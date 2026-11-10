import React, { useEffect, useMemo, useState } from 'react';
import { BedDouble, ClipboardPlus, HeartPulse, Stethoscope, TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ErBoard, ErStatus, ErVisit } from '../../types';
import { COLOUR_LABEL, boardOrder, durationText, dueText, minutesSince, nextDeadline } from '../../utils/er';
import { ErExpectedArrivals } from './ErExpectedArrivals';

interface Lane {
  status: Exclude<ErStatus, 'left'>;
  title: string;
  icon: LucideIcon;
  tone: string;
  /** When the patient entered this stage. */
  since(v: ErVisit): string;
  hint: string;
}
const LANES: Lane[] = [
  { status: 'waiting-triage', title: 'Waiting for triage', icon: ClipboardPlus, tone: 'var(--flow-blue)', since: (v) => v.arrivedAt, hint: 'Triage within 10 min of arrival' },
  { status: 'waiting-doctor', title: 'Waiting for doctor', icon: Stethoscope, tone: 'var(--flow-amber)', since: (v) => v.triage?.at ?? v.arrivedAt, hint: "Seen within the colour's target" },
  { status: 'in-treatment', title: 'In treatment', icon: HeartPulse, tone: 'var(--agent-er)', since: (v) => v.doctorSeenAt ?? v.arrivedAt, hint: 'Seen by a doctor; pathways and tests run' },
  { status: 'waiting-bed', title: 'Waiting for a bed', icon: BedDouble, tone: 'var(--agent-bed)', since: (v) => v.disposition?.at ?? v.arrivedAt, hint: 'Admit decided; the Bed Agent is placing them' }
];

interface ErFlowTabProps {
  board: ErBoard | null;
  complaintLabels: Record<string, string>;
  onOpen(visit: ErVisit): void;
  canAdd: boolean;
  onChanged(): void;
}

/** Patient Flow: who is on the way, and every patient in the ER by stage, with how long they have been in it. */
export const ErFlowTab: React.FC<ErFlowTabProps> = ({ board, complaintLabels, onOpen, canAdd, onChanged }) => {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const sorted = useMemo(() => (board ? [...board.visits].sort(boardOrder) : []), [board]);

  return (
    <div className="bagent-overview er-body">
      <ErExpectedArrivals expected={board?.expected ?? []} canAdd={canAdd} onChanged={onChanged} />
      {!board ? (
        <div className="medios-card data-empty">Loading the ER…</div>
      ) : (
        <div className="er-lanes">
          {LANES.map((lane) => {
            const list = sorted.filter((v) => v.status === lane.status);
            return (
              <section key={lane.status} className="medios-card bagent-card er-card er-lane" style={{ '--kpi': lane.tone } as React.CSSProperties} aria-label={`${lane.title}: ${list.length}`}>
                <div className="er-lane-head">
                  <span className="er-lane-icon" aria-hidden="true">
                    <lane.icon size={18} strokeWidth={2} />
                  </span>
                  <span className="er-lane-titles">
                    <h3 className="card-title">
                      {lane.title} <span className="er-lane-count">{list.length}</span>
                    </h3>
                    <span className="bagent-hint">{lane.hint}</span>
                  </span>
                </div>
                {list.length === 0 ? (
                  <p className="data-empty">Nobody at this stage.</p>
                ) : (
                  <ul className="er-lane-list">
                    {list.map((v) => {
                      const next = nextDeadline(v, now);
                      return (
                        <li key={v.id}>
                          <button type="button" className={`er-lane-item${v.overdue ? ' is-late' : ''}`} onClick={() => onOpen(v)}>
                            <span className="er-lane-top">
                              {v.colour ? <span className={`tri-tag is-${v.colour}`}>{COLOUR_LABEL[v.colour]}</span> : <span className="tri-tag is-none">Not yet</span>}
                              <span className="er-lane-name">{v.patientName}</span>
                              <span className="er-lane-time">{durationText(minutesSince(lane.since(v), now))}</span>
                            </span>
                            <span className="er-lane-sub">
                              {v.complaintText || complaintLabels[v.complaint] || v.complaint}
                              {v.bayName ? ` · ${v.bayName}` : ''}
                            </span>
                            {(v.overdue || next) && (
                              <span className={v.overdue ? 'er-late' : 'er-left'}>
                                {v.overdue && <TriangleAlert size={13} aria-hidden="true" />}
                                {next ? `${next.label}: ${dueText(next.minutes)}` : 'Past the time target'}
                              </span>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
