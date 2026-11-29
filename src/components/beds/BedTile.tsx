import React, { useState } from 'react';
import { LogOut } from 'lucide-react';
import type { BoardBed } from '../../types';
import { BED_STATE_META } from '../../utils/beds';
import { leavingAt } from '../../utils/discharge';

interface BedTileProps {
  bed: BoardBed;
  selected: boolean;
  onSelect: (bedId: string) => void;
}

/**
 * One bed as a neon tile: its state's icon (a bed when free, a person when occupied, sparkles, a clock or a stop sign)
 * over its number, in the state's colour, so colour is never the only signal. An occupied bed whose patient has a
 * discharge order shows a leaving marker in the corner (green once Ready to leave); its tip and label say so too.
 */
export const BedTile: React.FC<BedTileProps> = ({ bed, selected, onSelect }) => {
  const meta = BED_STATE_META[bed.state];
  // A tile whose state changed pulses once (not on first show); the animation's end clears the class.
  const [seen, setSeen] = useState(bed.state);
  const [changed, setChanged] = useState(false);
  if (seen !== bed.state) {
    setSeen(bed.state);
    setChanged(true);
  }
  const Icon = meta.icon;
  const leaving = bed.state === 'occupied' ? bed.patient?.leaving : undefined;
  const leavingText = leaving ? ` · ${leaving.ready ? 'Ready to leave' : 'Leaving soon'} · ${leavingAt(leaving.plannedAt)}` : '';
  const text = `${bed.label}: ${meta.label}`;
  const tip = (bed.state === 'occupied' && bed.patient ? `${text} (${bed.patient.name})` : text) + leavingText;
  return (
    <button
      type="button"
      className={`bed-tile bed-${bed.state}${selected ? ' is-selected' : ''}${changed ? ' is-changed' : ''}`}
      onAnimationEnd={() => setChanged(false)}
      aria-label={text + leavingText}
      aria-pressed={selected}
      data-tip={tip}
      style={{ '--bed': meta.border, backgroundColor: meta.fill, borderColor: meta.border, color: meta.text } as React.CSSProperties}
      onClick={() => onSelect(bed.id)}
    >
      {Icon && <Icon size={14} strokeWidth={2} aria-hidden="true" className="bed-tile-glyph" />}
      <span className="bed-tile-num">{bed.number}</span>
      {leaving && <LogOut size={10} strokeWidth={2.5} aria-hidden="true" className={`bed-tile-icon bed-tile-leaving${leaving.ready ? ' is-ready' : ''}`} />}
    </button>
  );
};
