import React, { useId, useLayoutEffect, useRef, useState } from 'react';

export interface LineSeries {
  key: string;
  label: string;
  /** Any CSS colour, including a `var(--token)`. */
  color: string;
  /** One value per point in `times`; null is a gap and breaks the line. */
  values: (number | null)[];
}

interface GlowLineChartProps {
  /** ISO time of each point, oldest first, evenly spaced. */
  times: string[];
  series: LineSeries[];
  height?: number;
  /** What the chart shows, for screen readers, such as "Patients in the ER over the last 24 hours". */
  label: string;
}

const PAD = { top: 10, right: 10, bottom: 22, left: 30 };
const DAY_MS = 86_400_000;

const pad2 = (n: number) => String(n).padStart(2, '0');
const clock = (d: Date) => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

/** A round top for the axis, so the grid lines fall on whole numbers. */
function niceMax(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 4, step: 1 };
  const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((s) => max / s <= 4) ?? 1000;
  return { top: Math.ceil(max / step) * step, step };
}

/**
 * Several series as glowing lines with a faint fill (the mockups' performance chart), drawn in pixels at the box's
 * width so text never stretches. Hover, touch or the arrow keys read one point in the line above the chart; the
 * lines draw in once (600 ms), with no motion under reduced motion.
 */
export const GlowLineChart: React.FC<GlowLineChartProps> = ({ times, series, height = 170, label }) => {
  const uid = useId().replace(/:/g, '');
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setWidth(Math.round(box.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  const n = times.length;
  const first = n ? new Date(times[0]).getTime() : 0;
  const last = n ? new Date(times[n - 1]).getTime() : 0;
  const longRange = last - first > 2 * DAY_MS;
  const values = series.flatMap((s) => s.values).filter((v): v is number => v !== null);
  const { top, step } = niceMax(values.length ? Math.max(...values) : 0);
  const plotW = Math.max(width - PAD.left - PAD.right, 1);
  const plotH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (n > 1 ? (i * plotW) / (n - 1) : plotW / 2);
  const y = (v: number) => PAD.top + (1 - v / top) * plotH;

  const when = (i: number) => {
    const d = new Date(times[i]);
    if (!longRange) return clock(d);
    const ago = Math.round((last - d.getTime()) / DAY_MS);
    return `${ago === 0 ? 'Today' : `${ago} ${ago === 1 ? 'day' : 'days'} ago`}, ${clock(d)}`;
  };
  // X labels: every 4 hours over a day, once a day over a week; thinned so they never touch.
  const every = longRange ? 24 : 4;
  const marks: number[] = [];
  for (let i = n - 1; i >= 0; i -= every) marks.push(i);
  const stride = Math.ceil(marks.length / Math.max(Math.floor(plotW / 56), 2));
  const shownMarks = marks.filter((_, k) => k % stride === 0);
  const markLabel = (i: number) => {
    if (!longRange) return clock(new Date(times[i]));
    const ago = Math.round((last - new Date(times[i]).getTime()) / DAY_MS);
    return ago === 0 ? 'Today' : `${ago}d ago`;
  };

  const runs = (vals: (number | null)[]) => {
    const out: { i: number; v: number }[][] = [];
    let run: { i: number; v: number }[] = [];
    vals.forEach((v, i) => {
      if (v === null) {
        if (run.length) out.push(run);
        run = [];
      } else run.push({ i, v });
    });
    if (run.length) out.push(run);
    return out;
  };
  const line = (run: { i: number; v: number }[]) => run.map((p, j) => `${j ? 'L' : 'M'}${x(p.i).toFixed(1)} ${y(p.v).toFixed(1)}`).join(' ');
  const area = (run: { i: number; v: number }[]) => `${line(run)} L${x(run[run.length - 1].i).toFixed(1)} ${y(0).toFixed(1)} L${x(run[0].i).toFixed(1)} ${y(0).toFixed(1)} Z`;

  const select = (clientX: number) => {
    const box = boxRef.current;
    if (!box || n === 0) return;
    const px = clientX - box.getBoundingClientRect().left;
    setActive(Math.min(Math.max(Math.round(((px - PAD.left) / plotW) * (n - 1)), 0), n - 1));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (n === 0) return;
    const delta = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (e.key === 'Home') setActive(0);
    else if (e.key === 'End') setActive(n - 1);
    else if (delta) setActive((a) => Math.min(Math.max((a ?? n) + delta, 0), n - 1));
    else return;
    e.preventDefault();
  };
  // At rest the line above reads the latest point of the first (main) series: the current hour may not be recorded yet.
  let latest = n - 1;
  const main = series[0]?.values ?? [];
  while (latest > 0 && (main[latest] === null || main[latest] === undefined)) latest--;
  const read = n ? (active ?? latest) : null;

  return (
    <div className="glc">
      <p className="glc-read" aria-live="polite">
        <span className="glc-when">{read === null ? 'No data yet' : active === null ? `Latest, ${when(read)}` : when(read)}</span>
        {read !== null &&
          series.map((s) => (
            <span key={s.key} className="glc-val">
              <span className="glc-key" style={{ backgroundColor: s.color }} aria-hidden="true" />
              {s.label} <strong>{s.values[read] ?? '—'}</strong>
            </span>
          ))}
      </p>
      <div
        ref={boxRef}
        className="glc-box"
        role="img"
        tabIndex={0}
        aria-label={`${label}. Use the arrow keys to read each point.`}
        onPointerMove={(e) => select(e.clientX)}
        onPointerDown={(e) => select(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={onKey}
        style={{ height }}
      >
        {width > 0 && (
          <svg width={width} height={height} aria-hidden="true" focusable="false">
            <defs>
              {series.map((s) => (
                <linearGradient key={s.key} id={`${uid}-fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" style={{ stopColor: s.color }} stopOpacity="0.22" />
                  <stop offset="1" style={{ stopColor: s.color }} stopOpacity="0" />
                </linearGradient>
              ))}
            </defs>
            {Array.from({ length: Math.floor(top / step) + 1 }, (_, k) => k * step).map((v) => (
              <g key={v}>
                <line className="glc-grid" x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} />
                <text className="glc-tick" x={PAD.left - 6} y={y(v)} textAnchor="end" dominantBaseline="middle">
                  {v}
                </text>
              </g>
            ))}
            {shownMarks.map((i) => (
              <text key={i} className="glc-tick" x={x(i)} y={height - 5} textAnchor={i === n - 1 ? 'end' : i === 0 ? 'start' : 'middle'}>
                {markLabel(i)}
              </text>
            ))}
            {series.map((s) =>
              runs(s.values).map((run, k) =>
                run.length > 1 ? (
                  <g key={`${s.key}-${k}`}>
                    <path className="glc-area" d={area(run)} fill={`url(#${uid}-fill-${s.key})`} />
                    <path className="glc-line" pathLength={1} style={{ stroke: s.color, color: s.color }} d={line(run)} />
                  </g>
                ) : (
                  <circle key={`${s.key}-${k}`} cx={x(run[0].i)} cy={y(run[0].v)} r={2.5} style={{ fill: s.color }} />
                )
              )
            )}
            {active !== null && (
              <g>
                <line className="glc-cursor" x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotH} />
                {series.map((s) => {
                  const v = s.values[active];
                  return v === null || v === undefined ? null : <circle key={s.key} className="glc-dot" cx={x(active)} cy={y(v)} r={4} style={{ fill: s.color }} />;
                })}
              </g>
            )}
          </svg>
        )}
      </div>
    </div>
  );
};
