import React, { useId, useState } from 'react';
import { ArrowDownRight, ArrowUpRight, type LucideIcon } from 'lucide-react';

// Building blocks for the command-center look: gradient KPI tiles, avatars, panels and small SVG charts.
// Chart colours are a validated categorical order (dark surface, colour-blind safe); text stays in text tokens.

export const SERIES = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef'];

export type Tone = 'blue' | 'green' | 'purple' | 'orange' | 'cyan' | 'red';

/** A big coloured number tile. `delta` is the % change against yesterday (omitted when there is none). */
export const KpiTile: React.FC<{ icon: LucideIcon; label: string; value: React.ReactNode; tone: Tone; delta?: number | null; sub?: string; onClick?: () => void }> = ({ icon: Icon, label, value, tone, delta, sub, onClick }) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag className={`eye-tile tile-${tone}`} onClick={onClick} type={onClick ? 'button' : undefined}>
      <span className="eye-tile-icon">
        <Icon size={30} strokeWidth={1.8} />
      </span>
      <span className="eye-tile-body">
        <span className="eye-tile-label">{label}</span>
        <span className="eye-tile-value">
          {value}
          {delta != null && (
            <span className={`eye-tile-delta ${delta >= 0 ? 'up' : 'down'}`} title="Compared with yesterday">
              {delta >= 0 ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
              {delta >= 0 ? '+' : ''}
              {delta}%
            </span>
          )}
        </span>
        {sub && <span className="eye-tile-sub">{sub}</span>}
      </span>
    </Tag>
  );
};

