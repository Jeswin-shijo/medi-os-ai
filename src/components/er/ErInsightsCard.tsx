import React, { useEffect, useState } from 'react';
import { Ambulance, BedDouble, ClipboardPlus, Siren, TriangleAlert, UserRound, type LucideIcon } from 'lucide-react';
import type { ErBoard, ErVisit } from '../../types';
import { durationText, minutesSince, minutesTo, nextDeadline, dueText } from '../../utils/er';

/** How many suggestions the card shows; the rest wait until these clear. */
const SHOWN = 4;

interface Insight {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  sub: string;
  action: string;
  run(): void;
}

interface ErInsightsCardProps {
  board: ErBoard | null;
  onOpen(visit: ErVisit): void;
  onTab(tab: 'flow' | 'bed'): void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * The mockup's "Agent Insights & Recommendations", worked out by fixed rules from the live board (no AI): missed
 * deadlines, red patients without a bay, triage and bed waits, unnamed patients and ambulances on the way. Each
 * suggestion's button opens what it is about.
 */
export const ErInsightsCard: React.FC<ErInsightsCardProps> = ({ board, onOpen, onTab }) => {
  // Waits grow with the clock, not only with data.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const visits = board?.visits ?? [];
  const all: Insight[] = [];
  const oldest = (list: ErVisit[], at: (v: ErVisit) => string) => [...list].sort((a, b) => at(a).localeCompare(at(b)))[0];

  const late = visits.filter((v) => v.overdue);
  if (late.length) {
    const worst = [...late].sort((a, b) => (nextDeadline(a, now)?.minutes ?? 0) - (nextDeadline(b, now)?.minutes ?? 0))[0];
    const next = nextDeadline(worst, now);
    all.push({
      key: 'late',
      icon: TriangleAlert,
      tone: 'var(--red-rose)',
      title: `${plural(late.length, 'patient', 'patients')} past a deadline`,
      sub: `${worst.patientName}${next ? ` · ${next.label} · ${dueText(next.minutes)}` : ''}`,
      action: 'Open',
      run: () => onOpen(worst)
    });
  }
  const redNoBay = visits.filter((v) => v.colour === 'red' && !v.bayId && v.status !== 'waiting-bed');
  if (redNoBay.length)
    all.push({
      key: 'red-bay',
      icon: Siren,
      tone: 'var(--tri-red)',
      title: `${plural(redNoBay.length, 'red patient has', 'red patients have')} no bay`,
      sub: 'Red is offered a resuscitation bay first',
      action: 'Assign',
      run: () => onOpen(redNoBay[0])
    });
  const triage = visits.filter((v) => v.status === 'waiting-triage');
  if (triage.length) {
    const first = oldest(triage, (v) => v.arrivedAt);
    all.push({
      key: 'triage',
      icon: ClipboardPlus,
      tone: 'var(--flow-blue)',
      title: `${plural(triage.length, 'patient', 'patients')} waiting for triage`,
      sub: `Longest ${durationText(minutesSince(first.arrivedAt, now))} · target 10 min`,
      action: 'Triage',
      run: () => onOpen(first)
    });
  }
  const bed = visits.filter((v) => v.status === 'waiting-bed');
  if (bed.length) {
    const first = oldest(bed, (v) => v.disposition?.at ?? v.arrivedAt);
    all.push({
      key: 'bed',
      icon: BedDouble,
      tone: 'var(--agent-bed)',
      title: `${plural(bed.length, 'patient', 'patients')} waiting for a bed`,
      sub: `Longest ${durationText(minutesSince(first.disposition?.at ?? first.arrivedAt, now))} since the admit decision`,
      action: 'View',
      run: () => onTab('bed')
    });
  }
  const unnamed = visits.filter((v) => v.detailsPending);
  if (unnamed.length)
    all.push({
      key: 'details',
      icon: UserRound,
      tone: 'var(--flow-amber)',
      title: `${plural(unnamed.length, 'patient needs', 'patients need')} details`,
      sub: 'Registered as an emergency; Fill in details clears the tag',
      action: 'Fill in',
      run: () => onOpen(unnamed[0])
    });
  const coming = (board?.expected ?? []).filter((x) => x.state === 'waiting').sort((a, b) => a.expectedAt.localeCompare(b.expectedAt));
  if (coming.length) {
    const eta = minutesTo(coming[0].expectedAt, now);
    all.push({
      key: 'expected',
      icon: Ambulance,
      tone: 'var(--flow-white)',
      title: `${plural(coming.length, 'patient', 'patients')} on the way`,
      sub: `${eta > 0 ? `Next in about ${eta} min` : 'Next due now'} · ${coming[0].complaint}`,
      action: 'View',
      run: () => onTab('flow')
    });
  }
  const shown = all.slice(0, SHOWN);

  return (
    <section className="medios-card bagent-card er-card er-inscard" aria-label="Agent insights and recommendations">
      <div className="card-header-row">
        <h3 className="card-title">Agent Insights & Recommendations</h3>
        <span className="er-rules-tag" data-tip="Worked out by fixed rules from the live ER board; no AI is involved">
          Rules
        </span>
      </div>
      {!board ? (
        <p className="data-empty">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">All clear: no missed deadlines, and nobody waiting for triage or a bed.</p>
      ) : (
        <ul className="er-ins">
          {shown.map((i) => (
            <li key={i.key} className="er-ins-row" style={{ '--kpi': i.tone } as React.CSSProperties}>
              <span className="er-ins-icon" aria-hidden="true">
                <i.icon size={18} strokeWidth={2} />
              </span>
              <span className="er-ins-text">
                <span className="er-ins-title">{i.title}</span>
                <span className="er-ins-sub">{i.sub}</span>
              </span>
              <button type="button" className="btn-primary btn-sm er-ins-btn" onClick={i.run} aria-label={`${i.action}: ${i.title}`}>
                {i.action}
              </button>
            </li>
          ))}
        </ul>
      )}
      {all.length > SHOWN && <p className="er-ins-more">{plural(all.length - SHOWN, 'more suggestion', 'more suggestions')} once these clear</p>}
    </section>
  );
};
