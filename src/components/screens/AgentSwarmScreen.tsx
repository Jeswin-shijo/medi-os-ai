import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Bot, Siren, TriangleAlert, Workflow } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { coordinatorService } from '../../services';
import { useCoordinatorList, useCoordinatorOverview, useCoordinatorStream } from '../../hooks/useCoordinator';
import { AGENT_LIST, type AgentKey, type AgentMessage, type AgentStatus, type CoordinatorEvent, type CoordinatorSeriesPoint, type ScreenId } from '../../types';
import { REQUEST_ROLES, followRequest } from '../../utils/beds';
import { COORDINATOR_CASE_KEY, messageOwner } from '../../utils/coordinator';
import { AGENT_VISUALS } from '../../utils/agentVisuals';
import { canReadLab } from '../../utils/lab';
import { canReadPharmacy } from '../../utils/pharmacy';
import { canReadScheduling } from '../../utils/scheduling';
import { canReadRevenue } from '../../utils/revenue';
import { canReadDischarge } from '../../utils/discharge';
import { canReadSupport } from '../../utils/support';
import { AgentHeader } from '../agents/AgentHeader';
import { KpiTile } from '../agents/KpiTile';
import { AgentTile } from '../agents/AgentTile';
import { RowTime } from '../agents/RowTime';
import { WorkflowDiagram, LEG_MS, type DiagramPulse } from '../agents/WorkflowDiagram';
import { ApprovalsList } from '../agents/ApprovalsList';
import { AskBox } from '../agents/AskBox';
import { GlowLineChart } from '../agents/GlowLineChart';
import { LivePill } from '../beds/LivePill';
import { RequestBedDialog } from '../beds/RequestBedDialog';

/** Where each agent's page is, and what it does in a line (the mockup's card text). */
const AGENT_PAGE: Record<AgentKey, { screen: ScreenId; line: string }> = {
  coordinator: { screen: 'coordinator', line: 'Routes work between the agents, runs the deadline clocks and escalates' },
  er: { screen: 'er-agent', line: 'Emergency arrivals, triage colours and fast-track pathway clocks' },
  bed: { screen: 'bed-agent', line: 'Allocates beds within the rules, plans transfers and discharges' },
  lab: { screen: 'lab-agent', line: 'Lab orders, sample collection, validation and critical results' },
  pharmacy: { screen: 'pharmacy-agent', line: 'Medicine safety checks, the pharmacist queue, issue and stock' },
  discharge: { screen: 'discharge-agent', line: 'Discharge checklists, summaries to sign and gate passes' },
  scheduling: { screen: 'scheduling-agent', line: 'Appointments, OT and procedures, consults and the roster' },
  revenue: { screen: 'revenue-agent', line: 'Running bills, deposits, payments, final bills and refunds' },
  'patient-support': { screen: 'patient-support-agent', line: 'Calls and updates for patients and families' }
};
const EVENT_ROWS = 10;
const MAX_PULSES = 6;
/** An agent's link on the network glows while it has had a message within this long. */
const ACTIVE_MS = 60 * 60_000;
const SERIES_MIN_MS = 60_000;

/** Whether this role may open an agent's page (the same rules as the sidebar). */
function canOpen(key: AgentKey, role: string): boolean {
  switch (key) {
    case 'lab':
      return canReadLab(role);
    case 'pharmacy':
      return canReadPharmacy(role);
    case 'scheduling':
      return canReadScheduling(role);
    case 'revenue':
      return canReadRevenue(role);
    case 'discharge':
      return canReadDischarge(role);
    case 'patient-support':
      return canReadSupport(role);
    default:
      return role !== 'pharmacist' && role !== 'lab';
  }
}

