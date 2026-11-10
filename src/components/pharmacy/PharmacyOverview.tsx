import React, { useEffect, useMemo, useState } from 'react';
import { CheckCheck, ClipboardList, House, MessageCircleQuestion, PackageMinus, Plus, ShieldCheck, Siren, TriangleAlert, UserRound } from 'lucide-react';
import type { CoordinatorEvent, PharmacyLineView, PharmacyOrderView, PharmacyOverview as PharmacyOverviewData, PharmacySetting, PharmacyStockRow } from '../../types';
import { pharmacyAgentService } from '../../services';
import { clinicNow, displayDay, displayTime } from '../../utils/clinicDate';
import { isClinicToday } from '../../utils/beds';
import { PRIORITY_LABEL, PRIORITY_TONE, STORE_LABEL, hasOpenQuery, matchesOrderFilter, minutesText, orderStatus } from '../../utils/pharmacy';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { StatCard } from '../beds/StatCard';
import { LivePill } from '../beds/LivePill';
import { PharmacyFlowCard } from './PharmacyFlowCard';
import { PharmacyInsights } from './PharmacyInsights';

const QUEUE_ROWS = 12;
const SIDE_ROWS = 6;
const SHORT_LIST = 8;
const INVENTORY_ROWS = 8;
const DAY_MS = 86_400_000;

export type PharmacyTab = 'overview' | 'orders' | 'to-check' | 'to-issue' | 'queries' | 'stock' | 'analytics';

