import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Ambulance,
  ArrowDown,
  ArrowUp,
  BedDouble,
  BedSingle,
  CircleCheck,
  CircleSlash,
  ClipboardCheck,
  ClipboardPlus,
  Clock3,
  HeartPulse,
  DoorOpen,
  Hourglass,
  LogOut,
  Minus,
  MonitorCheck,
  Route,
  Stethoscope,
  TimerReset,
  TriangleAlert,
  UserRound,
  type LucideIcon
} from 'lucide-react';
import { bedService, coordinatorService, erService, schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { AgentMessage, DutyTitle, ErBay, ErBayKind, ErOverview, ErSeriesPoint, SchedulingOnDuty, StatCardData, TriageColour, TypeRow } from '../../types';
import { displayTime } from '../../utils/clinicDate';
import { typeLabel } from '../../utils/coordinator';
import { meterTone } from '../../utils/beds';
import { MeterBar } from '../beds/charts/MeterBar';
import { LivePill } from '../beds/LivePill';
import { RollingText } from '../common/RollingText';
import { GlowLineChart, type LineSeries } from '../agents/GlowLineChart';

const EVENT_LIMIT = 8;
const STAFF_LIMIT = 6;
/** Hourly snapshots change slowly: the chart refetches at most this often. */
const SERIES_MIN_MS = 60_000;

/** Loads on mount and again whenever `refreshKey` changes; the last good answer stays on screen if a reload fails. */
function useLoaded<T>(load: () => Promise<T>, refreshKey: number): { data: T | null; error: string | null } {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({ data: null, error: null });
  useEffect(() => {
    let alive = true;
    load()
      .then((data) => alive && setState({ data, error: null }))
      .catch((err) => alive && setState((s) => ({ ...s, error: errorMessage(err) })));
    return () => {
      alive = false;
    };
  }, [load, refreshKey]);
  return state;
}

const Failed: React.FC<{ error: string }> = ({ error }) => (
  <p className="data-empty" role="alert">
    {error}
  </p>
);

const pct = (used: number, total: number) => (total > 0 ? Math.round((used / total) * 100) : 0);

const loadCapacity = () => Promise.all([erService.bays(), bedService.overview()]);

/** One capacity tile: icon, "used / total", the label and a load bar. */
const CapTile: React.FC<{ icon: LucideIcon; used: number; total: number; label: string; tip: string; extra?: boolean }> = ({ icon: Icon, used, total, label, tip, extra }) => (
  <li className={`er-cap-tile is-${meterTone(used, total)}${extra ? ' is-extra' : ''}`} data-tip={tip}>
    <span className="er-cap-head">
      <Icon size={22} strokeWidth={1.8} className="er-cap-icon" aria-hidden="true" />
      <span className="er-cap-fig">
        <RollingText value={used} className="er-cap-used" />
        <span className="er-cap-of">/ {total}</span>
      </span>
    </span>
    <span className="er-cap-label">{label}</span>
    <span className="er-cap-meter">
      <MeterBar value={used} max={total} label={`${label}: ${used} of ${total} in use`} />
      <span className="er-cap-pct">{pct(used, total)}%</span>
    </span>
  </li>
);

/** ER bays (resus included), ICU beds and stretchers in use, with resus and HDU on the line below. */
export const ErCapacityCard: React.FC<{ refreshKey: number; live: boolean }> = ({ refreshKey, live }) => {
  const { data, error } = useLoaded(loadCapacity, refreshKey);
  const bays: ErBay[] = data?.[0] ?? [];
  const units: TypeRow[] = data?.[1].byType ?? [];
  const usage = (kinds: ErBayKind[]) => {
    const usable = bays.filter((b) => kinds.includes(b.kind) && !b.outOfUse);
    return { used: usable.filter((b) => b.visitId !== null).length, total: usable.length };
  };
  const bayUse = usage(['bay', 'resus']);
  const resus = usage(['resus']);
  const stretchers = usage(['stretcher']);
  const icu = units.find((u) => u.type === 'icu');
  const hdu = units.find((u) => u.type === 'hdu');

  return (
    <section className="medios-card bagent-card er-card er-capcard" aria-label="ER capacity and resources">
      <div className="card-header-row">
        <h3 className="card-title">ER Capacity & Resources</h3>
        <LivePill live={live} />
      </div>
      {!data ? (
        error ? <Failed error={error} /> : <p className="data-empty">Loading capacity…</p>
      ) : (
        <>
          {error && <Failed error={`Showing the last figures loaded. ${error}`} />}
          <ul className="er-cap-tiles">
            <CapTile icon={BedDouble} used={bayUse.used} total={bayUse.total} label="ER bays" tip={`Bays and resus in use: ${bayUse.used} of ${bayUse.total}`} />
            {icu && <CapTile icon={MonitorCheck} used={icu.total - icu.free} total={icu.total} label="ICU beds" tip={`ICU: ${icu.free} free of ${icu.total}`} />}
            <CapTile icon={BedSingle} used={stretchers.used} total={stretchers.total} label="Stretchers" tip={`Stretchers in use: ${stretchers.used} of ${stretchers.total}`} />
            {/* A narrow card lists every resource as a row; a wide one keeps three tiles and the line below. */}
            <CapTile icon={HeartPulse} used={resus.used} total={resus.total} label="Resus bays" tip={`Resuscitation bays in use: ${resus.used} of ${resus.total}`} extra />
            {hdu && <CapTile icon={Activity} used={hdu.total - hdu.free} total={hdu.total} label="HDU beds" tip={`HDU: ${hdu.free} free of ${hdu.total}`} extra />}
          </ul>
          <p className="er-cap-line">
            <span>
              Resus <strong>{resus.used}</strong> of {resus.total} in use
            </span>
            {hdu && (
              <span>
                HDU <strong>{hdu.free}</strong> free of {hdu.total}
              </span>
            )}
          </p>
        </>
      )}
    </section>
  );
};

/** Who is rostered now, from the Scheduling Agent, with the duty titles' names and the skill names. */
const loadStaff = () => Promise.all([schedulingService.dutyNow(), coordinatorService.titles(), schedulingService.catalogue()]);

type StaffGroup = 'doctor' | 'nurse' | 'other';
interface StaffRow {
  id: string;
  name: string;
  role: string;
  group: StaffGroup;
  shift: string;
  rank: number;
}

const SHIFT_LABEL: Record<string, string> = { morning: 'Morning', evening: 'Evening', night: 'Night', 'on-call': 'On call' };

/** One row per person: the shift they are on (on call only when that is all), ER titles first. */
function staffRows(onDuty: SchedulingOnDuty[], titles: DutyTitle[], skills: { key: string; label: string }[]): StaffRow[] {
  const titleName = new Map(titles.map((t) => [t.key, t.label]));
  const skillName = new Map(skills.map((s) => [s.key, s.label]));
  const byPerson = new Map<string, SchedulingOnDuty[]>();
  for (const e of onDuty) byPerson.set(e.staffId, [...(byPerson.get(e.staffId) ?? []), e]);
  const rows: StaffRow[] = [];
  for (const entries of byPerson.values()) {
    const main = entries.find((e) => e.shift !== 'on-call') ?? entries[0];
    const allTitles = [...new Set(entries.flatMap((e) => e.titles))];
    const skill = main.skills.map((k) => skillName.get(k) ?? k).join(', ');
    const doctor = /^dr\.?\s/i.test(main.name);
    const nurse = !doctor && main.skills.some((k) => /nurse/.test(k));
    rows.push({
      id: main.staffId,
      name: main.name,
      role: allTitles.length ? allTitles.map((k) => titleName.get(k) ?? k).join(' · ') : skill,
      group: doctor ? 'doctor' : nurse ? 'nurse' : 'other',
      shift: `${SHIFT_LABEL[main.shift] ?? main.shift} · till ${displayTime(new Date(main.window.end))}`,
      rank: allTitles.some((k) => k.startsWith('er-')) ? 0 : allTitles.length ? 1 : main.shift !== 'on-call' ? 2 : 3
    });
  }
  return rows.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}

/** The mockup's "Current Staff on Duty": the ER title holders first, then everyone else on the roster now. */
export const ErStaffCard: React.FC<{ refreshKey: number; onViewAll(): void }> = ({ refreshKey, onViewAll }) => {
  const { data, error } = useLoaded(loadStaff, refreshKey);
  const rows = data ? staffRows(data[0], data[1], data[2].skills) : [];
  return (
    <section className="medios-card bagent-card er-card er-staffcard" aria-label="Current staff on duty">
      <div className="card-header-row">
        <h3 className="card-title">Current Staff on Duty</h3>
        <button type="button" className="text-link" onClick={onViewAll}>
          View all{rows.length > STAFF_LIMIT ? ` ${rows.length}` : ''}
        </button>
      </div>
      {!data ? (
        error ? <Failed error={error} /> : <p className="data-empty">Loading the roster…</p>
      ) : rows.length === 0 ? (
        <p className="data-empty">Nobody is on the roster now. Alerts go to the duty titles&apos; holders, or to admins.</p>
      ) : (
        <ul className="er-staff">
          {rows.slice(0, STAFF_LIMIT).map((r) => (
            <li key={r.id} className="er-staff-row">
              <span className={`er-staff-tile is-${r.group}`} aria-hidden="true">
                {r.group === 'doctor' ? <Stethoscope size={15} strokeWidth={2} /> : <UserRound size={15} strokeWidth={2} />}
              </span>
              <span className="er-staff-who">
                <span className="er-staff-name">{r.name}</span>
                <span className="er-staff-role">{r.role}</span>
              </span>
              <span className="er-staff-shift">{r.shift}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

const EVENT_LOOK: Record<string, { label: string; icon: LucideIcon; tone: string }> = {
  'er.arrived': { label: 'Patient arrived', icon: DoorOpen, tone: 'var(--flow-blue)' },
  'er.expected': { label: 'Expected arrival', icon: Ambulance, tone: 'var(--flow-white)' },
  'er.triaged': { label: 'Triaged', icon: ClipboardPlus, tone: 'var(--flow-blue)' },
  'er.retriaged': { label: 'Re-triaged', icon: TriangleAlert, tone: 'var(--tri-red)' },
  'er.doctor-seen': { label: 'Seen by doctor', icon: Stethoscope, tone: 'var(--flow-amber)' },
  'er.pathway-started': { label: 'Pathway started', icon: Route, tone: 'var(--flow-orange)' },
  'er.step-done': { label: 'Pathway step done', icon: CircleCheck, tone: 'var(--green-emerald)' },
  'er.pathway-cancelled': { label: 'Pathway stopped', icon: CircleSlash, tone: 'var(--text-secondary)' },
  'er.disposition': { label: 'Decision made', icon: ClipboardCheck, tone: 'var(--agent-bed)' },
  'er.left': { label: 'Left the ER', icon: LogOut, tone: 'var(--text-secondary)' }
};
const COLOUR_WORD = /\b(red|orange|yellow|green)\b/g;

const upperFirst = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "ER-0001 triaged green: Other" -> visit ER-0001, colour green, details "Other". */
function splitEvent(m: AgentMessage): { visit: string | null; colour: TriageColour | null; details: string } {
  const match = /^(ER-\d+)\b:?\s*(.*)$/.exec(m.summary);
  if (!match) return { visit: null, colour: null, details: m.summary };
  const rest = match[2];
  const colon = rest.indexOf(': ');
  const head = colon >= 0 ? rest.slice(0, colon) : rest;
  const colours = head.match(COLOUR_WORD);
  const colour = (colours ? colours[colours.length - 1] : null) as TriageColour | null;
  if (m.type === 'er.left') return { visit: match[1], colour, details: upperFirst(/\(([^)]+)\)/.exec(rest)?.[1] ?? rest) };
  if (m.type === 'er.disposition') return { visit: match[1], colour, details: upperFirst(/decision is (.+)$/i.exec(rest)?.[1] ?? rest) };
  return { visit: match[1], colour, details: upperFirst(colon >= 0 ? rest.slice(colon + 2) : rest) };
}

const loadEvents = () => coordinatorService.messages({ agent: 'er', sort: 'recent', limit: EVENT_LIMIT });

/** The latest Coordinator messages to or from the ER, newest first, as the mockup's events table. */
export const ErEventsCard: React.FC<{ refreshKey: number; live: boolean; onViewAll(): void }> = ({ refreshKey, live, onViewAll }) => {
  const { data, error } = useLoaded<AgentMessage[]>(loadEvents, refreshKey);
  return (
    <section className="medios-card bagent-card er-card er-evcard" aria-label="Recent ER events">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Recent ER Events</h3>
          <LivePill live={live} />
        </div>
        <button type="button" className="text-link" onClick={onViewAll}>
          View all
        </button>
      </div>
      {!data ? (
        error ? <Failed error={error} /> : <p className="data-empty">Loading events…</p>
      ) : data.length === 0 ? (
        <p className="data-empty">Nothing yet. Messages between the ER and the other agents show here.</p>
      ) : (
        <table className="er-ev-table">
          <thead>
            <tr>
              <th scope="col">Time</th>
              <th scope="col">Event</th>
              <th scope="col">Patient</th>
              <th scope="col" className="er-ev-details">
                Details
              </th>
            </tr>
          </thead>
          <tbody>
            {data.slice(0, EVENT_LIMIT).map((m) => {
              const look = EVENT_LOOK[m.type] ?? { label: typeLabel(m.type), icon: Activity, tone: 'var(--text-secondary)' };
              const Icon = look.icon;
              const e = splitEvent(m);
              return (
                <tr key={m.id}>
                  <td className="er-ev-time">{displayTime(new Date(m.createdAt))}</td>
                  <td>
                    <span className="er-ev-what" data-tip={m.summary}>
                      <Icon size={14} strokeWidth={2.1} style={{ color: look.tone }} aria-hidden="true" />
                      <span>{look.label}</span>
                    </span>
                  </td>
                  <td className="er-ev-visit">
                    {e.colour && <span className={`tri-dot ${e.colour}`} aria-hidden="true" />}
                    {e.visit ?? '—'}
                  </td>
                  <td className="er-ev-details">
                    <span>{e.details}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
};

/** A figure tile: icon, value, label and the change since yesterday when there is one. */
const PerfTile: React.FC<{ icon: LucideIcon; tone: string; value: string; label: string; card?: StatCardData; goodWhenUp?: boolean }> = ({
  icon: Icon,
  tone,
  value,
  label,
  card,
  goodWhenUp = true
}) => {
  const t = card?.trendPct ?? null;
  const dir = t === null ? null : t > 0 ? 'up' : t < 0 ? 'down' : 'flat';
  const mood = dir === null || dir === 'flat' ? 'is-flat' : (dir === 'up') === goodWhenUp ? 'is-good' : 'is-bad';
  const Arrow = dir === 'up' ? ArrowUp : dir === 'down' ? ArrowDown : Minus;
  return (
    <li className="er-perf-tile" style={{ '--kpi': tone } as React.CSSProperties}>
      <Icon size={22} strokeWidth={1.9} className="er-perf-icon" aria-hidden="true" />
      <span className="er-perf-text">
        <RollingText value={value} className="er-perf-value" />
        <span className="er-perf-label">{label}</span>
        {t !== null && dir && Math.abs(t) < 300 && (
          <span
            className={`er-perf-trend ${mood}`}
            role="img"
            aria-label={dir === 'flat' ? 'No change since yesterday' : `${dir === 'up' ? 'Up' : 'Down'} ${Math.abs(t)}% since yesterday`}
            data-tip="Change against the same hour yesterday"
          >
            <Arrow size={12} strokeWidth={2.4} aria-hidden="true" />
            {Math.abs(t)}%
          </span>
        )}
      </span>
    </li>
  );
};

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Today's triage time, on-time rate and stay, over the last 24 hours of patients in the ER, critical patients and arrivals. */
export const ErPerformanceCard: React.FC<{ overview: ErOverview | null; refreshKey: number; live: boolean; onReports(): void }> = ({ overview, refreshKey, live, onReports }) => {
  const [points, setPoints] = useState<ErSeriesPoint[] | null>(null);
  const [failed, setFailed] = useState(false);
  const lastFetch = useRef(0);
  // An answer is kept even when newer data arrives meanwhile (only an unmount drops it); refetches are at most once a minute.
  const mounted = useRef(true);
  useEffect(() => {
    // Set on every mount: development mounts twice, and the first unmount would otherwise leave it false.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const wait = Math.max(0, lastFetch.current + SERIES_MIN_MS - Date.now());
    const timer = window.setTimeout(() => {
      lastFetch.current = Date.now();
      erService
        .snapshots('24h')
        .then((r) => {
          if (!mounted.current) return;
          setPoints(r.points);
          setFailed(false);
        })
        .catch(() => mounted.current && setFailed(true));
    }, wait);
    return () => window.clearTimeout(timer);
  }, [refreshKey]);

  const perf = overview?.performance;
  const cards = overview?.cards;
  const today = new Date();
  const times = points?.map((p) => p.at) ?? [];
  const series: LineSeries[] = points
    ? [
        { key: 'inEr', label: 'In the ER', color: 'var(--flow-blue)', values: points.map((p) => p.patientsInEr) },
        { key: 'critical', label: 'Critical', color: 'var(--red-rose)', values: points.map((p) => p.critical) },
        {
          key: 'arrivals',
          label: 'Arrivals',
          color: 'var(--orange-amber)',
          // Arrivals are counted per hour since midnight only.
          values: points.map((p) => {
            const d = new Date(p.at);
            return perf && sameDay(d, today) ? (perf.arrivalsByHour[d.getHours()] ?? null) : null;
          })
        }
      ]
    : [];

  return (
    <section className="medios-card bagent-card er-card er-perfcard" aria-label="Performance metrics today">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Performance Metrics (Today)</h3>
          <LivePill live={live} />
        </div>
        <button type="button" className="text-link" onClick={onReports}>
          View reports
        </button>
      </div>
      {!perf ? (
        <p className="data-empty">Loading…</p>
      ) : (
        <>
          <ul className="er-perf-tiles">
            <PerfTile icon={Clock3} tone="var(--red-rose)" value={perf.avgTriageMin === null ? '—' : `${perf.avgTriageMin} min`} label="Avg triage time" card={perf.avgTriageMin === null ? undefined : cards?.avgTriageMin} goodWhenUp={false} />
            <PerfTile icon={TimerReset} tone="var(--purple-ai)" value={perf.onTimePct === null ? '—' : `${perf.onTimePct}%`} label="On-time response" card={perf.onTimePct === null ? undefined : cards?.onTimePct} />
            <PerfTile icon={Hourglass} tone="var(--flow-blue)" value={perf.avgStayMin === null ? '—' : perf.avgStayMin < 60 ? `${perf.avgStayMin} min` : `${(perf.avgStayMin / 60).toFixed(1)} h`} label="Avg length of stay" />
          </ul>
          {failed && !points ? (
            <p className="data-empty">The 24-hour history did not load.</p>
          ) : points ? (
            <>
              <GlowLineChart times={times} series={series} height={150} label="Patients in the ER, critical patients and arrivals, by hour over the last 24 hours" />
              <ul className="er-perf-legend" aria-hidden="true">
                {series.map((s) => (
                  <li key={s.key}>
                    <span style={{ backgroundColor: s.color }} />
                    {s.key === 'arrivals' ? 'Arrivals (since midnight)' : s.key === 'inEr' ? 'Patients in the ER' : 'Critical in the ER'}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="data-empty">Loading the chart…</p>
          )}
        </>
      )}
    </section>
  );
};