/** The Agent Swarm OS hub (mockup 01): every agent at a glance, the live network, events, open work and the Ask box. */
export const AgentSwarmScreen: React.FC = () => {
  const { user, setActiveScreen, showToast, refreshAlertCount } = useApp();
  const role = user?.role ?? '';
  const canRequest = REQUEST_ROLES.includes(role);

  // Messages between agents play once along the network, as on the Coordinator page.
  const [pulses, setPulses] = useState<DiagramPulse[]>([]);
  const pulseSeq = useRef(0);
  const timers = useRef<number[]>([]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);
  const [approvalEvents, setApprovalEvents] = useState(0);
  const onEvent = useCallback((event: CoordinatorEvent) => {
    if (event.kind === 'approval' || event.kind === 'escalation' || event.kind === 'message') setApprovalEvents((n) => n + 1);
    const isAgent = (k: unknown) => AGENT_LIST.some((a) => a.key === k);
    if (event.kind !== 'message' || !isAgent(event.from) || !Array.isArray(event.to)) return;
    const from = event.from as AgentKey;
    const fresh = event.to.filter(isAgent).map((to) => ({ id: `p${++pulseSeq.current}`, from, to }));
    if (!fresh.length) return;
    setPulses((prev) => [...prev, ...fresh].slice(-MAX_PULSES));
    const timer = window.setTimeout(
      () => {
        const at = timers.current.indexOf(timer);
        if (at !== -1) timers.current.splice(at, 1);
        setPulses((prev) => prev.filter((p) => !fresh.some((f) => f.id === p.id)));
      },
      LEG_MS * 2 + 200
    );
    timers.current.push(timer);
  }, []);
  const { version, sync, live } = useCoordinatorStream({ onEvent });
  const { overview, error } = useCoordinatorOverview(version);
  const fetchLog = useCallback(() => coordinatorService.messages({ limit: 50, sort: 'recent' }), []);
  const log = useCoordinatorList(fetchLog, version);

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  const logItems = log.items;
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

  const [requesting, setRequesting] = useState(false);
  const [prefill, setPrefill] = useState<{ id: string; uhid: string } | undefined>(undefined);
  const openCase = (caseId: string) => {
    try {
      sessionStorage.setItem(COORDINATOR_CASE_KEY, caseId);
    } catch {
      // The Coordinator opens without the case.
    }
    setActiveScreen('coordinator');
  };

  const cards = overview?.cards;
  const agents = overview?.agents ?? [];
  const built = agents.filter((a) => a.built);
  const online = built.filter((a) => a.online).length;

  return (
    <div className="page-scroll-body bagent swarm-screen">
      <AgentHeader
        title="Agent Swarm OS"
        icon={Bot}
        accent="var(--agent-coordinator)"
        crumb="MediOS AI"
        badge={<LivePill live={live} />}
        subtitle="The hospital's agents working together: each one runs its own part of the patient's journey, and the Coordinator routes work between them."
        aside={
          cards && (
            <div className="kpi-row">
              <KpiTile icon={Bot} tone="var(--flow-blue)" value={`${online}/${built.length}`} label="Agents online" />
              <KpiTile
                icon={Workflow}
                tone="var(--green-emerald)"
                value={cards.activeWorkflows.value}
                label="Active workflows"
                tip="Open cases across the agents"
              />
              <KpiTile icon={Activity} tone="var(--agent-lab)" value={cards.tasksRouted.value} label="Tasks routed today" />
              <KpiTile icon={TriangleAlert} tone="var(--red-rose)" value={cards.escalations.value} label="Escalations" />
            </div>
          )
        }
      />

      {error && overview && (
        <p className="bagent-banner" role="alert">
          Showing the last figures loaded. {error}
        </p>
      )}

      <section className="swarm-agents" aria-label="The agents">
        {!overview ? (
          <div className="medios-card data-empty" role={error ? 'alert' : undefined}>
            {error ?? 'Loading the agents…'}
          </div>
        ) : (
          AGENT_LIST.map((info) => {
            const status = agents.find((a) => a.key === info.key);
            return (
              <AgentCard
                key={info.key}
                agentKey={info.key}
                status={status}
                open={canOpen(info.key, role) ? () => setActiveScreen(AGENT_PAGE[info.key].screen) : undefined}
              />
            );
          })
        )}
      </section>

      <div className="swarm-grid">
        <EventsCard items={log.items} loaded={!log.loading} error={log.error} live={live} />
        <section className="medios-card bagent-card co-card co-flowcard swarm-net" aria-label="The agent network">
          <div className="card-header-row">
            <h3 className="card-title">Agent Network</h3>
            <span className="co-flow-legend">
              <span className="co-flow-key is-live">Active in the last hour</span>
              <span className="co-flow-key">Connected</span>
            </span>
          </div>
          {overview ? <WorkflowDiagram agents={overview.agents} pulses={pulses} active={activeAgents} /> : <p className="data-empty">Loading the network…</p>}
        </section>
        <TasksCard agents={built} />
        <PerformanceCard overview={overview} version={sync} />
        <ApprovalsList version={sync + approvalEvents} onOpenCase={openCase} />
        <AskBox
          canRequest={canRequest}
          onOpenCase={openCase}
          onOpenRequestForm={(patient) => {
            setPrefill(patient);
            setRequesting(true);
          }}
        />
      </div>

      {requesting && (
        <RequestBedDialog
          initialPatient={prefill}
          onClose={() => {
            setRequesting(false);
            setPrefill(undefined);
          }}
          onSubmitted={(r) => followRequest(r.id, { showToast, refreshAlertCount }, r.patientName)}
        />
      )}
    </div>
  );
};

