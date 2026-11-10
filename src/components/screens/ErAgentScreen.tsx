import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { ChartLine, Clock3, PersonStanding, UsersRound } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { useEr } from '../../hooks/useEr';
import { ER_ROLES } from '../../utils/er';
import { canReadLab } from '../../utils/lab';
import { SCHEDULING_TAB_KEY } from '../../utils/scheduling';
import type { ErVisit, TriageColour } from '../../types';
import { split } from '../../utils/layout';
import { AgentHeader } from '../agents/AgentHeader';
import { AgentTabs, type AgentTab } from '../agents/AgentTabs';
import { KpiTile } from '../agents/KpiTile';
import { LivePill } from '../beds/LivePill';
import { ErQueue } from '../er/ErQueue';
import { ErVisitPanel } from '../er/ErVisitPanel';
import { NewArrivalDialog } from '../er/NewArrivalDialog';
import { ErExpectedArrivals } from '../er/ErExpectedArrivals';
import { ErTriageCards } from '../er/ErTriageCards';
import { ErLiveQueue, type QueueFilter } from '../er/ErLiveQueue';
import { ErFlowCard } from '../er/ErFlowCard';
import { ErInsightsCard } from '../er/ErInsightsCard';
import { ErFlowTab } from '../er/ErFlowTab';
import { ErBedTab } from '../er/ErBedTab';
import { ErDiagnosticsTab } from '../er/ErDiagnosticsTab';
import { ErReportsTab } from '../er/ErReportsTab';
import { ErCapacityCard, ErEventsCard, ErPerformanceCard, ErStaffCard } from '../er/ErSideCards';

type Tab = 'overview' | 'triage' | 'flow' | 'diagnostics' | 'bed' | 'reports';
const ALL_TABS: AgentTab<Tab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'triage', label: 'Triage & Prioritisation' },
  { id: 'flow', label: 'Patient Flow' },
  { id: 'diagnostics', label: 'Diagnostics' },
  { id: 'bed', label: 'Bed Allocation' },
  { id: 'reports', label: 'Reports' }
];
/** sessionStorage key for the ER Agent's open tab. */
const TAB_KEY = 'mediosErTab';

const readTab = (): Tab => {
  try {
    const saved = sessionStorage.getItem(TAB_KEY);
    return ALL_TABS.some((t) => t.id === saved) ? (saved as Tab) : 'overview';
  } catch {
    return 'overview';
  }
};

