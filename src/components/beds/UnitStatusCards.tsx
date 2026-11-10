import React from 'react';
import type { TypeRow } from '../../types';
import { WARD_VISUALS } from '../../utils/wardVisuals';

interface UnitStatusCardsProps {
  rows: TypeRow[];
  /** A card opens the bed map on that unit's floor. */
  onOpen(row: TypeRow): void;
}

/** The mockup's "Bed Status by Unit": one tile per unit type with its icon, occupied of total beds, and how full it is. */
export const UnitStatusCards: React.FC<UnitStatusCardsProps> = ({ rows, onOpen }) => {
  const units = rows.filter((r) => r.total > 0);
  return (
    <section className="medios-card bagent-card unit-card-wrap">
      <div className="card-header-row">
        <h3 className="card-title">Bed Status by Unit</h3>
        <span className="bagent-hint">Select a unit to see its beds</span>
      </div>
      {units.length === 0 ? (
        <p className="data-empty">No beds set up yet.</p>
      ) : (
        <div className="unit-grid">
          {units.map((r) => {
            const v = WARD_VISUALS[r.type];
            return (
              <button
                key={r.type}
                type="button"
                className="unit-card"
                style={{ '--ward': v.tone } as React.CSSProperties}
                onClick={() => onOpen(r)}
                aria-label={`${r.label}: ${r.occupied} of ${r.total} beds occupied, ${r.free} free. Show on the bed map.`}
              >
                <v.icon size={22} strokeWidth={1.9} className="unit-icon" aria-hidden="true" />
                <span className="unit-name">{r.label}</span>
                <span className="unit-count">
                  <strong>{r.occupied}</strong>/{r.total}
                </span>
                <span className="unit-bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, Math.max(0, r.percentFull))}%` }} />
                </span>
                <span className="unit-free">{r.free} free</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
};
