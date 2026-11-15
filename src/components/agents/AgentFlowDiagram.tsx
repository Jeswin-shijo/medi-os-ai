import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';

type Pos = { x: number; y: number };

/** Where a step sits around the agent: the mockups' ring of eight. */
export type FlowSpot = 'top' | 'top-left' | 'top-right' | 'left' | 'right' | 'bottom-left' | 'bottom' | 'bottom-right';

export interface FlowNode {
  key: string;
  icon: LucideIcon;
  /** One or two lines under the tile on a roomy card. */
  title: [string] | [string, string];
  /** One word under the tile on a narrow card. */
  short: string;
  /** A live line under the name, such as "3 waiting". */
  note?: string;
  /** The same line in a few characters ("15 today"), for narrow cards where three notes share a row. */
  noteShort?: string;
  /** What the step does, for the tooltip and screen readers. */
  tip: string;
  /** Any CSS colour, usually a token. */
  accent: string;
  spot: FlowSpot;
  /** Which way work moves on the link: into the agent, out of it, or both ways. */
  flow: 'in' | 'out' | 'both';
}

/** A message that just touched a step: a dot runs along its link and the tile flashes once. */
export interface FlowPulse {
  id: string;
  key: string;
}

interface AgentFlowDiagramProps {
  /** `bright`: an amber, mint or emerald hue, where white cannot be read; the name and glyph use dark ink. */
  hub: { title: string; lines: string[]; accent: string; bright?: boolean };
  nodes: FlowNode[];
  pulses: FlowPulse[];
  /** The whole drawing in one sentence, for screen readers. */
  label: string;
}

/** How long a dot takes to cross a link. */
const DOT_MS = 420;
/** Cards narrower than this get small tiles and one-word names. */
const COMPACT_BELOW = 360;

const FRAC: Record<FlowSpot, number> = {
  top: 0.5,
  'top-left': 0.2,
  'top-right': 0.8,
  left: 0.1,
  right: 0.9,
  'bottom-left': 0.2,
  bottom: 0.5,
  'bottom-right': 0.8
};
const ROW: Record<FlowSpot, { roomy: number; compact: number }> = {
  top: { roomy: 38, compact: 32 },
  'top-left': { roomy: 96, compact: 32 },
  'top-right': { roomy: 96, compact: 32 },
  left: { roomy: 204, compact: 170 },
  right: { roomy: 204, compact: 170 },
  'bottom-left': { roomy: 314, compact: 306 },
  bottom: { roomy: 356, compact: 306 },
  'bottom-right': { roomy: 314, compact: 306 }
};

interface Layout {
  w: number;
  h: number;
  tile: number;
  compact: boolean;
  hub: { w: number; h: number; c: Pos; below: number };
  pos: Record<string, Pos>;
  /** Half the width of each node's name block, and the height of the text under its tile. */
  labelHalf: Record<string, number>;
  block: Record<string, number>;
}

const lines = (n: FlowNode, compact: boolean): string[] => (compact ? [n.short] : n.title);
const noteOf = (n: FlowNode, compact: boolean): string | undefined => (compact ? (n.noteShort ?? n.note) : n.note);

function layoutFor(width: number, nodes: FlowNode[], hubLines: number): Layout {
  const w = Math.max(280, Math.floor(width));
  const compact = w < COMPACT_BELOW;
  const tile = compact ? 40 : 48;
  const half = tile / 2;
  const labelHalf: Record<string, number> = {};
  const block: Record<string, number> = {};
  for (const n of nodes) {
    const name = Math.max(...lines(n, compact).map((l) => l.length)) * 3.4;
    const text = noteOf(n, compact);
    const note = text ? text.length * 3.05 : 0;
    labelHalf[n.key] = Math.max(half, name, note) + 2;
    block[n.key] = lines(n, compact).length * 14 + (text ? 14 : 0) + 6;
  }
  const pos: Record<string, Pos> = {};
  for (const n of nodes) {
    const f = FRAC[n.spot];
    const room = labelHalf[n.key] + 4;
    const x = f < 0.5 ? Math.max(f * w, room) : f > 0.5 ? Math.min(f * w, w - room) : w / 2;
    pos[n.key] = { x, y: compact ? ROW[n.spot].compact : ROW[n.spot].roomy };
  }
  const hub = compact ? { w: 96, h: 90, c: { x: w / 2, y: 170 }, below: 45 } : { w: 112, h: 104, c: { x: w / 2, y: 196 }, below: 52 + hubLines * 14 + 4 };
  const bottom = Math.max(...nodes.map((n) => pos[n.key].y + half + block[n.key]), hub.c.y + hub.below);
  return { w, h: Math.ceil(bottom + 6), tile, compact, hub, pos, labelHalf, block };
}

