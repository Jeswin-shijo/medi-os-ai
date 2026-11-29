import React, { useState } from 'react';
import {
  BedDouble,
  CalendarClock,
  ClipboardCheck,
  DoorOpen,
  FilePenLine,
  IndianRupee,
  ListChecks,
  Pill,
  Sparkles,
  Timer,
  TimerReset,
  UserRound,
  type LucideIcon
} from 'lucide-react';
import { dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type {
  CoordinatorEvent,
  DischargeCard,
  DischargeLeftRow,
  DischargeOverview as OverviewData,
  DischargeQueueRow,
  DischargeSummaryRow,
  DischargeText,
  StatCardData
} from '../../types';
import { displayTime } from '../../utils/clinicDate';
import { StatCard } from '../beds/StatCard';
import { LivePill } from '../beds/LivePill';
import { DischargeChecklist } from './DischargeChecklist';
import { DischargeQueueTable } from './DischargeQueueTable';
import { DischargeFlowCard } from './DischargeFlowCard';

export type DischargeTab = 'overview' | 'queue' | 'summaries' | 'left';

interface DischargeOverviewProps {
  overview: OverviewData | null;
  /** Unsigned summaries and the stays that ended today; null while loading. */
  toSign: DischargeSummaryRow[] | null;
  left: DischargeLeftRow[] | null;
  error: string | null;
  live: boolean;
  lastEvent: CoordinatorEvent | null;
  /** useDischarge's eventVersion: the checklist panel reloads when it changes (not after the page's own reload). */
  version: number;
  role: string;
  onRetry(): void;
  /** After a change of this person's own (from the panel): reload the overview. */
  onChanged(): void;
  selectedPlanId: string | null;
  onSelect(planId: string): void;
  onTab(tab: DischargeTab): void;
  panelRef: React.RefObject<HTMLElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}

/** A card the API may give with no value yet (Order to leaving while nobody has left today) as StatCard's data. */
const cardData = (card: DischargeCard): StatCardData => ({ ...card, value: card.value ?? 0 });

type QueueFilter = 'all' | 'no-order' | 'in-progress' | 'ready' | 'overdue';
const FILTERS: { id: QueueFilter; label: string; match(r: DischargeQueueRow): boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'no-order', label: 'No order yet', match: (r) => !r.orderId },
  { id: 'in-progress', label: 'In progress', match: (r) => !!r.orderId && r.status !== 'ready' },
  { id: 'ready', label: 'Ready', match: (r) => r.status === 'ready' },
  { id: 'overdue', label: 'Overdue', match: (r) => r.status === 'overdue' }
];

/** Mockup 09: five figures, then the queue, the workflow and a patient's checklist, then today's discharges, performance and insights. */
export const DischargeOverview: React.FC<DischargeOverviewProps> = (p) => {
  const { overview, toSign, left, error, live, lastEvent, version, role, onRetry, onChanged, selectedPlanId, onSelect, onTab, panelRef, headingRef } = p;
  const cards = overview?.cards;
  const [filter, setFilter] = useState<QueueFilter>('all');
  const all = overview?.queue ?? null;
  const rows = all ? all.filter((FILTERS.find((f) => f.id === filter) ?? FILTERS[0]).match) : null;
  // As in the mockup, the panel shows a checklist from the start: the first patient's, until someone else is chosen.
  const shownPlanId = selectedPlanId ?? all?.[0]?.planId ?? null;
  const shownRow = all?.find((r) => r.planId === shownPlanId) ?? null;
  return (
    <div className="bagent-overview dis-body">
      {error && overview && (
        <p className="bagent-banner" role="alert">
          Showing the last figures loaded. {error}
        </p>
      )}
      {cards ? (
        <div className="cols-5 bagent-grid">
          <StatCard icon={CalendarClock} tone="blue" title="Due today" data={cardData(cards.dueToday)} />
          <StatCard icon={ListChecks} tone="amber" title="Clearing" data={cardData(cards.clearing)} goodWhenUp={false} />
          <StatCard icon={DoorOpen} tone="green" title="Ready to leave" data={cardData(cards.ready)} />
          <StatCard
            icon={Timer}
            tone="purple"
            title="Order to leaving"
            data={cardData(cards.orderToLeaving)}
            goodWhenUp={false}
            display={cards.orderToLeaving.value === null ? '—' : undefined}
            unit="min"
          />
          <StatCard icon={BedDouble} tone="red" title="Beds freeing today" data={cardData(cards.bedsFreeingToday)} />
        </div>
      ) : (
        // The first-load error shows once, in the queue below.
        !error && <div className="medios-card data-empty">Loading the discharges…</div>
      )}

      <div className="disov-grid">
        <DischargeQueueTable
          rows={rows}
          error={error}
          onRetry={onRetry}
          selectedId={shownPlanId}
          onSelect={(r) => onSelect(r.planId)}
          title="Discharge Queue"
          hint="Today and tomorrow, longest waiting first"
          empty={all && all.length ? 'Nobody in this group.' : 'Nobody is due to leave today or tomorrow.'}
          toolbar={
            all && (
              <div className="bagent-toolbar disov-toolbar">
                <div className="bagent-filters" role="group" aria-label="Filter the queue">
                  {FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      className={`chip-btn${f.id === 'overdue' ? ' er-chip is-red' : ''}${filter === f.id ? ' active' : ''}`}
                      aria-pressed={filter === f.id}
                      onClick={() => setFilter(f.id)}
                    >
                      {f.label} ({all.filter(f.match).length})
                    </button>
                  ))}
                </div>
                <button type="button" className="text-link" onClick={() => onTab('queue')}>
                  View all
                </button>
              </div>
            )
          }
        />
        <DischargeFlowCard overview={overview} toSign={toSign?.length ?? null} lastEvent={lastEvent} />
        <ChecklistCard planId={shownPlanId} row={shownRow} role={role} version={version} panelRef={panelRef} headingRef={headingRef} onChanged={onChanged} />
        <TodaysDischarges rows={left} live={live} targetMinutes={overview?.targetMinutes ?? null} onSeeAll={() => onTab('left')} />
        <PerformanceCard overview={overview} left={left} />
        <DischargeInsights rows={all} toSign={toSign} onSelect={onSelect} onTab={onTab} />
      </div>
    </div>
  );
};