/** One agent: its glowing tile, its state, its open work and what it does; the card opens the agent's page. */
const AgentCard: React.FC<{ agentKey: AgentKey; status: AgentStatus | undefined; open?: () => void }> = ({ agentKey, status, open }) => {
  const v = AGENT_VISUALS[agentKey];
  const built = status?.built ?? AGENT_LIST.find((a) => a.key === agentKey)?.built ?? false;
  const state = !built ? 'Not built yet' : status?.online ? 'Online' : 'Offline';
  const body = (
    <>
      <AgentTile agent={agentKey} size={52} className="swarm-card-tile" />
      <span className="swarm-card-text">
        <span className="swarm-card-head">
          <span className="swarm-card-name">{v.title}</span>
          <span className={`swarm-card-state${built && status?.online ? ' is-on' : ''}`}>
            <span className="swarm-card-dot" aria-hidden="true" />
            {state}
          </span>
        </span>
        <span className="swarm-card-line">{AGENT_PAGE[agentKey].line}</span>
        {built && status && (
          <span className="swarm-card-load">
            <strong>{status.open}</strong> open{status.onTimePct !== null ? ` · ${status.onTimePct}% on time` : ''}
          </span>
        )}
      </span>
    </>
  );
  const style = { '--accent': v.accent } as React.CSSProperties;
  return open && built ? (
    <button
      type="button"
      className="swarm-card"
      style={style}
      onClick={open}
      aria-label={`${v.title}: ${state}${status ? `, ${status.open} open` : ''}. Open its page.`}
    >
      {body}
    </button>
  ) : (
    <div className={`swarm-card${built ? '' : ' is-soon'}`} style={style}>
      {body}
    </div>
  );
};

