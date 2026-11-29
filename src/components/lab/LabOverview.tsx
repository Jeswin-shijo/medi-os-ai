import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BadgeCheck, CheckCheck, CircleX, Clock3, FlaskConical, Gauge, Plus, Siren, TestTube, TimerReset, UserRound } from 'lucide-react';
import type { CoordinatorEvent, LabCollectionItem, LabCriticalRow, LabOverview as LabOverviewData, LabRequestView, LabSeriesPoint } from '../../types';
import { labAgentService } from '../../services';
import { displayTime } from '../../utils/clinicDate';
import { ORDER_FILTERS, criticalFirstText, dueText, matchesOrderFilter, minutesText, minutesUntil, percentText, requestStatus, type OrderFilter } from '../../utils/lab';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { LabOverviewCards } from './LabOverviewCards';
import { LabFlowCard } from './LabFlowCard';
import { LivePill } from '../beds/LivePill';
import { GlowLineChart, type LineSeries } from '../agents/GlowLineChart';

const RECENT_ROWS = 12;
const QUEUE_ROWS = 12;
/** Phones and narrow tablets show this many rows first. */
const SHORT_LIST = 8;
/** Hourly snapshots change slowly: the chart refetches at most this often. */
const SERIES_MIN_MS = 60_000;

interface LabOverviewProps {
  overview: LabOverviewData | null;
  requests: LabRequestView[] | null;
  collection: LabCollectionItem[] | null;
  critical: LabCriticalRow[] | null;
  error: string | null;
  live: boolean;
  lastEvent: CoordinatorEvent | null;
  onRetry(): void;
  /** "View all" links, to the tab that holds the full list. */
  onSeeOrders(): void;
  onSeeCollection(): void;
  onSeeCritical(): void;
  onSeeAnalytics(): void;
  /** Shown to the roles that may order. */
  onNewOrder?: () => void;
}

const Failed: React.FC<{ error: string; onRetry(): void }> = ({ error, onRetry }) => (
  <p className="data-empty" role="alert">
    {error}{' '}
    <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
      Try again
    </button>
  </p>
);

/** Mockup 06: five figures, then recent orders, the workflow and the collection queue, then turnaround, metrics and criticals. */
export const LabOverview: React.FC<LabOverviewProps> = ({ overview, requests, collection, critical, error, live, lastEvent, onRetry, onSeeOrders, onSeeCollection, onSeeCritical, onSeeAnalytics, onNewOrder }) => {
  // Deadlines pass with the clock, not only with data: re-check every 30 seconds.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  return (
    <div className="bagent-overview lab-body">
      {error && overview && (
        <p className="bagent-banner" role="alert">
          Showing the last figures loaded. {error}
        </p>
      )}
      {overview ? (
        <LabOverviewCards cards={overview.cards} />
      ) : error ? (
        <div className="medios-card">
          <Failed error={error} onRetry={onRetry} />
        </div>
      ) : (
        <div className="medios-card data-empty">Loading the lab…</div>
      )}

      <div className="labov-grid">
        <RecentOrders requests={requests} error={error} live={live} onRetry={onRetry} onSeeAll={onSeeOrders} onNewOrder={onNewOrder} />
        <LabFlowCard overview={overview} requests={requests} collection={collection} critical={critical} lastEvent={lastEvent} />
        <CollectionQueue collection={collection} error={error} onRetry={onRetry} now={now} onSeeAll={onSeeCollection} />
        <TatCard rows={overview?.tatByTest} live={live} onSeeAll={onSeeAnalytics} />
        <PerformanceCard performance={overview?.performance} live={live} lastEvent={lastEvent} onSeeAll={onSeeAnalytics} />
        <CriticalCard rows={critical} error={error} onRetry={onRetry} now={now} onSeeAll={onSeeCritical} />
      </div>
    </div>
  );
};

/** A request's status in one or two words for a tight table; the tooltip keeps the full words. */
const shortStatus = (r: LabRequestView) => {
  const s = requestStatus(r);
  return { ...s, short: s.label.startsWith('Critical') ? 'Critical' : s.label, full: s.label };
};