/** The ER Agent: who is in the ER, how urgent, and whether the deadlines are being met. */
export const ErAgentScreen: React.FC = () => {
  const { user, setActiveScreen } = useApp();
  const role = user?.role ?? '';
  const canArrive = ER_ROLES.includes(role);
  const { board, overview, complaints, complaintsError, error, live, eventVersion, lastEvent, labVersion, reload } = useEr();
  // Diagnostics reads the Lab Agent, which front desk cannot.
  const tabs = useMemo(() => ALL_TABS.filter((t) => t.id !== 'diagnostics' || canReadLab(role)), [role]);
  const [tabState, setTabState] = useState<Tab>(readTab);
  const tab: Tab = tabs.some((t) => t.id === tabState) ? tabState : 'overview';
  const tabsId = useId();
  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(TAB_KEY, next);
    } catch {
      // Not remembered; the tabs still work.
    }
  }, []);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** A visit just made by this person, shown until the board reload brings it in. */
  const [fresh, setFresh] = useState<ErVisit | null>(null);
  const [arriving, setArriving] = useState(false);
  const [filter, setFilter] = useState<QueueFilter>('all');
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  /** The row or button that opened the panel: focus goes back to it when the selection clears. */
  const opener = useRef<HTMLElement | null>(null);
  const seen = useRef<string | null>(null);
  const selected: ErVisit | null = board?.visits.find((v) => v.id === selectedId) ?? (fresh && fresh.id === selectedId ? fresh : null);

  const select = useCallback((id: string) => {
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    setSelectedId(id);
  }, []);
  /** From any tab: the visit opens beside the full queue on Triage & Prioritisation. */
  const openVisit = useCallback(
    (v: ErVisit) => {
      setTab('triage');
      select(v.id);
    },
    [select, setTab]
  );

  const complaintLabels = useMemo(() => Object.fromEntries((complaints?.complaints ?? []).map((c) => [c.key, c.label])), [complaints]);
  // A visit that left the board is no longer selected (one just made waits for the board to show it).
  useEffect(() => {
    if (!board || selectedId === null) return;
    if (board.visits.some((v) => v.id === selectedId)) {
      seen.current = selectedId;
      return;
    }
    if (fresh?.id === selectedId && seen.current !== selectedId) return;
    setSelectedId(null);
    setFresh(null);
  }, [board, selectedId, fresh]);

  // A selected visit takes focus; on a stacked layout the panel sits below the queue, so bring it into view.
  const panelOpen = selected !== null && tab === 'triage';
  useEffect(() => {
    if (selectedId === null) {
      const back = opener.current;
      opener.current = null;
      if (back?.isConnected) back.focus({ preventScroll: true });
      return;
    }
    if (!panelOpen) return;
    const frame = window.requestAnimationFrame(() => {
      if (window.matchMedia('(max-width: 1100px)').matches) panelRef.current?.scrollIntoView({ block: 'start' });
      headingRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedId, panelOpen]);

  const cards = overview?.cards;
  const perf = overview?.performance;
  const onArrive = canArrive ? () => setArriving(true) : undefined;
  const openRoster = () => {
    try {
      sessionStorage.setItem(SCHEDULING_TAB_KEY, 'roster');
    } catch {
      // The Scheduling Agent opens on its last tab instead.
    }
    setActiveScreen('scheduling-agent');
  };

  const overviewTab = (
    <div className="bagent-overview er-body">
      {error && overview && (
        <p className="bagent-banner" role="alert">
          Showing the last figures loaded. {error}
        </p>
      )}
      {overview ? (
        <ErTriageCards overview={overview} filter={filter === 'untriaged' ? 'all' : filter} onFilter={(c: TriageColour | 'all') => setFilter(c)} />
      ) : (
        // The first-load error shows once, in the queue below.
        !error && <div className="medios-card data-empty">Loading the ER…</div>
      )}
      {/* One grid for the seven cards: it changes shape by width (see .er-grid), keeping this order for reading. */}
      <div className="er-grid">
        <ErLiveQueue
          visits={board?.visits ?? null}
          error={error}
          onRetry={reload}
          complaintLabels={complaintLabels}
          filter={filter}
          onFilter={setFilter}
          onOpen={openVisit}
          onViewAll={() => setTab('triage')}
          onArrive={onArrive}
        />
        <ErFlowCard board={board} overview={overview} lastEvent={lastEvent} />
        <ErCapacityCard refreshKey={eventVersion} live={live} />
        <ErStaffCard refreshKey={eventVersion} onViewAll={openRoster} />
        <ErEventsCard refreshKey={eventVersion} live={live} onViewAll={() => setActiveScreen('coordinator')} />
        <ErPerformanceCard overview={overview} refreshKey={eventVersion} live={live} onReports={() => setTab('reports')} />
        <ErInsightsCard board={board} onOpen={openVisit} onTab={(t) => setTab(t)} />
      </div>
    </div>
  );

  const triageTab = (
    <div className="bagent-overview er-body">
      <ErExpectedArrivals expected={board?.expected ?? []} canAdd={canArrive} onChanged={reload} />
      <div className="split er-split" style={split('minmax(320px, 380px)')}>
        <ErQueue
          visits={board?.visits ?? null}
          error={error}
          onRetry={reload}
          complaintLabels={complaintLabels}
          selectedId={selectedId}
          onSelect={(v) => select(v.id)}
          expectedCount={board?.expected.length ?? 0}
          onArrive={onArrive}
        />
        <section ref={panelRef} className="medios-card er-panel" aria-label="Visit panel">
          {selected ? (
            <ErVisitPanel key={selected.id} visit={selected} complaints={complaints} role={role} headingRef={headingRef} onChanged={reload} />
          ) : (
            <>
              <h3 className="card-title">Visit</h3>
              <p className="data-empty">Select a patient to see the visit.</p>
            </>
          )}
        </section>
      </div>
    </div>
  );

  return (
    <div className="page-scroll-body bagent er-screen" style={{ '--accent': 'var(--agent-er)' } as React.CSSProperties}>
      <AgentHeader
        title="ER Agent"
        accent="var(--agent-er)"
        badge={<LivePill live={live} />}
        subtitle="Handles emergency triage, prioritises cases, coordinates care and keeps fast-track pathways on time."
        aside={
          cards && (
            <div className="kpi-row">
              <KpiTile icon={UsersRound} tone="var(--agent-er)" value={cards.patientsInEr.value} label="Patients in ER" tip="Everyone in the ER now, triaged or not" />
              <KpiTile icon={PersonStanding} tone="var(--green-emerald)" value={cards.critical.value} label="Critical (Red)" tip="Patients triaged Red, in the ER now" />
              <KpiTile
                icon={Clock3}
                tone="var(--flow-blue)"
                value={perf?.avgTriageMin == null ? '—' : perf.avgTriageMin}
                unit="min"
                label="Avg. triage time"
                tip="Arrival to first triage, today"
              />
              <KpiTile icon={ChartLine} tone="var(--purple-ai)" value={perf?.onTimePct == null ? '—' : perf.onTimePct} unit="%" label="On-time response" tip="Doctor reviews within the colour's target, today" />
            </div>
          )
        }
      />

      <AgentTabs tabs={tabs} value={tab} onChange={setTab} label="ER Agent views" idBase={tabsId} />

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {tab === 'overview' ? (
          overviewTab
        ) : tab === 'triage' ? (
          triageTab
        ) : tab === 'flow' ? (
          <ErFlowTab board={board} complaintLabels={complaintLabels} onOpen={openVisit} canAdd={canArrive} onChanged={reload} />
        ) : tab === 'diagnostics' ? (
          <ErDiagnosticsTab board={board} refreshKey={labVersion + eventVersion} onOpen={openVisit} />
        ) : tab === 'bed' ? (
          <ErBedTab board={board} refreshKey={eventVersion} onOpen={openVisit} onOpenBedAgent={() => setActiveScreen('bed-agent')} />
        ) : (
          <ErReportsTab overview={overview} refreshKey={eventVersion} />
        )}
      </div>

      {arriving && (
        <NewArrivalDialog
          complaints={complaints}
          complaintsError={complaintsError}
          onRetryComplaints={reload}
          expected={board?.expected ?? []}
          knownVisitIds={board?.visits.map((v) => v.id) ?? []}
          onClose={() => setArriving(false)}
          onArrived={(visit) => {
            setFresh(visit);
            openVisit(visit);
            reload();
          }}
        />
      )}
    </div>
  );
};
