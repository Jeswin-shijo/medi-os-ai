import React, { useEffect, useState } from 'react';
import { labAgentService } from '../../services';
import { errorMessage } from '../../services/api';
import type { LabOverview, LabSeriesPoint, SnapshotRange } from '../../types';
import { minutesText, percentText } from '../../utils/lab';
import { GlowLineChart } from '../agents/GlowLineChart';

const RANGES: { id: SnapshotRange; label: string }[] = [
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' }
];

interface LabAnalyticsProps {
  overview: LabOverview | null;
  /** Refetch with it. */
  refreshKey: unknown;
}

/** Analytics: the Lab's hourly history (orders, samples, processing, results, criticals), today's performance and turnaround by test. */
export const LabAnalytics: React.FC<LabAnalyticsProps> = ({ overview, refreshKey }) => {
  const [range, setRange] = useState<SnapshotRange>('24h');
  const [data, setData] = useState<{ range: SnapshotRange; points: LabSeriesPoint[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    labAgentService
      .snapshots(range)
      .then((r) => {
        if (!alive) return;
        setData({ range, points: r.points });
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [range, refreshKey]);
  const points = data?.range === range ? data.points : null;
  const times = points?.map((p) => p.at) ?? [];
  const span = range === '7d' ? 'the last 7 days' : 'the last 24 hours';
  const perf = overview?.performance;

  return (
    <div className="bagent-overview lab-body">
      <div className="bagent-filters" role="group" aria-label="Time range">
        {RANGES.map((r) => (
          <button key={r.id} type="button" className={`chip-btn${range === r.id ? ' active' : ''}`} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      {error && <p className="bagent-banner" role="alert">{points ? `Showing the last history loaded. ${error}` : error}</p>}
      <div className="cols-2 bagent-grid er-reports">
        <section className="medios-card bagent-card lab-card" aria-label="Orders and samples">
          <div className="card-header-row">
            <h3 className="card-title">Orders and samples</h3>
            <span className="bagent-hint">Today&apos;s count at each hour, {span}</span>
          </div>
          {points ? (
            <GlowLineChart
              times={times}
              height={220}
              series={[
                { key: 'orders', label: 'Orders', color: 'var(--flow-blue)', values: points.map((p) => p.ordersToday) },
                { key: 'collected', label: 'Collected', color: 'var(--green-emerald)', values: points.map((p) => p.samplesCollected) }
              ]}
              label={`Lab orders and samples collected, hourly over ${span}`}
            />
          ) : (
            !error && <p className="data-empty">Loading…</p>
          )}
        </section>
        <section className="medios-card bagent-card lab-card" aria-label="Processing and results">
          <div className="card-header-row">
            <h3 className="card-title">Processing and results</h3>
            <span className="bagent-hint">Hourly, {span}</span>
          </div>
          {points ? (
            <GlowLineChart
              times={times}
              height={220}
              series={[
                { key: 'processing', label: 'In processing', color: 'var(--orange-amber)', values: points.map((p) => p.inProcessing) },
                { key: 'completed', label: 'Completed', color: 'var(--agent-lab)', values: points.map((p) => p.resultsCompleted) },
                { key: 'critical', label: 'Critical', color: 'var(--red-rose)', values: points.map((p) => p.criticalResults) }
              ]}
              label={`Tests in processing, results completed and critical results, hourly over ${span}`}
            />
          ) : (
            !error && <p className="data-empty">Loading…</p>
          )}
        </section>
        <section className="medios-card bagent-card lab-card" aria-label="Performance today">
          <div className="card-header-row">
            <h3 className="card-title">Performance today</h3>
          </div>
          {!perf ? (
            <p className="data-empty">Loading…</p>
          ) : (
            <dl className="lab-an-figures">
              <div>
                <dt>Average turnaround</dt>
                <dd>{minutesText(perf.avgTatMin)}</dd>
              </div>
              <div>
                <dt>Results on time</dt>
                <dd>{percentText(perf.onTimePct)}</dd>
              </div>
              <div>
                <dt>Samples collected on time</dt>
                <dd>{percentText(perf.collectionOnTimePct)}</dd>
              </div>
              <div>
                <dt>Samples rejected</dt>
                <dd>{percentText(perf.rejectionRate)}</dd>
              </div>
            </dl>
          )}
        </section>
        <section className="medios-card bagent-card lab-card" aria-label="Turnaround by test">
          <div className="card-header-row">
            <h3 className="card-title">Turnaround by test</h3>
            <span className="bagent-hint">Released today</span>
          </div>
          {!overview ? (
            <p className="data-empty">Loading…</p>
          ) : overview.tatByTest.length === 0 ? (
            <p className="data-empty">No results released yet today.</p>
          ) : (
            <table className="labov-table">
              <thead>
                <tr>
                  <th scope="col">Test</th>
                  <th scope="col">Average</th>
                  <th scope="col">Target</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {overview.tatByTest.map((r) => (
                  <tr key={r.test}>
                    <td>{r.label}</td>
                    <td className="labov-time">{minutesText(r.avgMin)}</td>
                    <td className="labov-time">{r.targetMin} min</td>
                    <td>{r.onTime === null ? <span className="er-ok">—</span> : <span className={`status-pill sm ${r.onTime ? 'green' : 'red'}`}>{r.onTime ? 'On time' : 'Late'}</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </div>
  );
};
