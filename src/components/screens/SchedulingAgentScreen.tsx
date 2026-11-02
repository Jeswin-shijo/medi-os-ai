import React, { useId, useRef, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { useScheduling } from '../../hooks/useScheduling';
import { SCHEDULING_TAB_KEY, canReadScheduling } from '../../utils/scheduling';
import { ScreenHeader } from '../common/ScreenHeader';
import { LivePill } from '../beds/LivePill';
import { SchedulingAppointments } from '../scheduling/SchedulingAppointments';
import { SchedulingConsults } from '../scheduling/SchedulingConsults';
import { SchedulingOverview } from '../scheduling/SchedulingOverview';
import { SchedulingProcedures } from '../scheduling/SchedulingProcedures';
import { SchedulingRosterPanel } from '../scheduling/SchedulingRoster';
import { SchedulingWaitlist } from '../scheduling/SchedulingWaitlist';

type Tab = 'overview' | 'appointments' | 'procedures' | 'consults' | 'roster' | 'waitlist';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'appointments', label: 'Appointments' },
  { id: 'procedures', label: 'Procedures & OT' },
  { id: 'consults', label: 'Consults' },
  { id: 'roster', label: 'Roster' },
  { id: 'waitlist', label: 'Waitlist' }
];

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
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});

  const setTab = (next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(SCHEDULING_TAB_KEY, next);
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
        title="Scheduling Agent"
        badge={<LivePill live={scheduling.live} />}
        subtitle="Books appointments by doctor, procedures by room and team, pages consults, keeps the duty roster and offers new times when a booking has to move."
      />

      <div className="page-tabs" role="tablist" aria-label="Scheduling Agent views">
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
          <SchedulingOverview overview={scheduling.overview} error={scheduling.error} lastEvent={scheduling.lastEvent} onRetry={scheduling.reload} />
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
