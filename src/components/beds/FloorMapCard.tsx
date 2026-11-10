import React, { useState } from 'react';
import type { BedBoard } from '../../types';
import { BED_STATE_META, planFloors } from '../../utils/beds';
import { FloorPlan } from './FloorPlan';

interface FloorMapCardProps {
  board: BedBoard;
  title: string;
  /** A bed opens where it can be acted on (the page's bed map, with its panel). */
  onSelect(bedId: string): void;
}

const LEGEND = (['free', 'occupied', 'cleaning', 'blocked'] as const).map((s) => ({ state: s, ...BED_STATE_META[s] }));

/** The mockups' live floor map: floor chips, the colour key, and each ward on the floor as a block of neon bed tiles. */
export const FloorMapCard: React.FC<FloorMapCardProps> = ({ board, title, onSelect }) => {
  const floors = planFloors(board);
  const [pick, setPick] = useState<number | null>(null);
  const floor = pick !== null && floors.includes(pick) ? pick : (floors[0] ?? 0);
  return (
    <section className="medios-card bagent-card fmap-card" aria-label={title}>
      <div className="card-header-row">
        <h3 className="card-title">{title}</h3>
        <ul className="fmap-legend" aria-label="Colour key">
          {LEGEND.map((l) => (
            <li key={l.state}>
              <span className="fmap-key" style={{ backgroundColor: l.border }} aria-hidden="true" />
              {l.state === 'free' ? 'Available' : l.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="fmap-body">
        <FloorPlan board={board} floor={floor} onFloor={setPick} selectedId={null} onSelect={onSelect} />
      </div>
    </section>
  );
};
