import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, Droplet, HeartPulse, Inbox, MapPin, RefreshCw, Thermometer, Wind } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { RollingText } from '../common/RollingText';
import { nursingService } from '../../services/nursing';
import { useNurseWard } from '../../hooks/useNursing';
import type { NurseWard, NursePriority, TaskTiming, VitalsPoint, WardStatus } from '../../types/nursing';
import './nurse.css';

// ---------- time ----------

export const fmtTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }).toUpperCase() : '—';

export const fmtDay = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(today);
  y.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
};

export const fmtDateTime = (iso?: string | null) => (iso ? `${fmtDay(iso)}, ${fmtTime(iso)}` : '—');

/** "2 min ago", "1 h 10 min ago". */
export function ago(iso: string, now = Date.now()) {
  const mins = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `${h} h ${mins % 60 ? `${mins % 60} min ` : ''}ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/** "in 12 min", "5 min overdue", "now". */
export function dueText(iso: string, now = Date.now()) {
  const mins = Math.round((new Date(iso).getTime() - now) / 60_000);
  if (Math.abs(mins) <= 1) return 'Now';
  if (mins > 0) return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h ${mins % 60 ? `${mins % 60} min` : ''}`.trim();
  const late = -mins;
  return late < 60 ? `${late} min late` : `${Math.floor(late / 60)} h ${late % 60 ? `${late % 60} min ` : ''}late`;
}

export const ageSex = (age: number | null, gender: string) => `${age ?? '—'} / ${gender ? gender[0].toUpperCase() : '—'}`;

// ---------- chips ----------

const STATUS_TEXT: Record<WardStatus, string> = { stable: 'Stable', watch: 'Watch', critical: 'Critical' };

export const StatusChip: React.FC<{ status: WardStatus | string; label?: string; size?: 'sm' | 'md' }> = ({ status, label, size = 'md' }) => (
  <span className={`nr-chip nr-chip-${status} nr-chip-${size}`}>
    <span className="nr-chip-dot" aria-hidden="true" />
    {label ?? STATUS_TEXT[status as WardStatus] ?? status}
  </span>
);

const PRIORITY_TEXT: Record<NursePriority, string> = { urgent: 'Urgent', high: 'High', normal: 'Normal', low: 'Low' };

export const PriorityChip: React.FC<{ priority: NursePriority }> = ({ priority }) => (
  <span className={`nr-prio nr-prio-${priority}`}>
    {priority === 'urgent' || priority === 'high' ? <AlertTriangle size={13} aria-hidden="true" /> : <span className="nr-prio-dot" aria-hidden="true" />}
    {PRIORITY_TEXT[priority]}
  </span>
);

export const TimingText: React.FC<{ dueAt: string; timing: TaskTiming; now: number }> = ({ dueAt, timing, now }) => (
  <span className={`nr-due nr-due-${timing}`}>
    <span className="nr-due-time">{fmtTime(dueAt)}</span>
    <span className="nr-due-left">{timing === 'overdue' ? `(${dueText(dueAt, now)})` : timing === 'due-now' ? '(Due now)' : `(${dueText(dueAt, now)})`}</span>
  </span>
);

// ---------- people ----------

export const PatientCell: React.FC<{ name: string; uhid?: string; sub?: React.ReactNode; status?: WardStatus; size?: number }> = ({ name, uhid, sub, status, size = 38 }) => (
  <span className="nr-person">
    <span className="nr-person-avatar">
      <Avatar name={name} size={size} radius="10px" />
      {status && <span className={`nr-person-dot nr-dot-${status}`} aria-label={STATUS_TEXT[status]} />}
    </span>
    <span className="nr-person-text">
      <span className="nr-person-name">{name}</span>
      {uhid && <span className="nr-person-sub">UHID: {uhid}</span>}
      {sub && <span className="nr-person-sub">{sub}</span>}
    </span>
  </span>
);

// ---------- the page header ----------

export interface NurseKpi {
  label: string;
  value: number | string;
  icon: LucideIcon;
  tone: 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'cyan';
  sub?: string;
  onClick?: () => void;
  active?: boolean;
}

