import React from 'react';
import type { TypeRow } from '../../types';
import { WARD_VISUALS } from '../../utils/wardVisuals';

/** The mockup's "Rooms Overview": a tile per room type with how many beds there are and how many are in use. */
export const RoomsOverview: React.FC<{ rows: TypeRow[] }> = ({ rows }) => {
  const units = rows.filter((r) => r.total > 0);
  return (
    <section className="medios-card bagent-card rooms-card">
      <div className="card-header-row">
        <h3 className="card-title">Rooms Overview</h3>
      </div>
      {units.length === 0 ? (
        <p className="data-empty">No beds set up yet.</p>
      ) : (
        <ul className="rooms-grid">
          {units.map((r) => {
            const v = WARD_VISUALS[r.type];
            return (
              <li key={r.type} className="rooms-tile" style={{ '--ward': v.tone } as React.CSSProperties}>
                <span className="ward-tile is-lg" aria-hidden="true">
                  <v.icon size={18} strokeWidth={2} />
                </span>
                <span className="rooms-text">
                  <span className="rooms-name">{r.label}</span>
                  <span className="rooms-total">{r.total}</span>
                  <span className="rooms-used">{r.occupied} occupied</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