/** The latest messages between the agents, newest first (the mockup's "Real-time Hospital Events"). */
const EventsCard: React.FC<{ items: AgentMessage[]; loaded: boolean; error: string | null; live: boolean }> = ({ items, loaded, error, live }) => {
  const byId = useMemo(() => new Map(items.map((m) => [m.id, m])), [items]);
  return (
    <section className="medios-card bagent-card swarm-events" aria-label="Real-time hospital events">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Real-time Hospital Events</h3>
          <LivePill live={live} />
        </div>
      </div>
      {!loaded ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading events…'}
        </p>
      ) : items.length === 0 ? (
        <p className="data-empty">Nothing yet. Messages between the agents show here as they happen.</p>
      ) : (
        <ul className="swarm-ev">
          {items.slice(0, EVENT_ROWS).map((m) => {
            const who = messageOwner(m, byId);
            return (
              <li key={m.id} className="swarm-ev-row">
                <AgentTile agent={who} size={26} />
                <span className="swarm-ev-text">
                  <span className="swarm-ev-what" data-tip={m.summary}>
                    {m.summary}
                  </span>
                  <span className="swarm-ev-who">{AGENT_VISUALS[who].title}</span>
                </span>
                <RowTime iso={m.createdAt} className="swarm-ev-time" />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

/** Each built agent's open work against what it can carry (the mockup's "Active Tasks by Agent"). */
const TasksCard: React.FC<{ agents: AgentStatus[] }> = ({ agents }) => (
  <section className="medios-card bagent-card swarm-tasks" aria-label="Active tasks by agent">
    <div className="card-header-row">
      <h3 className="card-title">Active Tasks by Agent</h3>
      <span className="bagent-hint">Open now</span>
    </div>
    {agents.length === 0 ? (
      <p className="data-empty">Loading…</p>
    ) : (
      <ul className="swarm-load">
        {agents.map((a) => {
          const v = AGENT_VISUALS[a.key];
          const pct = a.capacity > 0 ? Math.min(100, Math.round((a.open / a.capacity) * 100)) : null;
          return (
            <li key={a.key} className="swarm-load-row" style={{ '--accent': v.accent } as React.CSSProperties}>
              <AgentTile agent={a.key} size={24} />
              <span className="swarm-load-name">{v.title}</span>
              <span className="swarm-load-n">{a.capacity > 0 ? `${a.open} / ${a.capacity}` : `${a.open} open`}</span>
              {pct === null ? (
                <span aria-hidden="true" />
              ) : (
                <span className="swarm-load-bar" aria-hidden="true">
                  <span style={{ width: `${pct}%` }} />
                </span>
              )}
              <span className="swarm-load-pct">{pct === null ? '—' : `${pct}%`}</span>
            </li>
          );
        })}
      </ul>
    )}
  </section>
);

/** Today's work across the swarm: the figures and the last 24 hours of workflows, tasks and escalations. */
const PerformanceCard: React.FC<{ overview: ReturnType<typeof useCoordinatorOverview>['overview']; version: number }> = ({ overview, version }) => {
  const [points, setPoints] = useState<CoordinatorSeriesPoint[] | null>(null);
  // An answer is kept even when newer data arrives meanwhile (only an unmount drops it); refetches are at most once a minute.
  const mounted = useRef(true);
  useEffect(() => {
    // Set on every mount: development mounts twice, and the first unmount would otherwise leave it false.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const lastFetch = useRef(0);
  const stamp = overview?.at ?? '';
  useEffect(() => {
    const wait = Math.max(0, lastFetch.current + SERIES_MIN_MS - Date.now());
    const timer = window.setTimeout(() => {
      lastFetch.current = Date.now();
      coordinatorService
        .snapshots('24h')
        .then((r) => mounted.current && setPoints(r.points))
        .catch(() => mounted.current && setPoints((p) => p ?? []));
    }, wait);
    return () => window.clearTimeout(timer);
  }, [stamp, version]);
  const cards = overview?.cards;
  return (
    <section className="medios-card bagent-card er-perfcard swarm-perf" aria-label="Performance today">
      <div className="card-header-row">
        <h3 className="card-title">Performance Metrics (Today)</h3>
      </div>
      {!overview || !cards ? (
        <p className="data-empty">Loading…</p>
      ) : (
        <>
          <ul className="er-perf-tiles is-four">
            {[
              { icon: Activity, tone: 'var(--flow-blue)', value: String(cards.tasksRouted.value), label: 'Tasks routed' },
              { icon: Workflow, tone: 'var(--green-emerald)', value: String(cards.activeWorkflows.value), label: 'Open cases' },
              { icon: Siren, tone: 'var(--orange-amber)', value: String(overview.runningClocks), label: 'Clocks' },
              { icon: TriangleAlert, tone: 'var(--red-rose)', value: String(overview.openApprovals), label: 'Approvals' }
            ].map((t) => (
              <li key={t.label} className="er-perf-tile" style={{ '--kpi': t.tone } as React.CSSProperties}>
                <t.icon size={20} strokeWidth={1.9} className="er-perf-icon" aria-hidden="true" />
                <span className="er-perf-text">
                  <span className="er-perf-value">{t.value}</span>
                  <span className="er-perf-label">{t.label}</span>
                </span>
              </li>
            ))}
          </ul>
          {points && points.length > 0 ? (
            <GlowLineChart
              times={points.map((p) => p.at)}
              height={150}
              series={[
                { key: 'tasks', label: 'Tasks routed', color: 'var(--flow-blue)', values: points.map((p) => p.tasksToday) },
                { key: 'cases', label: 'Open cases', color: 'var(--green-emerald)', values: points.map((p) => p.activeWorkflows) },
                { key: 'esc', label: 'Escalations', color: 'var(--orange-amber)', values: points.map((p) => p.escalations) }
              ]}
              label="Tasks routed, open cases and escalations, hourly over the last 24 hours"
            />
          ) : (
            <p className="data-empty">{points ? 'No hourly history yet.' : 'Loading the chart…'}</p>
          )}
        </>
      )}
    </section>
  );
};
