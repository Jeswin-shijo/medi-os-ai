import React, { useMemo, useState } from 'react';
import type { PharmacyOrderView } from '../../types';
import { displayTime } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
import { ORDER_FILTERS, PRIORITY_LABEL, PRIORITY_TONE, matchesOrderFilter, orderStatus, type OrderFilter } from '../../utils/pharmacy';
import { LeavingTime, TakeHomeTag } from '../discharge/TakeHomeTag';

interface PharmacyOrderListProps {
  orders: PharmacyOrderView[] | null;
  /** The most orders the list holds; a list that long may be cut off. */
  orderLimit: number;
  ordersToday: number | null;
  error: string | null;
  onRetry(): void;
}

/** Prescription Queue: every recent order with its medicines, priority and where it has got to, filtered by stage. */
export const PharmacyOrderList: React.FC<PharmacyOrderListProps> = ({ orders, orderLimit, ordersToday, error, onRetry }) => {
  const [filter, setFilter] = useState<OrderFilter>('all');
  const all = useMemo(() => orders ?? [], [orders]);
  const shown = useMemo(() => all.filter((o) => matchesOrderFilter(o, filter)), [all, filter]);
  // The list holds at most `orderLimit` orders. When it is full, more may exist: the counts then read "N+".
  const cut = all.length >= orderLimit;
  const countOf = (f: OrderFilter) => {
    const count = all.filter((o) => matchesOrderFilter(o, f)).length;
    const total = f === 'all' && cut ? Math.max(count, ordersToday ?? 0) : count;
    return cut ? `${total}+` : String(total);
  };
  return (
    <section className="medios-card bagent-card lab-card" aria-label="Prescription queue">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Prescription queue</h3>
          <span className="bagent-hint">Newest first. The chips count orders; the cards count medicine lines.</span>
        </div>
      </div>
      <div className="bagent-filters" role="group" aria-label="Filter orders">
        {ORDER_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chip-btn${f.id === 'flagged' ? ' er-chip is-red' : ''}${filter === f.id ? ' active' : ''}`}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
          >
            {f.label} {orders ? `(${countOf(f.id)})` : ''}
          </button>
        ))}
      </div>
      {!orders ? (
        error ? (
          <p className="data-empty" role="alert">
            {error}{' '}
            <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
              Try again
            </button>
          </p>
        ) : (
          <p className="data-empty">Loading orders…</p>
        )
      ) : shown.length === 0 ? (
        <p className="data-empty">{all.length ? 'No orders match this filter.' : 'No medicine orders yet. New orders show up here.'}</p>
      ) : (
        <div className="table-scroll" style={tableMin(680)}>
          <table className="data-table lab-table">
            <thead>
              <tr>
                <th scope="col">Order</th>
                <th scope="col">Patient</th>
                <th scope="col">Medicines</th>
                <th scope="col">Priority</th>
                <th scope="col">Ordered</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => {
                const status = orderStatus(o);
                const medicines = o.lines.map((l) => l.medicineLabel).join(', ');
                const flagged = matchesOrderFilter(o, 'flagged');
                return (
                  <tr key={o.id}>
                    <td className="lab-num">{o.number}</td>
                    <td>
                      <span className="er-name">{o.patientName}</span>
                      <span className="er-sub lab-block">
                        {o.patientUhid} · {o.ward ? `${o.setting} · ${o.ward}` : o.setting}
                      </span>
                    </td>
                    <td className="lab-tests" data-tip={medicines}>
                      {medicines}
                    </td>
                    <td>
                      <span className={`status-pill sm ${PRIORITY_TONE[o.priority]}`}>{PRIORITY_LABEL[o.priority]}</span>
                    </td>
                    <td className="lab-time">{displayTime(new Date(o.orderedAt))}</td>
                    <td>
                      <span className={`status-pill sm ${status.tone}`}>{status.label}</span>
                      {flagged && <span className="status-pill sm red lab-tag">Flagged</span>}
                      {o.takeHome && <TakeHomeTag className="lab-tag" />}
                      {o.takeHome && o.plannedLeaveAt && <LeavingTime at={o.plannedLeaveAt} className="dis-leaving-row" />}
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
