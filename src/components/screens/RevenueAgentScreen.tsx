import React, { useEffect, useId, useState } from 'react';
import { CircleDollarSign, Coins, FileText, PiggyBank, ReceiptText, Undo2 } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { useRevenue } from '../../hooks/useRevenue';
import { REVENUE_BILL_KEY, REVENUE_TAB_KEY, canReadRevenue } from '../../utils/revenue';
import { formatRupees } from '../../utils/money';
import { AgentHeader } from '../agents/AgentHeader';
import { AgentTabs, type AgentTab } from '../agents/AgentTabs';
import { KpiTile } from '../agents/KpiTile';
import { LivePill } from '../beds/LivePill';
import { RevenueApprovals } from '../revenue/RevenueApprovals';
import { RevenueBills } from '../revenue/RevenueBills';
import { RevenueEstimates } from '../revenue/RevenueEstimates';
import { RevenueOverview, type RevenueTab } from '../revenue/RevenueOverview';
import { RevenuePayments } from '../revenue/RevenuePayments';
import { RevenuePriceList } from '../revenue/RevenuePriceList';

type Tab = RevenueTab;

const TABS: AgentTab<Tab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'bills', label: 'Patient Billing' },
  { id: 'estimates', label: 'Estimates' },
  { id: 'payments', label: 'Receivables & Payments' },
  { id: 'prices', label: 'Price List' },
  { id: 'approvals', label: 'Approvals' }
];

const readTab = (): Tab => {
  try {
    const saved = sessionStorage.getItem(REVENUE_TAB_KEY);
    return TABS.some((t) => t.id === saved) ? (saved as Tab) : 'overview';
  } catch {
    return 'overview';
  }
};

/** The bill another screen asked this page to open ("Open bill"); it is cleared once the page has taken it. */
const readBill = (): string | null => {
  try {
    return sessionStorage.getItem(REVENUE_BILL_KEY);
  } catch {
    return null;
  }
};

/** The Revenue Agent: running bills, estimates, deposits, payments, the final bill, refunds and the price list. */
export const RevenueAgentScreen: React.FC = () => {
  const { user } = useApp();
  if (!canReadRevenue(user?.role ?? '')) {
    return (
      <div className="page-scroll-body bagent">
        <section className="medios-card" role="alert">
          <p className="data-empty">You don&apos;t have access to the Revenue Agent.</p>
        </section>
      </div>
    );
  }
  return <RevenueAgentPage />;
};

const RevenueAgentPage: React.FC = () => {
  const revenue = useRevenue();
  const [tab, setTabState] = useState<Tab>(readTab);
  const [openBill, setOpenBill] = useState<string | null>(readBill);
  const tabsId = useId();

  useEffect(() => {
    try {
      sessionStorage.removeItem(REVENUE_BILL_KEY);
    } catch {
      // Nothing to clear.
    }
  }, []);

  const setTab = (next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(REVENUE_TAB_KEY, next);
    } catch {
      // Not remembered; the tabs still work.
    }
  };
  const cards = revenue.overview?.cards;
  const needs = revenue.overview?.needsAction ?? [];
  const tabs = TABS.map((t) => (t.id === 'bills' ? { ...t, count: needs.length } : t));

  return (
    <div className="page-scroll-body bagent lab-screen" style={{ '--accent': 'var(--agent-revenue)', '--accent-ink': 'var(--ink-on-bright)' } as React.CSSProperties}>
      <AgentHeader
        title="Revenue Agent"
        icon={Coins}
        accent="var(--agent-revenue)"
        badge={<LivePill live={revenue.live} />}
        subtitle="Keeps each patient's running bill, asks for deposits, drafts estimates, takes payments, prepares the final bill and refunds what is owed."
        aside={
          cards && (
            <div className="kpi-row">
              <KpiTile icon={CircleDollarSign} tone="var(--green-emerald)" value={formatRupees(cards.collectedToday.value ?? 0)} label="Collected today" />
              <KpiTile icon={ReceiptText} tone="var(--flow-blue)" value={cards.openBills.value ?? 0} label="Open bills" />
              <KpiTile icon={PiggyBank} tone="var(--orange-amber)" value={cards.depositsDue.value ?? 0} label="Deposits due" />
              <KpiTile icon={FileText} tone="var(--agent-lab)" value={cards.finalWaiting.value ?? 0} label="Final bills waiting" />
              <KpiTile icon={Undo2} tone="var(--red-rose)" value={cards.refundsDue.value ?? 0} label="Refunds due" />
            </div>
          )
        }
      />

      <AgentTabs<Tab> tabs={tabs} value={tab} onChange={(t) => setTab(t)} label="Revenue Agent views" idBase={tabsId} />

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {tab === 'overview' ? (
          <RevenueOverview
            overview={revenue.overview}
            error={revenue.error}
            live={revenue.live}
            lastEvent={revenue.lastEvent}
            version={revenue.version}
            onRetry={revenue.reload}
            onTab={setTab}
          />
        ) : tab === 'bills' ? (
          <RevenueBills key={openBill ?? 'none'} version={revenue.version} onChanged={revenue.reload} initialBillId={openBill} />
        ) : tab === 'estimates' ? (
          <RevenueEstimates version={revenue.version} onChanged={revenue.reload} />
        ) : tab === 'payments' ? (
          <RevenuePayments version={revenue.version} onChanged={revenue.reload} />
        ) : tab === 'prices' ? (
          <RevenuePriceList version={revenue.version} onChanged={revenue.reload} />
        ) : (
          <RevenueApprovals
            version={revenue.version}
            onChanged={revenue.reload}
            onOpenBill={(id) => {
              setOpenBill(id);
              setTab('bills');
            }}
          />
        )}
      </div>
    </div>
  );
};
