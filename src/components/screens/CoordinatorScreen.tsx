import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, FileText, Layers, TriangleAlert, UsersRound } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { coordinatorService } from '../../services';
import { useCoordinatorList, useCoordinatorOverview, useCoordinatorStream } from '../../hooks/useCoordinator';
import { REQUEST_ROLES, followRequest } from '../../utils/beds';
import { COORDINATOR_CASE_KEY, messageOwner } from '../../utils/coordinator';
import { split } from '../../utils/layout';
import type { CoordinatorCardData, AgentKey, CoordinatorCardKey, CoordinatorEvent, CoordinatorSeriesPoint, RequestType, SnapshotRange } from '../../types';
import { AgentHeader, ClinicClock } from '../agents/AgentHeader';
import { LivePill } from '../beds/LivePill';
import { StatCard } from '../beds/StatCard';
import { RequestBedDialog } from '../beds/RequestBedDialog';
import { CoordinationQueue } from '../agents/CoordinationQueue';
import { AgentStatusTable } from '../agents/AgentStatusTable';
import { DecisionsLog } from '../agents/DecisionsLog';
import { CaseDetail } from '../agents/CaseDetail';
import { AGENT_LIST } from '../../types';
import { WorkflowDiagram, LEG_MS, type DiagramPulse } from '../agents/WorkflowDiagram';
import { ApprovalsList } from '../agents/ApprovalsList';
import { RulesPanel } from '../agents/RulesPanel';
import { AskBox } from '../agents/AskBox';

const RANGES: { id: SnapshotRange; label: string }[] = [
  { id: '24h', label: 'Last 24 hours' },
  { id: '7d', label: 'Last 7 days' }
];
const LOG_LIMIT = 50;
/** Hourly snapshots change slowly: the 7-day chart refetches this often while it is shown. */
const WEEK_REFRESH_MS = 60_000;
/** Dots on the diagram at once; more are dropped (the lists still show every message). */
const MAX_PULSES = 6;
/** A link on the diagram glows while its agent has had a message within this long. */
const ACTIVE_MS = 60 * 60_000;
const CARD_FIELD: Record<CoordinatorCardKey, keyof Omit<CoordinatorSeriesPoint, 'at'>> = {
  activeWorkflows: 'activeWorkflows',
  agentsCoordinated: 'agentsOnline',
  tasksRouted: 'tasksToday',
  escalations: 'escalations'
};

/** Hourly points as 4-hour averages (gaps skipped); null for a bucket with no data. */
function bucket(points: CoordinatorSeriesPoint[], field: keyof Omit<CoordinatorSeriesPoint, 'at'>): (number | null)[] {
  const out: (number | null)[] = [];
  for (let i = 0; i < points.length; i += 4) {
    const known = points.slice(i, i + 4).map((p) => p[field]).filter((v): v is number => typeof v === 'number');
    out.push(known.length ? known.reduce((a, b) => a + b, 0) / known.length : null);
  }
  return out;
}

