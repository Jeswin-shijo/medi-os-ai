import React from 'react';
import { BriefcaseMedical, ClipboardPlus, ShieldPlus, Siren, UserRoundPlus, type LucideIcon } from 'lucide-react';
import type { ErOverview, TriageColour } from '../../types';
import { COLOUR_LABEL, COLOUR_MEANING, TRIAGE_COLOURS, targetText } from '../../utils/er';
import { RollingText } from '../common/RollingText';
import { MeterBar } from '../beds/charts/MeterBar';

const ICON: Record<TriageColour, LucideIcon> = {
  red: Siren,
  orange: BriefcaseMedical,
  yellow: ShieldPlus,
  green: ClipboardPlus
};

interface ErTriageCardsProps {
  overview: ErOverview;
  /** The queue's colour filter: the matching card shows as pressed. */
  filter: TriageColour | 'all';
  onFilter(next: TriageColour | 'all'): void;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * The mockup's row of five: one card per triage colour (how many are in the ER now, the doctor target, and today's
 * average wait for a doctor against it), then arrivals today by hour. A colour card filters the queue below.
 */
export const ErTriageCards: React.FC<ErTriageCardsProps> = ({ overview, filter, onFilter }) => {
  const hours = overview.performance.arrivalsByHour;
  const total = hours.reduce((a, b) => a + b, 0);
  const peak = Math.max(0, ...hours);
  const busiest = peak > 0 ? hours.indexOf(peak) : -1;
  const thisHour = new Date().getHours();

  return (
    <section className="er-tcards" aria-label="Patients by triage colour">
      {TRIAGE_COLOURS.map((c) => {
        const row = overview.colours.find((r) => r.colour === c);
        const count = row?.count ?? 0;
        const target = row?.targetMin ?? 0;
        const wait = row?.avgWaitMin ?? null;
        const tone = wait === null ? 'ok' : wait > target ? 'danger' : wait > target * 0.7 ? 'warn' : 'ok';
        const Icon = ICON[c];
        const pressed = filter === c;
        return (
          <button
            key={c}
            type="button"
            className={`er-tcard is-${c}${pressed ? ' is-on' : ''}`}
            aria-pressed={pressed}
            aria-label={`${COLOUR_MEANING[c]} (${COLOUR_LABEL[c]}): ${count} in the ER. ${pressed ? 'Showing only these in the queue; press to show everyone.' : 'Show only these in the queue.'}`}
            onClick={() => onFilter(pressed ? 'all' : c)}
          >
            <span className="er-tcard-in">
              <span className="er-tcard-tile" aria-hidden="true">
                <Icon size={24} strokeWidth={2} />
              </span>
              <span className="er-tcard-main">
                <RollingText value={count} className="er-tcard-count" />
                <span className="er-tcard-title">
                  {COLOUR_MEANING[c]} <span className="er-tcard-colour">({COLOUR_LABEL[c]})</span>
                </span>
                <span className="er-tcard-sub">Doctor within {targetText(target)}</span>
              </span>
              <span className="er-tcard-wait" data-tip="Average time from arrival to being seen by a doctor, today">
                <span className="er-tcard-wait-label">Avg wait</span>
                {wait === null ? (
                  <span className="er-tcard-wait-none">None seen yet</span>
                ) : (
                  <>
                    <span className={`er-tcard-wait-value is-${tone}`}>
                      {wait} <small>/ {target} min</small>
                    </span>
                    <MeterBar value={Math.min(wait, target)} max={target} tone={tone} label={`Average wait ${wait} of a ${target} minute target`} />
                  </>
                )}
              </span>
            </span>
          </button>
        );
      })}
      <div className="er-tcard is-arrivals">
        <span className="er-tcard-in">
          <span className="er-tcard-tile" aria-hidden="true">
            <UserRoundPlus size={24} strokeWidth={2} />
          </span>
          <span className="er-tcard-main">
            <RollingText value={total} className="er-tcard-count" />
            <span className="er-tcard-title">Arrivals today</span>
            <span className="er-tcard-sub">{busiest >= 0 ? `Busiest ${pad2(busiest)}:00 (${peak})` : 'None yet since midnight'}</span>
          </span>
          <span
            className="er-tcard-bars"
            role="img"
            aria-label={`Arrivals by hour since midnight: ${total} in all${busiest >= 0 ? `, the busiest hour ${pad2(busiest)}:00 with ${peak}` : ''}`}
          >
            {hours.map((n, h) => (
              <span key={h} className={`er-tcard-bar${h > thisHour ? ' is-later' : ''}`} data-tip={`${pad2(h)}:00 · ${n} ${n === 1 ? 'arrival' : 'arrivals'}`}>
                <span
                  style={{
                    height: `${n === 0 ? 0 : Math.max(14, (n / Math.max(peak, 1)) * 100)}%`
                  }}
                />
              </span>
            ))}
          </span>
        </span>
      </div>
    </section>
  );
};
