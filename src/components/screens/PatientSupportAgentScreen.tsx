import React, { useCallback, useEffect, useId, useState } from 'react';
import { MessagesSquare, ThumbsUp, Timer, UsersRound } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { useSupport } from '../../hooks/useSupport';
import { agentVisual } from '../../utils/agentVisuals';
import { SUPPORT_CHECKUP_KEY, SUPPORT_TAB_KEY, SUPPORT_TICKET_KEY, canAdminSupport, canReadSupport } from '../../utils/support';
import { AgentHeader } from '../agents/AgentHeader';
import { AgentTabs, type AgentTab } from '../agents/AgentTabs';
import { KpiTile } from '../agents/KpiTile';
import { LivePill } from '../beds/LivePill';
import { SupportOverview, type SupportTab } from '../support/SupportOverview';
import { SupportCheckupsTab } from '../support/SupportCheckupsTab';
import { SupportFeedbackTab } from '../support/SupportFeedbackTab';
import { SupportTextsTab } from '../support/SupportTextsTab';
import { SupportTicketsTab } from '../support/SupportTicketsTab';
import { SupportUpdatesTab } from '../support/SupportUpdatesTab';

type Tab = SupportTab;

const TABS: AgentTab<Tab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'tickets', label: 'Inquiries & Tickets' },
  { id: 'updates', label: 'Family Updates' },
  { id: 'checkups', label: 'Check-up Calls' },
  { id: 'feedback', label: 'Feedback & Complaints' },
  { id: 'texts', label: 'Templates & FAQs' }
];

/** Templates & FAQs is for admins only; every other tab is for every role that can read the page. */
const tabsFor = (role: string): AgentTab<Tab>[] => TABS.filter((t) => t.id !== 'texts' || canAdminSupport(role));

const readTab = (tabs: AgentTab<Tab>[]): Tab => {
  try {
    const saved = sessionStorage.getItem(SUPPORT_TAB_KEY);
    return tabs.some((t) => t.id === saved) ? (saved as Tab) : 'overview';
  } catch {
    return 'overview';
  }
};

/** The ticket or check-up another screen asked this page to open ("Open ticket", "Open check-up"); cleared once the page has taken it. */
const readStaged = (key: string): string | null => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

/** The Patient Support Agent: patients' and families' questions, family updates with consent, check-up calls after going home, and feedback. */
export const PatientSupportAgentScreen: React.FC = () => {
  const { user } = useApp();
  if (!canReadSupport(user?.role ?? '')) {
    return (
      <div className="page-scroll-body bagent">
        <section className="medios-card" role="alert">
          <p className="data-empty">You don&apos;t have access to the Patient Support Agent.</p>
        </section>
      </div>
    );
  }
  return <PatientSupportPage role={user?.role ?? ''} />;
};

/** A tab and the filter an insight opened it with; `n` tells a second click on the same insight from the first. */
interface TabFocus {
  tab: Tab;
  filter: string | null;
  n: number;
}

