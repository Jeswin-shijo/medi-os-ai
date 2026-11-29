import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AGENT_LIST, type AgentKey, type AgentStatus } from '../../types';
import { AGENT_VISUALS } from '../../utils/agentVisuals';

export interface DiagramPulse {
  id: string;
  from: AgentKey;
  to: AgentKey;
}

/** How long a dot takes to cross one edge. */
export const LEG_MS = 300;

type Pos = { x: number; y: number };
type Box = { x1: number; y1: number; x2: number; y2: number };
/** The agents drawn around the Coordinator. Patient Support joins the drawing once it is built. */
type OuterKey = Exclude<AgentKey, 'coordinator'>;
interface Layout {
  w: number;
  h: number;
  /** Outer tile size, and whether names, states and edge labels fit beside them. */
  tile: number;
  hub: { w: number; h: number };
  centre: Pos;
  labels: boolean;
  pos: Partial<Record<OuterKey, Pos>>;
}

/**
 * The client's arrangement (mockup 04): ER on top, Scheduling and Bed above, Discharge and Lab beside, Revenue and
 * Pharmacy below. Across, each tile sits at a share of the card's width; down, at a fixed height. Drawn at the
 * card's own width, so names and edge labels keep their real size.
 */
const SPOTS: Record<OuterKey, { x: number; y: number }> = {
  er: { x: 0.5, y: 40 },
  scheduling: { x: 0.155, y: 76 },
  bed: { x: 0.845, y: 76 },
  discharge: { x: 0.115, y: 232 },
  lab: { x: 0.885, y: 232 },
  revenue: { x: 0.2, y: 372 },
  pharmacy: { x: 0.8, y: 372 },
  'patient-support': { x: 0.5, y: 410 }
};
const wideLayout = (width: number): Layout => {
  const w = Math.floor(width);
  const pos: Partial<Record<OuterKey, Pos>> = {};
  for (const [key, s] of Object.entries(SPOTS) as [OuterKey, { x: number; y: number }][]) pos[key] = { x: Math.round(s.x * w), y: s.y };
  const roomy = w >= 540;
  return { w, h: 452, tile: w >= 480 ? 58 : 52, hub: roomy ? { w: 136, h: 128 } : { w: 118, h: 122 }, centre: { x: w / 2, y: 238 }, labels: true, pos };
};

/** Narrow cards: one SVG unit is one CSS pixel, so text keeps its real size; edge labels move to a legend. */
const narrowLayout = (width: number): Layout => {
  const w = Math.max(280, Math.floor(width));
  const left = 46;
  const right = w - 46;
  const mid = w / 2;
  return {
    w,
    h: 420,
    tile: 44,
    hub: { w: 120, h: 112 },
    centre: { x: mid, y: 214 },
    labels: false,
    pos: {
      er: { x: mid, y: 30 },
      scheduling: { x: left, y: 66 },
      bed: { x: right, y: 66 },
      discharge: { x: left, y: 210 },
      lab: { x: right, y: 210 },
      revenue: { x: left, y: 350 },
      pharmacy: { x: right, y: 350 },
      'patient-support': { x: mid, y: 376 }
    }
  };
};
/** Cards narrower than this get the narrow drawing (names move to a legend). */
const WIDE_FROM = 400;

const LABELS: Record<OuterKey, string[]> = {
  scheduling: ['Appointments', '& OT schedules'],
  er: ['Emergency triage', '& patient flow'],
  bed: ['Bed availability', '& room transfer'],
  discharge: ['Discharge plan', '& follow-up'],
  lab: ['Lab orders', '& results'],
  revenue: ['Charges, bills', '& payments'],
  'patient-support': ['Calls & updates'],
  pharmacy: ['Medication check', '& dispensing']
};

/** Where a line from the centre of a box toward a point leaves the box (half sizes given; below may reach further). */
const exitPoint = (from: Pos, to: Pos, halfW: number, halfH: number, below = halfH): Pos => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const t = Math.min(dx ? halfW / Math.abs(dx) : Infinity, dy ? (dy > 0 ? below : halfH) / Math.abs(dy) : Infinity);
  return { x: from.x + dx * t, y: from.y + dy * t };
};
/** Rough label size at 11px: about 6 px a character, 13 px a line. */
const labelSize = (lines: string[]) => ({ w: Math.max(...lines.map((l) => l.length)) * 5.8 + 6, h: lines.length * 13 + 2 });

/**
 * Each link's label tries spots along its own visible segment, on either side, and takes the first that clears the
 * hub, every tile with its name and state, the card's edges and the labels already placed.
 */
