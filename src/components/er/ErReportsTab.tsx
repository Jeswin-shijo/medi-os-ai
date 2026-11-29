import React, { useEffect, useState } from 'react';
import { erService } from '../../services';
import { errorMessage } from '../../services/api';
import type { ErOverview, ErSeriesPoint, SnapshotRange } from '../../types';
import { COLOUR_LABEL, COLOUR_MEANING, targetText } from '../../utils/er';
import { GlowLineChart } from '../agents/GlowLineChart';

const RANGES: { id: SnapshotRange; label: string }[] = [
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' }
];
const pad2 = (n: number) => String(n).padStart(2, '0');

interface ErReportsTabProps {
  overview: ErOverview | null;
  /** Refetch with it (at most once a minute matters: the history is hourly). */
  refreshKey: number;
}

/** Reports: the ER's hourly history (patients, critical, triage time, on-time rate), today's waits by colour and arrivals by hour. */
export const ErReportsTab: React.FC<ErReportsTabProps> = ({ overview, refreshKey }) => {
  const [range, setRange] = useState<SnapshotRange>('24h');
  const [points, setPoints] = useState<{ range: SnapshotRange; list: ErSeriesPoint[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    erService
      .snapshots(range)
      .then((r) => {
        if (!alive) return;
        setPoints({ range, list: r.points });
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [range, refreshKey]);

  const list = points?.range === range ? points.list : null;
  const times = list?.map((p) => p.at) ?? [];
  const span = range === '7d' ? 'the last 7 days' : 'the last 24 hours';
  const hours = overview?.performance.arrivalsByHour ?? [];
  const peak = Math.max(1, ...hours);
  const total = hours.reduce((a, b) => a + b, 0);
  const thisHour = new Date().getHours();

  return (
    <div className="bagent-overview er-body">
      <div className="bagent-filters" role="group" aria-label="Time range">
        {RANGES.map((r) => (
          <button key={r.id} type="button" className={`chip-btn${range === r.id ? ' active' : ''}`} aria-pressed={range === r.id} onClick={() => setRange(r.id)}>
            {r.label}
          </button>
        ))}
      </div>
      {error && <p className="bagent-banner" role="alert">{list ? `Showing the last history loaded. ${error}` : error}</p>}
      <div className="cols-2 bagent-grid er-reports">
        <section className="medios-card bagent-card er-card" aria-label="Patients in the ER">
          <div className="card-header-row">
            <h3 className="card-title">Patients in the ER</h3>
            <span className="bagent-hint">Hourly, {span}</span>
          </div>
          {list ? (
            <GlowLineChart
              times={times}
              height={278}
              series={[
                { key: 'inEr', label: 'In the ER', color: 'var(--flow-blue)', values: list.map((p) => p.patientsInEr) },
                { key: 'critical', label: 'Critical', color: 'var(--red-rose)', values: list.map((p) => p.critical) }
              ]}
              label={`Patients in the ER and critical patients, hourly over ${span}`}
            />
          ) : (
            !error && <p className="data-empty">Loading…</p>
          )}
        </section>
        <section className="medios-card bagent-card er-card" aria-label="Triage time and on-time response">
          <div className="card-header-row">
            <h3 className="card-title">Triage time and on-time response</h3>
            <span className="bagent-hint">Today&apos;s figure at each hour</span>
          </div>
          {list ? (
            <div className="er-rep-pair">
              <GlowLineChart
                times={times}
                height={120}
                series={[{ key: 'triage', label: 'Avg triage, min', color: 'var(--orange-amber)', values: list.map((p) => p.avgTriageMin) }]}
                label={`Average triage time in minutes, hourly over ${span}`}
              />
              <GlowLineChart
                times={times}
                height={120}
                series={[{ key: 'ontime', label: 'On-time response, %', color: 'var(--green-emerald)', values: list.map((p) => p.onTimePct) }]}
                label={`Share of doctor reviews on time, hourly over ${span}`}
              />
            </div>
          ) : (
            !error && <p className="data-empty">Loading…</p>
          )}
        </section>
        <section className="medios-card bagent-card er-card" aria-label="Waits by triage colour today">
          <div className="card-header-row">
            <h3 className="card-title">Waits by triage colour</h3>
            <span className="bagent-hint">Arrival to doctor, today</span>
          </div>
          {!overview ? (
            <p className="data-empty">Loading…</p>
          ) : (
            <div className="table-scroll">
              <table className="data-table er-rep-table">
                <thead>
                  <tr>
                    <th scope="col">Colour</th>
                    <th scope="col">In the ER now</th>
                    <th scope="col">Doctor target</th>
                    <th scope="col">Avg wait</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.colours.map((c) => (
                    <tr key={c.colour}>
                      <td>
                        <span className={`tri-tag is-${c.colour}`}>{COLOUR_LABEL[c.colour]}</span> <span className="er-sub">{COLOUR_MEANING[c.colour]}</span>
                      </td>
                      <td className="er-time">{c.count}</td>
                      <td className="er-time">{targetText(c.targetMin)}</td>
                      <td className="er-time">
                        {c.avgWaitMin === null ? (
                          <span className="er-ok">None seen yet</span>
                        ) : (
                          <span className="er-rep-wait">
                            <span className={c.avgWaitMin > c.targetMin ? 'er-late' : 'er-in-time'}>{c.avgWaitMin} min</span>
                            <span className="er-sub">{c.avgWaitMin > c.targetMin ? 'over target' : 'on target'}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <section className="medios-card bagent-card er-card" aria-label="Arrivals by hour today">
          <div className="card-header-row">
            <h3 className="card-title">Arrivals by hour</h3>
            <span className="bagent-hint">{total} since midnight</span>
          </div>
          <div className="er-rep-bars" role="img" aria-label={`Arrivals by hour since midnight: ${total} in all, the busiest hour had ${Math.max(0, ...hours)}`}>
            {hours.map((n, h) => (
              <span key={h} className={`er-rep-bar${h > thisHour ? ' is-later' : ''}`} data-tip={`${pad2(h)}:00 · ${n} ${n === 1 ? 'arrival' : 'arrivals'}`}>
                <span style={{ height: `${n === 0 ? 0 : Math.max(6, (n / peak) * 100)}%` }} />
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
        </section>
      </div>
    </div>
  );
};
