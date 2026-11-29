import React from 'react';
import { ArrowDown, ArrowUp, Minus, type LucideIcon } from 'lucide-react';
import type { StatCardData } from '../../types';
import { RollingText } from '../common/RollingText';
import { Sparkline } from './charts/Sparkline';

/** From this many percent the trend shows the change as a count instead. */
const ABSOLUTE_FROM = 300;

export type StatTone ='green' | 'purple' | 'red' | 'amber' | 'blue' | 'sky' | 'indigo' | 'slate';

interface StatCardProps {
  icon: LucideIcon;
  tone: StatTone;
  title: string;
  data: StatCardData;
  /** Whether a rise is good news (green). False for occupied and cleaning, where a rise is bad (red). */
  goodWhenUp?: boolean;
  /** Shown in place of the number, such as "—" for a figure with no data yet. Existing cards leave it out. */
  display?: string;
  /** Written after the number, such as "min" or "%". */
  unit?: string;
}

/**
 * A bed figure: a big tinted icon tile, the number (rolling when it changes) with "/ total", the change against
 * the same hour yesterday, the last 24 hours as a sparkline, and one line underneath.
 */
export const StatCard: React.FC<StatCardProps> = ({ icon: Icon, tone, title, data, goodWhenUp = true, display, unit }) => {
  const { value, total, trendPct, spark, note } = data;
  const known = spark.filter((p): p is number => p !== null);
  const sparkLabel =
    known.length >= 2 ? `${title}, last 24 hours: from ${known[0]} to ${known[known.length - 1]}` : `${title}, last 24 hours`;

  let trend: React.ReactNode = null;
  if (trendPct !== null) {
    const direction = trendPct > 0 ? 'up' : trendPct < 0 ? 'down' : 'flat';
    const mood = direction === 'flat' ? 'is-flat' : (direction === 'up') === goodWhenUp ? 'is-good' : 'is-bad';
    const Arrow = direction === 'up' ? ArrowUp : direction === 'down' ? ArrowDown : Minus;
    // Against a near-empty yesterday a percentage says nothing (2 to 669 is "+33350%"): show how many more instead.
    const now = typeof value === 'number' ? value : Number(value);
    const before = Number.isFinite(now) && trendPct > -100 ? now / (1 + trendPct / 100) : NaN;
    const absolute = Math.abs(trendPct) >= ABSOLUTE_FROM && Number.isFinite(before);
    const delta = absolute ? Math.round(now - before) : 0;
    const shown = absolute ? `${delta > 0 ? '+' : '−'}${Math.abs(delta)}` : `${Math.abs(trendPct)}%`;
    const spoken =
      direction === 'flat'
        ? 'No change since yesterday'
        : absolute
          ? `${Math.abs(delta)} ${delta > 0 ? 'more' : 'fewer'} than the same hour yesterday`
          : `${direction === 'up' ? 'Up' : 'Down'} ${Math.abs(trendPct)}% since yesterday`;
    trend = (
      <span className={`bstat-trend ${mood}`} role="img" aria-label={spoken} data-tip={absolute ? spoken : 'Change against the same hour yesterday'}>
        <Arrow size={13} strokeWidth={2.4} aria-hidden="true" />
        <RollingText value={shown} />
      </span>
    );
  }

  return (
    <section className={`bstat tone-${tone}`} aria-label={title}>
      <div className="bstat-body">
        <span className="bstat-tile" aria-hidden="true">
          <Icon size={24} strokeWidth={2} />
        </span>
        <h3 className="bstat-title">{title}</h3>
        <p className="bstat-value">
          <span className="bstat-figure">
            <RollingText value={display ?? value} className="bstat-number" />
            {unit && display === undefined && <span className="bstat-total">{unit}</span>}
            {total !== null && <span className="bstat-total">/ {total}</span>}
          </span>
          {trend}
        </p>
        <p className="bstat-note">{note}</p>
        <div className="bstat-spark">
          <Sparkline points={spark} tone="var(--bs-line)" label={sparkLabel} />
        </div>
      </div>
    </section>
  );
};
