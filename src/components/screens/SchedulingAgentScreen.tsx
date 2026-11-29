import React, { useId, useState } from 'react';
import { CalendarCheck, CalendarDays, ListRestart, Scissors, TriangleAlert } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { useScheduling } from '../../hooks/useScheduling';
import { SCHEDULING_TAB_KEY, canReadScheduling } from '../../utils/scheduling';
import type { StatCardData } from '../../types';
import { AgentHeader } from '../agents/AgentHeader';
import { AgentTabs, type AgentTab } from '../agents/AgentTabs';
import { KpiTile } from '../agents/KpiTile';
import { LivePill } from '../beds/LivePill';
import { SchedulingAppointments } from '../scheduling/SchedulingAppointments';
import { SchedulingConsults } from '../scheduling/SchedulingConsults';
import { SchedulingOverview, type SchedulingTab } from '../scheduling/SchedulingOverview';
import { SchedulingProcedures } from '../scheduling/SchedulingProcedures';
import { SchedulingRosterPanel } from '../scheduling/SchedulingRoster';
import { SchedulingWaitlist } from '../scheduling/SchedulingWaitlist';

type Tab = SchedulingTab;

const TABS: AgentTab<Tab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'appointments', label: 'Appointments' },
  { id: 'procedures', label: 'OT & Procedures' },
  { id: 'consults', label: 'Consults' },
  { id: 'roster', label: 'Staff Scheduling' },
  { id: 'waitlist', label: 'Waitlist & Reschedule' }
];

const fig = (c: StatCardData | undefined) => (c ? c.value : '—');

const readTab = (): Tab => {
  try {
    const saved = sessionStorage.getItem(SCHEDULING_TAB_KEY);
    return TABS.some((t) => t.id === saved) ? (saved as Tab) : 'overview';
  } catch {
    return 'overview';
  }
};

/** The Scheduling Agent: appointments by doctor, procedures and rooms, consults, the duty roster and the waitlist. */
export const SchedulingAgentScreen: React.FC = () => {
  const { user } = useApp();
  if (!canReadScheduling(user?.role ?? '')) {
    return (
      <div className="page-scroll-body bagent">
        <section className="medios-card" role="alert">
          <p className="data-empty">You don&apos;t have access to the Scheduling Agent.</p>
        </section>
      </div>
    );
  }
  return <SchedulingAgentPage />;
};

const SchedulingAgentPage: React.FC = () => {
  const scheduling = useScheduling();
  const [tab, setTabState] = useState<Tab>(readTab);
  const tabsId = useId();

  const setTab = (next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(SCHEDULING_TAB_KEY, next);
    } catch {
      // Not remembered; the tabs still work.
    }
  };
  const cards = scheduling.overview?.cards;
  const tabs = TABS.map((t) =>
    t.id === 'consults' ? { ...t, count: cards?.openConsults.value ?? 0 } : t.id === 'waitlist' ? { ...t, count: cards?.waitlist.value ?? 0 } : t
  );

  return (
    <div className="page-scroll-body bagent lab-screen" style={{ '--accent': 'var(--agent-scheduling)' } as React.CSSProperties}>
      <AgentHeader
        title="Scheduling Agent"
        icon={CalendarDays}
        accent="var(--agent-scheduling)"
        badge={<LivePill live={scheduling.live} />}
        subtitle="Books appointments by doctor, procedures by room and team, pages consults, keeps the duty roster and offers new times when a booking has to move."
        aside={
          cards && (
            <div className="kpi-row">
              <KpiTile icon={CalendarCheck} tone="var(--flow-blue)" value={fig(cards.appointmentsToday)} label="Appointments today" />
              <KpiTile icon={Scissors} tone="var(--green-emerald)" value={fig(cards.proceduresToday)} label="Procedures today" />
              <KpiTile icon={ListRestart} tone="var(--orange-amber)" value={fig(cards.waitlist)} label="Waitlist" />
              <KpiTile icon={TriangleAlert} tone="var(--red-rose)" value={fig(cards.conflicts)} label="Conflicts" />
            </div>
          )
        }
      />

      <AgentTabs<Tab> tabs={tabs} value={tab} onChange={(t) => setTab(t)} label="Scheduling Agent views" idBase={tabsId} />

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {tab === 'overview' ? (
          <SchedulingOverview
            overview={scheduling.overview}
            error={scheduling.error}
            lastEvent={scheduling.lastEvent}
            version={scheduling.version}
            onRetry={scheduling.reload}
            onTab={setTab}
          />
        ) : tab === 'appointments' ? (
          <SchedulingAppointments version={scheduling.version} onChanged={scheduling.reload} />
        ) : tab === 'procedures' ? (
          <SchedulingProcedures version={scheduling.version} onChanged={scheduling.reload} />
        ) : tab === 'consults' ? (
          <SchedulingConsults version={scheduling.version} onChanged={scheduling.reload} />
        ) : tab === 'roster' ? (
          <SchedulingRosterPanel version={scheduling.version} onChanged={scheduling.reload} />
        ) : (
          <SchedulingWaitlist version={scheduling.version} onChanged={scheduling.reload} />
        )}
      </div>
    </div>
  );
};
