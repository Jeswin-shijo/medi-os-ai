import React, { useEffect, useState } from 'react';
import { pharmacyAgentService } from '../../services';
import { errorMessage } from '../../services/api';
import type { PharmacyOverview, PharmacySeriesPoint, SnapshotRange } from '../../types';
import { PRIORITY_LABEL, PRIORITY_TONE, minutesText, percentText } from '../../utils/pharmacy';
import { GlowLineChart } from '../agents/GlowLineChart';

const RANGES: { id: SnapshotRange; label: string }[] = [
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' }
];
const pad2 = (n: number) => String(n).padStart(2, '0');

/** Reports & Analytics: the Pharmacy's hourly history, today's performance, check time by priority and orders by hour. */
export const PharmacyAnalytics: React.FC<{ overview: PharmacyOverview | null; refreshKey: unknown }> = ({ overview, refreshKey }) => {
  const [range, setRange] = useState<SnapshotRange>('24h');
  const [data, setData] = useState<{ range: SnapshotRange; points: PharmacySeriesPoint[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    pharmacyAgentService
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
  const hours = perf?.ordersByHour ?? [];
  const peak = Math.max(1, ...hours);
  const total = hours.reduce((a, b) => a + b, 0);
  const thisHour = new Date().getHours();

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
        <section className="medios-card bagent-card lab-card" aria-label="Orders and issues">
          <div className="card-header-row">
            <h3 className="card-title">Orders and issues</h3>
            <span className="bagent-hint">Today&apos;s count at each hour, {span}</span>
          </div>
          {points ? (
            <GlowLineChart
              times={times}
              height={220}
              series={[
                { key: 'orders', label: 'Orders', color: 'var(--flow-blue)', values: points.map((p) => p.ordersToday) },
                { key: 'issued', label: 'Issued', color: 'var(--green-emerald)', values: points.map((p) => p.issuedToday) }
              ]}
              label={`Medicine lines ordered and issued, hourly over ${span}`}
            />
          ) : (
            !error && <p className="data-empty">Loading…</p>
          )}
        </section>
        <section className="medios-card bagent-card lab-card" aria-label="Work waiting">
          <div className="card-header-row">
            <h3 className="card-title">Waiting to check, queries and low stock</h3>
            <span className="bagent-hint">Hourly, {span}</span>
          </div>
          {points ? (
            <GlowLineChart
              times={times}
              height={220}
              series={[
                { key: 'check', label: 'To check', color: 'var(--orange-amber)', values: points.map((p) => p.toCheck) },
                { key: 'queries', label: 'Open queries', color: 'var(--pink-accent)', values: points.map((p) => p.openQueries) },
                { key: 'low', label: 'Low stock', color: 'var(--red-rose)', values: points.map((p) => p.lowStock) }
              ]}
              label={`Lines waiting to check, open queries and low-stock medicines, hourly over ${span}`}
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
            <>
              <dl className="lab-an-figures">
                <div>
                  <dt>Average check time</dt>
                  <dd>{minutesText(perf.avgCheckMin)}</dd>
                </div>
                <div>
                  <dt>Checked on time</dt>
                  <dd>{percentText(perf.checkOnTimePct)}</dd>
                </div>
                <div>
                  <dt>Queries answered on time</dt>
                  <dd>{percentText(perf.queriesOnTimePct)}</dd>
                </div>
                <div>
                  <dt>Orders today</dt>
                  <dd>{total}</dd>
                </div>
              </dl>
              <p className="er-hint er-bars-title ph-an-bars-title">Orders by hour, since midnight</p>
              <div className="er-rep-bars ph-an-bars" role="img" aria-label={`Orders by hour since midnight: ${total} in all, the busiest hour had ${Math.max(0, ...hours)}`}>
                {hours.map((v, h) => (
                  <span key={h} className={`er-rep-bar${h > thisHour ? ' is-later' : ''}`} data-tip={`${pad2(h)}:00 · ${v} ${v === 1 ? 'order' : 'orders'}`}>
                    <span style={{ height: `${v === 0 ? 0 : Math.max(6, (v / peak) * 100)}%` }} />
                  </span>
                ))}
              </div>
              <div className="er-rep-axis er-hint" aria-hidden="true">
                <span>00</span>
                <span>06</span>
                <span>12</span>
                <span>18</span>
                <span>23</span>
              </div>
            </>
          )}
        </section>
        <section className="medios-card bagent-card lab-card" aria-label="Check time by priority">
          <div className="card-header-row">
            <h3 className="card-title">Check time by priority</h3>
            <span className="bagent-hint">Today</span>
          </div>
          {!overview ? (
            <p className="data-empty">Loading…</p>
          ) : (
            <table className="labov-table">
              <thead>
                <tr>
                  <th scope="col">Priority</th>
                  <th scope="col">Checked</th>
                  <th scope="col">Average</th>
                  <th scope="col">Target</th>
                  <th scope="col">On time</th>
                </tr>
              </thead>
              <tbody>
                {overview.checkTime.map((r) => (
                  <tr key={r.priority}>
                    <td>
                      <span className={`status-pill sm ${PRIORITY_TONE[r.priority]}`}>{PRIORITY_LABEL[r.priority]}</span>
                    </td>
                    <td className="labov-time">{r.count}</td>
                    <td className="labov-time">{minutesText(r.avgMin)}</td>
                    <td className="labov-time">{r.targetMin} min</td>
                    <td className="labov-time">{percentText(r.onTimePct)}</td>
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
