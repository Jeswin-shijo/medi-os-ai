import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarClock,
  DoorClosed,
  Hourglass,
  ListRestart,
  Sparkles,
  Stethoscope,
  TriangleAlert,
  UserRoundCheck,
  type LucideIcon
} from 'lucide-react';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CoordinatorEvent, SchedulingOverview as OverviewData, SchedulingScheduleRow, SchedulingSummary, SchedulingWaitItem } from '../../types';
import { clinicNow, displayDay, displayTime, isoDay } from '../../utils/clinicDate';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import {
  CONFLICT_LABEL,
  CONFLICT_TONE,
  PROCEDURE_STATUS_LABEL,
  SCHEDULE_FILTERS,
  SCHEDULE_KIND_LABEL,
  minutesToLabel,
  type ScheduleFilter
} from '../../utils/scheduling';
import { StatCard } from '../beds/StatCard';
import { DayCalendar } from './DayCalendar';
import { SchedulingFlowCard } from './SchedulingFlowCard';

const ROOM_NAMES: Record<string, string> = {
  'cath-lab': 'Cath lab',
  'ot-1': 'OT 1',
  'ot-2': 'OT 2',
  'procedure-room': 'Procedure room',
  xray: 'X-ray',
  ct: 'CT',
  ultrasound: 'Ultrasound'
};

export type SchedulingTab = 'overview' | 'appointments' | 'procedures' | 'consults' | 'roster' | 'waitlist';

interface SchedulingOverviewProps {
  overview: OverviewData | null;
  error: string | null;
  lastEvent: CoordinatorEvent | null;
  /** Bumps with every Scheduling change: the waitlist refetches. */
  version: number;
  onRetry(): void;
  onTab(tab: SchedulingTab): void;
}

const Failed: React.FC<{ error: string; onRetry(): void }> = ({ error, onRetry }) => (
  <p className="data-empty" role="alert">
    {error}{' '}
    <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
      Try again
    </button>
  </p>
);

/** Mockup 08: five figures, then today's schedule, the workflow and the calendar, then room use, insights, the waitlist and conflicts. */
export const SchedulingOverview: React.FC<SchedulingOverviewProps> = ({ overview, error, lastEvent, version, onRetry, onTab }) => {
  const [waits, setWaits] = useState<SchedulingWaitItem[] | null>(null);
  useEffect(() => {
    let alive = true;
    schedulingService
      .waitlist('open')
      .then((items) => alive && setWaits(items))
      .catch(() => alive && setWaits((w) => w ?? []));
    return () => {
      alive = false;
    };
  }, [version]);
  return (
    <div className="bagent-overview sch-body">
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
        <div className="medios-card data-empty">Loading the schedule…</div>
      )}

      <div className="schov-grid">
        <ScheduleCard overview={overview} onSeeAll={() => onTab('appointments')} />
        <SchedulingFlowCard overview={overview} lastEvent={lastEvent} />
        <CalendarCard overview={overview} />
        <RoomUseCard overview={overview} />
        <InsightsCard overview={overview} waits={waits} onTab={onTab} />
        <WaitlistCard items={waits} onSeeAll={() => onTab('waitlist')} />
        <ConflictsCard conflicts={overview?.conflicts} />
      </div>
    </div>
  );
};

const Cards: React.FC<{ cards: OverviewData['cards'] }> = ({ cards }) => (
  <div className="cols-5 bagent-grid">
    <StatCard icon={CalendarCheck} tone="blue" title="Appointments today" data={cards.appointmentsToday} />
    <StatCard icon={Stethoscope} tone="purple" title="Procedures today" data={cards.proceduresToday} />
    <StatCard icon={UserRoundCheck} tone="amber" title="Open consults" data={cards.openConsults} goodWhenUp={false} />
    <StatCard icon={Hourglass} tone="slate" title="Waitlist" data={cards.waitlist} goodWhenUp={false} />
    <StatCard icon={TriangleAlert} tone="red" title="Conflicts" data={cards.conflicts} goodWhenUp={false} />
  </div>
);

