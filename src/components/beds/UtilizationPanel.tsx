import React, { useState } from 'react';
import { useBedSeries } from '../../hooks/useBedOverview';
import type { BedOverview, SnapshotRange } from '../../types';
import { GlowLineChart } from '../agents/GlowLineChart';
import { AvailabilityTable } from './AvailabilityTable';

const RANGES: { id: SnapshotRange; label: string }[] = [
  { id: '24h', label: '24 hours' },
  { id: '7d', label: '7 days' }
];

/** Occupied and free beds over 24 hours or 7 days (the mockups' utilization trend), with the availability table under it. */
export const UtilizationPanel: React.FC<{ version: number; overview: BedOverview | null; error: string | null }> = ({ version, overview, error }) => {
  const [range, setRange] = useState<SnapshotRange>('24h');
  const { points } = useBedSeries(range, version);
  return (
    <div className="bagent-overview">
      <section className="medios-card bagent-card">
        <div className="card-header-row">
          <h3 className="card-title">Bed use over time</h3>
          <div className="bagent-filters" role="group" aria-label="Time range">
            {RANGES.map((r) => (
              <button key={r.id} type="button" className={`chip-btn${range === r.id ? ' active' : ''}`} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <GlowLineChart
          key={`${range}-${points[0]?.hour ?? ''}`}
          times={points.map((p) => p.hour)}
          height={240}
          series={[
            { key: 'occupied', label: 'Occupied', color: 'var(--bed-occupied)', values: points.map((p) => p.occupied) },
            { key: 'free', label: 'Available', color: 'var(--green-emerald)', values: points.map((p) => p.free) }
          ]}
          label={`Occupied and available beds, hourly over the last ${range === '7d' ? '7 days' : '24 hours'}`}
        />
      </section>
      {overview ? <AvailabilityTable rows={overview.byType} /> : <div className="medios-card data-empty">{error ?? 'Loading availability…'}</div>}
    </div>
  );
};

