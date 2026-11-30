import React, { useId, useRef, useState } from 'react';
import { CheckCheck, ClipboardList, FlaskConical, Plus, TestTube, TriangleAlert } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { useLab } from '../../hooks/useLab';
import { useLabWorklist } from '../../hooks/useLabWorklist';
import { LAB_TAB_KEY, canAckLab, canBenchLab, canCollectLab, canOrderLab, canReadLab } from '../../utils/lab';
import type { LabRequestView, StatCardData } from '../../types';
import { AgentHeader } from '../agents/AgentHeader';
import { AgentTabs, type AgentTab } from '../agents/AgentTabs';
import { KpiTile } from '../agents/KpiTile';
import { LivePill } from '../beds/LivePill';
import { LabOverview } from '../lab/LabOverview';
import { LabOrders } from '../lab/LabOrders';
import { LabCollection } from '../lab/LabCollection';
import { LabLabels } from '../lab/LabLabels';
import { LabProcessing } from '../lab/LabProcessing';
import { LabResults } from '../lab/LabResults';
import { LabCritical } from '../lab/LabCritical';
import { LabAnalytics } from '../lab/LabAnalytics';
import { LabDelays } from '../lab/LabDelays';
import { NewLabOrderDialog } from '../lab/NewLabOrderDialog';

type Tab = 'overview' | 'orders' | 'collection' | 'processing' | 'results' | 'critical' | 'delays' | 'analytics';

const TABS: AgentTab<Tab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'orders', label: 'Test Orders' },
  { id: 'collection', label: 'Sample Collection' },
  { id: 'processing', label: 'Processing & QC' },
  { id: 'results', label: 'Results & Reporting' },
  { id: 'critical', label: 'Critical Alerts' },
  { id: 'delays', label: 'Delays' },
  { id: 'analytics', label: 'Analytics' }
];

const TAB_KEY = LAB_TAB_KEY;
const readTab = (): Tab => {
  try {
    const saved = sessionStorage.getItem(TAB_KEY);
    return TABS.some((t) => t.id === saved) ? (saved as Tab) : 'overview';
  } catch {
    return 'overview';
  }
};

/** A head figure: "—" when the backend has none yet, never 0. */
const fig = (c: StatCardData | undefined): number | string => (c?.value == null ? '—' : c.value);

/** The Lab Agent: orders, sample collection, testing, validation and critical results. */
export const LabAgentScreen: React.FC = () => {
  const { user } = useApp();
  const role = user?.role ?? '';
  if (!canReadLab(role)) {
    return (
      <div className="page-scroll-body bagent">
        <section className="medios-card" role="alert">
          <p className="data-empty">You don&apos;t have access to the Lab Agent.</p>
        </section>
      </div>
    );
  }
  return <LabAgentPage role={role} />;
};