const RecentOrders: React.FC<{ requests: LabRequestView[] | null; error: string | null; live: boolean; onRetry(): void; onSeeAll(): void; onNewOrder?: () => void }> = ({
  requests,
  error,
  live,
  onRetry,
  onSeeAll,
  onNewOrder
}) => {
  const [filter, setFilter] = useState<OrderFilter>('all');
  const narrow = useMediaQuery('(max-width: 900px)');
  const all = useMemo(() => requests ?? [], [requests]);
  const shown = useMemo(() => all.filter((r) => matchesOrderFilter(r, filter)), [all, filter]);
  const countOf = (f: OrderFilter) => all.filter((r) => matchesOrderFilter(r, f)).length;
  const rows = shown.slice(0, narrow ? SHORT_LIST : RECENT_ROWS);
  return (
    <section className="medios-card bagent-card lab-card labov-orders" aria-label="Recent lab orders">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Recent Lab Orders</h3>
          <LivePill live={live} />
        </div>
        <div className="er-card-actions">
          {onNewOrder && (
            <button type="button" className="btn-outline-blue btn-sm" onClick={onNewOrder}>
              <Plus size={14} aria-hidden="true" />
              New order
            </button>
          )}
          <button type="button" className="text-link" onClick={onSeeAll}>
            View all
          </button>
        </div>
      </div>
      <div className="bagent-filters" role="group" aria-label="Filter orders">
        {ORDER_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chip-btn${f.id === 'critical' ? ' er-chip is-red' : ''}${filter === f.id ? ' active' : ''}`}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
          >
            {f.label} {requests ? `(${countOf(f.id)})` : ''}
          </button>
        ))}
      </div>
      {!requests ? (
        error ? <Failed error={error} onRetry={onRetry} /> : <p className="data-empty">Loading orders…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">{all.length ? 'No orders match this filter.' : 'No lab orders yet. New orders show up here.'}</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Patient</th>
                <th scope="col">Test order</th>
                <th scope="col" className="labov-area">
                  Area
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const st = shortStatus(r);
                const tests = r.lines.map((l) => l.label).join(', ');
                return (
                  <tr key={r.id} className={st.short === 'Critical' ? 'is-critical' : undefined}>
                    <td className="labov-time">{displayTime(new Date(r.orderedAt))}</td>
                    <td>
                      <span className="labov-who" data-tip={`${r.patientName} · ${r.patientUhid} · ${r.number}`}>
                        <UserRound size={14} strokeWidth={2} aria-hidden="true" />
                        <span>{r.patientName}</span>
                      </span>
                    </td>
                    <td>
                      <span className="labov-clip" data-tip={tests}>
                        {tests}
                      </span>
                    </td>
                    <td className="labov-area">{r.location.area}</td>
                    <td>
                      <span className={`status-pill sm ${st.tone}`} data-tip={st.full !== st.short ? st.full : undefined}>
                        {st.short}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

type CollectFilter = 'all' | 'due' | 'delayed' | 'later';

const CollectionQueue: React.FC<{ collection: LabCollectionItem[] | null; error: string | null; onRetry(): void; now: number; onSeeAll(): void }> = ({
  collection,
  error,
  onRetry,
  now,
  onSeeAll
}) => {
  const [filter, setFilter] = useState<CollectFilter>('all');
  const narrow = useMediaQuery('(max-width: 900px)');
  const stateOf = (s: LabCollectionItem): Exclude<CollectFilter, 'all'> => {
    if (s.notBefore && new Date(s.notBefore).getTime() > now) return 'later';
    return s.overdue || minutesUntil(s.collectBy, now) < 0 ? 'delayed' : 'due';
  };
  const list = collection ?? [];
  const countOf = (f: CollectFilter) => (f === 'all' ? list.length : list.filter((s) => stateOf(s) === f).length);
  const shown = filter === 'all' ? list : list.filter((s) => stateOf(s) === filter);
  const rows = shown.slice(0, narrow ? SHORT_LIST : QUEUE_ROWS);
  const chips: { id: CollectFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'due', label: 'Due' },
    { id: 'delayed', label: 'Delayed' },
    { id: 'later', label: 'Later' }
  ];
  return (
    <section className="medios-card bagent-card lab-card labov-collect" aria-label="Sample collection queue">
      <div className="card-header-row">
        <h3 className="card-title">Sample Collection Queue{collection ? ` (${collection.length})` : ''}</h3>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      <div className="bagent-filters" role="group" aria-label="Filter samples">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`chip-btn${c.id === 'delayed' ? ' er-chip is-red' : ''}${filter === c.id ? ' active' : ''}`}
            aria-pressed={filter === c.id}
            onClick={() => setFilter(c.id)}
          >
            {c.label} {collection ? `(${countOf(c.id)})` : ''}
          </button>
        ))}
      </div>
      {!collection ? (
        error ? <Failed error={error} onRetry={onRetry} /> : <p className="data-empty">Loading the collection queue…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">{list.length ? 'No samples in this group.' : 'No samples are waiting to be collected.'}</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table">
            <thead>
              <tr>
                <th scope="col">Collect by</th>
                <th scope="col">Patient</th>
                <th scope="col">Test</th>
                <th scope="col" className="labov-area">
                  Location
                </th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const state = stateOf(s);
                const left = minutesUntil(s.collectBy, now);
                return (
                  <tr key={s.sampleId} className={state === 'delayed' ? 'is-late' : undefined}>
                    <td className="labov-time">{displayTime(new Date(s.collectBy))}</td>
                    <td>
                      <span className="labov-who" data-tip={`${s.patientName} · ${s.patientUhid} · ${s.sampleNumber}`}>
                        <UserRound size={14} strokeWidth={2} aria-hidden="true" />
                        <span>{s.patientName}</span>
                      </span>
                    </td>
                    <td>
                      <span className="labov-clip" data-tip={`${s.tests.join(', ')} · ${s.tubeLabel}`}>
                        {s.tests.join(', ')}
                      </span>
                    </td>
                    <td className="labov-area">{s.location.ward ?? s.location.area}</td>
                    <td>
                      {state === 'delayed' ? (
                        <span className="status-pill sm red" data-tip={`${-left} min past the collection time`}>
                          Delayed
                        </span>
                      ) : state === 'later' ? (
                        <span className="status-pill sm gray" data-tip={s.notBefore ? `A repeat: not before ${displayTime(new Date(s.notBefore))}` : undefined}>
                          Later
                        </span>
                      ) : (
                        <span className="status-pill sm orange" data-tip={`${left} min left`}>
                          Pending
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const TatCard: React.FC<{ rows: LabOverviewData['tatByTest'] | undefined; live: boolean; onSeeAll(): void }> = ({ rows, live, onSeeAll }) => (
  <section className="medios-card bagent-card lab-card labov-tat" aria-label="Test turnaround time">
    <div className="card-header-row">
      <div className="bagent-title-group co-title-live">
        <h3 className="card-title">Test Turnaround Time (TAT)</h3>
        <LivePill live={live} />
      </div>
      <button type="button" className="text-link" onClick={onSeeAll}>
        View all
      </button>
    </div>
    {!rows ? (
      <p className="data-empty">Loading…</p>
    ) : rows.length === 0 ? (
      <p className="data-empty">No results released yet today.</p>
    ) : (
      <table className="labov-table labov-tat-table">
        <thead>
          <tr>
            <th scope="col">Test name</th>
            <th scope="col">Avg TAT</th>
            <th scope="col">Target</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.test}>
              <td>
                <span className="labov-who">
                  <span className={`labov-test-icon${r.onTime === false ? ' is-late' : ''}`} aria-hidden="true">
                    <FlaskConical size={12} strokeWidth={2.2} />
                  </span>
                  <span>{r.label}</span>
                </span>
              </td>
              <td className="labov-time">{minutesText(r.avgMin)}</td>
              <td className="labov-time">{r.targetMin} min</td>
              <td>
                {r.onTime === null ? (
                  <span className="er-ok">—</span>
                ) : r.onTime ? (
                  <span className="labov-ok">
                    <BadgeCheck size={14} aria-hidden="true" />
                    On time
                  </span>
                ) : (
                  <span className="labov-bad">
                    <CircleX size={14} aria-hidden="true" />
                    Late
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </section>
);

const Metric: React.FC<{ icon: typeof Clock3; tone: string; value: string; label: string }> = ({ icon: Icon, tone, value, label }) => (
  <li className="er-perf-tile" style={{ '--kpi': tone } as React.CSSProperties}>
    <Icon size={20} strokeWidth={1.9} className="er-perf-icon" aria-hidden="true" />
    <span className="er-perf-text">
      <span className="er-perf-value">{value}</span>
      <span className="er-perf-label">{label}</span>
    </span>
  </li>
);

const PerformanceCard: React.FC<{ performance: LabOverviewData['performance'] | undefined; live: boolean; lastEvent: CoordinatorEvent | null; onSeeAll(): void }> = ({
  performance,
  live,
  lastEvent,
  onSeeAll
}) => {
  // Today's counts by hour, from the Lab's hourly history; refetched with Lab events, at most once a minute.
  const [points, setPoints] = useState<LabSeriesPoint[] | null>(null);
  const [failed, setFailed] = useState(false);
  const lastFetch = useRef(0);
  const eventId = lastEvent?.id ?? '';
  // An answer is kept even when newer data arrives meanwhile (only an unmount drops it); refetches are at most once a minute.
  const mounted = useRef(true);
  useEffect(() => {
    // Set on every mount: development mounts twice, and the first unmount would otherwise leave it false.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const wait = Math.max(0, lastFetch.current + SERIES_MIN_MS - Date.now());
    const timer = window.setTimeout(() => {
      lastFetch.current = Date.now();
      labAgentService
        .snapshots('24h')
        .then((r) => {
          if (!mounted.current) return;
          setPoints(r.points);
          setFailed(false);
        })
        .catch(() => mounted.current && setFailed(true));
    }, wait);
    return () => window.clearTimeout(timer);
  }, [eventId]);
  const series: LineSeries[] = points
    ? [
        { key: 'orders', label: 'Orders', color: 'var(--flow-blue)', values: points.map((p) => p.ordersToday) },
        { key: 'collected', label: 'Collected', color: 'var(--green-emerald)', values: points.map((p) => p.samplesCollected) },
        { key: 'processing', label: 'In processing', color: 'var(--orange-amber)', values: points.map((p) => p.inProcessing) },
        { key: 'completed', label: 'Completed', color: 'var(--agent-lab)', values: points.map((p) => p.resultsCompleted) }
      ]
    : [];
  return (
    <section className="medios-card bagent-card lab-card labov-perf er-perfcard" aria-label="Lab performance today">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Lab Performance Metrics (Today)</h3>
          <LivePill live={live} />
        </div>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View reports
        </button>
      </div>
      {!performance ? (
        <p className="data-empty">Loading…</p>
      ) : (
        <>
          <ul className="er-perf-tiles is-four">
            <Metric icon={Clock3} tone="var(--red-rose)" value={minutesText(performance.avgTatMin)} label="Avg TAT" />
            <Metric icon={Gauge} tone="var(--agent-lab)" value={percentText(performance.onTimePct)} label="On-time reporting" />
            <Metric icon={TestTube} tone="var(--flow-blue)" value={percentText(performance.collectionOnTimePct)} label="Collected on time" />
            <Metric icon={CheckCheck} tone="var(--green-emerald)" value={percentText(performance.rejectionRate)} label="Rejection rate" />
          </ul>
          {failed && !points ? (
            <p className="data-empty">The 24-hour history did not load.</p>
          ) : points ? (
            <>
              <GlowLineChart times={points.map((p) => p.at)} series={series} height={150} label="Lab orders, samples collected, tests in processing and results completed today, hourly over the last 24 hours" />
              <ul className="er-perf-legend" aria-hidden="true">
                {series.map((s) => (
                  <li key={s.key}>
                    <span style={{ backgroundColor: s.color }} />
                    {s.label}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="data-empty">Loading the chart…</p>
          )}
        </>
      )}
    </section>
  );
};

const CriticalCard: React.FC<{ rows: LabCriticalRow[] | null; error: string | null; onRetry(): void; now: number; onSeeAll(): void }> = ({ rows, error, onRetry, now, onSeeAll }) => {
  const open = rows?.filter((c) => !c.ackAt).length ?? 0;
  return (
    <section className="medios-card bagent-card lab-card labov-crit" aria-label="Critical results and alerts">
      <div className="card-header-row">
        <h3 className="card-title">Critical Results & Alerts{rows ? ` (${rows.length})` : ''}</h3>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {!rows ? (
        error ? <Failed error={error} onRetry={onRetry} /> : <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No critical results need attention.</p>
      ) : (
        <>
          {open > 0 && <p className="labov-crit-note">{open === 1 ? '1 waits' : `${open} wait`} for a doctor to acknowledge</p>}
          <ul className="labov-crit-list">
            {rows.map((c) => {
              const left = c.dueAt ? minutesUntil(c.dueAt, now) : null;
              return (
                <li key={c.lineId} className={`labov-crit-row${c.ackAt ? ' is-acked' : ''}`}>
                  <span className="labov-crit-icon" aria-hidden="true">
                    <Siren size={16} strokeWidth={2} />
                  </span>
                  <span className="labov-crit-who">
                    <span className="labov-crit-name">{c.patientName || c.patientUhid || c.requestNumber}</span>
                    <span className="labov-crit-time">{c.releasedAt ? displayTime(new Date(c.releasedAt)) : c.requestNumber}</span>
                  </span>
                  <span className="labov-crit-what">
                    <span className="labov-crit-value" data-tip={criticalFirstText(c)}>
                      {criticalFirstText(c)}
                    </span>
                    <span className="labov-crit-sub">
                      {c.ackAt ? `Acknowledged by ${c.ackBy ?? '—'}` : left !== null ? dueText(left) : 'Not acknowledged'}
                      {c.orderedBy ? ` · ordered by ${c.orderedBy}` : ''}
                    </span>
                  </span>
                  {!c.ackAt && left !== null && left < 0 && (
                    <span className="labov-crit-flag" role="img" aria-label="Past the 15-minute acknowledgement time" data-tip="Past the 15-minute acknowledgement time">
                      <TimerReset size={15} aria-hidden="true" />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
};
