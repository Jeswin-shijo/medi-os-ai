import React, { useEffect, useMemo, useState } from 'react';
import { CircleDollarSign, FileText, PiggyBank, ReceiptText, Sparkles, TriangleAlert, Undo2, UserRound, type LucideIcon } from 'lucide-react';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CoordinatorEvent, RevenueBill, RevenueOverview as OverviewData, RevenueText } from '../../types';
import { displayDay, displayTime } from '../../utils/clinicDate';
import { formatRupees } from '../../utils/money';
import { BILL_KIND_LABEL, NEED_LABEL, NEED_TONE, PAY_MODE_LABEL, balanceText } from '../../utils/revenue';
import { StatCard } from '../beds/StatCard';
import { RevenueFlowCard } from './RevenueFlowCard';
import { OccupancyRing } from '../beds/charts/OccupancyRing';
import { LivePill } from '../beds/LivePill';

const NEEDS_ROWS = 10;
const MODE_TONE: Record<string, string> = { cash: 'var(--green-emerald)', upi: 'var(--flow-blue)', card: 'var(--agent-lab)', kiosk: 'var(--orange-amber)' };
const RECENT_ROWS = 8;

export type RevenueTab = 'overview' | 'bills' | 'estimates' | 'payments' | 'prices' | 'approvals';