/** Where a line from the centre of a box toward a point leaves the box (half sizes given; below may reach further). */
const exitPoint = (from: Pos, to: Pos, halfW: number, up: number, below: number): Pos => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const t = Math.min(dx ? halfW / Math.abs(dx) : Infinity, dy ? (dy > 0 ? below : up) / Math.abs(dy) : Infinity);
  return { x: from.x + dx * t, y: from.y + dy * t };
};

/** Each link runs from the edge of the node (clear of its name) to the edge of the hub (clear of its lines). */
function links(l: Layout, nodes: FlowNode[]): Record<string, { node: Pos; hub: Pos }> {
  const half = l.tile / 2;
  const out: Record<string, { node: Pos; hub: Pos }> = {};
  for (const n of nodes) {
    const p = l.pos[n.key];
    let a = exitPoint(p, l.hub.c, half + 6, half + 6, half + 6);
    // Leaving through the name block: start below or beside the text instead.
    if (a.y > p.y + half && Math.abs(a.x - p.x) < l.labelHalf[n.key] + 4) a = exitPoint(p, l.hub.c, l.labelHalf[n.key] + 6, half + 6, half + l.block[n.key] + 2);
    const b = exitPoint(l.hub.c, p, l.hub.w / 2 + 6, l.hub.h / 2 + 6, l.hub.below + 4);
    out[n.key] = { node: a, hub: b };
  }
  return out;
}

/** One dot along a link, in the direction the work moves; it removes itself when it arrives. */
const Dot: React.FC<{ from: Pos; to: Pos }> = ({ from, to }) => {
  const ref = useRef<SVGCircleElement>(null);
  const [gone, setGone] = useState(false);
  const { x: fx, y: fy } = from;
  const { x: tx, y: ty } = to;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof el.animate !== 'function') return;
    const anim = el.animate(
      [
        { transform: `translate(${fx}px, ${fy}px)`, opacity: 0.3 },
        { transform: `translate(${tx}px, ${ty}px)`, opacity: 1 }
      ],
      { duration: DOT_MS, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' }
    );
    anim.onfinish = () => setGone(true);
    return () => anim.cancel();
  }, [fx, fy, tx, ty]);
  if (gone) return null;
  return <circle ref={ref} className="af-dot" r={4.5} style={{ transform: `translate(${fx}px, ${fy}px)` }} />;
};

/**
 * An agent's workflow as in the mockups: the agent glowing in the centre and its steps around it as neon outline
 * tiles, joined by gradient arrows that show which way work moves. Drawn at the card's own width (one unit is one
 * CSS pixel), so names keep their real size; narrow cards get smaller tiles and one-word names.
 */
