import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { useDischarge } from '../../hooks/useDischarge';
import { dischargeService } from '../../services';
import { DISCHARGE_ORDER_KEY, DISCHARGE_PLAN_KEY, DISCHARGE_TAB_KEY, canReadDischarge } from '../../utils/discharge';
import { ScreenHeader } from '../common/ScreenHeader';
import { LivePill } from '../beds/LivePill';
import { DischargeOverview } from '../discharge/DischargeOverview';
import { DischargeQueueTab } from '../discharge/DischargeQueueTab';
import { LeftToday } from '../discharge/LeftToday';
import { SummariesToSign } from '../discharge/SummariesToSign';

type Tab = 'overview' | 'queue' | 'summaries' | 'left';

const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'queue', label: 'Queue' },
  { id: 'summaries', label: 'Summaries to sign' },
  { id: 'left', label: 'Left today' }
];

const readTab = (): Tab => {
  try {
    const saved = sessionStorage.getItem(DISCHARGE_TAB_KEY);
    return TABS.some((t) => t.id === saved) ? (saved as Tab) : 'overview';
  } catch {
    return 'overview';
  }
};

/** The plan (or the order) another screen asked this page to open ("Open discharge"); cleared once the page has taken it. */
const readStaged = (key: string): string | null => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

/** The Discharge Agent: who is going home today and tomorrow, each discharge's checklist, the summaries and the gate passes. */
export const DischargeAgentScreen: React.FC = () => {
  const { user } = useApp();
  if (!canReadDischarge(user?.role ?? '')) {
    return (
      <div className="page-scroll-body bagent">
        <section className="medios-card" role="alert">
          <p className="data-empty">You don&apos;t have access to the Discharge Agent.</p>
        </section>
      </div>
    );
  }
  return <DischargeAgentPage role={user?.role ?? ''} />;
};

const DischargeAgentPage: React.FC<{ role: string }> = ({ role }) => {
  const discharge = useDischarge();
  const [tab, setTabState] = useState<Tab>(readTab);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(() => readStaged(DISCHARGE_PLAN_KEY));
  /** A clock escalation's order (W-M2): its queue row is selected once the overview has loaded, then it is forgotten. */
  const [firstOrderId] = useState<string | null>(() => (selectedPlanId ? null : readStaged(DISCHARGE_ORDER_KEY)));
  const stagedOrder = useRef(firstOrderId);
  const selectedRef = useRef(selectedPlanId);
  useEffect(() => {
    selectedRef.current = selectedPlanId;
  }, [selectedPlanId]);
  /** Bumps when a plan is chosen (or arrives from another screen), to bring its panel into view and focus it. */
  const [focusTick, setFocusTick] = useState(() => (selectedPlanId ? 1 : 0));
  const tabsId = useId();
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    try {
      sessionStorage.removeItem(DISCHARGE_PLAN_KEY);
      sessionStorage.removeItem(DISCHARGE_ORDER_KEY);
    } catch {
      // Nothing to clear.
    }
  }, []);

  // A chosen plan takes focus; on a stacked layout the panel sits below the queue, so bring it into view.
  useEffect(() => {
    if (focusTick === 0) return;
    const frame = window.requestAnimationFrame(() => {
      if (window.matchMedia('(max-width: 1100px)').matches) panelRef.current?.scrollIntoView({ block: 'start' });
      headingRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusTick]);

  const select = useCallback((planId: string) => {
    setSelectedPlanId(planId);
    setFocusTick((n) => n + 1);
  }, []);

  // The staged order's row: in "Today and tomorrow" once the overview loads, else in the whole queue (a stay whose
  // target is further off); not found (the order was cancelled, or the patient has left), the Overview stays as it is.
  const overviewQueue = discharge.overview?.queue ?? null;
  useEffect(() => {
    const orderId = stagedOrder.current;
    if (!orderId || !overviewQueue) return;
    stagedOrder.current = null;
    const row = overviewQueue.find((r) => r.orderId === orderId);
    if (row) {
      select(row.planId);
      return;
    }
    dischargeService
      .queue()
      .then((rows) => {
        const found = rows.find((r) => r.orderId === orderId);
        // Someone chose a plan meanwhile: theirs stays.
        if (found && !selectedRef.current) select(found.planId);
      })
      .catch(() => {
        // The Overview, with nothing chosen.
      });
  }, [overviewQueue, select]);

  const setTab = (next: Tab) => {
    setTabState(next);
    try {
      sessionStorage.setItem(DISCHARGE_TAB_KEY, next);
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
        title="Discharge Agent"
        badge={<LivePill live={discharge.live} />}
        subtitle="Plans each discharge from the day of admission, runs the checklist after the doctor's order, drafts the summary for the doctor to sign and prints the gate pass."
      />

      <div className="page-tabs" role="tablist" aria-label="Discharge Agent views">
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
          <DischargeOverview
            overview={discharge.overview}
            error={discharge.error}
            lastEvent={discharge.lastEvent}
            version={discharge.eventVersion}
            role={role}
            onRetry={discharge.reload}
            onChanged={discharge.reload}
            selectedPlanId={selectedPlanId}
            onSelect={select}
            panelRef={panelRef}
            headingRef={headingRef}
          />
        ) : tab === 'queue' ? (
          <DischargeQueueTab
            role={role}
            version={discharge.version}
            eventVersion={discharge.eventVersion}
            onChanged={discharge.reload}
            selectedPlanId={selectedPlanId}
            onSelect={select}
            panelRef={panelRef}
            headingRef={headingRef}
          />
        ) : tab === 'summaries' ? (
          <SummariesToSign role={role} version={discharge.version} onChanged={discharge.reload} />
        ) : (
          <LeftToday role={role} version={discharge.version} targetMinutes={discharge.overview?.targetMinutes ?? null} />
        )}
      </div>
    </div>
  );
};