interface RevenueOverviewProps {
  overview: OverviewData | null;
  error: string | null;
  live: boolean;
  lastEvent: CoordinatorEvent | null;
  /** Bumps with every Revenue change: the bill list refetches. */
  version: number;
  onRetry(): void;
  onTab(tab: RevenueTab): void;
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

/** Mockup 10: five figures, then revenue by bill type, the workflow and recent payments, then bills needing action, what is outstanding, collections, prices and insights. */
export const RevenueOverview: React.FC<RevenueOverviewProps> = ({ overview, error, live, lastEvent, version, onRetry, onTab }) => {
  const [bills, setBills] = useState<RevenueBill[] | null>(null);
  useEffect(() => {
    let alive = true;
    revenueService
      .bills()
      .then((b) => alive && setBills(b))
      .catch(() => alive && setBills((v) => v ?? []));
    return () => {
      alive = false;
    };
  }, [version]);
  return (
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

      <div className="revov-grid">
        <ByKindCard bills={bills} onSeeAll={() => onTab('bills')} />
        <RevenueFlowCard overview={overview} lastEvent={lastEvent} />
        <RecentCard overview={overview} live={live} onSeeAll={() => onTab('payments')} />
        <NeedsActionCard overview={overview} onSeeAll={() => onTab('bills')} />
        <OutstandingCard bills={bills} />
        <ByModeCard overview={overview} />
        <NeedsPriceCard overview={overview} />
        <InsightsCard overview={overview} onTab={onTab} />
      </div>
    </div>
  );
};

const Cards: React.FC<{ cards: OverviewData['cards'] }> = ({ cards }) => (
  <div className="cols-5 bagent-grid">
    <StatCard icon={CircleDollarSign} tone="green" title="Collected today" data={cards.collectedToday} display={formatRupees(cards.collectedToday.value)} />
    <StatCard icon={ReceiptText} tone="blue" title="Open bills" data={cards.openBills} goodWhenUp={false} />
    <StatCard icon={PiggyBank} tone="amber" title="Deposits due" data={cards.depositsDue} goodWhenUp={false} />
    <StatCard icon={FileText} tone="purple" title="Final bills waiting" data={cards.finalWaiting} goodWhenUp={false} />
    <StatCard icon={Undo2} tone="red" title="Refunds due" data={cards.refundsDue} goodWhenUp={false} />
  </div>
);

const NeedsActionCard: React.FC<{ overview: OverviewData | null; onSeeAll(): void }> = ({ overview, onSeeAll }) => {
  const rows = useMemo(() => overview?.needsAction ?? [], [overview]);
  return (
    <section className="medios-card bagent-card lab-card revov-needs" aria-label="Bills needing action">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Bills Needing Action{overview ? ` (${rows.length})` : ''}</h3>
          <span className="bagent-hint">Deposits, top-ups, final bills and refunds, oldest first</span>
        </div>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">Nothing is waiting. No deposit, final bill or refund needs the desk.</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table revov-ntable">
            <thead>
              <tr>
                <th scope="col">Needs</th>
                <th scope="col">Patient</th>
                <th scope="col" className="labov-area">
                  Bill
                </th>
                <th scope="col" className="rev-money">
                  Amount
                </th>
                <th scope="col">Waiting</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, NEEDS_ROWS).map((r) => {
                const asked =
                  r.need === 'refund'
                    ? r.amount != null
                      ? formatRupees(r.amount)
                      : null
                    : r.need === 'deposit' || r.need === 'topup'
                      ? askedIn(r.title)
                      : null;
                const bal = balanceText(r.balance, r.need === 'final' || r.need === 'refund' ? 'final' : 'open');
                return (
                  <tr key={`${r.billId}:${r.need}`}>
                    <td>
                      <span className={`status-pill sm ${NEED_TONE[r.need]}`}>{NEED_LABEL[r.need]}</span>
                    </td>
                    <td>
                      <span className="labov-who" data-tip={`${r.patientName} · ${r.patientUhid}`}>
                        <UserRound size={14} strokeWidth={2} aria-hidden="true" />
                        <span>{r.patientName}</span>
                      </span>
                    </td>
                    <td className="labov-area labov-time" data-tip={BILL_KIND_LABEL[r.kind] ?? r.kind}>
                      {r.number}
                    </td>
                    <td
                      className="rev-money labov-time"
                      data-tip={asked ? `${bal.text} · ${asked} ${r.need === 'refund' ? 'to pay' : 'to collect'}` : bal.text}
                    >
                      {asked ?? bal.text}
                    </td>
                    <td className="labov-time">{waited(r.since)}</td>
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
    <section className="medios-card bagent-card lab-card revov-mode" aria-label="Collections by mode">
      <div className="card-header-row">
        <h3 className="card-title">Collections by Mode (Today)</h3>
        {overview && (
          <span className="bagent-hint">
            {displayDay(overview.day)} · {formatRupees(total)}
          </span>
        )}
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
                <span className="revov-bar revov-mode-bar" role="img" aria-label={`${PAY_MODE_LABEL[m.mode]}: ${pct}% of today's collections`}>
                  <span style={{ width: `${pct}%`, background: MODE_TONE[m.mode] }} />
                </span>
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
    <section className="medios-card bagent-card lab-card revov-price" aria-label="Lines that need a price">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Needs Price</h3>
          <span className="bagent-hint">Charged without a price. On the bill, use Correct → Change price; ₹0 confirms the line is free</span>
        </div>
        {overview && (
          <span className={`status-pill sm ${rows.length ? 'orange' : 'green'}`}>
            {rows.length ? `${rows.length} line${rows.length === 1 ? '' : 's'}` : 'None'}
          </span>
        )}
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

const RecentCard: React.FC<{ overview: OverviewData | null; live: boolean; onSeeAll(): void }> = ({ overview, live, onSeeAll }) => {
  const rows = (overview?.recent ?? []).slice(0, RECENT_ROWS);
  return (
    <section className="medios-card bagent-card lab-card revov-recent" aria-label="Recent payments">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Recent Payments</h3>
          <LivePill live={live} />
        </div>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No payment has been taken yet.</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table revov-rtable">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Patient</th>
                <th scope="col" className="labov-area">
                  Bill
                </th>
                <th scope="col" className="rev-money">
                  Amount
                </th>
                <th scope="col">Mode</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.receiptNumber} className={p.cancelled ? 'rev-cancelled' : undefined}>
                  <td className="labov-time">{displayTime(new Date(p.at))}</td>
                  <td>
                    <span className="labov-who" data-tip={`${p.patientName} · ${p.patientUhid} · ${p.receiptNumber}`}>
                      <UserRound size={14} strokeWidth={2} aria-hidden="true" />
                      <span>{p.patientName}</span>
                    </span>
                  </td>
                  <td className="labov-area labov-time" data-tip={BILL_KIND_LABEL[p.kind] ?? p.kind}>
                    {p.billNumber}
                  </td>
                  <td className="rev-money labov-time">{formatRupees(p.amount)}</td>
                  <td>
                    {p.cancelled ? (
                      <span className="status-pill sm gray">Cancelled</span>
                    ) : (
                      <span className="status-pill sm green">{PAY_MODE_LABEL[p.mode] ?? p.mode}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const KIND_ORDER = ['opd', 'er', 'admission', 'walk-in'] as const;
const KIND_TONE: Record<string, string> = { opd: 'var(--flow-blue)', er: 'var(--agent-er)', admission: 'var(--agent-lab)', 'walk-in': 'var(--green-emerald)' };

/** The mockup's "Revenue by Department": charges, payments and bills by the bill's kind, across the bills on record. */
const ByKindCard: React.FC<{ bills: RevenueBill[] | null; onSeeAll(): void }> = ({ bills, onSeeAll }) => {
  const rows = KIND_ORDER.map((k) => {
    const list = (bills ?? []).filter((b) => b.kind === k);
    return {
      kind: k,
      count: list.length,
      charges: list.reduce((t, b) => t + b.totals.charges, 0),
      paid: list.reduce((t, b) => t + b.totals.payments, 0),
      open: list.filter((b) => b.state !== 'settled').length
    };
  });
  const top = Math.max(1, ...rows.map((r) => r.charges));
  return (
    <section className="medios-card bagent-card lab-card revov-kind" aria-label="Revenue by bill type">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Revenue by Bill Type</h3>
          <span className="bagent-hint">Every bill on record</span>
        </div>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {!bills ? (
        <p className="data-empty">Loading…</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table revov-ktable">
            <thead>
              <tr>
                <th scope="col">Type</th>
                <th scope="col" className="rev-money">
                  Charged
                </th>
                <th scope="col" className="rev-money">
                  Paid
                </th>
                <th scope="col">Bills</th>
                <th scope="col" aria-label="Share of charges" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.kind}>
                  <td>
                    <span className="labov-who">
                      <span className="revov-dot" style={{ background: KIND_TONE[r.kind] }} aria-hidden="true" />
                      <span>{BILL_KIND_LABEL[r.kind]}</span>
                    </span>
                  </td>
                  <td className="rev-money labov-time">{formatRupees(r.charges)}</td>
                  <td className="rev-money labov-time revov-paid">{formatRupees(r.paid)}</td>
                  <td className="labov-time" data-tip={`${r.open} open or awaiting settlement`}>
                    {r.count}
                  </td>
                  <td>
                    <span className="revov-bar" aria-hidden="true">
                      <span style={{ width: `${(r.charges / top) * 100}%`, background: KIND_TONE[r.kind] }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

/** The mockup's "Outstanding Receivables": what is still due on open and final bills, by the bill's kind. */
const OutstandingCard: React.FC<{ bills: RevenueBill[] | null }> = ({ bills }) => {
  const due = (bills ?? []).filter((b) => b.state !== 'settled' && b.totals.balance > 0);
  const total = due.reduce((t, b) => t + b.totals.balance, 0);
  const segments = KIND_ORDER.map((k) => ({
    label: BILL_KIND_LABEL[k],
    value: due.filter((b) => b.kind === k).reduce((t, b) => t + b.totals.balance, 0),
    color: KIND_TONE[k]
  }));
  const oldest = [...due].sort((a, b) => a.openedAt.localeCompare(b.openedAt))[0];
  return (
    <section className="medios-card bagent-card lab-card revov-out" aria-label="Outstanding receivables">
      <div className="card-header-row">
        <h3 className="card-title">Outstanding Receivables</h3>
        {bills && <span className="bagent-hint">{due.length} bills with a balance</span>}
      </div>
      {!bills ? (
        <p className="data-empty">Loading…</p>
      ) : total === 0 ? (
        <p className="data-empty">Nothing is outstanding on any bill.</p>
      ) : (
        <>
          <div className="revov-ring">
            <OccupancyRing segments={segments} centerValue={formatRupees(total)} centerLabel="outstanding" format={formatRupees} />
          </div>
          {oldest && (
            <p className="er-hint revov-oldest">
              Oldest: {oldest.number} · {oldest.patientName} · {formatRupees(oldest.totals.balance)}
            </p>
          )}
        </>
      )}
    </section>
  );
};

interface Insight {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  sub: string;
  action: string;
  tab: RevenueTab;
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The mockup's insights: fixed rules over the desk's lists (no AI), with the AI's explain-and-summarise box (SAMPLE) under them. */
const InsightsCard: React.FC<{ overview: OverviewData | null; onTab(tab: RevenueTab): void }> = ({ overview, onTab }) => {
  const all: Insight[] = [];
  const needs = overview?.needsAction ?? [];
  const finals = needs.filter((r) => r.need === 'final');
  if (finals.length)
    all.push({
      key: 'final',
      icon: FileText,
      tone: 'var(--agent-lab)',
      title: `${plural(finals.length, 'final bill waits', 'final bills wait')} to be prepared`,
      sub: `${finals[0].number} · ${finals[0].patientName}`,
      action: 'Prepare',
      tab: 'bills'
    });
  const refunds = needs.filter((r) => r.need === 'refund');
  if (refunds.length)
    all.push({
      key: 'refund',
      icon: Undo2,
      tone: 'var(--red-rose)',
      title: `${plural(refunds.length, 'refund is', 'refunds are')} due`,
      sub: `${refunds[0].number}${refunds[0].amount != null ? ` · ${formatRupees(refunds[0].amount)}` : ''}`,
      action: 'Pay',
      tab: 'bills'
    });
  const deposits = needs.filter((r) => r.need === 'deposit' || r.need === 'topup');
  if (deposits.length)
    all.push({
      key: 'deposit',
      icon: PiggyBank,
      tone: 'var(--flow-blue)',
      title: `${plural(deposits.length, 'deposit or top-up', 'deposits or top-ups')} to collect`,
      sub: 'Reminders only: care is never held up',
      action: 'Collect',
      tab: 'bills'
    });
  const price = overview?.needsPrice.length ?? 0;
  if (price)
    all.push({
      key: 'price',
      icon: TriangleAlert,
      tone: 'var(--orange-amber)',
      title: `${plural(price, 'line needs', 'lines need')} a price`,
      sub: 'Correct → Change price on the bill',
      action: 'Price',
      tab: 'prices'
    });
  const shown = all.slice(0, 4);
  return (
    <section className="medios-card bagent-card er-card er-inscard revov-ins" aria-label="Agent insights and recommendations">
      <div className="card-header-row">
        <h3 className="card-title">Agent Insights & Recommendations</h3>
        <span className="er-rules-tag" data-tip="Worked out by fixed rules from the desk's lists; the AI box below writes from totals only">
          Rules
        </span>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">All clear: no final bill, refund, deposit or missing price waits for the desk.</p>
      ) : (
        <ul className="er-ins">
          {shown.map((i) => (
            <li key={i.key} className="er-ins-row" style={{ '--kpi': i.tone } as React.CSSProperties}>
              <span className="er-ins-icon" aria-hidden="true">
                <i.icon size={18} strokeWidth={2} />
              </span>
              <span className="er-ins-text">
                <span className="er-ins-title">{i.title}</span>
                <span className="er-ins-sub">{i.sub}</span>
              </span>
              <button type="button" className="btn-primary btn-sm er-ins-btn" onClick={() => onTab(i.tab)} aria-label={`${i.action}: ${i.title}`}>
                {i.action}
              </button>
            </li>
          ))}
        </ul>
      )}
      <AiCard overview={overview} />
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
    <div className="disov-summary revov-ai" aria-label="Explain and summarise">
      {result ? (
        <p className="sch-summary" aria-live="polite">
          <strong>{result.what}.</strong> {result.text} {result.sample && <span className="status-pill sm purple">SAMPLE</span>}
        </p>
      ) : (
        <p className="er-hint">Summarise today, or explain a bill in plain words. The AI sees totals and counts only: no names or bill numbers.</p>
      )}
      {error && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
      <div className="sch-summary-actions">
        <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => void run('summary')}>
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
            <button type="button" className="btn-secondary btn-sm" disabled={busy || !chosen} onClick={() => void run('explain')}>
              Explain this bill
            </button>
          </>
        )}
      </div>
    </div>
  );
};