interface ChecklistCardProps {
  planId: string | null;
  /** The plan's row in the list beside it, so the header shows at once. */
  row: DischargeQueueRow | null;
  role: string;
  version: number;
  panelRef: React.RefObject<HTMLElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onChanged(): void;
}

/** The card beside a list of plans (the Overview and the Queue tab): the chosen plan's checklist panel. */
export const ChecklistCard: React.FC<ChecklistCardProps> = ({ planId, row, role, version, panelRef, headingRef, onChanged }) => (
  <section ref={panelRef} className="medios-card er-panel disov-check" aria-label="Discharge checklist">
    {planId ? (
      <DischargeChecklist key={planId} planId={planId} row={row} role={role} version={version} headingRef={headingRef} onChanged={onChanged} />
    ) : (
      <>
        <h3 className="card-title">Discharge Checklist</h3>
        <p className="data-empty">Select a patient to see the discharge checklist.</p>
      </>
    )}
  </section>
);

const ROWS = 8;

/** The mockup's "Today's Discharges": who left today, how, and how long the order took against the target. */
const TodaysDischarges: React.FC<{ rows: DischargeLeftRow[] | null; live: boolean; targetMinutes: number | null; onSeeAll(): void }> = ({
  rows,
  live,
  targetMinutes,
  onSeeAll
}) => (
  <section className="medios-card bagent-card lab-card disov-left" aria-label="Today's discharges">
    <div className="card-header-row">
      <div className="bagent-title-group co-title-live">
        <h3 className="card-title">Today&apos;s Discharges{rows ? ` (${rows.length})` : ''}</h3>
        <LivePill live={live} />
      </div>
      <button type="button" className="text-link" onClick={onSeeAll}>
        View all
      </button>
    </div>
    {!rows ? (
      <p className="data-empty">Loading…</p>
    ) : rows.length === 0 ? (
      <p className="data-empty">Nobody has left yet today.</p>
    ) : (
      <div className="labov-scroll">
        <table className="labov-table disov-ltable">
          <thead>
            <tr>
              <th scope="col">Left</th>
              <th scope="col">Patient</th>
              <th scope="col" className="labov-area">
                Bed
              </th>
              <th scope="col">How</th>
              <th scope="col">Order to leaving</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, ROWS).map((r) => (
              <tr key={r.planId}>
                <td className="labov-time">{displayTime(new Date(r.leftAt))}</td>
                <td>
                  <span className="labov-who" data-tip={`${r.patient.name} · ${r.patient.uhid} · ${r.doctor}`}>
                    <UserRound size={14} strokeWidth={2} aria-hidden="true" />
                    <span>{r.patient.name}</span>
                  </span>
                </td>
                <td className="labov-area">
                  <span className="labov-clip" data-tip={`${r.bedLabel} · ${r.wardName}`}>
                    {r.bedLabel}
                  </span>
                </td>
                <td>
                  <span className={`status-pill sm ${r.kind === 'home' ? 'green' : r.kind === 'transfer' ? 'blue' : r.kind === 'died' ? 'gray' : 'orange'}`}>
                    {r.label}
                  </span>
                </td>
                <td className="labov-time">
                  {r.minutes === null ? (
                    <span className="er-ok">—</span>
                  ) : (
                    <span className={r.overTarget ? 'labov-bad' : 'labov-ok'} data-tip={targetMinutes ? `Target ${targetMinutes} min` : undefined}>
                      {r.minutes} min
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

const pad2 = (n: number) => String(n).padStart(2, '0');

const Metric: React.FC<{ icon: LucideIcon; tone: string; value: string; label: string; tip: string }> = ({ icon: Icon, tone, value, label, tip }) => (
  <li className="er-perf-tile" style={{ '--kpi': tone } as React.CSSProperties} data-tip={tip}>
    <Icon size={20} strokeWidth={1.9} className="er-perf-icon" aria-hidden="true" />
    <span className="er-perf-text">
      <span className="er-perf-value">{value}</span>
      <span className="er-perf-label">{label}</span>
    </span>
  </li>
);

/** Today's order-to-leaving time, the share on target, beds freed and leavers, by hour; and "Summarise today" (the AI sees counts only). */
const PerformanceCard: React.FC<{ overview: OverviewData | null; left: DischargeLeftRow[] | null }> = ({ overview, left }) => {
  const [result, setResult] = useState<DischargeText | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await dischargeService.daySummary());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const timed = (left ?? []).filter((r) => r.minutes !== null);
  const onTarget = timed.length ? Math.round((timed.filter((r) => !r.overTarget).length / timed.length) * 100) : null;
  const avg = overview?.cards.orderToLeaving.value ?? null;
  const hours = Array.from({ length: 24 }, (_, h) => (left ?? []).filter((r) => new Date(r.leftAt).getHours() === h).length);
  const peak = Math.max(1, ...hours);
  const thisHour = new Date().getHours();
  return (
    <section className="medios-card bagent-card lab-card er-perfcard disov-perf" aria-label="Discharge performance today">
      <div className="card-header-row">
        <h3 className="card-title">Discharge Performance (Today)</h3>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : (
        <>
          <ul className="er-perf-tiles is-four">
            <Metric
              icon={TimerReset}
              tone="var(--agent-lab)"
              value={avg === null ? '— min' : `${avg} min`}
              label="Avg to leave"
              tip="Average time from the discharge window opening to the patient leaving, today"
            />
            <Metric
              icon={ClipboardCheck}
              tone="var(--green-emerald)"
              value={onTarget === null ? '—%' : `${onTarget}%`}
              label="On target"
              tip={`Patients who left within the ${overview.targetMinutes}-minute target, today`}
            />
            <Metric
              icon={BedDouble}
              tone="var(--flow-blue)"
              value={String(overview.cards.bedsFreeingToday.value ?? 0)}
              label="Beds freeing"
              tip="Beds whose patient is leaving or has left today"
            />
            <Metric icon={DoorOpen} tone="var(--orange-amber)" value={left ? String(left.length) : '—'} label="Left today" tip="Stays that ended today" />
          </ul>
          <p className="er-hint er-bars-title">Patients leaving by hour, today</p>
          <div className="er-rep-bars disov-bars" role="img" aria-label={`Patients who left today by hour: ${left?.length ?? 0} in all`}>
            {hours.map((v, h) => (
              <span key={h} className={`er-rep-bar${h > thisHour ? ' is-later' : ''}`} data-tip={`${pad2(h)}:00 · ${v} left`}>
                <span style={{ height: `${v === 0 ? 0 : Math.max(8, (v / peak) * 100)}%` }} />
              </span>
            ))}
          </div>
          <div className="er-rep-axis er-hint" aria-hidden="true">
            <span>00</span>
            <span>06</span>
            <span>12</span>
            <span>18</span>
            <span>23</span>
          </div>
          <div className="disov-summary">
            {result ? (
              <p className="sch-summary" aria-live="polite">
                <strong>Today.</strong> {result.text} {result.sample && <span className="status-pill sm purple">SAMPLE</span>}
              </p>
            ) : (
              <p className="er-hint">Summarise today in plain words. The AI sees counts only: no names, beds or notes.</p>
            )}
            {error && (
              <p className="er-error" role="alert">
                {error}
              </p>
            )}
            <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => void run()}>
              <Sparkles size={14} aria-hidden="true" />
              {busy ? 'Working…' : 'Summarise today'}
            </button>
          </div>
        </>
      )}
    </section>
  );
};

interface Insight {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  sub: string;
  action: string;
  run(): void;
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The mockup's insights, by fixed rules over the queue (no AI): overdue stays, ready patients, summaries, bills and medicines. */
const DischargeInsights: React.FC<{
  rows: DischargeQueueRow[] | null;
  toSign: DischargeSummaryRow[] | null;
  onSelect(planId: string): void;
  onTab(tab: DischargeTab): void;
}> = ({ rows, toSign, onSelect, onTab }) => {
  const list = rows ?? [];
  const all: Insight[] = [];
  const overdue = list.filter((r) => r.status === 'overdue' && !r.orderId);
  if (overdue.length)
    all.push({
      key: 'overdue',
      icon: CalendarClock,
      tone: 'var(--red-rose)',
      title: `${plural(overdue.length, 'stay is', 'stays are')} past the target day with no order`,
      sub: `${overdue[0].patient.name} · ${overdue[0].bedLabel}`,
      action: 'Open',
      run: () => onSelect(overdue[0].planId)
    });
  const ready = list.filter((r) => r.status === 'ready');
  if (ready.length)
    all.push({
      key: 'ready',
      icon: DoorOpen,
      tone: 'var(--green-emerald)',
      title: `${plural(ready.length, 'patient is', 'patients are')} ready to leave`,
      sub: 'Print the gate pass, then record Patient left',
      action: 'Open',
      run: () => onSelect(ready[0].planId)
    });
  if (toSign?.length)
    all.push({
      key: 'sign',
      icon: FilePenLine,
      tone: 'var(--agent-lab)',
      title: `${plural(toSign.length, 'summary waits', 'summaries wait')} for a signature`,
      sub: `${toSign[0].patient.name} · ordered by ${toSign[0].orderedBy}`,
      action: 'Sign',
      run: () => onTab('summaries')
    });
  const bill = list.filter((r) => r.waitingKey === 'bill');
  if (bill.length)
    all.push({
      key: 'bill',
      icon: IndianRupee,
      tone: 'var(--agent-revenue)',
      title: `${plural(bill.length, 'discharge waits', 'discharges wait')} on the bill`,
      sub: `${bill[0].patient.name}${bill[0].waitingDetail ? ` · ${bill[0].waitingDetail}` : ''}`,
      action: 'Open',
      run: () => onSelect(bill[0].planId)
    });
  const meds = list.filter((r) => r.waitingKey === 'take-home');
  if (meds.length)
    all.push({
      key: 'meds',
      icon: Pill,
      tone: 'var(--agent-pharmacy)',
      title: `${plural(meds.length, 'discharge waits', 'discharges wait')} on take-home medicines`,
      sub: meds[0].patient.name,
      action: 'Open',
      run: () => onSelect(meds[0].planId)
    });
  const shown = all.slice(0, 4);
  return (
    <section className="medios-card bagent-card er-card er-inscard disov-ins" aria-label="Agent insights and recommendations">
      <div className="card-header-row">
        <h3 className="card-title">Agent Insights & Recommendations</h3>
        <span className="er-rules-tag" data-tip="Worked out by fixed rules from the live discharge queue; no AI is involved">
          Rules
        </span>
      </div>
      {!rows ? (
        <p className="data-empty">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">All clear: nothing overdue, and no discharge waiting on a summary, bill or medicines.</p>
      ) : (
        <ul className="er-ins">
          {shown.map((i) => (
            <li key={i.key} className="er-ins-row" style={{ '--kpi': i.tone } as React.CSSProperties}>
              <span className="er-ins-icon" aria-hidden="true">
                <i.icon size={18} strokeWidth={2} />
              </span>
              <span className="er-ins-text">
                <span className="er-ins-title">{i.title}</span>
                <span className="er-ins-sub">{i.sub}</span>
              </span>
              <button type="button" className="btn-primary btn-sm er-ins-btn" onClick={i.run} aria-label={`${i.action}: ${i.title}`}>
                {i.action}
              </button>
            </li>
          ))}
        </ul>
      )}
      {all.length > 4 && <p className="er-ins-more">{plural(all.length - 4, 'more suggestion', 'more suggestions')} once these clear</p>}
    </section>
  );
};
