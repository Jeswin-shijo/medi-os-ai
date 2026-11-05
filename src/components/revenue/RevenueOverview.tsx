import React, { useMemo, useState } from 'react';
import { CircleDollarSign, FileText, PiggyBank, ReceiptText, Sparkles, Undo2 } from 'lucide-react';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CoordinatorEvent, RevenueOverview as OverviewData, RevenueText } from '../../types';
import { displayDay, displayTime } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
import { formatRupees } from '../../utils/money';
import { BILL_KIND_LABEL, NEED_LABEL, NEED_TONE, PAY_MODE_LABEL, balanceText } from '../../utils/revenue';
import { StatCard } from '../beds/StatCard';
import { MeterBar } from '../beds/charts/MeterBar';
import { RevenueWorkflowDiagram } from './RevenueWorkflowDiagram';

const NEEDS_ROWS = 10;
const RECENT_ROWS = 8;

interface RevenueOverviewProps {
  overview: OverviewData | null;
  error: string | null;
  lastEvent: CoordinatorEvent | null;
  onRetry(): void;
}

const Failed: React.FC<{ error: string; onRetry(): void }> = ({ error, onRetry }) => (
  <p className="data-empty" role="alert">
    {error}{' '}
    <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
      Try again
    </button>
  </p>
);

/** "12 min", "3 h", "2 d": how long a task has waited. */
const waited = (iso: string): string => {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return min < 60 ? `${min} min` : min < 1440 ? `${Math.round(min / 60)} h` : `${Math.round(min / 1440)} d`;
};

/** The Overview tab: the cards, bills needing action, collections by mode, lines without a price, the workflow and the AI box. */
export const RevenueOverview: React.FC<RevenueOverviewProps> = ({ overview, error, lastEvent, onRetry }) => (
  <div className="bagent-overview rev-body">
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
      <div className="medios-card data-empty">Loading the bills…</div>
    )}

    <NeedsActionCard overview={overview} />

    <div className="cols-2 bagent-grid er-lower">
      <ByModeCard overview={overview} />
      <NeedsPriceCard overview={overview} />
    </div>
    <RecentCard overview={overview} />

    <div className="cols-2 bagent-grid er-lower">
      <section className="medios-card bagent-card er-side" aria-label="Workflow">
        <div className="card-header-row">
          <h3 className="card-title">Revenue workflow</h3>
        </div>
        <RevenueWorkflowDiagram lastEvent={lastEvent} />
      </section>
      <AiCard overview={overview} />
    </div>
  </div>
);

const Cards: React.FC<{ cards: OverviewData['cards'] }> = ({ cards }) => (
  <div className="cols-5 bagent-grid">
    <StatCard icon={CircleDollarSign} tone="green" title="Collected today" data={cards.collectedToday} display={formatRupees(cards.collectedToday.value)} />
    <StatCard icon={ReceiptText} tone="blue" title="Open bills" data={cards.openBills} goodWhenUp={false} />
    <StatCard icon={PiggyBank} tone="amber" title="Deposits due" data={cards.depositsDue} goodWhenUp={false} />
    <StatCard icon={FileText} tone="purple" title="Final bills waiting" data={cards.finalWaiting} goodWhenUp={false} />
    <StatCard icon={Undo2} tone="red" title="Refunds due" data={cards.refundsDue} goodWhenUp={false} />
  </div>
);

const NeedsActionCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => overview?.needsAction ?? [], [overview]);
  const shown = showAll ? rows : rows.slice(0, NEEDS_ROWS);
  return (
    <section className="medios-card bagent-card" aria-label="Bills needing action">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Bills needing action</h3>
          <span className="bagent-hint">Deposits, top-ups, final bills and refunds, oldest first</span>
        </div>
        {overview && <span className={`status-pill sm ${rows.length ? 'orange' : 'green'}`}>{rows.length ? `${rows.length} waiting` : 'All clear'}</span>}
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">Nothing is waiting. No deposit, final bill or refund needs the desk.</p>
      ) : (
        <>
          <div className="table-scroll" style={tableMin(640)}>
            <table className="data-table lab-table">
              <thead>
                <tr>
                  <th scope="col">Needs</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Bill</th>
                  <th scope="col" className="rev-money">
                    Balance
                  </th>
                  <th scope="col">Waiting</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={`${r.billId}:${r.need}`}>
                    <td>
                      <span className={`status-pill sm ${NEED_TONE[r.need]}`}>{NEED_LABEL[r.need]}</span>
                      {r.need === 'refund' && r.amount != null && <span className="er-sub lab-block">{formatRupees(r.amount)} to pay</span>}
                      {(r.need === 'deposit' || r.need === 'topup') && askedIn(r.title) && <span className="er-sub lab-block">{askedIn(r.title)} to collect</span>}
                    </td>
                    <td>
                      <span className="er-name">{r.patientName}</span>
                      <span className="er-sub lab-block">{r.patientUhid}</span>
                    </td>
                    <td className="lab-num">
                      {r.number}
                      <span className="er-sub lab-block">{BILL_KIND_LABEL[r.kind] ?? r.kind}</span>
                    </td>
                    <td className="rev-money lab-num">{balanceText(r.balance, r.need === 'final' || r.need === 'refund' ? 'final' : 'open').text}</td>
                    <td className="lab-time">{waited(r.since)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {rows.length > NEEDS_ROWS && (
            <p className="er-hint lab-more">
              {showAll ? `Showing all ${rows.length}.` : `Showing ${NEEDS_ROWS} of ${rows.length}.`}{' '}
              <button type="button" className="btn-secondary btn-sm" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show fewer' : 'Show all'}
              </button>
            </p>
          )}
        </>
      )}
    </section>
  );
};

/**
 * The amount a deposit or top-up task asks for, as its title states it ("Collect advance ₹54,700: BL-0028"). The bill's balance
 * can be "Nothing due" while an advance for a booked procedure is still to collect, so the row shows both.
 */
function askedIn(title: string): string | null {
  return /₹[\d,]+/.exec(title)?.[0] ?? null;
}

const ByModeCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  // The kiosk's row shows once it has taken money, so a desk without a kiosk sees the card as before.
  const modes = (['cash', 'upi', 'card', 'kiosk'] as const)
    .map((m) => ({ mode: m, amount: overview?.byMode[m] ?? 0 }))
    .filter((m) => m.mode !== 'kiosk' || m.amount > 0);
  const total = modes.reduce((t, m) => t + m.amount, 0);
  return (
    <section className="medios-card bagent-card er-side" aria-label="Collections by mode">
      <div className="card-header-row">
        <h3 className="card-title">Collections by mode</h3>
        {overview && <span className="bagent-hint">{displayDay(overview.day)} · {formatRupees(total)}</span>}
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : total === 0 ? (
        <p className="data-empty">No payment has been taken today.</p>
      ) : (
        <ul className="sch-rooms">
          {modes.map((m) => {
            const pct = Math.round((m.amount / total) * 100);
            return (
              <li key={m.mode} className="sch-room">
                <span className="sch-room-name">{PAY_MODE_LABEL[m.mode]}</span>
                <span className="sch-room-qty">
                  {formatRupees(m.amount)} · {pct}%
                </span>
                <MeterBar value={m.amount} max={total} label={`${PAY_MODE_LABEL[m.mode]}: ${pct}% of today's collections`} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

const NeedsPriceCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const rows = overview?.needsPrice ?? [];
  return (
    <section className="medios-card bagent-card er-side" aria-label="Lines that need a price">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Needs price</h3>
          <span className="bagent-hint">Charged without a price. On the bill, use Correct → Change price; ₹0 confirms the line is free</span>
        </div>
        {overview && <span className={`status-pill sm ${rows.length ? 'orange' : 'green'}`}>{rows.length ? `${rows.length} line${rows.length === 1 ? '' : 's'}` : 'None'}</span>}
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">Every line on an open bill has a price.</p>
      ) : (
        <ul className="rev-lines">
          {rows.slice(0, 8).map((r) => (
            <li key={r.lineId} className="rev-line">
              <span className="rev-line-name">{r.name}</span>
              <span className="er-sub">
                {r.billNumber} · {r.qty} × · {r.code}
              </span>
            </li>
          ))}
          {rows.length > 8 && <li className="er-hint">and {rows.length - 8} more</li>}
        </ul>
      )}
    </section>
  );
};

const RecentCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const rows = (overview?.recent ?? []).slice(0, RECENT_ROWS);
  return (
    <section className="medios-card bagent-card" aria-label="Recent payments">
      <div className="card-header-row">
        <h3 className="card-title">Recent payments</h3>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No payment has been taken yet.</p>
      ) : (
        <div className="table-scroll" style={tableMin(640)}>
          <table className="data-table lab-table">
            <thead>
              <tr>
                <th scope="col">Receipt</th>
                <th scope="col">Patient</th>
                <th scope="col">Mode</th>
                <th scope="col" className="rev-money">
                  Amount
                </th>
                <th scope="col">Time</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.receiptNumber} className={p.cancelled ? 'rev-cancelled' : undefined}>
                  <td className="lab-num">
                    {p.receiptNumber}
                    <span className="er-sub lab-block">{p.billNumber}</span>
                  </td>
                  <td>
                    <span className="er-name">{p.patientName}</span>
                    <span className="er-sub lab-block">{p.patientUhid}</span>
                  </td>
                  <td>
                    {PAY_MODE_LABEL[p.mode] ?? p.mode}
                    {p.cancelled && <span className="status-pill sm gray rev-tag">Cancelled</span>}
                  </td>
                  <td className="rev-money lab-num">{formatRupees(p.amount)}</td>
                  <td className="lab-time">{displayTime(new Date(p.at))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const AiCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const [result, setResult] = useState<(RevenueText & { what: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billId, setBillId] = useState('');
  const bills = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of overview?.needsAction ?? []) if (!seen.has(r.billId)) seen.set(r.billId, `${r.number} · ${r.patientName}`);
    return [...seen];
  }, [overview]);
  const chosen = bills.some(([id]) => id === billId) ? billId : '';

  const run = async (what: 'summary' | 'explain') => {
    setBusy(true);
    setError(null);
    try {
      const text = what === 'summary' ? await revenueService.summary() : await revenueService.explain(chosen);
      setResult({ ...text, what: what === 'summary' ? 'Summary of today' : 'About this bill' });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="medios-card bagent-card er-side" aria-label="Explain and summarise">
      <div className="card-header-row">
        <h3 className="card-title">Explain and summarise</h3>
      </div>
      {result ? (
        <p className="sch-summary" aria-live="polite">
          <strong>{result.what}.</strong> {result.text} {result.sample && <span className="status-pill sm purple">SAMPLE</span>}
        </p>
      ) : (
        <p className="data-empty">Summarise today, or explain a bill in plain words. The AI sees totals and counts only; no names or bill numbers.</p>
      )}
      {error && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
      <div className="sch-summary-actions">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run('summary')}>
          <Sparkles size={15} aria-hidden="true" />
          {busy ? 'Working…' : 'Summarise today'}
        </button>
        {bills.length > 0 && (
          <>
            <select className="rev-select" aria-label="Bill to explain" value={chosen} onChange={(e) => setBillId(e.target.value)}>
              <option value="">Choose a bill…</option>
              {bills.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
            <button type="button" className="btn-secondary" disabled={busy || !chosen} onClick={() => void run('explain')}>
              Explain this bill
            </button>
          </>
        )}
      </div>
    </section>
  );
};