const statusText = (row: SchedulingScheduleRow): { text: string; tone: string } => {
  if (row.kind === 'opd') {
    const tone =
      row.status === 'Completed'
        ? 'green'
        : row.status === 'In Consultation'
          ? 'blue'
          : row.status === 'Waiting' || row.status === 'Checked In'
            ? 'orange'
            : 'gray';
    return { text: row.status, tone };
  }
  if (row.kind === 'consult') {
    const text = row.status.charAt(0).toUpperCase() + row.status.slice(1);
    return { text, tone: row.status === 'paged' ? 'orange' : row.status === 'accepted' ? 'blue' : row.status === 'seen' ? 'green' : 'gray' };
  }
  const known = PROCEDURE_STATUS_LABEL[row.status as keyof typeof PROCEDURE_STATUS_LABEL];
  const tone =
    row.status === 'done'
      ? 'green'
      : row.status === 'in-progress'
        ? 'blue'
        : row.status === 'cant-book'
          ? 'red'
          : row.status === 'cancelled'
            ? 'gray'
            : 'orange';
  return { text: known ?? row.status, tone };
};

const ScheduleCard: React.FC<{ overview: OverviewData | null; onSeeAll(): void }> = ({ overview, onSeeAll }) => {
  const [filter, setFilter] = useState<ScheduleFilter>('all');
  const rows = useMemo(() => overview?.schedule ?? [], [overview]);
  const countOf = (f: ScheduleFilter) => (f === 'all' ? rows.length : rows.filter((r) => r.kind === f).length);
  const shown = useMemo(() => rows.filter((r) => filter === 'all' || r.kind === filter), [rows, filter]);
  // Consult times are real moments, not slots on the clinic day, so they come after the timed rows.
  const ordered = [...shown.filter((r) => r.kind !== 'consult'), ...shown.filter((r) => r.kind === 'consult')];
  // Phones and narrow tablets show the first few; wider screens scroll the whole day inside the card.
  const narrow = useMediaQuery('(max-width: 900px)');
  const [all, setAll] = useState(false);
  const rowsShown = narrow && !all ? ordered.slice(0, 8) : ordered;
  return (
    <section className="medios-card bagent-card lab-card schov-sched" aria-label="Today's schedule">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Today&apos;s Schedule</h3>
          {overview && <span className="bagent-hint">{displayDay(overview.day)}</span>}
        </div>
        <button type="button" className="text-link" onClick={onSeeAll}>
          View all
        </button>
      </div>
      <div className="bagent-filters" role="group" aria-label="Filter the schedule">
        {SCHEDULE_FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chip-btn${filter === f.id ? ' active' : ''}`}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
          >
            {f.label} {overview ? `(${countOf(f.id)})` : ''}
          </button>
        ))}
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : ordered.length === 0 ? (
        <p className="data-empty">{rows.length ? 'Nothing matches this filter.' : 'Nothing is booked for this day.'}</p>
      ) : (
        <div className="labov-scroll">
          <table className="labov-table schov-stable">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Patient</th>
                <th scope="col" className="labov-area">
                  Type
                </th>
                <th scope="col">What</th>
                <th scope="col">Doctor / room</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {rowsShown.map((r, i) => {
                const st = statusText(r);
                return (
                  <tr key={`${r.kind}:${r.time}:${r.who}:${i}`}>
                    <td className="labov-time" data-tip={r.kind === 'consult' ? 'When the consult was paged' : undefined}>
                      {displayTime(new Date(r.time))}
                    </td>
                    <td className="labov-time">{r.who}</td>
                    <td className="labov-area">{SCHEDULE_KIND_LABEL[r.kind]}</td>
                    <td>
                      <span className="labov-clip" data-tip={r.label}>
                        {r.label}
                      </span>
                    </td>
                    <td>
                      <span className="labov-clip" data-tip={r.doctorOrRoom}>
                        {r.doctorOrRoom}
                      </span>
                    </td>
                    <td>
                      <span className={`status-pill sm ${st.tone}`}>{st.text}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {narrow && ordered.length > 8 && (
            <div className="co-card-foot">
              <button type="button" className="text-link" aria-expanded={all} onClick={() => setAll((v) => !v)}>
                {all ? 'Show fewer' : `Show all ${ordered.length}`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

type CalendarView = 'doctor' | 'room';

const CalendarCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const [view, setView] = useState<CalendarView>('doctor');
  const columns = useMemo(() => (overview?.calendar.columns ?? []).filter((c) => c.kind === view), [overview, view]);
  const keys = useMemo(() => new Set(columns.map((c) => c.key)), [columns]);
  const blocks = useMemo(() => (overview?.calendar.blocks ?? []).filter((b) => keys.has(b.column)), [overview, keys]);
  const day = overview?.day;
  // The grid runs 7 AM to 9 PM and stretches to hold anything earlier or later on that day.
  const { startHour, endHour } = useMemo(() => {
    let start = 7;
    let end = 21;
    for (const b of blocks) {
      const from = new Date(b.start);
      const to = new Date(b.end);
      if (day && isoDay(from) === day) start = Math.min(start, from.getHours());
      if (day && isoDay(to) === day) end = Math.max(end, Math.min(24, to.getHours() + (to.getMinutes() ? 1 : 0)));
    }
    return { startHour: start, endHour: end };
  }, [blocks, day]);
  const isToday = !!day && day === isoDay(clinicNow());
  const now = clinicNow();
  const doctors = view === 'doctor';
  return (
    <section className="medios-card bagent-card sch-card schov-cal" aria-label="Day calendar">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Calendar View</h3>
          <span className="bagent-hint">{doctors ? 'Doctors in session today' : 'Rooms and their blocks'}. Hatched time is blocked.</span>
        </div>
        <div className="sch-seg" role="group" aria-label="Calendar columns">
          <button type="button" aria-pressed={doctors} onClick={() => setView('doctor')}>
            Doctors
          </button>
          <button type="button" aria-pressed={!doctors} onClick={() => setView('room')}>
            Rooms
          </button>
        </div>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : (
        <DayCalendar
          columns={columns}
          blocks={blocks}
          day={day}
          startHour={startHour}
          endHour={endHour}
          nowMinutes={isToday ? now.getHours() * 60 + now.getMinutes() : null}
          label={doctors ? 'Doctors by hour' : 'Rooms by hour'}
          emptyText={doctors ? 'No doctor is in session today.' : 'No rooms to show.'}
        />
      )}
    </section>
  );
};

const ConflictsCard: React.FC<{ conflicts: OverviewData['conflicts'] | undefined }> = ({ conflicts }) => (
  <section className="medios-card bagent-card lab-card schov-conf" aria-label="Scheduling conflicts and alerts">
    <div className="card-header-row">
      <h3 className="card-title">Scheduling Conflicts & Alerts{conflicts ? ` (${conflicts.length})` : ''}</h3>
      {conflicts && conflicts.length === 0 && <span className="status-pill sm green">All clear</span>}
    </div>
    {!conflicts ? (
      <p className="data-empty">Loading…</p>
    ) : conflicts.length === 0 ? (
      <p className="data-empty">No conflicts. Doctors, rooms and teams are all free of clashes.</p>
    ) : (
      <ul className="phov-list">
        {conflicts.map((c) => (
          <li key={`${c.kind}:${c.ref}`} className="phov-list-row schov-conf-row">
            <span className={`phov-list-icon ${CONFLICT_TONE[c.kind] === 'red' ? 'is-low' : 'is-amber'}`} aria-hidden="true">
              <TriangleAlert size={15} strokeWidth={2} />
            </span>
            <span className="phov-list-text">
              <span className="phov-list-title" data-tip={c.text}>
                {c.text}
              </span>
              <span className="phov-list-sub">{CONFLICT_LABEL[c.kind]}</span>
            </span>
            <span className="labov-time schov-ago">{agoText(c.at)}</span>
          </li>
        ))}
      </ul>
    )}
  </section>
);

/** "10 min ago", "2 h ago" (real clock). */
function agoText(iso: string): string {
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return min < 60 ? `${min} min ago` : `${Math.floor(min / 60)} h ago`;
}

/** One room's booked share of its open hours as a glowing ring (mockup: "Resource Utilization"). */
const Ring: React.FC<{ pct: number; label: string; sub: string }> = ({ pct, label, sub }) => {
  const r = 26;
  const c = 2 * Math.PI * r;
  const tone = pct >= 85 ? 'var(--red-rose)' : pct >= 70 ? 'var(--orange-amber)' : 'var(--green-emerald)';
  return (
    <li className="schov-ring" data-tip={`${label}: ${sub} booked`}>
      <svg viewBox="0 0 64 64" width="64" height="64" role="img" aria-label={`${label}: ${pct}% of open hours booked`}>
        <circle cx="32" cy="32" r={r} className="schov-ring-track" />
        {pct > 0 && (
          <circle cx="32" cy="32" r={r} className="schov-ring-arc" style={{ stroke: tone, strokeDasharray: `${(Math.min(pct, 100) / 100) * c} ${c}` }} />
        )}
        <text x="32" y="36" textAnchor="middle" className="schov-ring-pct">
          {pct}%
        </text>
      </svg>
      <span className="schov-ring-name">{label}</span>
      <span className="schov-ring-sub">{sub}</span>
    </li>
  );
};

const RoomUseCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const names = useMemo(() => {
    const map = new Map<string, string>(Object.entries(ROOM_NAMES));
    for (const c of overview?.calendar.columns ?? []) if (c.kind === 'room') map.set(c.key, c.label);
    return map;
  }, [overview]);
  return (
    <section className="medios-card bagent-card lab-card schov-rooms" aria-label="Room use today">
      <div className="card-header-row">
        <h3 className="card-title">Resource Utilization (Today)</h3>
        <span className="bagent-hint">Booked time of open hours</span>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : overview.roomUse.length === 0 ? (
        <p className="data-empty">No rooms are open today.</p>
      ) : (
        <ul className="schov-rings">
          {overview.roomUse.map((r) => {
            const name = names.get(r.room) ?? r.room;
            const pct = r.openMin > 0 ? Math.round((r.bookedMin / r.openMin) * 100) : 0;
            return <Ring key={r.room} pct={pct} label={name} sub={`${minutesToLabel(r.bookedMin)} of ${minutesToLabel(r.openMin)}`} />;
          })}
        </ul>
      )}
      <SummaryCard />
    </section>
  );
};

const WAIT_ROWS = 6;
const REASON_LABEL: Record<string, string> = {
  'doctor-leave': 'Doctor on leave',
  bumped: 'Bumped by an emergency',
  'patient-request': 'Patient asked to move',
  'earlier-wanted': 'Wants earlier',
  'no-slot': 'No free slot'
};

/** The mockup's "Waitlist & Reschedule Queue": who waits for a new time, why, and how urgent. */
const WaitlistCard: React.FC<{ items: SchedulingWaitItem[] | null; onSeeAll(): void }> = ({ items, onSeeAll }) => (
  <section className="medios-card bagent-card lab-card schov-wait" aria-label="Waitlist and reschedule queue">
    <div className="card-header-row">
      <h3 className="card-title">Waitlist & Reschedule Queue{items ? ` (${items.length})` : ''}</h3>
      <button type="button" className="text-link" onClick={onSeeAll}>
        View all
      </button>
    </div>
    {!items ? (
      <p className="data-empty">Loading…</p>
    ) : items.length === 0 ? (
      <p className="data-empty">Nobody is waiting for a new time.</p>
    ) : (
      <div className="labov-scroll">
        <table className="labov-table schov-wtable">
          <thead>
            <tr>
              <th scope="col">Patient</th>
              <th scope="col">For</th>
              <th scope="col">Reason</th>
              <th scope="col">Priority</th>
              <th scope="col">Offered</th>
            </tr>
          </thead>
          <tbody>
            {items.slice(0, WAIT_ROWS).map((w) => (
              <tr key={w.id}>
                <td>
                  <span className="labov-clip" data-tip={`${w.patientName} · ${w.patientUhid}`}>
                    {w.patientName}
                  </span>
                </td>
                <td>{w.kind === 'procedure' ? 'Procedure' : 'Appointment'}</td>
                <td>
                  <span className="labov-clip" data-tip={w.reason}>
                    {REASON_LABEL[w.reason] ?? w.reason}
                  </span>
                </td>
                <td>
                  <span className={`status-pill sm ${w.priority === 'stat' ? 'red' : w.priority === 'urgent' ? 'orange' : 'gray'}`}>
                    {w.priority === 'stat' ? 'STAT' : w.priority === 'urgent' ? 'Urgent' : 'Routine'}
                  </span>
                </td>
                <td className="labov-time">{w.offered.length ? `${w.offered.length} times` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

interface Insight {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  sub: string;
  action: string;
  tab: SchedulingTab;
}
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The mockup's insights, by fixed rules over today's figures (no AI): conflicts, procedures that can't be booked, consults, the waitlist and a busy room. */
const InsightsCard: React.FC<{ overview: OverviewData | null; waits: SchedulingWaitItem[] | null; onTab(tab: SchedulingTab): void }> = ({
  overview,
  waits,
  onTab
}) => {
  const all: Insight[] = [];
  const conflicts = overview?.conflicts ?? [];
  if (conflicts.length)
    all.push({
      key: 'conflicts',
      icon: TriangleAlert,
      tone: 'var(--red-rose)',
      title: `${plural(conflicts.length, 'conflict needs', 'conflicts need')} a person`,
      sub: conflicts[0].text,
      action: 'Resolve',
      tab: 'appointments'
    });
  const cantBook = (overview?.schedule ?? []).filter((r) => r.status === 'cant-book');
  if (cantBook.length)
    all.push({
      key: 'cant',
      icon: CalendarClock,
      tone: 'var(--orange-amber)',
      title: `${plural(cantBook.length, "procedure can't", "procedures can't")} be booked yet`,
      sub: cantBook[0].label,
      action: 'Review',
      tab: 'procedures'
    });
  const consults = overview?.cards.openConsults.value ?? 0;
  if (consults)
    all.push({
      key: 'consults',
      icon: Stethoscope,
      tone: 'var(--flow-blue)',
      title: `${plural(consults, 'consult is', 'consults are')} open`,
      sub: 'Paged doctors accept, see or re-page',
      action: 'View',
      tab: 'consults'
    });
  const urgent = (waits ?? []).filter((w) => w.priority !== 'routine');
  if (waits?.length)
    all.push({
      key: 'wait',
      icon: ListRestart,
      tone: 'var(--flow-orange)',
      title: `${plural(waits.length, 'patient waits', 'patients wait')} for a new time`,
      sub: urgent.length ? `${urgent.length} urgent or STAT` : 'Two times are offered for each',
      action: 'Offer',
      tab: 'waitlist'
    });
  const busy = (overview?.roomUse ?? []).filter((r) => r.openMin > 0 && r.bookedMin / r.openMin >= 0.85);
  if (busy.length)
    all.push({
      key: 'busy',
      icon: DoorClosed,
      tone: 'var(--agent-lab)',
      title: `${plural(busy.length, 'room is', 'rooms are')} 85% booked or more`,
      sub: 'Elective cases may need another room or day',
      action: 'View',
      tab: 'procedures'
    });
  const shown = all.slice(0, 4);
  return (
    <section className="medios-card bagent-card er-card er-inscard schov-ins" aria-label="Agent insights and recommendations">
      <div className="card-header-row">
        <h3 className="card-title">Agent Insights & Recommendations</h3>
        <span className="er-rules-tag" data-tip="Worked out by fixed rules from today's schedule; no AI is involved">
          Rules
        </span>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">All clear: no conflicts, no waiting procedures or consults, and nobody on the waitlist.</p>
      ) : (
        <ul className="er-ins">
          {shown.map((i) => (
            <li key={i.key} className="er-ins-row" style={{ '--kpi': i.tone } as React.CSSProperties}>
              <span className="er-ins-icon" aria-hidden="true">
                <i.icon size={18} strokeWidth={2} />
              </span>
              <span className="er-ins-text">
                <span className="er-ins-title">{i.title}</span>
                <span className="er-ins-sub" data-tip={i.sub}>
                  {i.sub}
                </span>
              </span>
              <button type="button" className="btn-primary btn-sm er-ins-btn" onClick={() => onTab(i.tab)} aria-label={`${i.action}: ${i.title}`}>
                {i.action}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

/** "Summarise today": the AI writes one line from counts only. */
const SummaryCard: React.FC = () => {
  const [summary, setSummary] = useState<SchedulingSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setSummary(await schedulingService.summary());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="disov-summary">
      {summary ? (
        <p className="sch-summary" aria-live="polite">
          {summary.text} {summary.sample && <span className="status-pill sm purple">SAMPLE</span>}
        </p>
      ) : (
        <p className="er-hint">A one-line summary of today, written from counts only: no patient or staff names.</p>
      )}
      {error && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={() => void run()}>
        <Sparkles size={14} aria-hidden="true" />
        {busy ? 'Summarising…' : summary ? 'Summarise again' : 'Summarise today'}
      </button>
    </div>
  );
};