const LabAgentPage: React.FC<{ role: string }> = ({ role }) => {
  const lab = useLab();
  const { refreshAlertCount } = useApp();
  const [tab, setTabState] = useState<Tab>(readTab);
  const canBench = canBenchLab(role);
  const canOrder = canOrderLab(role);
  const bench = useLabWorklist(lab.requests, canBench && (tab === 'processing' || tab === 'results'));
  // After an action of this person's own: the Lab lists reload and the header bell recounts (criticals and acknowledgements move it).
  const changed = () => {
    lab.reload();
    void refreshAlertCount();
  };
  const tabsId = useId();
  /** The button that opened New order: focus goes back to it when the dialog (or its label sheet) closes. */
  const opener = useRef<HTMLElement | null>(null);
  const [ordering, setOrdering] = useState(false);
  const [printing, setPrinting] = useState<{ id: string; number: string } | null>(null);
  const printRequest = (r: LabRequestView) => setPrinting({ id: r.id, number: r.number });
  const openOrder = () => {
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    setOrdering(true);
  };

  const setTab = (next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(TAB_KEY, next);
    } catch {
      // Not remembered; the tabs still work.
    }
  };
  const cards = lab.overview?.cards;
  const openCritical = lab.critical?.filter((c) => !c.ackAt).length ?? 0;
  const tabs = TABS.map((t) => (t.id === 'critical' ? { ...t, count: openCritical } : t));

  return (
    <div className="page-scroll-body bagent lab-screen" style={{ '--accent': 'var(--agent-lab)' } as React.CSSProperties}>
      <AgentHeader
        title="Lab Agent"
        icon={FlaskConical}
        accent="var(--agent-lab)"
        badge={<LivePill live={lab.live} />}
        subtitle="Coordinates lab orders, sample collection, testing, result validation and reporting, and pages a doctor for every critical result."
        aside={
          cards && (
            <div className="kpi-row">
              <KpiTile icon={ClipboardList} tone="var(--agent-lab)" value={fig(cards.ordersToday)} label="Orders today" />
              <KpiTile icon={TestTube} tone="var(--green-emerald)" value={fig(cards.samplesCollected)} label="Samples collected" />
              <KpiTile icon={FlaskConical} tone="var(--flow-blue)" value={fig(cards.inProcessing)} label="In processing" />
              <KpiTile icon={CheckCheck} tone="var(--pink-accent)" value={fig(cards.resultsCompleted)} label="Results completed" />
              <KpiTile icon={TriangleAlert} tone="var(--orange-amber)" value={fig(cards.criticalResults)} label="Critical results" />
            </div>
          )
        }
      />

      <AgentTabs<Tab> tabs={tabs} value={tab} onChange={(t) => setTab(t)} label="Lab Agent views" idBase={tabsId} />

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {tab === 'overview' ? (
          <LabOverview
            overview={lab.overview}
            requests={lab.requests}
            collection={lab.collection}
            critical={lab.critical}
            error={lab.error}
            live={lab.live}
            lastEvent={lab.lastEvent}
            onRetry={lab.reload}
            onSeeOrders={() => setTab('orders')}
            onSeeCollection={() => setTab('collection')}
            onSeeCritical={() => setTab('critical')}
            onSeeAnalytics={() => setTab('analytics')}
            onNewOrder={canOrder ? openOrder : undefined}
          />
        ) : tab === 'orders' ? (
          <div className="bagent-overview">
            {canOrder && (
              <div className="bagent-toolbar is-end">
                <button type="button" className="btn-primary btn-sm" onClick={openOrder}>
                  <Plus size={14} aria-hidden="true" />
                  New order
                </button>
              </div>
            )}
            <LabOrders refresh={lab.requests} onChanged={lab.reload} onPrint={printRequest} />
          </div>
        ) : tab === 'collection' ? (
          <LabCollection collection={lab.collection} error={lab.error} canCollect={canCollectLab(role)} onRetry={lab.reload} onChanged={lab.reload} onPrint={(r) => setPrinting(r)} />
        ) : tab === 'processing' ? (
          <LabProcessing canBench={canBench} worklist={bench.worklist} error={bench.error} onRetry={bench.retry} onChanged={changed} />
        ) : tab === 'results' ? (
          <LabResults canBench={canBench} worklist={bench.worklist} requests={lab.requests} error={bench.error} onRetry={bench.retry} onChanged={changed} />
        ) : tab === 'critical' ? (
          <LabCritical rows={lab.critical} requests={lab.requests} error={lab.error} canAck={canAckLab(role)} onRetry={lab.reload} onChanged={changed} />
        ) : tab === 'delays' ? (
          <LabDelays canExplain={canCollectLab(role)} refreshKey={lab.overview} />
        ) : (
          <LabAnalytics overview={lab.overview} refreshKey={lab.overview} />
        )}
      </div>

      {ordering && (
        <NewLabOrderDialog
          canPrint={canCollectLab(role)}
          onClose={() => {
            setOrdering(false);
            window.requestAnimationFrame(() => {
              if (opener.current?.isConnected && (!document.activeElement || document.activeElement === document.body)) opener.current.focus();
            });
          }}
          onOrdered={() => lab.reload()}
          onPrint={(r) => {
            // The order dialog closes and the label sheet opens; Orders keeps its own Print labels button.
            setOrdering(false);
            printRequest(r);
          }}
        />
      )}
      {printing && <LabLabels requestId={printing.id} requestNumber={printing.number} onClose={() => {
        setPrinting(null);
        // Labels opened from the order dialog have no button to return to: go back to the button that opened New order.
        window.requestAnimationFrame(() => {
          if ((!document.activeElement || document.activeElement === document.body) && opener.current?.isConnected) opener.current.focus();
        });
      }} />}
    </div>
  );
};
