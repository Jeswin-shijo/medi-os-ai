import React, { useMemo, useState } from 'react';
import { CalendarCheck, Hourglass, Sparkles, Stethoscope, TriangleAlert, UserRoundCheck } from 'lucide-react';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CoordinatorEvent, SchedulingOverview as OverviewData, SchedulingScheduleRow, SchedulingSummary } from '../../types';
import { clinicNow, displayDay, displayTime, isoDay } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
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
import { MeterBar } from '../beds/charts/MeterBar';
import { DayCalendar } from './DayCalendar';
import { SchedulingWorkflowDiagram } from './SchedulingWorkflowDiagram';

const SCHEDULE_ROWS = 12;
const ROOM_NAMES: Record<string, string> = { 'cath-lab': 'Cath lab', 'ot-1': 'OT 1', 'ot-2': 'OT 2', 'procedure-room': 'Procedure room', xray: 'X-ray', ct: 'CT', ultrasound: 'Ultrasound' };

interface SchedulingOverviewProps {
  overview: OverviewData | null;
  error: string | null;
  lastEvent: CoordinatorEvent | null;
  onRetry(): void;
}

const Failed: React.FC<{ error: string; onRetry(): void }> = ({ error, onRetry }) => (
  <p className="data-empty" role="alert">
    {error}{' '}
    <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
      Try again
    </button>
  </p>
);

/** The Overview tab: the cards, the day's schedule and calendar, conflicts, room use, the workflow and the day summary. */
export const SchedulingOverview: React.FC<SchedulingOverviewProps> = ({ overview, error, lastEvent, onRetry }) => (
  <div className="bagent-overview sch-body">
    {error && overview && (
      <p className="bagent-banner" role="alert">
        Showing the last figures loaded. {error}
      </p>
    )}
    {overview ? <Cards cards={overview.cards} /> : error ? <div className="medios-card"><Failed error={error} onRetry={onRetry} /></div> : <div className="medios-card data-empty">Loading the schedule…</div>}

    <ScheduleCard overview={overview} />
    <CalendarCard overview={overview} />

    <div className="cols-2 bagent-grid er-lower">
      <ConflictsCard conflicts={overview?.conflicts} />
      <RoomUseCard overview={overview} />
    </div>
    <div className="cols-2 bagent-grid er-lower">
      <section className="medios-card bagent-card er-side" aria-label="Workflow">
        <div className="card-header-row">
          <h3 className="card-title">Scheduling workflow</h3>
        </div>
        <SchedulingWorkflowDiagram lastEvent={lastEvent} />
      </section>
      <SummaryCard />
    </div>
  </div>
);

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
    const tone = row.status === 'Completed' ? 'green' : row.status === 'In Consultation' ? 'blue' : row.status === 'Waiting' || row.status === 'Checked In' ? 'orange' : 'gray';
    return { text: row.status, tone };
  }
  if (row.kind === 'consult') {
    const text = row.status.charAt(0).toUpperCase() + row.status.slice(1);
    return { text, tone: row.status === 'paged' ? 'orange' : row.status === 'accepted' ? 'blue' : row.status === 'seen' ? 'green' : 'gray' };
  }
  const known = PROCEDURE_STATUS_LABEL[row.status as keyof typeof PROCEDURE_STATUS_LABEL];
  const tone = row.status === 'done' ? 'green' : row.status === 'in-progress' ? 'blue' : row.status === 'cant-book' ? 'red' : row.status === 'cancelled' ? 'gray' : 'orange';
  return { text: known ?? row.status, tone };
};

const ScheduleCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const [filter, setFilter] = useState<ScheduleFilter>('all');
  const [showAll, setShowAll] = useState(false);
  const rows = useMemo(() => overview?.schedule ?? [], [overview]);
  const countOf = (f: ScheduleFilter) => (f === 'all' ? rows.length : rows.filter((r) => r.kind === f).length);
  const shown = useMemo(() => rows.filter((r) => filter === 'all' || r.kind === filter), [rows, filter]);
  // Consult times are real moments, not slots on the clinic day, so they sit in their own group with the time only.
  const timed = shown.filter((r) => r.kind !== 'consult');
  const consults = shown.filter((r) => r.kind === 'consult');
  const limit = showAll ? Infinity : SCHEDULE_ROWS;
  const timedShown = timed.slice(0, limit);
  const consultsShown = consults.slice(0, Math.max(0, limit - timedShown.length));
  const hidden = shown.length - timedShown.length - consultsShown.length;

  const renderRow = (r: SchedulingScheduleRow, i: number) => {
    const s = statusText(r);
    return (
      <tr key={`${r.kind}:${r.time}:${r.who}:${i}`}>
        <td className="lab-time">{displayTime(new Date(r.time))}</td>
        <td>
          <span className="er-name">{r.label}</span>
          <span className="er-sub lab-block">{SCHEDULE_KIND_LABEL[r.kind]}</span>
        </td>
        <td className="lab-num">{r.who}</td>
        <td>{r.doctorOrRoom}</td>
        <td>
          <span className={`status-pill sm ${s.tone}`}>{s.text}</span>
        </td>
      </tr>
    );
  };

  return (
    <section className="medios-card bagent-card sch-card" aria-label="Today's schedule">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Today&apos;s schedule</h3>
          <span className="bagent-hint">{overview ? `${displayDay(overview.day)} · appointments, procedures, imaging and consults` : 'Appointments, procedures, imaging and consults'}</span>
        </div>
      </div>
      <div className="bagent-filters" role="group" aria-label="Filter the schedule">
        {SCHEDULE_FILTERS.map((f) => (
          <button key={f.id} type="button" className={`chip-btn${filter === f.id ? ' active' : ''}`} aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setShowAll(false); }}>
            {f.label} {overview ? countOf(f.id) : ''}
          </button>
        ))}
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">{rows.length ? 'Nothing matches this filter.' : 'Nothing is booked for this day.'}</p>
      ) : (
        <>
          <div className="table-scroll sch-sched-wrap" style={tableMin(640)}>
            <table className="data-table lab-table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">What</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Doctor or room</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {timedShown.map(renderRow)}
                {consultsShown.length > 0 && (
                  <>
                    <tr className="sch-group-row">
                      <th scope="colgroup" colSpan={5}>
                        Consults (paged time)
                      </th>
                    </tr>
                    {consultsShown.map(renderRow)}
                  </>
                )}
              </tbody>
            </table>
          </div>
          {(hidden > 0 || showAll) && shown.length > SCHEDULE_ROWS && (
            <p className="er-hint lab-more">
              {showAll ? `Showing all ${shown.length}.` : `Showing ${shown.length - hidden} of ${shown.length}.`}{' '}
              <button type="button" className="btn-secondary btn-sm" onClick={() => setShowAll((v) => !v)}>
                {showAll ? 'Show fewer' : 'Show all'}
              </button>
            </p>
          )}
        </>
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
    <section className="medios-card bagent-card sch-card" aria-label="Day calendar">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Day calendar</h3>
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
  <section className="medios-card bagent-card er-side" aria-label="Conflicts and alerts">
    <div className="card-header-row">
      <h3 className="card-title">Conflicts and alerts</h3>
      {conflicts && <span className={`status-pill sm ${conflicts.length ? 'red' : 'green'}`}>{conflicts.length ? `${conflicts.length} open` : 'All clear'}</span>}
    </div>
    {!conflicts ? (
      <p className="data-empty">Loading…</p>
    ) : conflicts.length === 0 ? (
      <p className="data-empty">No conflicts. Doctors, rooms and teams are all free of clashes.</p>
    ) : (
      <ul className="sch-conflicts">
        {conflicts.map((c) => (
          <li key={`${c.kind}:${c.ref}`} className="sch-conflict">
            <span className={`status-pill sm ${CONFLICT_TONE[c.kind]}`}>{CONFLICT_LABEL[c.kind]}</span>
            <span>{c.text}</span>
          </li>
        ))}
      </ul>
    )}
  </section>
);

const RoomUseCard: React.FC<{ overview: OverviewData | null }> = ({ overview }) => {
  const names = useMemo(() => {
    const map = new Map<string, string>(Object.entries(ROOM_NAMES));
    for (const c of overview?.calendar.columns ?? []) if (c.kind === 'room') map.set(c.key, c.label);
    return map;
  }, [overview]);
  return (
    <section className="medios-card bagent-card er-side" aria-label="Room use today">
      <div className="card-header-row">
        <h3 className="card-title">Room use today</h3>
        <span className="bagent-hint">Booked time of open hours</span>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : overview.roomUse.length === 0 ? (
        <p className="data-empty">No rooms are open today.</p>
      ) : (
        <ul className="sch-rooms">
          {overview.roomUse.map((r) => {
            const name = names.get(r.room) ?? r.room;
            const pct = r.openMin > 0 ? Math.round((r.bookedMin / r.openMin) * 100) : 0;
            return (
              <li key={r.room} className="sch-room">
                <span className="sch-room-name">{name}</span>
                <span className="sch-room-qty">
                  {minutesToLabel(r.bookedMin)} of {minutesToLabel(r.openMin)} · {pct}%
                </span>
                <MeterBar value={r.bookedMin} max={r.openMin} label={`${name}: ${pct}% of open hours booked`} />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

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
    <section className="medios-card bagent-card er-side" aria-label="Summary of today">
      <div className="card-header-row">
        <h3 className="card-title">Summary of today</h3>
      </div>
      {summary ? (
        <p className="sch-summary" aria-live="polite">
          {summary.text} {summary.sample && <span className="status-pill sm purple">SAMPLE</span>}
        </p>
      ) : (
        <p className="data-empty">A one-line summary of today&apos;s schedule. It is written from counts only; no patient or staff names are used.</p>
      )}
      {error && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
      <div className="sch-summary-actions">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run()}>
          <Sparkles size={15} aria-hidden="true" />
          {busy ? 'Summarising…' : summary ? 'Summarise again' : 'Summarise today'}
        </button>
      </div>
    </section>
  );
};