interface PharmacyOverviewProps {
  overview: PharmacyOverviewData | null;
  orders: PharmacyOrderView[] | null;
  /** The most orders the list holds; a list that long may be cut off. */
  orderLimit: number;
  check: PharmacyLineView[] | null;
  issue: PharmacyLineView[] | null;
  queries: PharmacyLineView[] | null;
  error: string | null;
  live: boolean;
  lastEvent: CoordinatorEvent | null;
  onRetry(): void;
  onTab(tab: PharmacyTab): void;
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

const SETTING_LABEL: Record<PharmacySetting, string> = { OPD: 'OPD', Ward: 'IPD', ER: 'ER' };
const medicines = (o: PharmacyOrderView) => o.lines.map((l) => l.medicineLabel).join(', ');

/** Mockup 07: five figures, the prescription queue, the workflow and STAT and clarification lists, then dispensing, inventory and alerts. */
export const PharmacyOverview: React.FC<PharmacyOverviewProps> = (p) => {
  const { overview, orders, orderLimit, check, issue, queries, error, live, lastEvent, onRetry, onTab, onNewOrder } = p;
  // The inventory list reads the stock with every overview change (an issue, a receipt, an adjustment).
  const [stock, setStock] = useState<PharmacyStockRow[] | null>(null);
  const stamp = overview?.at ?? '';
  useEffect(() => {
    let alive = true;
    pharmacyAgentService
      .stock()
      .then((rows) => alive && setStock(rows))
      .catch(() => alive && setStock((s) => s ?? []));
    return () => {
      alive = false;
    };
  }, [stamp]);

  return (
    <div className="bagent-overview lab-body">
      {error && overview && (
        <p className="bagent-banner" role="alert">
          Showing the last figures loaded. {error}
        </p>
      )}
      {overview ? (
        <Cards cards={overview.cards} />
      ) : error ? (
        <div className="medios-card">
          <Failed error={error} onRetry={onRetry} />
        </div>
      ) : (
        <div className="medios-card data-empty">Loading the pharmacy…</div>
      )}

      <div className="phov-grid">
        <PrescriptionQueue orders={orders} orderLimit={orderLimit} error={error} onRetry={onRetry} onSeeAll={() => onTab('orders')} onNewOrder={onNewOrder} />
        <PharmacyFlowCard overview={overview} orders={orders} check={check} issue={issue} queries={queries} lastEvent={lastEvent} />
        <div className="phov-side">
          <StatRequests orders={orders} onSeeAll={() => onTab('orders')} />
          <Clarifications lines={queries} onSeeAll={() => onTab('queries')} />
        </div>
        <DispensingLog orders={orders} live={live} />
        <InventoryStatus stock={stock} onSeeAll={() => onTab('stock')} />
        <PharmacyInsights overview={overview} orders={orders} check={check} issue={issue} queries={queries} onTab={onTab} />
        <StockAlerts alerts={overview?.stockAlerts} onSeeAll={() => onTab('stock')} />
        <ExpiryAlerts alerts={overview?.stockAlerts} onSeeAll={() => onTab('stock')} />
        <CheckTimeCard rows={overview?.checkTime} onSeeAll={() => onTab('analytics')} />
      </div>
    </div>
  );
};

const Cards: React.FC<{ cards: PharmacyOverviewData['cards'] }> = ({ cards }) => (
  <div className="cols-5 bagent-grid">
    <StatCard icon={ClipboardList} tone="blue" title="Orders today" data={cards.ordersToday} />
    <StatCard icon={CheckCheck} tone="green" title="Issued today" data={cards.issuedToday} />
    <StatCard icon={ShieldCheck} tone="amber" title="To check" data={cards.toCheck} />
    <StatCard icon={MessageCircleQuestion} tone="red" title="Open queries" data={cards.openQueries} goodWhenUp={false} />
    <StatCard icon={PackageMinus} tone="purple" title="Low stock" data={cards.lowStock} goodWhenUp={false} />
  </div>
);

const Who: React.FC<{ name: string; tip: string }> = ({ name, tip }) => (
  <span className="labov-who" data-tip={tip}>
    <UserRound size={14} strokeWidth={2} aria-hidden="true" />
    <span>{name}</span>
  </span>
);

type SettingFilter = 'all' | PharmacySetting;

/** The mockup's "Prescription Queue": the newest orders by department, with their priority and where they have got to. */
const PrescriptionQueue: React.FC<{ orders: PharmacyOrderView[] | null; orderLimit: number; error: string | null; onRetry(): void; onSeeAll(): void; onNewOrder?: () => void }> = ({
  orders,
  orderLimit,
  error,
  onRetry,
  onSeeAll,
  onNewOrder
}) => {
  const [filter, setFilter] = useState<SettingFilter>('all');
  const narrow = useMediaQuery('(max-width: 900px)');
  const all = useMemo(() => orders ?? [], [orders]);
  const cut = all.length >= orderLimit;
  const countOf = (f: SettingFilter) => `${f === 'all' ? all.length : all.filter((o) => o.setting === f).length}${cut ? '+' : ''}`;
  const shown = filter === 'all' ? all : all.filter((o) => o.setting === filter);
  const rows = shown.slice(0, narrow ? SHORT_LIST : QUEUE_ROWS);
  const chips: { id: SettingFilter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'OPD', label: 'OPD' },
    { id: 'Ward', label: 'IPD' },
    { id: 'ER', label: 'ER' }
  ];
  return (
    <section className="medios-card bagent-card lab-card phov-queue" aria-label="Prescription queue">
      <div className="card-header-row">
        <h3 className="card-title">Prescription Queue{orders ? ` (${all.length}${cut ? '+' : ''})` : ''}</h3>
        <div className="er-card-actions">
          {onNewOrder && (
            <button type="button" className="btn-primary btn-sm" onClick={onNewOrder}>
              <Plus size={14} aria-hidden="true" />
              New order
            </button>
          )}
          <button type="button" className="text-link" onClick={onSeeAll}>
            View all
          </button>
        </div>
      </div>
      <div className="bagent-filters" role="group" aria-label="Filter by department">
        {chips.map((c) => (
          <button key={c.id} type="button" className={`chip-btn${filter === c.id ? ' active' : ''}`} aria-pressed={filter === c.id} onClick={() => setFilter(c.id)}>
            {c.label} {orders ? `(${countOf(c.id)})` : ''}
          </button>
        ))}
      </div>
      {!orders ? (
        error ? <Failed error={error} onRetry={onRetry} /> : <p className="data-empty">Loading orders…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">{all.length ? 'No orders from this department.' : 'No medicine orders yet. New orders show up here.'}</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table phov-qtable">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Patient</th>
                <th scope="col" className="labov-area">
                  Dept
                </th>
                <th scope="col">Prescription</th>
                <th scope="col">Priority</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => {
                const st = orderStatus(o);
                const flagged = matchesOrderFilter(o, 'flagged');
                const meds = medicines(o);
                return (
                  <tr key={o.id} className={flagged ? 'is-critical' : undefined}>
                    <td className="labov-time">{displayTime(new Date(o.orderedAt))}</td>
                    <td>
                      <Who name={o.patientName} tip={`${o.patientName} · ${o.patientUhid} · ${o.number}${o.ward ? ` · ${o.ward}` : ''}`} />
                    </td>
                    <td className="labov-area">{SETTING_LABEL[o.setting]}</td>
                    <td>
                      <span className="labov-who phov-meds" data-tip={o.takeHome ? `Take-home: ${meds}` : meds}>
                        {o.takeHome && <House size={13} strokeWidth={2.2} className="phov-home" aria-label="Take-home" />}
                        <span>{meds}</span>
                      </span>
                    </td>
                    <td>
                      <span className={`status-pill sm ${PRIORITY_TONE[o.priority]}`}>{PRIORITY_LABEL[o.priority]}</span>
                    </td>
                    <td>
                      <span className={`status-pill sm ${flagged && st.label === 'To check' ? 'red' : st.tone}`} data-tip={flagged ? 'A red safety flag is on this order' : undefined}>
                        {st.label}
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

/** STAT orders: the newest first, with where each has got to. */
const StatRequests: React.FC<{ orders: PharmacyOrderView[] | null; onSeeAll(): void }> = ({ orders, onSeeAll }) => {
  const stat = (orders ?? []).filter((o) => o.priority === 'stat');
  const open = stat.filter((o) => !['Issued', 'Done', 'Cancelled', 'Closed'].includes(orderStatus(o).label)).length;
  return (
    <section className="medios-card bagent-card lab-card phov-stat" aria-label="Emergency and STAT requests">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Emergency / STAT Requests</h3>
          {open > 0 && (
            <span className="phov-stat-badge">
              <Siren size={12} aria-hidden="true" />
              STAT {open}
            </span>
          )}
        </div>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {!orders ? (
        <p className="data-empty">Loading…</p>
      ) : stat.length === 0 ? (
        <p className="data-empty">No STAT orders.</p>
      ) : (
        <table className="labov-table phov-stable">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Patient</th>
              <th scope="col">Item</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {stat.slice(0, SIDE_ROWS).map((o) => {
              const st = orderStatus(o);
              return (
                <tr key={o.id}>
                  <td className="labov-time">{displayTime(new Date(o.orderedAt))}</td>
                  <td>
                    <span className="labov-clip" data-tip={`${o.patientName} · ${o.patientUhid} · ${SETTING_LABEL[o.setting]}`}>
                      {o.patientName}
                    </span>
                  </td>
                  <td>
                    <span className="labov-clip" data-tip={medicines(o)}>
                      {medicines(o)}
                    </span>
                  </td>
                  <td>
                    <span className={`status-pill sm ${st.tone}`}>{st.label}</span>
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

/** Open queries: medicines on hold until the doctor answers (the mockup's "Clarification"). */
const Clarifications: React.FC<{ lines: PharmacyLineView[] | null; onSeeAll(): void }> = ({ lines, onSeeAll }) => {
  const open = (lines ?? []).filter(hasOpenQuery);
  return (
    <section className="medios-card bagent-card lab-card phov-clar" aria-label="Clarifications">
      <div className="card-header-row">
        <h3 className="card-title">Clarifications{lines ? ` (${open.length})` : ''}</h3>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {!lines ? (
        <p className="data-empty">Loading…</p>
      ) : open.length === 0 ? (
        <p className="data-empty">No queries waiting for a doctor.</p>
      ) : (
        <ul className="phov-list">
          {open.slice(0, SIDE_ROWS).map((l) => (
            <li key={l.id} className="phov-list-row">
              <span className="phov-list-icon is-query" aria-hidden="true">
                <MessageCircleQuestion size={15} strokeWidth={2} />
              </span>
              <span className="phov-list-text">
                <span className="phov-list-title">{l.medicineLabel}</span>
                <span className="phov-list-sub">
                  {l.patient.name} · {l.orderNumber}
                  {l.query ? ` · asked by ${l.query.by.name}` : ''}
                </span>
              </span>
              <span className={`status-pill sm ${PRIORITY_TONE[l.priority]}`}>{PRIORITY_LABEL[l.priority]}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/** Medicines issued today, newest first, with who issued them and from which store. */
const DispensingLog: React.FC<{ orders: PharmacyOrderView[] | null; live: boolean }> = ({ orders, live }) => {
  const narrow = useMediaQuery('(max-width: 900px)');
  const all = (orders ?? [])
    .flatMap((o) => o.lines.filter((l) => l.issued && isClinicToday(l.issued.at)).map((l) => ({ o, l, at: l.issued!.at })))
    .sort((a, b) => b.at.localeCompare(a.at));
  // Phones show the newest few; wider screens scroll the whole day inside the card.
  const rows = narrow ? all.slice(0, SHORT_LIST) : all;
  return (
    <section className="medios-card bagent-card lab-card phov-log" aria-label="Dispensing log today">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Dispensing Log (Today)</h3>
          <LivePill live={live} />
        </div>
      </div>
      {!orders ? (
        <p className="data-empty">Loading…</p>
      ) : all.length === 0 ? (
        <p className="data-empty">Nothing issued yet today.</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table phov-ltable">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Patient</th>
                <th scope="col">Medicine</th>
                <th scope="col">Qty</th>
                <th scope="col" className="labov-area">
                  Issued by
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ o, l, at }) => (
                <tr key={l.id}>
                  <td className="labov-time">{displayTime(new Date(at))}</td>
                  <td>
                    <Who name={o.patientName} tip={`${o.patientName} · ${o.patientUhid} · ${o.number}`} />
                  </td>
                  <td>
                    <span className="labov-clip" data-tip={`${l.medicineLabel} · ${STORE_LABEL[(l.issued!.store as 'main' | 'er') ?? 'main'] ?? l.issued!.store}`}>
                      {l.medicineLabel}
                    </span>
                  </td>
                  <td className="labov-time">{l.issued!.quantity ?? l.quantity ?? '—'}</td>
                  <td className="labov-area">
                    <span className="labov-clip">{l.issued!.by.name}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length < all.length && <p className="er-hint lab-more">The latest {rows.length} of {all.length} issued today.</p>}
        </div>
      )}
    </section>
  );
};

/** The mockup's "Inventory Status (Top 8)": the products nearest their reorder level first. */
const InventoryStatus: React.FC<{ stock: PharmacyStockRow[] | null; onSeeAll(): void }> = ({ stock, onSeeAll }) => {
  const rows = [...(stock ?? [])].sort((a, b) => Number(b.low) - Number(a.low) || a.usable / Math.max(a.reorderLevel, 1) - b.usable / Math.max(b.reorderLevel, 1)).slice(0, INVENTORY_ROWS);
  return (
    <section className="medios-card bagent-card lab-card phov-inv" aria-label="Inventory status">
      <div className="card-header-row">
        <h3 className="card-title">Inventory Status (Lowest {INVENTORY_ROWS})</h3>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {!stock ? (
        <p className="data-empty">Loading stock…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No stock recorded yet.</p>
      ) : (
        <table className="labov-table phov-itable">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="labov-area">
                Store
              </th>
              <th scope="col">Current</th>
              <th scope="col">Min level</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={`${r.product}:${r.store}`}>
                <td>
                  <span className="labov-clip" data-tip={r.label}>
                    {r.label}
                  </span>
                </td>
                <td className="labov-area">{r.store === 'er' ? 'ER' : 'Main'}</td>
                <td className={`labov-time${r.low ? ' phov-cur-low' : ' phov-cur-ok'}`}>{r.usable}</td>
                <td className="labov-time">{r.reorderLevel}</td>
                <td>
                  <span className={`status-pill sm ${r.low ? 'red' : 'green'}`}>{r.low ? 'Low stock' : 'In stock'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
};

const StockAlerts: React.FC<{ alerts: PharmacyOverviewData['stockAlerts'] | undefined; onSeeAll(): void }> = ({ alerts, onSeeAll }) => (
  <section className="medios-card bagent-card lab-card phov-low" aria-label="Stock alerts">
    <div className="card-header-row">
      <h3 className="card-title">Stock Alerts{alerts ? ` (${alerts.low.length})` : ''}</h3>
      <button type="button" className="text-link" onClick={onSeeAll}>
        View all
      </button>
    </div>
    {!alerts ? (
      <p className="data-empty">Loading…</p>
    ) : alerts.low.length === 0 ? (
      <p className="data-empty">Nothing is below its reorder level.</p>
    ) : (
      <ul className="phov-list">
        {alerts.low.slice(0, SIDE_ROWS).map((r) => (
          <li key={`${r.product}:${r.store}`} className="phov-list-row">
            <span className="phov-list-icon is-low" aria-hidden="true">
              <TriangleAlert size={15} strokeWidth={2} />
            </span>
            <span className="phov-list-text">
              <span className="phov-list-title">{r.label}</span>
              <span className="phov-list-sub">{STORE_LABEL[r.store]}</span>
            </span>
            <span className="phov-figs">
              <span>
                Current <strong>{r.usable}</strong>
              </span>
              <span>Min {r.reorderLevel}</span>
            </span>
            <span className="status-pill sm red">Low stock</span>
          </li>
        ))}
      </ul>
    )}
  </section>
);

/** Days to expiry from the clinic's day (the near-expiry window is counted the same way). */
const daysLeft = (expiry: string) => Math.ceil((new Date(expiry).getTime() - clinicNow().getTime()) / DAY_MS);

const ExpiryAlerts: React.FC<{ alerts: PharmacyOverviewData['stockAlerts'] | undefined; onSeeAll(): void }> = ({ alerts, onSeeAll }) => {
  const rows = alerts ? [...alerts.expired.map((b) => ({ b, expired: true })), ...alerts.nearExpiry.map((b) => ({ b, expired: false }))] : [];
  return (
    <section className="medios-card bagent-card lab-card phov-exp" aria-label="Expiry alerts">
      <div className="card-header-row">
        <h3 className="card-title">Expiry Alerts{alerts ? ` (${rows.length})` : ''}</h3>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {!alerts ? (
        <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No batches near or past expiry.</p>
      ) : (
        <table className="labov-table phov-etable">
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className="labov-area">
                Batch
              </th>
              <th scope="col">Expiry</th>
              <th scope="col">Days</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, SIDE_ROWS).map(({ b, expired }) => {
              const left = daysLeft(b.expiry);
              return (
                <tr key={`${b.product}:${b.store}:${b.batchNo}`} className={expired ? 'is-late' : undefined}>
                  <td>
                    <span className="labov-clip" data-tip={`${b.label} · ${b.store === 'er' ? 'ER' : 'Main'} · ${b.quantity} left`}>
                      {b.label}
                    </span>
                  </td>
                  <td className="labov-area labov-time">{b.batchNo}</td>
                  <td className="labov-time">{displayDay(b.expiry)}</td>
                  <td className="labov-time">{expired ? '—' : Math.max(0, left)}</td>
                  <td>
                    <span className={`status-pill sm ${expired ? 'red' : 'orange'}`}>{expired ? 'Expired' : 'Expiring'}</span>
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

const CheckTimeCard: React.FC<{ rows: PharmacyOverviewData['checkTime'] | undefined; onSeeAll(): void }> = ({ rows, onSeeAll }) => (
  <section className="medios-card bagent-card lab-card phov-check" aria-label="Check time against target">
    <div className="card-header-row">
      <h3 className="card-title">Check Time Against Target</h3>
      <button type="button" className="text-link" onClick={onSeeAll}>
        View reports
      </button>
    </div>
    {!rows ? (
      <p className="data-empty">Loading…</p>
    ) : (
      <table className="labov-table phov-ctable">
        <thead>
          <tr>
            <th scope="col">Priority</th>
            <th scope="col">Checked</th>
            <th scope="col">Avg</th>
            <th scope="col">Target</th>
            <th scope="col">On time</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.priority}>
              <td>
                <span className={`status-pill sm ${PRIORITY_TONE[r.priority]}`}>{PRIORITY_LABEL[r.priority]}</span>
              </td>
              <td className="labov-time">{r.count}</td>
              <td className="labov-time">{minutesText(r.avgMin)}</td>
              <td className="labov-time">{r.targetMin} min</td>
              <td>
                {r.onTimePct === null ? <span className="er-ok">—</span> : <span className={`status-pill sm ${r.onTimePct >= 80 ? 'green' : r.onTimePct >= 50 ? 'orange' : 'red'}`}>{r.onTimePct}%</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </section>
);
