import React, { useEffect, useState } from 'react';
import {
  CircleCheckBig,
  ClockAlert,
  Hourglass,
  Languages,
  MessageSquareWarning,
  MessagesSquare,
  Phone,
  PhoneCall,
  Send,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Store,
  ThumbsUp,
  Timer,
  TriangleAlert,
  UserRound,
  type LucideIcon
} from 'lucide-react';
import { supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type {
  CoordinatorEvent,
  StatCardData,
  SupportCard,
  SupportFeedbackView,
  SupportInsight,
  SupportOverview as OverviewData,
  SupportShownStatus,
  SupportText,
  SupportTicketRow,
  SupportTicketType
} from '../../types';
import {
  BAND_TONE,
  CHANNEL_LABEL,
  OWNER_LABEL,
  PRIORITY_LABEL,
  PRIORITY_TONE,
  SHOWN_TONE,
  SOURCE_LABEL,
  TICKET_TYPE_LABEL,
  ratingBand
} from '../../utils/support';
import { RowTime } from '../agents/RowTime';
import { LivePill } from '../beds/LivePill';
import { StatCard } from '../beds/StatCard';
import { SupportFlowCard } from './SupportFlowCard';

export type SupportTab = 'overview' | 'tickets' | 'updates' | 'checkups' | 'feedback' | 'texts';

interface SupportOverviewProps {
  overview: OverviewData | null;
  error: string | null;
  live: boolean;
  lastEvent: CoordinatorEvent | null;
  /** Bumps with every change: a chosen "Tickets today" filter refetches. */
  version: number;
  /** The tabs this role can open: an insight's verb shows only for one of them. */
  tabs: SupportTab[];
  onRetry(): void;
  /** Open a tab, with the filter an insight names. */
  onTab(tab: SupportTab, filter?: string): void;
}

const ROWS = 12;

const Failed: React.FC<{ error: string; onRetry(): void }> = ({ error, onRetry }) => (
  <p className="data-empty" role="alert">
    {error}{' '}
    <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
      Try again
    </button>
  </p>
);

/** A card the API may give with no value yet (First response before anyone has answered today) as StatCard's data. */
const cardData = (card: SupportCard): StatCardData => ({ ...card, value: card.value ?? 0 });

/** Mockup 11: six figures, then the open questions, the workflow and questions by type, then today's tickets, satisfaction, channels, insights and feedback. */
export const SupportOverview: React.FC<SupportOverviewProps> = ({ overview, error, live, lastEvent, version, tabs, onRetry, onTab }) => (
  <div className="bagent-overview sup-body">
    {error && overview && (
      <p className="bagent-banner" role="alert">
        Showing the last figures loaded. {error}
      </p>
    )}
    {overview ? (
      <Cards cards={overview.cards} />
    ) : error ? (
      <div className="medios-card">
        <Failed error={error} onRetry={onRetry} />
      </div>
    ) : (
      <div className="medios-card data-empty">Loading patient support…</div>
    )}

    <div className="supov-grid">
      <QueueCard overview={overview} onSeeAll={() => onTab('tickets')} />
      <SupportFlowCard overview={overview} lastEvent={lastEvent} />
      <TypesCard overview={overview} />
      <TicketsTodayCard overview={overview} version={version} onSeeAll={() => onTab('tickets')} />
      <SatisfactionCard overview={overview} />
      <ChannelsCard overview={overview} live={live} />
      <InsightsCard overview={overview} tabs={tabs} onTab={onTab} />
      <RecentFeedbackCard overview={overview} canSeeAll={tabs.includes('feedback')} onSeeAll={() => onTab('feedback')} />
    </div>
  </div>
);

const Cards: React.FC<{ cards: OverviewData['cards'] }> = ({ cards }) => (
  <div className="cols-6 bagent-grid">
    <StatCard icon={MessagesSquare} tone="green" title="Open tickets" data={cardData(cards.open)} goodWhenUp={false} />
    <StatCard icon={Send} tone="blue" title="Updates today" data={cardData(cards.updatesToday)} />
    <StatCard
      icon={Timer}
      tone="purple"
      title="First response"
      data={cardData(cards.firstResponse)}
      goodWhenUp={false}
      display={cards.firstResponse.value === null ? '—' : undefined}
      unit="min"
    />
    <StatCard
      icon={ThumbsUp}
      tone="amber"
      title="Satisfaction"
      data={cardData(cards.satisfaction)}
      display={cards.satisfaction.value === null ? '—' : undefined}
      unit="/5"
    />
    <StatCard icon={TriangleAlert} tone="red" title="Escalated" data={cardData(cards.escalated)} goodWhenUp={false} />
    <StatCard icon={CircleCheckBig} tone="green" title="Resolved today" data={cardData(cards.resolvedToday)} />
  </div>
);

/** The patient, or the caller when the ticket names no patient; the tooltip adds the UHID, or the caller and their number. */
const Who: React.FC<{ t: SupportTicketRow }> = ({ t }) => {
  const name = t.patientName || t.callerName || 'Unknown caller';
  const caller = t.callerName && t.callerName !== t.patientName ? `Caller: ${t.callerName}${t.callerPhone ? ` (${t.callerPhone})` : ''}` : '';
  const tip = [t.patientName ? `${t.patientName} · ${t.patientUhid}` : '', caller].filter(Boolean).join(' · ') || name;
  return (
    <span className="labov-who" data-tip={tip}>
      <UserRound size={14} strokeWidth={2} aria-hidden="true" />
      <span>{name}</span>
    </span>
  );
};

const Priority: React.FC<{ t: SupportTicketRow }> = ({ t }) => (
  <span className={`status-pill sm ${PRIORITY_TONE[t.priority]}`}>{PRIORITY_LABEL[t.priority]}</span>
);

const Shown: React.FC<{ t: SupportTicketRow }> = ({ t }) => (
  <span
    className={`status-pill sm ${SHOWN_TONE[t.shown] ?? 'gray'}`}
    data-tip={`${OWNER_LABEL[t.owner] ?? t.ownerLabel} · ${SOURCE_LABEL[t.source] ?? t.source}`}
  >
    {t.shown}
  </span>
);

const Question: React.FC<{ t: SupportTicketRow }> = ({ t }) => (
  <span className="labov-clip" data-tip={t.question}>
    {t.question}
  </span>
);

type QueueChip = 'all' | 'appointment' | 'billing' | 'reports' | 'admission' | 'others';
const NAMED: SupportTicketType[] = ['appointment', 'billing', 'reports', 'admission'];
const QUEUE_CHIPS: { id: QueueChip; label: string; match(r: SupportTicketRow): boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  ...NAMED.map((type) => ({ id: type as QueueChip, label: TICKET_TYPE_LABEL[type], match: (r: SupportTicketRow) => r.ticketType === type })),
  { id: 'others', label: 'Others', match: (r) => !NAMED.includes(r.ticketType) }
];

/** The mockup's "Live Patient Queries": the tickets not resolved yet, urgent first, then the longest waiting. */
const QueueCard: React.FC<{ overview: OverviewData | null; onSeeAll(): void }> = ({ overview, onSeeAll }) => {
  const [chip, setChip] = useState<QueueChip>('all');
  const all = overview?.queue ?? null;
  const open = overview?.kpis.openTickets ?? 0;
  const rows = all ? all.filter((QUEUE_CHIPS.find((c) => c.id === chip) ?? QUEUE_CHIPS[0]).match) : null;
  // The API sends the first 12; when there are more, the type counts are of these rows only, and the hint says so.
  const capped = !!all && open > all.length;
  return (
    <section className="medios-card bagent-card lab-card supov-queue" aria-label="Open questions">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Open Questions{overview ? ` (${open})` : ''}</h3>
          <span className="bagent-hint">
            {capped ? `Urgent first, then the longest waiting · the first ${all.length} of ${open}` : 'Urgent first, then the longest waiting'}
          </span>
        </div>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {all && all.length > 0 && (
        <div className="bagent-filters supov-chips" role="group" aria-label="Filter the open questions by type">
          {QUEUE_CHIPS.map((c) => (
            <button key={c.id} type="button" className={`chip-btn${chip === c.id ? ' active' : ''}`} aria-pressed={chip === c.id} onClick={() => setChip(c.id)}>
              {c.label} ({c.id === 'all' ? open : all.filter(c.match).length})
            </button>
          ))}
        </div>
      )}
      {!rows ? (
        <p className="data-empty">Loading…</p>
      ) : all && all.length === 0 ? (
        <p className="data-empty">No open questions. Every ticket is resolved.</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No open question of this type.</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table supov-qtable">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Patient</th>
                <th scope="col">Question</th>
                <th scope="col" className="labov-area">
                  Channel
                </th>
                <th scope="col">Priority</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className={t.shown === 'Escalated' ? 'is-late' : undefined}>
                  <td>
                    <RowTime iso={t.openedAt} className="labov-time" tip={t.number} />
                  </td>
                  <td>
                    <Who t={t} />
                  </td>
                  <td>
                    <Question t={t} />
                  </td>
                  <td className="labov-area">
                    <span className="supov-channel">
                      {t.channel === 'phone' ? <Phone size={13} strokeWidth={2} aria-hidden="true" /> : <Store size={13} strokeWidth={2} aria-hidden="true" />}
                      {CHANNEL_LABEL[t.channel] ?? t.channel}
                    </span>
                  </td>
                  <td>
                    <Priority t={t} />
                  </td>
                  <td>
                    <Shown t={t} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

/** The mockup's "Common Patient Queries": today's tickets by type, most asked first, with each type's share. */
const TypesCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const rows = (overview?.byType ?? []).filter((r) => r.count > 0);
  const total = rows.reduce((t, r) => t + r.count, 0);
  const top = Math.max(1, ...rows.map((r) => r.count));
  return (
    <section className="medios-card bagent-card lab-card supov-types" aria-label="Questions by type today">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Questions by Type (Today)</h3>
          {overview && <span className="bagent-hint">{total === 1 ? '1 question' : `${total} questions`}</span>}
        </div>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No questions yet today.</p>
      ) : (
        <ol className="supov-rank">
          {rows.map((r, i) => {
            const pct = Math.round((r.count / total) * 100);
            return (
              <li key={r.type} className="supov-rank-row">
                <span className="supov-rank-no" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="supov-rank-name">{TICKET_TYPE_LABEL[r.type] ?? r.type}</span>
                <span className="supov-rank-count">{r.count}</span>
                <span className="revov-bar supov-rank-bar" aria-hidden="true">
                  <span style={{ width: `${(r.count / top) * 100}%` }} />
                </span>
                <span className="supov-rank-pct">{pct}%</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};

type TodayChip = 'all' | 'open' | 'in-progress' | 'resolved' | 'escalated';
const TODAY_CHIPS: { id: TodayChip; label: string; shown: SupportShownStatus | null; count(c: OverviewData['todayCounts']): number }[] = [
  { id: 'all', label: 'All', shown: null, count: (c) => c.all },
  { id: 'open', label: 'Open', shown: 'Open', count: (c) => c.open },
  { id: 'in-progress', label: 'In progress', shown: 'In progress', count: (c) => c.inProgress },
  { id: 'resolved', label: 'Resolved', shown: 'Resolved', count: (c) => c.resolved },
  { id: 'escalated', label: 'Escalated', shown: 'Escalated', count: (c) => c.escalated }
];

/**
 * The mockup's "Help Desk Tickets": today's tickets, newest first. The overview sends the newest 12 and the count of each
 * status, so a status chip asks the API for that status's own tickets today (an escalated ticket may be older than the 12).
 */
const TicketsTodayCard: React.FC<{ overview: OverviewData | null; version: number; onSeeAll(): void }> = ({ overview, version, onSeeAll }) => {
  const [chip, setChip] = useState<TodayChip>('all');
  const [picked, setPicked] = useState<{ chip: TodayChip; rows: SupportTicketRow[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (chip === 'all') return;
    let alive = true;
    const shown = TODAY_CHIPS.find((c) => c.id === chip)?.shown;
    supportService
      .tickets({ today: true, shown: chip, limit: 100 })
      .then((rows) => {
        if (!alive) return;
        // `shown=open` also returns open tickets that are escalated; the chip keeps the status the counts use.
        setPicked({ chip, rows: rows.filter((r) => r.shown === shown) });
        setFailed(null);
      })
      .catch((err) => alive && setFailed(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [chip, version]);
  const counts = overview?.todayCounts;
  const rows = chip === 'all' ? (overview?.today ?? null) : picked?.chip === chip ? picked.rows : null;
  return (
    <section className="medios-card bagent-card lab-card supov-tickets" aria-label="Tickets today">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Tickets Today{counts ? ` (${counts.all})` : ''}</h3>
          <span className="bagent-hint">Newest first</span>
        </div>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      {counts && counts.all > 0 && (
        <div className="bagent-filters supov-chips" role="group" aria-label="Filter today's tickets by status">
          {TODAY_CHIPS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`chip-btn${c.id === 'escalated' ? ' er-chip is-red' : ''}${chip === c.id ? ' active' : ''}`}
              aria-pressed={chip === c.id}
              onClick={() => {
                // The last chip's error must not stay under the new one while it loads.
                setFailed(null);
                setChip(c.id);
              }}
            >
              {c.label} ({c.count(counts)})
            </button>
          ))}
        </div>
      )}
      {failed && chip !== 'all' && (
        <p className="er-error" role="alert">
          {failed}
        </p>
      )}
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : counts && counts.all === 0 ? (
        <p className="data-empty">No tickets have been opened today.</p>
      ) : !rows ? (
        !failed && <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No ticket today has this status.</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table supov-ttable">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Patient</th>
                <th scope="col">Question</th>
                <th scope="col" className="labov-area">
                  Type
                </th>
                <th scope="col">Priority</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, ROWS).map((t) => (
                <tr key={t.id} className={t.shown === 'Escalated' ? 'is-late' : undefined}>
                  <td className="labov-time">{t.number}</td>
                  <td>
                    <Who t={t} />
                  </td>
                  <td>
                    <Question t={t} />
                  </td>
                  <td className="labov-area">
                    <span className="labov-clip">{t.typeLabel}</span>
                  </td>
                  <td>
                    <Priority t={t} />
                  </td>
                  <td>
                    <Shown t={t} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const BAND_COLOUR: Record<string, string> = { Good: 'var(--green-emerald)', Neutral: 'var(--orange-amber)', Poor: 'var(--red-rose)' };
const RING_R = 15.9155; // circumference 100: an arc's length is its percentage
const one = (n: number) => n.toFixed(1);
const ratings = (n: number) => (n === 1 ? '1 rating' : `${n} ratings`);

/** The mockup's "Patient Satisfaction": the 7-day average as a ring, today's beside it, and the four aspects once desk feedback has rated them. */
const SatisfactionCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const s = overview?.satisfaction;
  const aspects = (s?.aspects ?? []).filter((a) => a.count > 0 && a.average !== null);
  return (
    <section className="medios-card bagent-card lab-card supov-sat" aria-label="Patient satisfaction">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Patient Satisfaction</h3>
          <span className="bagent-hint">Check-up calls and the desk</span>
        </div>
      </div>
      {!s ? (
        <p className="data-empty">Loading…</p>
      ) : s.average === null ? (
        <p className="data-empty">No ratings in the last 7 days.</p>
      ) : (
        <>
          <div className="supov-sat-main">
            <div
              className="ring-box supov-ring"
              role="img"
              aria-label={`Average rating ${one(s.average)} out of 5 over the last 7 days, from ${ratings(s.count)}`}
              style={{ '--band': BAND_COLOUR[ratingBand(s.average)] } as React.CSSProperties}
            >
              <svg viewBox="0 0 42 42" className="ring-svg" aria-hidden="true" focusable="false">
                <circle className="ring-track" cx="21" cy="21" r={RING_R} />
                <g className="ring-arcs">
                  <circle
                    className="ring-arc supov-ring-arc"
                    cx="21"
                    cy="21"
                    r={RING_R}
                    strokeDasharray={`${(s.average / 5) * 100} ${100 - (s.average / 5) * 100}`}
                  />
                </g>
              </svg>
              <div className="ring-center" aria-hidden="true">
                <span className="ring-value">
                  {one(s.average)}
                  <span className="supov-ring-of">/5</span>
                </span>
                <span className="ring-caption">7 days</span>
              </div>
            </div>
            <dl className="supov-sat-side">
              <div>
                <dt>Last 7 days</dt>
                <dd>
                  <span className={`status-pill sm ${BAND_TONE[ratingBand(s.average)]}`}>{ratingBand(s.average)}</span> {ratings(s.count)}
                </dd>
              </div>
              <div>
                <dt>Today</dt>
                <dd>{s.today === null ? 'No rating yet today' : `${one(s.today)}/5 from ${ratings(s.todayCount)}`}</dd>
              </div>
            </dl>
          </div>
          {aspects.length > 0 && (
            <ul className="sch-rooms supov-aspects" aria-label="Ratings by aspect, last 7 days">
              {aspects.map((a) => {
                const avg = a.average as number;
                return (
                  <li key={a.key} className="sch-room">
                    <span className="sch-room-name">{a.label}</span>
                    <span className="sch-room-qty" data-tip={`From ${ratings(a.count)} at the desk`}>
                      {one(avg)}
                    </span>
                    <span className="revov-bar supov-aspect-bar" aria-hidden="true">
                      <span style={{ width: `${(avg / 5) * 100}%`, background: BAND_COLOUR[ratingBand(avg)] }} />
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </section>
  );
};

const Metric: React.FC<{ icon: LucideIcon; tone: string; value: number; label: string; tip: string }> = ({ icon: Icon, tone, value, label, tip }) => (
  <li className="er-perf-tile" style={{ '--kpi': tone } as React.CSSProperties} data-tip={tip}>
    <Icon size={20} strokeWidth={1.9} className="er-perf-icon" aria-hidden="true" />
    <span className="er-perf-text">
      <span className="er-perf-value">{value}</span>
      <span className="er-perf-label">{label}</span>
    </span>
  </li>
);

/** The mockup's "Multi-Channel Communication", with the channels that exist: phone and desk questions, family updates and check-up calls. */
const ChannelsCard: React.FC<{ overview: OverviewData | null; live: boolean }> = ({ overview, live }) => {
  const c = overview?.channels;
  return (
    <section className="medios-card bagent-card lab-card er-perfcard supov-chan" aria-label="Communication today">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Communication Today</h3>
          <LivePill live={live} />
        </div>
      </div>
      {!c ? (
        <p className="data-empty">Loading…</p>
      ) : (
        <ul className="er-perf-tiles is-four supov-chan-tiles">
          <Metric
            icon={Phone}
            tone="var(--flow-blue)"
            value={c.phone}
            label="Phone"
            tip="Questions that came by phone today: call-backs, unanswered and emergency calls"
          />
          <Metric icon={Store} tone="var(--orange-amber)" value={c.desk} label="Desk" tip="Questions taken at the desk today" />
          <Metric icon={Send} tone="var(--green-emerald)" value={c.updates} label="Family updates" tip="Family updates sent today, or made in sample mode" />
          <Metric icon={PhoneCall} tone="var(--agent-lab)" value={c.checkups} label="Check-up calls" tip="Check-up calls completed today" />
        </ul>
      )}
    </section>
  );
};

const INSIGHT_ICON: Record<string, LucideIcon> = {
  escalated: ClockAlert,
  'needs-doctor': Stethoscope,
  'checkups-to-do': PhoneCall,
  'no-consent': ShieldAlert,
  held: Hourglass,
  complaints: MessageSquareWarning,
  tamil: Languages
};
/** The API's tone names, as tokens. Violet stays for AI content, so a complaint takes the page's own hue. */
const INSIGHT_TONE: Record<SupportInsight['tone'], string> = {
  red: 'var(--red-rose)',
  amber: 'var(--orange-amber)',
  blue: 'var(--flow-blue)',
  violet: 'var(--accent)'
};
const SHOWN_INSIGHTS = 4;

/** The mockup's insights: the API's fixed rules (no AI), each with a verb that opens its tab and filter, and the AI's day summary (SAMPLE) under them. */
const InsightsCard: React.FC<{ overview: OverviewData | null; tabs: SupportTab[]; onTab(tab: SupportTab, filter?: string): void }> = ({
  overview,
  tabs,
  onTab
}) => {
  const all = overview?.insights ?? [];
  const shown = all.slice(0, SHOWN_INSIGHTS);
  return (
    <section className="medios-card bagent-card er-card er-inscard supov-ins" aria-label="Agent insights and recommendations">
      <div className="card-header-row">
        <h3 className="card-title">Agent Insights & Recommendations</h3>
        <span className="er-rules-tag" data-tip="Worked out by fixed rules from tickets, updates and check-up calls; the AI box below writes from counts only">
          Rules
        </span>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">All clear: nothing escalated, no check-up call waiting and no update held.</p>
      ) : (
        <ul className="er-ins">
          {shown.map((i) => {
            const Icon = INSIGHT_ICON[i.key] ?? TriangleAlert;
            const tab = tabs.find((t) => t === i.action.tab);
            return (
              <li key={i.key} className="er-ins-row" style={{ '--kpi': INSIGHT_TONE[i.tone] ?? 'var(--flow-blue)' } as React.CSSProperties}>
                <span className="er-ins-icon" aria-hidden="true">
                  <Icon size={18} strokeWidth={2} />
                </span>
                <span className="er-ins-text">
                  <span className="er-ins-title">{i.title}</span>
                  <span className="er-ins-sub">{i.sub}</span>
                </span>
                {tab ? (
                  <button
                    type="button"
                    className="btn-primary btn-sm er-ins-btn"
                    onClick={() => onTab(tab, i.action.filter)}
                    aria-label={`${i.action.label}: ${i.title}`}
                  >
                    {i.action.label}
                  </button>
                ) : (
                  <span />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {all.length > SHOWN_INSIGHTS && (
        <p className="er-ins-more">
          {all.length - SHOWN_INSIGHTS === 1 ? '1 more suggestion' : `${all.length - SHOWN_INSIGHTS} more suggestions`} once these clear
        </p>
      )}
      <DaySummary />
    </section>
  );
};

/** "Summarise today": the AI sees counts only. With the AI off, the rules' sentence comes back and says so. */
const DaySummary: React.FC = () => {
  const [result, setResult] = useState<SupportText | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await supportService.daySummary());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="disov-summary">
      {result ? (
        <p className="sch-summary" aria-live="polite">
          <strong>Day summary.</strong> {result.text} {result.sample && <span className="status-pill sm purple">SAMPLE</span>}
          {result.source === 'rules' && <span className="er-rules-tag">Rules</span>}
        </p>
      ) : (
        <p className="er-hint">Summarise today in plain words. The AI sees counts only: no names, numbers or messages.</p>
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
  );
};

/** The mockup's "Recent Feedback & Complaints": the latest ratings, their band and the comment. */
const RecentFeedbackCard: React.FC<{ overview: OverviewData | null; canSeeAll: boolean; onSeeAll(): void }> = ({ overview, canSeeAll, onSeeAll }) => {
  const rows: SupportFeedbackView[] = overview?.recentFeedback ?? [];
  return (
    <section className="medios-card bagent-card lab-card supov-recent" aria-label="Recent feedback">
      <div className="card-header-row">
        <h3 className="card-title">Recent Feedback</h3>
        {canSeeAll && (
          <button type="button" className="text-link" onClick={onSeeAll}>
            View all
          </button>
        )}
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">No feedback has been recorded yet.</p>
      ) : (
        <ul className="supov-fb">
          {rows.map((f) => {
            const band = f.band ?? ratingBand(f.overall);
            const from = f.source === 'call' ? 'Check-up call' : 'Desk';
            return (
              <li key={f.id} className="supov-fb-row">
                <span className="labov-who" data-tip={f.patientName ? `${f.patientName} · ${f.patientUhid}` : 'Not linked to a patient'}>
                  <UserRound size={14} strokeWidth={2} aria-hidden="true" />
                  <span>{f.patientName || 'No patient'}</span>
                </span>
                <span className={`supov-fb-text${f.comment ? '' : ' is-empty'}`} data-tip={f.comment || undefined}>
                  {f.comment || 'No comment'}
                </span>
                <span
                  className={`status-pill sm ${BAND_TONE[band]}`}
                  data-tip={`${f.overall}/5 · ${from}${f.complaint ? ' · complaint ticket opened' : ''}`}
                  aria-label={`${band}, ${f.overall} out of 5`}
                >
                  {band}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
