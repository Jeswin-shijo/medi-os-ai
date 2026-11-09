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
 * One bed: its number on the state colour, with an icon for cleaning, held and blocked so colour is never the only
 * signal. An occupied bed whose patient has a discharge order shows a leaving marker in the free icon corner (green once
 * Ready to leave), and its tip and label say so with the planned time.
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
      style={{ backgroundColor: meta.fill, borderColor: meta.border, color: meta.text }}
      onClick={() => onSelect(bed.id)}
    >
      <span className="bed-tile-num">{bed.number}</span>
      {Icon && <Icon size={10} strokeWidth={2.25} aria-hidden="true" className="bed-tile-icon" />}
      {leaving && <LogOut size={10} strokeWidth={2.5} aria-hidden="true" className={`bed-tile-icon bed-tile-leaving${leaving.ready ? ' is-ready' : ''}`} />}
    </button>
  );
};