const PatientSupportPage: React.FC<{ role: string }> = ({ role }) => {
  const support = useSupport();
  const tabs = tabsFor(role);
  const [tab, setTabState] = useState<Tab>(() => readTab(tabs));
  const [focus, setFocus] = useState<TabFocus | null>(null);
  // Read once; Inquiries & Tickets and Check-up Calls open them.
  const [stagedTicket, setStagedTicket] = useState<string | null>(() => readStaged(SUPPORT_TICKET_KEY));
  const [stagedCheckup] = useState<string | null>(() => readStaged(SUPPORT_CHECKUP_KEY));
  const tabsId = useId();

  useEffect(() => {
    try {
      sessionStorage.removeItem(SUPPORT_TICKET_KEY);
      sessionStorage.removeItem(SUPPORT_CHECKUP_KEY);
    } catch {
      // Nothing to clear.
    }
  }, []);

  const setTab = useCallback((next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(SUPPORT_TAB_KEY, next);
    } catch {
      // Not remembered; the tabs still work.
    }
  }, []);

  /** An insight's verb (the Overview offers only tabs this role can see): its tab, with the filter it names. */
  const openTab = useCallback(
    (next: Tab, filter?: string) => {
      setFocus((f) => ({ tab: next, filter: filter ?? null, n: (f?.n ?? 0) + 1 }));
      setTab(next);
    },
    [setTab]
  );
  /** A tab chosen by hand opens without an insight's filter. */
  const pickTab = (next: Tab) => {
    setFocus(null);
    setTab(next);
  };
  /** "Complaint" on a feedback row: that ticket, open on Inquiries & Tickets. */
  const openTicket = (id: string) => {
    setStagedTicket(id);
    pickTab('tickets');
  };
  const filterFor = (t: Tab): string | null => (focus?.tab === t ? focus.filter : null);

  const o = support.overview;
  const counted = tabs.map((t) =>
    t.id === 'tickets'
      ? { ...t, count: o?.kpis.openTickets ?? 0 }
      : t.id === 'updates'
        ? { ...t, count: o?.flow.held ?? 0 }
        : t.id === 'checkups'
          ? { ...t, count: o?.checkups.due ?? 0 }
          : t
  );
  const visual = agentVisual('patient-support');

  return (
    <div className="page-scroll-body bagent lab-screen" style={{ '--accent': 'var(--agent-support)' } as React.CSSProperties}>
      <AgentHeader
        title="Patient Support Agent"
        icon={visual.icon}
        accent="var(--agent-support)"
        badge={<LivePill live={support.live} />}
        subtitle="Answers patients' and families' questions, sends family updates only with consent, calls patients after they go home and hands the rest to staff."
        aside={
          o && (
            <div className="kpi-row">
              <KpiTile
                icon={MessagesSquare}
                tone="var(--flow-blue)"
                value={o.kpis.openTickets}
                label="Open tickets"
                tip="Questions and complaints not resolved yet"
              />
              <KpiTile
                icon={Timer}
                tone="var(--green-emerald)"
                value={o.kpis.avgFirstResponseMin ?? '—'}
                unit="min"
                label="First response today"
                tip="Average minutes from a question to its first answer, today"
              />
              <KpiTile
                icon={ThumbsUp}
                tone="var(--agent-lab)"
                value={o.kpis.satisfaction7d ?? '—'}
                unit="/5"
                label="Satisfaction (7 days)"
                tip="Average rating from check-up calls and the desk, last 7 days"
              />
              <KpiTile
                icon={UsersRound}
                tone="var(--orange-amber)"
                value={o.kpis.escalated}
                label="Escalated"
                tip="Tickets past their target with no answer yet"
              />
            </div>
          )
        }
      />

      <AgentTabs<Tab> tabs={counted} value={tab} onChange={pickTab} label="Patient Support Agent views" idBase={tabsId} />

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {tab === 'overview' ? (
          <SupportOverview
            overview={o}
            error={support.error}
            live={support.live}
            lastEvent={support.lastEvent}
            version={support.version}
            tabs={tabs.map((t) => t.id)}
            onRetry={support.reload}
            onTab={openTab}
          />
        ) : tab === 'tickets' ? (
          <SupportTicketsTab
            key={focus?.tab === 'tickets' ? focus.n : 0}
            version={support.version}
            eventVersion={support.eventVersion}
            onChanged={support.reload}
            filter={filterFor('tickets')}
            staged={stagedTicket}
          />
        ) : tab === 'updates' ? (
          <SupportUpdatesTab role={role} version={support.version} onChanged={support.reload} filter={filterFor('updates')} />
        ) : tab === 'checkups' ? (
          <SupportCheckupsTab
            key={focus?.tab === 'checkups' ? focus.n : 0}
            role={role}
            version={support.version}
            eventVersion={support.eventVersion}
            onChanged={support.reload}
            counts={o?.checkups ?? null}
            filter={filterFor('checkups')}
            staged={stagedCheckup}
          />
        ) : tab === 'feedback' ? (
          <SupportFeedbackTab version={support.version} onChanged={support.reload} satisfaction={o?.satisfaction ?? null} onOpenTicket={openTicket} />
        ) : (
          <SupportTextsTab version={support.version} onChanged={support.reload} />
        )}
      </div>
    </div>
  );
};
