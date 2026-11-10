import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { RollingText } from '../common/RollingText';

interface KpiTileProps {
  icon: LucideIcon;
  /** The tile's colour: any CSS colour, usually a token such as `var(--red-rose)`. */
  tone: string;
  /** The figure; a string such as "—" when there is no data yet. */
  value: string | number;
  /** Written small after the figure, such as "min" or "%". */
  unit?: string;
  label: string;
  /** What the figure counts, for the tooltip. */
  tip?: string;
}

/** One of the small figure tiles at the top right of an agent page: a glowing icon, the number and its label. */
export const KpiTile: React.FC<KpiTileProps> = ({ icon: Icon, tone, value, unit, label, tip }) => (
  <div className="kpi-tile" style={{ '--kpi': tone } as React.CSSProperties} data-tip={tip}>
    <Icon size={26} strokeWidth={1.9} className="kpi-icon" aria-hidden="true" />
    <span className="kpi-text">
      <span className="kpi-value">
        <RollingText value={value} />
        {unit && value !== '—' && <span className="kpi-unit">{unit}</span>}
      </span>
      <span className="kpi-label">{label}</span>
    </span>
  </div>
);