export const KpiCard: React.FC<NurseKpi> = ({ label, value, icon: Icon, tone, sub, onClick, active }) => {
  const body = (
    <>
      <span className="nr-kpi-icon">
        <Icon size={24} strokeWidth={1.9} aria-hidden="true" />
      </span>
      <span className="nr-kpi-text">
        <span className="nr-kpi-value">
          <RollingText value={value} />
          {sub && <span className="nr-kpi-sub">{sub}</span>}
        </span>
        <span className="nr-kpi-label">{label}</span>
      </span>
    </>
  );
  return onClick ? (
    <button type="button" className={`nr-kpi nr-tone-${tone}${active ? ' is-active' : ''}`} onClick={onClick} aria-pressed={active}>
      {body}
    </button>
  ) : (
    <div className={`nr-kpi nr-tone-${tone}`}>{body}</div>
  );
};

let wardCache: NurseWard[] | null = null;

/** The ward picker: every ward that has patients in, or all of them. */
export const WardPicker: React.FC = () => {
  const [ward, setWard] = useNurseWard();
  const [wards, setWards] = useState<NurseWard[]>(wardCache ?? []);
  const id = useId();
  useEffect(() => {
    let live = true;
    nursingService
      .wards()
      .then((w) => {
        wardCache = w;
        if (live) setWards(w);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return (
    <label className="nr-ward" htmlFor={id}>
      <MapPin size={16} aria-hidden="true" />
      <span className="sr-only">Ward</span>
      <select id={id} value={ward} onChange={(e) => setWard(e.target.value)}>
        <option value="">All wards</option>
        {wards.map((w) => (
          <option key={w.code} value={w.code}>
            {w.name} – Floor {w.floor} ({w.patients})
          </option>
        ))}
      </select>
    </label>
  );
};

interface NurseHeaderProps {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  kpis?: NurseKpi[];
  actions?: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export const NurseHeader: React.FC<NurseHeaderProps> = ({ icon: Icon, title, subtitle, kpis = [], actions, onRefresh, refreshing }) => (
  <div className="nr-head">
    <div className="nr-head-title">
      <span className="nr-head-icon">
        <Icon size={30} strokeWidth={1.8} aria-hidden="true" />
      </span>
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
    </div>
    {kpis.length > 0 && (
      <div className="nr-kpis">
        {kpis.map((k) => (
          <KpiCard key={k.label} {...k} />
        ))}
      </div>
    )}
    <div className="nr-head-tools">
      <WardPicker />
      {onRefresh && (
        <button type="button" className="nr-icon-btn" onClick={onRefresh} aria-label="Refresh" data-tip="Refresh">
          <RefreshCw size={16} className={refreshing ? 'nr-spin' : ''} aria-hidden="true" />
        </button>
      )}
      {actions}
    </div>
  </div>
);

// ---------- states ----------

export const EmptyState: React.FC<{ title: string; text?: string; icon?: LucideIcon }> = ({ title, text, icon: Icon = Inbox }) => (
  <div className="nr-empty">
    <Icon size={30} strokeWidth={1.6} aria-hidden="true" />
    <strong>{title}</strong>
    {text && <span>{text}</span>}
  </div>
);

export const LoadingRows: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div className="nr-skeleton" aria-busy="true" aria-label="Loading">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="nr-skeleton-row" />
    ))}
  </div>
);

// ---------- vitals ----------

export const VitalsTiles: React.FC<{ v: VitalsPoint | null; previous?: VitalsPoint | null; compact?: boolean }> = ({ v, previous, compact }) => {
  if (!v) return <p className="nr-muted">No vitals recorded yet.</p>;
  const delta = (a?: number, b?: number) => (a != null && b != null && a !== b ? a - b : null);
  const tiles = [
    { key: 'hr', icon: HeartPulse, tone: v.heartRate > 110 || v.heartRate < 50 ? 'red' : 'rose', value: v.heartRate, unit: 'bpm', d: delta(v.heartRate, previous?.heartRate) },
    { key: 'bp', icon: Droplet, tone: v.bpSystolic < 100 || v.bpSystolic >= 160 ? 'amber' : 'blue', value: `${v.bpSystolic}/${v.bpDiastolic}`, unit: 'mmHg', d: delta(v.bpSystolic, previous?.bpSystolic) },
    { key: 'spo2', icon: Wind, tone: (v.spo2 ?? 100) < 94 ? 'amber' : 'cyan', value: v.spo2 ?? '—', unit: 'SpO₂ %', d: delta(v.spo2, previous?.spo2) },
    { key: 'temp', icon: Thermometer, tone: (v.temperature ?? 98) > 100.4 ? 'red' : 'green', value: v.temperature ?? '—', unit: '°F', d: v.temperature != null && previous?.temperature != null ? Math.round((v.temperature - previous.temperature) * 10) / 10 || null : null }
  ];
  return (
    <div className={`nr-vitals${compact ? ' is-compact' : ''}`}>
      {tiles.map((t) => (
        <div key={t.key} className={`nr-vital nr-vital-${t.tone}`}>
          <t.icon size={compact ? 16 : 20} aria-hidden="true" />
          <span className="nr-vital-value">{t.value}</span>
          <span className="nr-vital-unit">{t.unit}</span>
          {t.d != null && t.d !== 0 && !compact && (
            <span className={`nr-vital-delta ${t.d > 0 ? 'up' : 'down'}`}>
              {t.d > 0 ? '↑' : '↓'} {Math.abs(t.d)}
            </span>
          )}
        </div>
      ))}
      {v.respiratoryRate != null && (
        <div className="nr-vital nr-vital-violet">
          <Wind size={compact ? 16 : 20} aria-hidden="true" />
          <span className="nr-vital-value">{v.respiratoryRate}</span>
          <span className="nr-vital-unit">/min</span>
        </div>
      )}
    </div>
  );
};

// ---------- charts ----------

export interface TrendSeries {
  key: string;
  label: string;
  color: string;
  points: { at: string; value: number | null }[];
  dashed?: boolean;
}

/** Lines over real time (readings are not evenly spaced): hover reads the nearest point of every series. */
export const TrendChart: React.FC<{ series: TrendSeries[]; height?: number; label: string; yMin?: number; yMax?: number; from?: string; to?: string }> = ({
  series,
  height = 190,
  label,
  yMin,
  yMax,
  from,
  to
}) => {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const all = series.flatMap((s) => s.points.filter((p) => p.value != null));
  if (!all.length) return <div className="nr-chart-empty">No readings in this period</div>;
  const times = all.map((p) => new Date(p.at).getTime());
  const t0 = from ? new Date(from).getTime() : Math.min(...times);
  const t1 = to ? new Date(to).getTime() : Math.max(...times);
  const span = Math.max(t1 - t0, 60_000);
  const values = all.map((p) => p.value as number);
  const lo = yMin ?? Math.floor(Math.min(...values) * 0.9);
  const hiRaw = yMax ?? Math.max(...values) * 1.08;
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((s) => (hiRaw - lo) / s <= 4) ?? 2000;
  const hi = lo + Math.ceil((hiRaw - lo) / step) * step;
  const P = { l: 38, r: 10, t: 10, b: 24 };
  const W = Math.max(width, 100);
  const x = (t: number) => P.l + ((t - t0) / span) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / Math.max(hi - lo, 1)) * (height - P.t - P.b);
  const ticks: number[] = [];
  for (let v = lo; v <= hi + 0.001; v += step) ticks.push(v);
  const xTicks = 5;
  const sameDay = new Date(t0).toDateString() === new Date(t1).toDateString();
  const xLabel = (t: number) =>
    sameDay || span < 36 * 3600_000
      ? new Date(t).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
      : new Date(t).toLocaleDateString('en-IN', { weekday: 'short' });
  const hoverT = hover == null ? null : t0 + ((hover - P.l) / (W - P.l - P.r)) * span;
  const nearest = (s: TrendSeries) => {
    if (hoverT == null) return null;
    let best: { at: string; value: number | null } | null = null;
    for (const p of s.points) if (p.value != null && (!best || Math.abs(+new Date(p.at) - hoverT) < Math.abs(+new Date(best.at) - hoverT))) best = p;
    return best;
  };
  return (
    <div className="nr-chart" ref={box}>
      <div className="nr-chart-legend">
        {series.map((s) => (
          <span key={s.key}>
            <i style={{ background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
      {width > 0 && (
        <svg
          width={W}
          height={height}
          role="img"
          aria-label={label}
          onMouseMove={(e) => setHover(e.clientX - e.currentTarget.getBoundingClientRect().left)}
          onMouseLeave={() => setHover(null)}
        >
          {ticks.map((v) => (
            <g key={v}>
              <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} className="nr-grid" />
              <text x={P.l - 6} y={y(v) + 4} textAnchor="end" className="nr-axis">
                {Math.round(v)}
              </text>
            </g>
          ))}
          {Array.from({ length: xTicks }, (_, i) => t0 + (span * i) / (xTicks - 1)).map((t, i) => (
            <text key={i} x={x(t)} y={height - 6} textAnchor={i === 0 ? 'start' : i === xTicks - 1 ? 'end' : 'middle'} className="nr-axis">
              {xLabel(t)}
            </text>
          ))}
          {series.map((s) => {
            const pts = s.points.filter((p) => p.value != null).sort((a, b) => a.at.localeCompare(b.at));
            if (!pts.length) return null;
            const d = pts.map((p, i) => `${i ? 'L' : 'M'}${x(+new Date(p.at)).toFixed(1)},${y(p.value as number).toFixed(1)}`).join(' ');
            return (
              <g key={s.key}>
                <path d={d} fill="none" stroke={s.color} strokeWidth={2.2} strokeDasharray={s.dashed ? '6 5' : undefined} style={{ filter: `drop-shadow(0 0 4px ${s.color})` }} />
                {!s.dashed && pts.map((p) => <circle key={p.at} cx={x(+new Date(p.at))} cy={y(p.value as number)} r={3.2} fill={s.color} />)}
              </g>
            );
          })}
          {hover != null && hover >= P.l && hover <= W - P.r && <line x1={hover} x2={hover} y1={P.t} y2={height - P.b} className="nr-hover-line" />}
        </svg>
      )}
      {hoverT != null && (
        <div className="nr-chart-tip" style={{ left: Math.min(Math.max((hover ?? 0) + 10, 0), W - 150) }}>
          {series.map((s) => {
            const p = nearest(s);
            return p ? (
              <div key={s.key}>
                <i style={{ background: s.color }} />
                {s.label}: <b>{p.value}</b> <small>{fmtTime(p.at)}</small>
              </div>
            ) : null;
          })}
        </div>
      )}
    </div>
  );
};

/** A ring with the share in the middle. */
export const Ring: React.FC<{ value: number; total: number; label: string; color?: string; size?: number; center?: React.ReactNode }> = ({
  value,
  total,
  label,
  color = 'var(--green-emerald)',
  size = 120,
  center
}) => {
  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  const share = total > 0 ? Math.min(1, value / total) : 0;
  return (
    <div className="nr-ring" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${value} of ${total}`}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} className="nr-ring-track" strokeWidth={10} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={10}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${share * c} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ filter: `drop-shadow(0 0 6px ${color})`, transition: 'stroke-dasharray .6s var(--ease-out)' }}
        />
      </svg>
      <div className="nr-ring-center">{center ?? <strong>{total ? Math.round(share * 100) : 0}%</strong>}</div>
    </div>
  );
};

/** A row of segmented tabs. */
export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div className="nr-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} className={`nr-tab${value === t.id ? ' is-active' : ''}`} onClick={() => onChange(t.id)}>
          {t.label}
          {t.count != null && <span className="nr-tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** A search box. */
export const SearchBox: React.FC<{ value: string; onChange: (v: string) => void; placeholder: string }> = ({ value, onChange, placeholder }) => (
  <label className="nr-search">
    <span className="sr-only">{placeholder}</span>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
    <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
  </label>
);

/** Filters rows by a search over name, UHID and bed. */
export const matches = (q: string, ...fields: (string | null | undefined)[]) => {
  const s = q.trim().toLowerCase();
  return !s || fields.some((f) => (f ?? '').toLowerCase().includes(s));
};
