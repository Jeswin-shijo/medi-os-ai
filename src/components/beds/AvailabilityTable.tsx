import React from 'react';
import type { TypeRow } from '../../types';
import { WARD_VISUALS } from '../../utils/wardVisuals';
import { MeterBar } from './charts/MeterBar';

interface AvailabilityTableProps {
  rows: TypeRow[];
  /** Right side of the card header, e.g. a link. */
  action?: React.ReactNode;
}

/** One row per unit type (mockup: "Bed Availability by Department"): its icon, beds in total, occupied, free, and how full it is. */
export const AvailabilityTable: React.FC<AvailabilityTableProps> = ({ rows, action }) => {
  const units = rows.filter((r) => r.total > 0);
  return (
    <section className="medios-card bagent-card avail-card">
      <div className="card-header-row">
        <h3 className="card-title">Bed Availability by Unit</h3>
        {action}
      </div>
      {units.length === 0 ? (
        <p className="data-empty">No beds set up yet.</p>
      ) : (
        <table className="avail-grid">
          <thead>
            <tr>
              <th scope="col">Unit</th>
              <th scope="col" className="num">
                Total
              </th>
              <th scope="col" className="num">
                Occupied
              </th>
              <th scope="col" className="num">
                Available
              </th>
              <th scope="col">Occupancy</th>
            </tr>
          </thead>
          <tbody>
            {units.map((r) => {
              const v = WARD_VISUALS[r.type];
              const notReady = r.cleaning + r.blocked;
              return (
                <tr key={r.type}>
                  <th scope="row">
                    <span className="avail-who" data-tip={notReady > 0 ? `${notReady} not ready (cleaning or blocked)` : undefined}>
                      <span className="ward-tile" style={{ '--ward': v.tone } as React.CSSProperties} aria-hidden="true">
                        <v.icon size={14} strokeWidth={2} />
                      </span>
                      <span className="avail-unit">{r.label}</span>
                    </span>
                  </th>
                  <td className="num">{r.total}</td>
                  <td className="num avail-occ">{r.occupied}</td>
                  <td className="num avail-free">{r.free}</td>
                  <td>
                    <span className="avail-meter">
                      <MeterBar value={r.percentFull} max={100} label={`${r.label} ${r.percentFull}% full`} />
                      <span className="avail-pct">{r.percentFull}%</span>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
};