function placeLabels(layout: Layout, keys: OuterKey[], segs: Record<string, { a: Pos; b: Pos }>): Partial<Record<OuterKey, Pos>> {
  const half = layout.tile / 2;
  const blocked: Box[] = [
    { x1: layout.centre.x - layout.hub.w / 2 - 6, y1: layout.centre.y - layout.hub.h / 2 - 6, x2: layout.centre.x + layout.hub.w / 2 + 6, y2: layout.centre.y + layout.hub.h / 2 + 6 }
  ];
  for (const k of keys) {
    const p = layout.pos[k]!;
    const nameHalf = Math.max(half, (AGENT_VISUALS[k].title.length * 6.8) / 2);
    blocked.push({ x1: p.x - nameHalf - 4, y1: p.y - half - 4, x2: p.x + nameHalf + 4, y2: p.y + half + 40 });
  }
  const out: Partial<Record<OuterKey, Pos>> = {};
  const area = (o: Box, b: Box) => Math.max(0, Math.min(o.x2, b.x2) - Math.max(o.x1, b.x1)) * Math.max(0, Math.min(o.y2, b.y2) - Math.max(o.y1, b.y1));
  for (const k of keys) {
    const { a, b } = segs[k];
    const p = layout.pos[k]!;
    const size = labelSize(LABELS[k]);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const ux = (b.x - a.x) / len;
    const uy = (b.y - a.y) / len;
    const nx = -uy;
    const ny = ux;
    const off = Math.abs(nx) * (size.w / 2) + Math.abs(ny) * (size.h / 2) + 5;
    // In order of preference: along the link itself, then right around the agent's own tile (still read as its).
    const spots: Pos[] = [];
    for (const extra of [0, 12])
      for (const t of [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78])
        for (const side of [1, -1]) spots.push({ x: a.x + (b.x - a.x) * t + nx * side * (off + extra), y: a.y + (b.y - a.y) * t + ny * side * (off + extra) });
    const reach = half + size.w / 2 + 8;
    spots.push(
      { x: p.x + (p.x < layout.centre.x ? reach : -reach), y: p.y },
      { x: p.x, y: p.y - half - size.h / 2 - 6 },
      { x: p.x, y: p.y + half + 44 + size.h / 2 },
      { x: p.x + (p.x < layout.centre.x ? -reach : reach), y: p.y }
    );
    let best: { c: Pos; box: Box; cost: number } | null = null;
    for (const c of spots) {
      const box = { x1: c.x - size.w / 2, y1: c.y - size.h / 2, x2: c.x + size.w / 2, y2: c.y + size.h / 2 };
      if (box.x1 < 2 || box.x2 > layout.w - 2 || box.y1 < 2 || box.y2 > layout.h - 2) continue;
      const cost = blocked.reduce((sum, o) => sum + area(o, box), 0);
      if (!best || cost < best.cost) best = { c, box, cost };
      if (cost === 0) break;
    }
    // Every link keeps its label: the clearest spot found, even when nothing is perfectly clear.
    if (best) {
      out[k] = best.c;
      blocked.push(best.box);
    }
  }
  return out;
}

/** Every link's visible segment (hub edge to tile edge), and where each link's label goes. */
function geometry(layout: Layout, outerKey: string) {
  const keys = outerKey.split(',').filter(Boolean) as OuterKey[];
  const segs: Record<string, { a: Pos; b: Pos }> = {};
  for (const k of keys) {
    const p = layout.pos[k]!;
    segs[k] = { a: exitPoint(layout.centre, p, layout.hub.w / 2 + 3, layout.hub.h / 2 + 3), b: exitPoint(p, layout.centre, layout.tile / 2 + 7, layout.tile / 2 + 7, layout.tile / 2 + (layout.labels ? 46 : 7)) };
  }
  const labelAt: Partial<Record<OuterKey, Pos>> = layout.labels ? placeLabels(layout, keys, segs) : {};
  return { segs, labelAt };
}

const route = (from: AgentKey, to: AgentKey): AgentKey[] =>
  from === 'coordinator' ? ['coordinator', to] : to === 'coordinator' || to === from ? [from, 'coordinator'] : [from, 'coordinator', to];

const pointer = (layout: Layout) => (key: AgentKey): Pos => (key === 'coordinator' ? layout.centre : layout.pos[key as OuterKey] ?? layout.centre);

/** One dot crossing from a tile to the centre and on to the target; it removes itself when it arrives. */
const Dot: React.FC<{ layout: Layout; from: AgentKey; to: AgentKey }> = ({ layout, from, to }) => {
  const ref = useRef<SVGCircleElement>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    const pts = route(from, to).map(pointer(layout));
    const last = pts.length - 1;
    const anim = el.animate(
      pts.map((p, i) => ({ transform: `translate(${p.x}px, ${p.y}px)`, opacity: i === 0 ? 0.3 : 1, offset: i / last })),
      { duration: LEG_MS * last, easing: 'linear', fill: 'forwards' }
    );
    anim.onfinish = () => setGone(true);
    return () => anim.cancel();
  }, [layout, from, to]);
  if (gone) return null;
  const start = pointer(layout)(from);
  return <circle ref={ref} className="co-dotpulse" r={5} style={{ transform: `translate(${start.x}px, ${start.y}px)` }} />;
};