export const AgentFlowDiagram: React.FC<AgentFlowDiagramProps> = ({ hub, nodes, pulses, label }) => {
  const uid = useId().replace(/:/g, '');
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
  // Cheap to work out, so it is done on every render; a running dot only restarts if its link really moves.
  const l = layoutFor(width, nodes, hub.lines.length);
  const seg = links(l, nodes);
  const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const half = l.tile / 2;
  // About 9 px a character at 16px bold; split at the last space when the name would touch the tile's edges. A name of
  // three words whose first line still would not fit ("Patient Support Agent") goes on three smaller lines, a word each.
  const room = l.hub.w - 14;
  const cut = hub.title.lastIndexOf(' ');
  const halves = hub.title.length * 9 > room && cut > 0 ? [hub.title.slice(0, cut), hub.title.slice(cut + 1)] : [hub.title];
  const words = hub.title.split(' ');
  const small = words.length > 2 && halves.some((line) => line.length * 9 > room);
  const hubName = small ? words : halves;
  const hubAccent = { '--accent': hub.accent } as React.CSSProperties;

  return (
    <div className="af-diagram" ref={box} style={width === 0 ? { minHeight: 400 } : undefined}>
      {width > 0 && (
        <svg viewBox={`0 0 ${l.w} ${l.h}`} width={l.w} height={l.h} role="img" aria-label={label} className="af-svg">
          <defs>
            <filter id={`${uid}-glow`} x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="6" />
            </filter>
            <filter id={`${uid}-soft`} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" />
            </filter>
            <linearGradient id={`${uid}-hub`} x1="0" y1="0" x2="0.7" y2="1" style={hubAccent}>
              <stop offset="0" className="af-hub-stop-a" />
              <stop offset="0.55" className="af-hub-stop-b" />
              <stop offset="1" className="af-hub-stop-c" />
            </linearGradient>
            <radialGradient id={`${uid}-halo`} style={hubAccent}>
              <stop offset="0" className="af-halo-stop" stopOpacity="0.36" />
              <stop offset="1" className="af-halo-stop" stopOpacity="0" />
            </radialGradient>
            <marker id={`${uid}-to-hub`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse" style={hubAccent}>
              <path d="M0,1 L9,5 L0,9 z" className="af-arrow" />
            </marker>
            {nodes.map((n) => {
              const s = seg[n.key];
              const style = { '--accent': n.accent, '--hub': hub.accent } as React.CSSProperties;
              return (
                <React.Fragment key={n.key}>
                  <linearGradient id={`${uid}-edge-${n.key}`} gradientUnits="userSpaceOnUse" x1={s.node.x} y1={s.node.y} x2={s.hub.x} y2={s.hub.y} style={style}>
                    <stop offset="0" className="af-edge-stop-node" />
                    <stop offset="1" className="af-edge-stop-hub" />
                  </linearGradient>
                  <marker id={`${uid}-to-${n.key}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto-start-reverse" style={style}>
                    <path d="M0,1 L9,5 L0,9 z" className="af-arrow is-node" />
                  </marker>
                </React.Fragment>
              );
            })}
          </defs>

          <circle cx={l.hub.c.x} cy={l.hub.c.y} r={l.hub.w} fill={`url(#${uid}-halo)`} />

          {nodes.map((n) => {
            const s = seg[n.key];
            // The path always runs node -> hub; the markers say which way the work goes.
            const toHub = n.flow !== 'out' ? `url(#${uid}-to-hub)` : undefined;
            const toNode = n.flow !== 'in' ? `url(#${uid}-to-${n.key})` : undefined;
            return (
              <g key={n.key}>
                <line x1={s.node.x} y1={s.node.y} x2={s.hub.x} y2={s.hub.y} stroke={`url(#${uid}-edge-${n.key})`} className="af-edge-glow" filter={`url(#${uid}-soft)`} />
                <line x1={s.node.x} y1={s.node.y} x2={s.hub.x} y2={s.hub.y} stroke={`url(#${uid}-edge-${n.key})`} className="af-edge" markerStart={toNode} markerEnd={toHub} />
              </g>
            );
          })}

          <g className={`af-hub${hub.bright ? ' is-bright' : ''}`} style={hubAccent} transform={`translate(${l.hub.c.x - l.hub.w / 2} ${l.hub.c.y - l.hub.h / 2})`}>
            <rect width={l.hub.w} height={l.hub.h} rx={22} className="af-hub-glow" filter={`url(#${uid}-glow)`} />
            <rect width={l.hub.w} height={l.hub.h} rx={22} className="af-hub-face" fill={`url(#${uid}-hub)`} />
            <g className="af-hub-bot" transform={`translate(${l.hub.w / 2 - 19} ${l.compact ? 12 : 16})`}>
              <rect x={3} y={8} width={32} height={24} rx={8} />
              <circle cx={13} cy={20} r={3.4} className="af-hub-eye" />
              <circle cx={25} cy={20} r={3.4} className="af-hub-eye" />
              <line x1={19} y1={1} x2={19} y2={8} />
              <circle cx={19} cy={1} r={2} className="af-hub-eye" />
              <line x1={0} y1={18} x2={3} y2={18} />
              <line x1={35} y1={18} x2={38} y2={18} />
            </g>
            {/* A name too long for the tile ("Pharmacy Agent" at 16px) goes on two lines. */}
            {hubName.length === 1 ? (
              <text x={l.hub.w / 2} y={l.compact ? 70 : 80} textAnchor="middle" className="af-hub-name">
                {hub.title}
              </text>
            ) : (
              <text
                x={l.hub.w / 2}
                y={small ? (l.compact ? 55 : 62) : l.compact ? 62 : 70}
                textAnchor="middle"
                className={`af-hub-name${small ? ' is-small' : ''}`}
              >
                {hubName.map((line, i) => (
                  <tspan key={line} x={l.hub.w / 2} dy={i === 0 ? 0 : small ? (l.compact ? 14 : 16) : 17}>
                    {line}
                  </tspan>
                ))}
              </text>
            )}
          </g>
          {!l.compact &&
            hub.lines.map((line, i) => (
              <text key={line} x={l.hub.c.x} y={l.hub.c.y + l.hub.h / 2 + 18 + i * 14} textAnchor="middle" className={`af-hub-line${i % 2 ? ' is-alt' : ''}`} style={hubAccent}>
                {line}
              </text>
            ))}

          {nodes.map((n) => {
            const p = l.pos[n.key];
            const Icon = n.icon;
            const icon = Math.round(l.tile * 0.5);
            const name = lines(n, l.compact);
            const flash = pulses.filter((q) => q.key === n.key).slice(-1)[0];
            return (
              <g key={n.key} className="af-node" style={{ '--accent': n.accent } as React.CSSProperties} transform={`translate(${p.x} ${p.y})`}>
                <title>{`${n.title.join(' ')}: ${n.tip}${n.note ? ` (${n.note})` : ''}`}</title>
                <rect x={-half} y={-half} width={l.tile} height={l.tile} rx={l.tile * 0.26} className="af-node-glow" filter={`url(#${uid}-glow)`} />
                <rect x={-half} y={-half} width={l.tile} height={l.tile} rx={l.tile * 0.26} className="af-node-face" />
                {flash && !reduced && <rect key={flash.id} x={-half} y={-half} width={l.tile} height={l.tile} rx={l.tile * 0.26} className="af-node-flash" />}
                <Icon x={-icon / 2} y={-icon / 2} width={icon} height={icon} strokeWidth={1.9} className="af-node-icon" aria-hidden="true" />
                {name.map((line, i) => (
                  <text key={line} y={half + 16 + i * 14} textAnchor="middle" className="af-node-name">
                    {line}
                  </text>
                ))}
                {noteOf(n, l.compact) && (
                  <text y={half + 16 + name.length * 14} textAnchor="middle" className="af-node-note">
                    {noteOf(n, l.compact)}
                  </text>
                )}
              </g>
            );
          })}

          {!reduced &&
            pulses.map((q) => {
              const n = nodes.find((x) => x.key === q.key);
              if (!n) return null;
              const s = seg[n.key];
              return <Dot key={q.id} from={n.flow === 'out' ? s.hub : s.node} to={n.flow === 'out' ? s.node : s.hub} />;
            })}
        </svg>
      )}
      <ul className="sr-only">
        {nodes.map((n) => (
          <li key={n.key}>
            {n.title.join(' ')}: {n.tip}
            {n.note ? `. Now: ${n.note}.` : '.'}
          </li>
        ))}
      </ul>
    </div>
  );
};