/** The Coordinator: what it routed, what is open, how each agent is doing, and any case in detail. */
export const CoordinatorScreen: React.FC = () => {
  const { user, showToast, refreshAlertCount } = useApp();
  const role = user?.role ?? '';
  const [pulses, setPulses] = useState<DiagramPulse[]>([]);
  const pulseSeq = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);
  // Lists that only change with some event kinds count those events, so other traffic does not refetch them.
  const [ruleEvents, setRuleEvents] = useState(0);
  const [approvalEvents, setApprovalEvents] = useState(0);
  const onEvent = useCallback((event: CoordinatorEvent) => {
    if (event.kind === 'rule') setRuleEvents((n) => n + 1);
    // An escalation or approval also shows up as a message (escalation.raised, approval.requested and decided).
    if (event.kind === 'approval' || event.kind === 'escalation' || event.kind === 'message') setApprovalEvents((n) => n + 1);
    const isAgent = (k: unknown) => AGENT_LIST.some((a) => a.key === k);
    if (event.kind !== 'message' || !isAgent(event.from) || !Array.isArray(event.to)) return;
    const from = event.from as AgentKey;
    const fresh = event.to.filter(isAgent).map((to) => ({ id: `p${++pulseSeq.current}`, from, to }));
    if (!fresh.length) return;
    setPulses((prev) => [...prev, ...fresh].slice(-MAX_PULSES));
    // A dot takes up to two legs; clear it from the list shortly after, and forget the timer once it has run.
    const timer = window.setTimeout(() => {
      const at = timers.current.indexOf(timer);
      if (at !== -1) timers.current.splice(at, 1);
      setPulses((prev) => prev.filter((p) => !fresh.some((f) => f.id === p.id)));
    }, LEG_MS * 2 + 200);
    timers.current.push(timer);
  }, []);
  const { version, sync, live } = useCoordinatorStream({ onEvent });
  const ruleVersion = sync + ruleEvents;
  const approvalVersion = sync + approvalEvents;
  const { overview, error } = useCoordinatorOverview(version);
  const fetchOpen = useCallback(() => coordinatorService.messages({ openWork: true }), []);
  // The log is newest first; the queue keeps the API's emergency-first order.
  const fetchLog = useCallback(() => coordinatorService.messages({ limit: LOG_LIMIT, sort: 'recent' }), []);
  const open = useCoordinatorList(fetchOpen, version);
  const log = useCoordinatorList(fetchLog, version);
  // 24 hours uses each card's own sparkline; 7 days uses the hourly history in 4-hour averages. Trend % stays the 24 h one.
  const [range, setRange] = useState<SnapshotRange>('24h');
  const [week, setWeek] = useState<CoordinatorSeriesPoint[] | null>(null);
  const [weekFailed, setWeekFailed] = useState(false);
  const hasWeek = useRef(false);
  const [weekTick, setWeekTick] = useState(0);
  useEffect(() => {
    if (range !== '7d') return;
    const t = window.setInterval(() => setWeekTick((n) => n + 1), WEEK_REFRESH_MS);
    return () => window.clearInterval(t);
  }, [range]);
  useEffect(() => {
    if (range !== '7d') return;
    let alive = true;
    const timer = window.setTimeout(
      () => {
        coordinatorService
          .snapshots('7d')
          .then((r) => {
            if (!alive) return;
            hasWeek.current = true;
            setWeek(r.points);
            setWeekFailed(false);
          })
          .catch(() => alive && setWeekFailed(true));
      },
      hasWeek.current ? 300 : 0
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [range, weekTick]);
  const card = (key: CoordinatorCardKey): CoordinatorCardData | undefined => {
    const base = overview?.cards[key];
    if (!base || range !== '7d' || !week || weekFailed) return base;
    return { ...base, spark: bucket(week, CARD_FIELD[key]) };
  };
  // A case the Agent Swarm OS hub asked to open (its Ask box or an escalation) opens once, then is forgotten.
  const [caseId, setCaseId] = useState<string | null>(() => {
    try {
      const staged = sessionStorage.getItem(COORDINATOR_CASE_KEY);
      sessionStorage.removeItem(COORDINATOR_CASE_KEY);
      return staged;
    } catch {
      return null;
    }
  });
  const [requestTypes, setRequestTypes] = useState<RequestType[]>([]);
  const [requesting, setRequesting] = useState(false);
  const [prefill, setPrefill] = useState<{ id: string; uhid: string } | undefined>(undefined);
  const caseRef = useRef<HTMLDivElement>(null);
  const caseHeading = useRef<HTMLHeadingElement>(null);
  /** The row or button that opened the case: focus goes back to it when the case closes. */
  const opener = useRef<HTMLElement | null>(null);

  const canRequest = REQUEST_ROLES.includes(role);
  useEffect(() => {
    if (!canRequest) return;
    let alive = true;
    coordinatorService
      .requestTypes()
      .then((types) => alive && setRequestTypes(types))
      .catch(() => alive && setRequestTypes([]));
    return () => {
      alive = false;
    };
  }, [canRequest]);

  const openCase = (id: string) => {
    const active = document.activeElement;
    opener.current = active instanceof HTMLElement && active !== document.body ? active : null;
    setCaseId(id);
  };
  useEffect(() => {
    if (!caseId) {
      const back = opener.current;
      opener.current = null;
      if (back?.isConnected) back.focus();
      return;
    }
    const frame = window.requestAnimationFrame(() => caseHeading.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [caseId]);
  // Stacked layout: the case sits below everything, so bring it into view once it has its height (loaded).
  const onCaseShown = useCallback(() => {
    if (window.matchMedia('(max-width: 1100px)').matches) caseRef.current?.scrollIntoView({ block: 'start' });
  }, []);
  const cards = overview?.cards;
  // Agents with a message in the last hour, from the routing log: their link on the diagram glows.
  const logItems = log.items;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const activeAgents = useMemo(() => {
    const since = now - ACTIVE_MS;
    const seen = new Set<AgentKey>();
    const byId = new Map(logItems.map((m) => [m.id, m]));
    for (const m of logItems) {
      if (new Date(m.createdAt).getTime() < since) continue;
      seen.add(messageOwner(m, byId));
      m.to.forEach((k) => seen.add(k));
    }
    return seen;
  }, [logItems, now]);

  const content = (
    <div className="bagent-overview co-body">
      {error && overview && (
        <p className="bagent-banner" role="alert">
          Showing the last figures loaded. {error}
        </p>
      )}
      {range === '7d' && weekFailed && <p className="co-note">7-day history unavailable</p>}
      {cards ? (
        <div className="cols-4 bagent-grid co-stats">
          <StatCard icon={Layers} tone="blue" title="Active Workflows" data={card('activeWorkflows') ?? cards.activeWorkflows} />
          <StatCard icon={UsersRound} tone="sky" title="Agents Coordinated" data={{ ...(card('agentsCoordinated') ?? cards.agentsCoordinated), total: cards.agentsCoordinated.total ?? 9 }} />
          <StatCard icon={FileText} tone="indigo" title="Tasks Routed Today" data={card('tasksRouted') ?? cards.tasksRouted} />
          <StatCard icon={TriangleAlert} tone="purple" title="Escalations" data={card('escalations') ?? cards.escalations} goodWhenUp={false} />
        </div>
      ) : (
        <div className="medios-card data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading the Coordinator…'}
        </div>
      )}

      <div className="co-grid">
        <div className="co-left">
          <div className="co-row-a">
            <CoordinationQueue
              messages={open.items}
              loaded={!open.loading}
              error={open.error}
              selectedCaseId={caseId}
              onOpenCase={openCase}
              requestTypes={canRequest ? requestTypes : []}
              onNewRequest={() => {
                setPrefill(undefined);
                setRequesting(true);
              }}
            />
            <section className="medios-card bagent-card co-card co-flowcard" aria-label="Workflow orchestration">
              <div className="card-header-row">
                <h3 className="card-title">Workflow Orchestration</h3>
                <span className="co-flow-legend">
                  <span className="co-flow-key is-live">Active in the last hour</span>
                  <span className="co-flow-key">Connected</span>
                </span>
              </div>
              {overview ? (
                <WorkflowDiagram agents={overview.agents} pulses={pulses} active={activeAgents} />
              ) : (
                <p className="data-empty" role={error ? 'alert' : undefined}>
                  {error ?? 'Loading the diagram…'}
                </p>
              )}
            </section>
          </div>
          <div className="co-row-b">
            <DecisionsLog messages={log.items} loaded={!log.loading} error={log.error} live={live} selectedCaseId={caseId} onOpenCase={openCase} />
            <ApprovalsList version={approvalVersion} onOpenCase={openCase} />
          </div>
        </div>
        <div className="co-right">
          <AgentStatusTable agents={overview?.agents ?? null} error={error} />
          <RulesPanel version={ruleVersion} />
          <AskBox
            canRequest={canRequest}
            onOpenCase={openCase}
            onOpenRequestForm={(patient) => {
              setPrefill(patient);
              setRequesting(true);
            }}
          />
        </div>
      </div>
    </div>
  );

  return (
    <div className="page-scroll-body bagent co-screen">
      <AgentHeader
        title="Coordinator Agent"
        badge={<LivePill live={live} />}
        subtitle="Routes work between the agents, watches every deadline and escalates when something is stuck."
        aside={
          <>
            <ClinicClock />
            <label className="co-range-wrap">
              <CalendarRange size={16} strokeWidth={1.9} aria-hidden="true" />
              <select className="form-select co-range" aria-label="Time range" value={range} onChange={(e) => setRange(e.target.value as SnapshotRange)}>
                {RANGES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        }
      />

      {/* One wrapper whatever the case state, with the page always its first child: opening or closing a case
          never remounts the sections, so filters, the Ask answer and focus survive. */}
      <div className={caseId ? 'co-page split bagent-split co-split' : 'co-page'} style={caseId ? split('minmax(320px, 380px)') : undefined}>
        {content}
        {caseId && (
          <div ref={caseRef} className="bagent-detail co-detail">
            <CaseDetail key={caseId} caseId={caseId} version={version} headingRef={caseHeading} onShown={onCaseShown} onClose={() => setCaseId(null)} />
          </div>
        )}
      </div>

      {requesting && (
        <RequestBedDialog
          initialPatient={prefill}
          onClose={() => {
            setRequesting(false);
            setPrefill(undefined);
          }}
          onSubmitted={(r) => {
            followRequest(r.id, { showToast, refreshAlertCount }, r.patientName);
            open.reload();
            log.reload();
          }}
        />
      )}
    </div>
  );
};