interface WorkflowDiagramProps {
  agents: AgentStatus[];
  /** Messages that just arrived; each plays once (from -> Coordinator -> to). Nothing plays under reduced motion. */
  pulses: DiagramPulse[];
  /** Agents that sent or received a message in the last hour: their link to the Coordinator glows. */
  active?: ReadonlySet<AgentKey>;
}

/** The Coordinator in the centre and the other agents around it, drawn at the card's width with no overflow. */
export const WorkflowDiagram: React.FC<WorkflowDiagramProps> = ({ agents, pulses, active }) => {
  const uid = useId().replace(/:/g, '');
  const byKey = new Map(agents.map((a) => [a.key, a]));
  // Patient Support is drawn once it is built; until then the Agent status list carries it.
  const outer = AGENT_LIST.filter((a) => a.key !== 'coordinator' && (byKey.get(a.key)?.built ?? a.built)).map((a) => a.key as OuterKey);
  const outerKey = outer.join(',');
  const online = AGENT_LIST.filter((a) => byKey.get(a.key)?.online).length;
  // Measured before the first paint; nothing is drawn until a width is known.
  const [width, setWidth] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    setWidth(Math.floor(el.getBoundingClientRect().width));
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver((entries) => setWidth(Math.floor(entries[0].contentRect.width)));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  // Same object until the width changes, so a running dot is not restarted by an unrelated re-render.
  const layout = useMemo(() => (width >= WIDE_FROM ? wideLayout(width) : narrowLayout(width)), [width]);
  const { centre, tile, hub } = layout;
  const half = tile / 2;
  // Each link runs from the hub's edge to the tile's edge, so its arrowhead stops at the tile.
  const { segs, labelAt } = geometry(layout, outerKey);
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const known = (k: AgentKey) => k === 'coordinator' || outer.includes(k as OuterKey);
  const playing = reduced ? [] : pulses.filter((p) => known(p.from) && known(p.to));
  const hubOn = !!byKey.get('coordinator')?.online;

  return (
    <div className="co-diagram" ref={box} style={width === 0 ? { minHeight: 380 } : undefined}>
      {width > 0 && (
        <svg viewBox={`0 0 ${layout.w} ${layout.h}`} role="img" aria-label={`Agent network: ${online} of ${AGENT_LIST.length} agents online`} className="co-diagram-svg">
          <defs>
            <filter id={`${uid}-glow`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <filter id={`${uid}-soft`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" />
            </filter>
            <linearGradient id={`${uid}-hub`} x1="0" y1="0" x2="0.6" y2="1">
              <stop offset="0" stopColor="#1f7dff" />
              <stop offset="1" stopColor="#0a3a8c" />
            </linearGradient>
            <linearGradient id={`${uid}-shine`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#ffffff" stopOpacity="0.38" />
              <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
              <stop offset="1" stopColor="#000814" stopOpacity="0.32" />
            </linearGradient>
            <radialGradient id={`${uid}-halo`}>
              <stop offset="0" stopColor="#2f8bff" stopOpacity="0.42" />
              <stop offset="1" stopColor="#2f8bff" stopOpacity="0" />
            </radialGradient>
            {outer.map((k) => {
              const s = segs[k];
              return (
                <React.Fragment key={k}>
                  <linearGradient id={`${uid}-edge-${k}`} gradientUnits="userSpaceOnUse" x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y}>
                    <stop offset="0" style={{ stopColor: '#4aa3ff' }} />
                    <stop offset="1" style={{ stopColor: AGENT_VISUALS[k].accent }} />
                  </linearGradient>
                  <marker id={`${uid}-arrow-${k}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto">
                    <path d="M0,1 L9,5 L0,9 z" style={{ fill: AGENT_VISUALS[k].accent }} />
                  </marker>
                </React.Fragment>
              );
            })}
          </defs>

          <circle cx={centre.x} cy={centre.y} r={hub.w * 0.95} fill={`url(#${uid}-halo)`} />

          {outer.map((k) => {
            const s = segs[k];
            const live = !!active?.has(k) && !!byKey.get(k)?.online;
            return live ? (
              <g key={k} className="co-edge-live">
                <line x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} stroke={`url(#${uid}-edge-${k})`} className="co-edge-underglow" filter={`url(#${uid}-soft)`} />
                <line x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} stroke={`url(#${uid}-edge-${k})`} className="co-edge is-live" markerEnd={`url(#${uid}-arrow-${k})`} />
              </g>
            ) : (
              <line key={k} x1={s.a.x} y1={s.a.y} x2={s.b.x} y2={s.b.y} className="co-edge" />
            );
          })}

          {layout.labels &&
            outer.map((k) => {
              const c = labelAt[k];
              if (!c) return null;
              const label = LABELS[k];
              const top = c.y - (label.length * 13) / 2 + 9;
              return (
                <text key={k} className="co-edge-label" x={c.x} y={top} textAnchor="middle">
                  {label.map((line, i) => (
                    <tspan key={line} x={c.x} dy={i === 0 ? 0 : 13}>
                      {line}
                    </tspan>
                  ))}
                </text>
              );
            })}

          <g className="co-hub" transform={`translate(${centre.x - hub.w / 2} ${centre.y - hub.h / 2})`}>
            <title>{`Coordinator: routes work between the agents (${hubOn ? 'Online' : 'Offline'})`}</title>
            <rect width={hub.w} height={hub.h} rx={22} fill={`url(#${uid}-hub)`} className="co-hub-rim" filter={`url(#${uid}-glow)`} />
            <rect width={hub.w} height={hub.h} rx={22} className="co-hub-face" fill={`url(#${uid}-hub)`} />
            <g className="co-hub-bot" transform={`translate(${hub.w / 2 - 19} 14)`}>
              <rect x={3} y={8} width={32} height={24} rx={8} />
              <circle cx={13} cy={20} r={3.4} className="co-hub-eye" />
              <circle cx={25} cy={20} r={3.4} className="co-hub-eye" />
              <line x1={19} y1={1} x2={19} y2={8} />
              <circle cx={19} cy={1} r={2} className="co-hub-eye" />
              <line x1={0} y1={18} x2={3} y2={18} />
              <line x1={35} y1={18} x2={38} y2={18} />
            </g>
            <text x={hub.w / 2} y={layout.labels ? 72 : 66} textAnchor="middle" className="co-hub-name">
              Coordinator
            </text>
            <text x={hub.w / 2} y={layout.labels ? 90 : 83} textAnchor="middle" className="co-hub-name">
              Agent
            </text>
            <circle cx={hub.w / 2 - 22} cy={layout.labels ? 107 : 99} r={3.5} className={`co-tile-dot${hubOn ? ' is-on' : ''}`} />
            <text x={hub.w / 2 - 14} y={layout.labels ? 111 : 103} className="co-hub-state">
              {hubOn ? 'Online' : 'Offline'}
            </text>
          </g>

          {outer.map((k) => {
            const p = layout.pos[k]!;
            const on = !!byKey.get(k)?.online;
            const v = AGENT_VISUALS[k];
            const Icon = v.icon;
            const state = on ? 'Online' : 'Offline';
            const iconSize = Math.round(tile * 0.46);
            return (
              <g key={k} className="co-node" style={{ '--accent': v.accent } as React.CSSProperties} transform={`translate(${p.x} ${p.y})`}>
                <title>{`${v.title}: ${LABELS[k].join(' ')} (${state})`}</title>
                <rect x={-half} y={-half} width={tile} height={tile} rx={tile * 0.24} className="co-node-glow" filter={`url(#${uid}-glow)`} />
                <rect x={-half} y={-half} width={tile} height={tile} rx={tile * 0.24} className="co-node-face" />
                <rect x={-half} y={-half} width={tile} height={tile} rx={tile * 0.24} fill={`url(#${uid}-shine)`} className="co-node-shine" />
                <Icon x={-iconSize / 2} y={-iconSize / 2} width={iconSize} height={iconSize} strokeWidth={2} className="co-node-icon" aria-hidden="true" />
                {layout.labels ? (
                  <>
                    <text y={half + 18} textAnchor="middle" className="co-node-name">
                      {v.title}
                    </text>
                    <circle cx={-20} cy={half + 31} r={3.2} className={`co-tile-dot${on ? ' is-on' : ''}`} />
                    <text x={-12} y={half + 35} className="co-node-state">
                      {state}
                    </text>
                  </>
                ) : (
                  <circle cx={half - 3} cy={-half + 3} r={4.5} className={`co-tile-dot is-badge${on ? ' is-on' : ''}`} />
                )}
              </g>
            );
          })}

          {playing.map((p) => (
            <Dot key={p.id} layout={layout} from={p.from} to={p.to} />
          ))}
        </svg>
      )}
      {!layout.labels && width > 0 && (
        <ul className="co-legend" aria-label="What each agent exchanges with the Coordinator">
          {outer.map((k) => (
            <li key={k} style={{ '--accent': AGENT_VISUALS[k].accent } as React.CSSProperties}>
              <span className="co-legend-dot" aria-hidden="true" />
              <strong>{AGENT_VISUALS[k].title}</strong> — {LABELS[k].join(' ')}
              <span className={`co-legend-state${byKey.get(k)?.online ? ' is-on' : ''}`}>{byKey.get(k)?.online ? 'Online' : 'Offline'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
