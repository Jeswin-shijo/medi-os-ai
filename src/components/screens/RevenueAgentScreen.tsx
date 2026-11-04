import React, { useEffect, useId, useRef, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { useRevenue } from '../../hooks/useRevenue';
import { REVENUE_BILL_KEY, REVENUE_TAB_KEY, canReadRevenue } from '../../utils/revenue';
import { ScreenHeader } from '../common/ScreenHeader';
import { LivePill } from '../beds/LivePill';
import { RevenueApprovals } from '../revenue/RevenueApprovals';
import { RevenueBills } from '../revenue/RevenueBills';
import { RevenueEstimates } from '../revenue/RevenueEstimates';
import { RevenueOverview } from '../revenue/RevenueOverview';
import { RevenuePayments } from '../revenue/RevenuePayments';
import { RevenuePriceList } from '../revenue/RevenuePriceList';

type Tab = 'overview' | 'bills' | 'estimates' | 'payments' | 'prices' | 'approvals';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'bills', label: 'Running bills' },
  { id: 'estimates', label: 'Estimates' },
  { id: 'payments', label: 'Payments' },
  { id: 'prices', label: 'Price list' },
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
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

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
  const onTabKey = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : step ? (index + step + TABS.length) % TABS.length : -1;
    if (to < 0) return;
    e.preventDefault();
    setTab(TABS[to].id);
    tabRefs.current[TABS[to].id]?.focus();
  };

  return (
    <div className="page-scroll-body bagent lab-screen">
      <ScreenHeader
        title="Revenue Agent"
        badge={<LivePill live={revenue.live} />}
        subtitle="Keeps each patient's running bill, asks for deposits, drafts estimates, takes payments, prepares the final bill and refunds what is owed."
      />

      <div className="page-tabs" role="tablist" aria-label="Revenue Agent views">
        {TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            id={`${tabsId}-${t.id}`}
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`${tabsId}-panel`}
            tabIndex={tab === t.id ? 0 : -1}
            className={`page-tab-btn${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
            onKeyDown={(e) => onTabKey(e, i)}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {tab === 'overview' ? (
          <RevenueOverview overview={revenue.overview} error={revenue.error} lastEvent={revenue.lastEvent} onRetry={revenue.reload} />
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