const HUES = [210, 160, 270, 30, 330, 190, 120];
/** Patient photo, or initials on a colour picked from the name. */
export const Avatar: React.FC<{ name: string; photo?: string; size?: number }> = ({ name, photo, size = 40 }) => {
  const initials = name.replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const hue = HUES[[...name].reduce((s, c) => s + c.charCodeAt(0), 0) % HUES.length];
  if (photo) return <img src={photo} alt="" className="eye-avatar-img" style={{ width: size, height: size }} />;
  return (
    <span className="eye-avatar-ini" style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(135deg, hsl(${hue} 70% 45%), hsl(${hue + 40} 70% 30%))` }} aria-hidden="true">
      {initials || '?'}
    </span>
  );
};

/** A titled panel with an optional action on the right. */
export const Panel: React.FC<{ title: React.ReactNode; icon?: LucideIcon; action?: React.ReactNode; className?: string; children: React.ReactNode; live?: boolean }> = ({ title, icon: Icon, action, className = '', children, live }) => (
  <section className={`eye-card eye-panel ${className}`}>
    <h3>
      {Icon && <Icon size={17} className="eye-panel-icon" />}
      {title}
      {live && (
        <span className="eye-live">
          <i /> Live
        </span>
      )}
      {action && <span className="eye-card-action">{action}</span>}
    </h3>
    {children}
  </section>
);

/** A labelled percentage bar. */
export const Meter: React.FC<{ label: string; pct: number | null; icon?: LucideIcon }> = ({ label, pct, icon: Icon }) => (
  <div className="eye-meter">
    {Icon ? <Icon size={15} /> : <span aria-hidden="true" />}
    <span className="eye-meter-label">{label}</span>
    <div className="eye-bar" role="meter" aria-valuenow={pct ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <i style={{ width: `${pct ?? 0}%`, background: 'linear-gradient(90deg, #00a888, #22d3ee)' }} />
    </div>
    <span className="eye-num eye-meter-val">{pct == null ? '—' : `${pct}%`}</span>
  </div>
);

// ---------- charts ----------

interface Series {
  name: string;
  values: number[];
}

const niceMax = (m: number) => {
  if (m <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(m)));
  const n = m / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
};

const fmt = (n: number, money?: boolean) => (money ? `₹${n >= 100000 ? `${(n / 100000).toFixed(1)}L` : n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : Math.round(n)}` : String(Math.round(n * 10) / 10));

const Legend: React.FC<{ names: string[] }> = ({ names }) =>
  names.length < 2 ? null : (
    <div className="eye-legend">
      {names.map((n, i) => (
        <span key={n}>
          <i style={{ background: SERIES[i] }} />
          {n}
        </span>
      ))}
    </div>
  );

/** Lines over time with a crosshair tooltip. One axis, same unit for every series. */
export const LineChart: React.FC<{ labels: string[]; series: Series[]; money?: boolean; height?: number; area?: boolean; ariaLabel: string }> = ({ labels, series, money, height = 180, area, ariaLabel }) => {
  const id = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const W = 520;
  const H = height;
  const pad = { l: 40, r: 12, t: 12, b: 24 };
  const max = niceMax(Math.max(0, ...series.flatMap((s) => s.values)));
  const x = (i: number) => pad.l + (labels.length < 2 ? 0 : (i * (W - pad.l - pad.r)) / (labels.length - 1));
  const y = (v: number) => H - pad.b - (v / max) * (H - pad.t - pad.b);
  const ticks = [0, max / 2, max];
  const every = Math.ceil(labels.length / 7);
  return (
    <div className="eye-chart">
      <Legend names={series.map((s) => s.name)} />
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={{ width: '100%', height: 'auto' }} onMouseLeave={() => setHover(null)}>
        <defs>
          <linearGradient id={`ar${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SERIES[0]} stopOpacity="0.35" />
            <stop offset="100%" stopColor={SERIES[0]} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="var(--border-subtle)" />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">
              {fmt(t, money)}
            </text>
          </g>
        ))}
        {labels.map((l, i) =>
          i % every === 0 || i === labels.length - 1 ? (
            <text key={i} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
              {l}
            </text>
          ) : null
        )}
        {area && series[0] && <path d={`M${x(0)},${y(0)} ${series[0].values.map((v, i) => `L${x(i)},${y(v)}`).join(' ')} L${x(series[0].values.length - 1)},${y(0)} Z`} fill={`url(#ar${id})`} />}
        {series.map((s, si) => (
          <g key={s.name}>
            <polyline points={s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ')} fill="none" stroke={SERIES[si]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            {s.values.map((v, i) => (
              <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5 : 3} fill={SERIES[si]} stroke="var(--bg-card)" strokeWidth="2" />
            ))}
          </g>
        ))}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--text-muted)" strokeDasharray="3 3" />}
        {labels.map((_, i) => (
          <rect key={i} x={x(i) - (W - pad.l - pad.r) / Math.max(1, labels.length - 1) / 2} y={pad.t} width={(W - pad.l - pad.r) / Math.max(1, labels.length - 1)} height={H - pad.t - pad.b} fill="transparent" onMouseEnter={() => setHover(i)} />
        ))}
      </svg>
      {hover != null && (
        <div className="eye-tip" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <b>{labels[hover]}</b>
          {series.map((s, si) => (
            <span key={s.name}>
              <i style={{ background: SERIES[si] }} />
              {s.name}: {money ? `₹${Math.round(s.values[hover]).toLocaleString('en-IN')}` : s.values[hover]}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

/** Vertical bars, one series, value on hover and on the tallest bar. */
export const BarChart: React.FC<{ data: { label: string; value: number }[]; money?: boolean; height?: number; ariaLabel: string; colorByIndex?: boolean; labelAll?: boolean }> = ({ data, money, height = 170, ariaLabel, colorByIndex, labelAll }) => {
  const [hover, setHover] = useState<number | null>(null);
  const W = 520;
  const H = height;
  const pad = { l: 8, r: 8, t: 22, b: 34 };
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const slot = (W - pad.l - pad.r) / Math.max(1, data.length);
  const bw = Math.min(46, slot * 0.6);
  const top = data.reduce((m, d, i) => (d.value > (data[m]?.value ?? -1) ? i : m), 0);
  return (
    <div className="eye-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} style={{ width: '100%', height: 'auto' }} onMouseLeave={() => setHover(null)}>
        <line x1={pad.l} x2={W - pad.r} y1={H - pad.b} y2={H - pad.b} stroke="var(--border-color)" />
        {data.map((d, i) => {
          const h = (d.value / max) * (H - pad.t - pad.b);
          const cx = pad.l + slot * i + slot / 2;
          const color = colorByIndex ? SERIES[i % SERIES.length] : SERIES[0];
          return (
            <g key={d.label} onMouseEnter={() => setHover(i)}>
              <rect x={cx - slot / 2} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              <path d={`M${cx - bw / 2},${H - pad.b} L${cx - bw / 2},${H - pad.b - h + Math.min(4, h)} Q${cx - bw / 2},${H - pad.b - h} ${cx - bw / 2 + 4},${H - pad.b - h} L${cx + bw / 2 - 4},${H - pad.b - h} Q${cx + bw / 2},${H - pad.b - h} ${cx + bw / 2},${H - pad.b - h + Math.min(4, h)} L${cx + bw / 2},${H - pad.b} Z`} fill={color} opacity={hover == null || hover === i ? 1 : 0.55} />
              {(labelAll || i === top || hover === i) && d.value > 0 && (
                <text x={cx} y={H - pad.b - h - 6} textAnchor="middle" fontSize="11" fontWeight="600" fill="var(--text-primary)">
                  {money ? fmt(d.value, true) : d.value}
                </text>
              )}
              <text x={cx} y={H - pad.b + 14} textAnchor="middle" fontSize="10" fill="var(--text-muted)">
                {d.label.length > 12 ? `${d.label.slice(0, 11)}…` : d.label}
              </text>
            </g>
          );
        })}
      </svg>
      {hover != null && data[hover] && (
        <div className="eye-tip" style={{ left: `${((pad.l + slot * hover + slot / 2) / W) * 100}%` }}>
          <b>{data[hover].label}</b>
          <span>{money ? `₹${Math.round(data[hover].value).toLocaleString('en-IN')}` : data[hover].value}</span>
        </div>
      )}
    </div>
  );
};

/** Part-to-whole ring with a legend (names + values), centre shows the total. */
export const Donut: React.FC<{ data: { label: string; value: number }[]; money?: boolean; center?: React.ReactNode; ariaLabel: string; size?: number }> = ({ data, money, center, ariaLabel, size = 150 }) => {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = 52;
  const C = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="eye-donut">
      <svg viewBox="0 0 140 140" width={size} height={size} role="img" aria-label={ariaLabel}>
        <circle cx="70" cy="70" r={r} fill="none" stroke="var(--bg-subtle)" strokeWidth="16" />
        {total > 0 &&
          data.map((d, i) => {
            const len = (d.value / total) * C;
            const gap = data.length > 1 ? 2 : 0;
            const el = (
              <circle
                key={d.label}
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke={SERIES[i % SERIES.length]}
                strokeWidth={hover === i ? 19 : 16}
                strokeDasharray={`${Math.max(0, len - gap)} ${C}`}
                strokeDashoffset={-acc}
                transform="rotate(-90 70 70)"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
              />
            );
            acc += len;
            return el;
          })}
        <text x="70" y="68" textAnchor="middle" fontSize="18" fontWeight="700" fill="var(--text-primary)">
          {hover != null ? (money ? fmt(data[hover].value, true) : data[hover].value) : center ?? (money ? fmt(total, true) : total)}
        </text>
        <text x="70" y="86" textAnchor="middle" fontSize="10" fill="var(--text-muted)">
          {hover != null ? data[hover].label.slice(0, 16) : 'Total'}
        </text>
      </svg>
      <ul className="eye-donut-legend">
        {data.map((d, i) => (
          <li key={d.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <i style={{ background: SERIES[i % SERIES.length] }} />
            <span>{d.label}</span>
            <b className="eye-num">
              {money ? `₹${Math.round(d.value).toLocaleString('en-IN')}` : d.value}
              {total > 0 && <small> ({Math.round((d.value / total) * 100)}%)</small>}
            </b>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** A clickable list of options as a compact segmented control. */
export function Tabs<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { id: T; label: React.ReactNode }[] }) {
  return (
    <div className="eye-tabs" role="tablist">
      {options.map((o) => (
        <button key={o.id} role="tab" aria-selected={value === o.id} className={value === o.id ? 'on' : ''} onClick={() => onChange(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
