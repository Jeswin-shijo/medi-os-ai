import React, { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RevenueBill, RevenueBillKind, RevenueBillState } from '../../types';
import { displayDateTime } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
import { formatRupees } from '../../utils/money';
import { BILL_KIND_LABEL, balanceText } from '../../utils/revenue';
import { BillView } from './BillView';

const STATE_TONE: Record<string, string> = { open: 'blue', final: 'purple', settled: 'green' };

interface Props {
  /** The Revenue page's version: bumps on a Revenue event, so the list and open bill refetch. */
  version: number;
  /** Reload the overview after a change made here. */
  onChanged(): void;
  /** Open this bill when the tab shows (from a link or the Overview). */
  initialBillId?: string | null;
}

/** The Running bills tab: a filterable list of bills and the open bill below it. */
export const RevenueBills: React.FC<Props> = ({ version, onChanged, initialBillId }) => {
  const [bills, setBills] = useState<RevenueBill[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<RevenueBillState | ''>('');
  const [kind, setKind] = useState<RevenueBillKind | ''>('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(initialBillId ?? null);
  const [mine, setMine] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    revenueService
      .bills({ state: state || undefined, kind: kind || undefined, q: query || undefined })
      .then((b) => {
        setBills(b);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [state, kind, query]);

  useEffect(() => {
    load();
  }, [load, version, mine]);

  const changed = () => {
    setMine((n) => n + 1);
    onChanged();
  };

  return (
    <div className="rev-body rev-bills">
      <section className="medios-card bagent-card" aria-label="Bills">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Running bills</h3>
            <span className="bagent-hint">Every bill, newest first. Choose one to see it.</span>
          </div>
          {bills && <span className="status-pill sm blue">{bills.length} bill{bills.length === 1 ? '' : 's'}</span>}
        </div>
        <div className="rev-filters">
          <label className="rev-search">
            <Search size={14} aria-hidden="true" />
            <input type="search" className="input-field" placeholder="Bill number, patient or UHID" aria-label="Search bills" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} />
          </label>
          <select className="rev-select" aria-label="Filter by state" value={state} onChange={(e) => setState(e.target.value as RevenueBillState | '')}>
            <option value="">Every state</option>
            <option value="open">Open</option>
            <option value="final">Final</option>
            <option value="settled">Settled</option>
          </select>
          <select className="rev-select" aria-label="Filter by type" value={kind} onChange={(e) => setKind(e.target.value as RevenueBillKind | '')}>
            <option value="">Every type</option>
            {Object.entries(BILL_KIND_LABEL).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </div>
        {error && (
          <p className="data-empty" role="alert">
            {error}{' '}
            <button type="button" className="btn-secondary btn-sm" onClick={load}>Try again</button>
          </p>
        )}
        {!bills && !error ? (
          <p className="data-empty">Loading the bills…</p>
        ) : bills && bills.length === 0 ? (
          <p className="data-empty">No bill matches.</p>
        ) : (
          bills && (
            <div className="table-scroll rev-list-scroll" style={tableMin(680)}>
              <table className="data-table lab-table">
                <thead>
                  <tr>
                    <th scope="col">Bill</th>
                    <th scope="col">Patient</th>
                    <th scope="col">State</th>
                    <th scope="col" className="rev-money">Charges</th>
                    <th scope="col" className="rev-money">Paid</th>
                    <th scope="col" className="rev-money">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {bills.map((b) => (
                    <tr key={b._id} className={`rev-row${selected === b._id ? ' is-selected' : ''}`}>
                      <td className="lab-num">
                        <button type="button" className="rev-row-btn" aria-pressed={selected === b._id} onClick={() => setSelected(b._id)}>
                          {b.number}
                        </button>
                        <span className="er-sub lab-block">{BILL_KIND_LABEL[b.kind] ?? b.kind} · {displayDateTime(new Date(b.openedAt))}</span>
                      </td>
                      <td>
                        <span className="er-name">{b.patientName}</span>
                        <span className="er-sub lab-block">{b.patientUhid}</span>
                      </td>
                      <td>
                        <span className={`status-pill sm ${STATE_TONE[b.state] ?? 'gray'}`}>{b.state === 'final' ? 'Final' : b.state === 'settled' ? 'Settled' : 'Open'}</span>
                      </td>
                      <td className="rev-money lab-num">{formatRupees(b.totals.charges)}</td>
                      <td className="rev-money lab-num">{formatRupees(b.totals.payments)}</td>
                      <td className="rev-money lab-num">{balanceText(b.totals.balance, b.state).text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>

      {selected ? (
        <section className="medios-card bagent-card" aria-label="Bill">
          <BillView key={selected} billId={selected} version={version} onChanged={changed} />
        </section>
      ) : (
        bills &&
        bills.length > 0 && (
          <section className="medios-card bagent-card" aria-label="Bill">
            <p className="data-empty">Choose a bill above to see its charges, payments and final bill.</p>
          </section>
        )
      )}
    </div>
  );
};
