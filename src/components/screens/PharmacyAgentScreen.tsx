import React, { useId, useState } from 'react';
import { Activity, CheckCheck, Hospital, Pill, Plus, Siren } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { usePharmacy } from '../../hooks/usePharmacy';
import { usePharmacyStock } from '../../hooks/usePharmacyStock';
import { PHARMACY_TAB_KEY, canCheckPharmacy, canOrderPharmacy, canReadPharmacy, canStockPharmacy } from '../../utils/pharmacy';
import { isClinicToday } from '../../utils/beds';
import type { PharmacySetting } from '../../types';
import { AgentHeader } from '../agents/AgentHeader';
import { AgentTabs, type AgentTab } from '../agents/AgentTabs';
import { KpiTile } from '../agents/KpiTile';
import { LivePill } from '../beds/LivePill';
import { NewMedicineOrderDialog } from '../pharmacy/NewMedicineOrderDialog';
import { PharmacyCheckQueue } from '../pharmacy/PharmacyCheckQueue';
import { PharmacyIssueQueue } from '../pharmacy/PharmacyIssueQueue';
import { PharmacyOverview, type PharmacyTab } from '../pharmacy/PharmacyOverview';
import { PharmacyQueries } from '../pharmacy/PharmacyQueries';
import { PharmacyStock } from '../pharmacy/PharmacyStock';
import { PharmacyOrderList } from '../pharmacy/PharmacyOrderList';
import { PharmacyAnalytics } from '../pharmacy/PharmacyAnalytics';

type Tab = PharmacyTab;

const TABS: AgentTab<Tab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'orders', label: 'Prescription Queue' },
  { id: 'to-check', label: 'Verification' },
  { id: 'to-issue', label: 'Dispensing & Handover' },
  { id: 'queries', label: 'Clarifications' },
  { id: 'stock', label: 'Stock & Inventory' },
  { id: 'analytics', label: 'Reports & Analytics' }
];

const readTab = (): Tab => {
  try {
    const saved = sessionStorage.getItem(PHARMACY_TAB_KEY);
    return TABS.some((t) => t.id === saved) ? (saved as Tab) : 'overview';
  } catch {
    return 'overview';
  }
};

/** The Pharmacy Agent: medicine orders, checks, issue, queries and stock. */
export const PharmacyAgentScreen: React.FC = () => {
  const { user } = useApp();
  if (!canReadPharmacy(user?.role ?? '')) {
    return (
      <div className="page-scroll-body bagent">
        <section className="medios-card" role="alert">
          <p className="data-empty">You don&apos;t have access to the Pharmacy Agent.</p>
        </section>
      </div>
    );
  }
  return <PharmacyAgentPage />;
};

const PharmacyAgentPage: React.FC = () => {
  const pharmacy = usePharmacy();
  const { user, refreshAlertCount } = useApp();
  const role = user?.role ?? '';
  const [ordering, setOrdering] = useState(false);
  const [tab, setTabState] = useState<Tab>(readTab);
  const stockData = usePharmacyStock(tab === 'stock');
  const tabsId = useId();

  const setTab = (next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(PHARMACY_TAB_KEY, next);
    } catch {
      // Not remembered; the tabs still work.
    }
  };
  const canOrder = canOrderPharmacy(role);
  const tabs = TABS.map((t) =>
    t.id === 'to-check' ? { ...t, count: pharmacy.check?.length ?? 0 } : t.id === 'to-issue' ? { ...t, count: pharmacy.issue?.length ?? 0 } : t.id === 'queries' ? { ...t, count: pharmacy.queries?.length ?? 0 } : t
  );
  // Orders today by department, from the loaded list (it holds the newest orders; at its limit the count reads "N+").
  const orders = pharmacy.orders;
  const cut = (orders?.length ?? 0) >= pharmacy.orderLimit;
  const today = (setting: PharmacySetting) => {
    if (!orders) return '—';
    const n = orders.filter((o) => o.setting === setting && isClinicToday(o.orderedAt)).length;
    return cut ? `${n}+` : n;
  };
  const issued = pharmacy.overview?.cards.issuedToday.value;

  return (
    <div className="page-scroll-body bagent lab-screen" style={{ '--accent': 'var(--agent-pharmacy)' } as React.CSSProperties}>
      <AgentHeader
        title="Pharmacy Agent"
        icon={Pill}
        accent="var(--agent-pharmacy)"
        badge={<LivePill live={pharmacy.live} />}
        subtitle="Checks medicine orders for allergy, clashes, dose and kidney function, queues them for the pharmacist and issues them from stock."
        aside={
          <div className="kpi-row">
            <KpiTile icon={Hospital} tone="var(--flow-blue)" value={today('OPD')} label="OPD orders today" />
            <KpiTile icon={Activity} tone="var(--green-emerald)" value={today('Ward')} label="IPD orders today" />
            <KpiTile icon={Siren} tone="var(--red-rose)" value={today('ER')} label="ER orders today" />
            <KpiTile icon={CheckCheck} tone="var(--agent-pharmacy)" value={issued == null ? '—' : issued} label="Issued today" tip="Medicine lines issued since midnight" />
          </div>
        }
      />

      <AgentTabs<Tab> tabs={tabs} value={tab} onChange={(t) => setTab(t)} label="Pharmacy Agent views" idBase={tabsId} />

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {tab === 'overview' ? (
          <PharmacyOverview
            overview={pharmacy.overview}
            orders={pharmacy.orders}
            orderLimit={pharmacy.orderLimit}
            check={pharmacy.check}
            issue={pharmacy.issue}
            queries={pharmacy.queries}
            error={pharmacy.error}
            live={pharmacy.live}
            lastEvent={pharmacy.lastEvent}
            onRetry={pharmacy.reload}
            onTab={setTab}
            onNewOrder={canOrder ? () => setOrdering(true) : undefined}
          />
        ) : tab === 'orders' ? (
          <div className="bagent-overview">
            {canOrder && (
              <div className="bagent-toolbar is-end">
                <button type="button" className="btn-primary btn-sm" onClick={() => setOrdering(true)}>
                  <Plus size={14} aria-hidden="true" />
                  New order
                </button>
              </div>
            )}
            <PharmacyOrderList orders={pharmacy.orders} orderLimit={pharmacy.orderLimit} ordersToday={pharmacy.overview?.cards.ordersToday.value ?? null} error={pharmacy.error} onRetry={pharmacy.reload} />
          </div>
        ) : tab === 'to-check' ? (
          <PharmacyCheckQueue lines={pharmacy.check} error={pharmacy.error} canCheck={canCheckPharmacy(role)} onRetry={pharmacy.reload} onChanged={pharmacy.reload} />
        ) : tab === 'to-issue' ? (
          <PharmacyIssueQueue lines={pharmacy.issue} error={pharmacy.error} canIssue={canCheckPharmacy(role)} onRetry={pharmacy.reload} onChanged={pharmacy.reload} />
        ) : tab === 'queries' ? (
          <PharmacyQueries lines={pharmacy.queries} error={pharmacy.error} canAnswer={canOrderPharmacy(role)} onRetry={pharmacy.reload} onChanged={pharmacy.reload} />
        ) : tab === 'stock' ? (
          <PharmacyStock data={stockData} canStock={canStockPharmacy(role)} onChanged={() => void refreshAlertCount()} />
        ) : (
          <PharmacyAnalytics overview={pharmacy.overview} refreshKey={pharmacy.overview} />
        )}
      </div>

      {ordering && <NewMedicineOrderDialog onClose={() => setOrdering(false)} onOrdered={() => pharmacy.reload()} />}
    </div>
  );
};
