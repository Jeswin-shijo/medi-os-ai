import React, { useMemo } from 'react';
import { hourLabel } from '../../utils/scheduling';

export interface DayCalendarColumn {
  /** A doctor id or a room key; blocks name their column by this. */
  key: string;
  label: string;
}

export interface DayCalendarBlock {
  column: string;
  /** ISO times on the clinic calendar. */
  start: string;
  end: string;
  kind: 'opd' | 'procedure' | 'block';
  label: string;
  status: string;
}

interface DayCalendarProps {
  columns: DayCalendarColumn[];
  blocks: DayCalendarBlock[];
  startHour?: number;
  endHour?: number;
  /** The clinic day the grid shows (YYYY-MM-DD). Blocks that run past midnight are cut at the day's edge. */
  day?: string;
  /** Minutes since midnight to draw a "now" line at; leave out when the grid shows another day. */
  nowMinutes?: number | null;
  /** Makes each block a button. */
  onSelect?(block: DayCalendarBlock): void;
  /** Said to screen readers and shown when there are no columns. */
  emptyText?: string;
  label?: string;
}

const HOUR_PX = 44;
const MIN_BLOCK_PX = 15;

const KIND_LABEL: Record<DayCalendarBlock['kind'], string> = { opd: 'Appointment', procedure: 'Procedure', block: 'Blocked' };

interface Placed {
  block: DayCalendarBlock;
  top: number;
  height: number;
  lane: number;
  lanes: number;
}

/** Puts overlapping blocks of one column side by side (a greedy pass over the sorted blocks). */
function place(blocks: { block: DayCalendarBlock; from: number; to: number }[], startMin: number): Placed[] {
  const sorted = [...blocks].sort((a, b) => a.from - b.from || a.to - b.to);
  const laneEnds: number[] = [];
  const out: (Placed & { to: number; group: number })[] = [];
  let group = 0;
  let groupEnd = -1;
  for (const b of sorted) {
    if (b.from >= groupEnd) {
      group += 1;
      laneEnds.length = 0;
    }
    groupEnd = Math.max(groupEnd, b.to);
    let lane = laneEnds.findIndex((end) => end <= b.from);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = b.to;
    out.push({ block: b.block, top: ((b.from - startMin) / 60) * HOUR_PX, height: Math.max(MIN_BLOCK_PX, ((b.to - b.from) / 60) * HOUR_PX), lane, lanes: 1, to: b.to, group });
  }
  const widest = new Map<number, number>();
  for (const p of out) widest.set(p.group, Math.max(widest.get(p.group) ?? 1, p.lane + 1));
  return out.map((p) => ({ block: p.block, top: p.top, height: p.height, lane: p.lane, lanes: widest.get(p.group) ?? 1 }));
}

/**
 * A day grid: hours down the side, one column per doctor or room. The time column stays put while the columns
 * scroll sideways; the column names stay put while the hours scroll. Blocks are drawn by their minutes, so a
 * 10-minute X-ray is short and a half-day room block is tall. Overlapping blocks share their column.
 */
export const DayCalendar: React.FC<DayCalendarProps> = ({ columns, blocks, startHour = 7, endHour = 21, day, nowMinutes, onSelect, emptyText = 'Nothing to show for this day.', label = 'Day calendar' }) => {
  const startMin = startHour * 60;
  const endMin = endHour * 60;
  const hours = Array.from({ length: Math.max(0, endHour - startHour) }, (_, i) => startHour + i);

  const byColumn = useMemo(() => {
    const dayStart = (() => {
      const base = day ? new Date(`${day}T00:00:00`) : blocks[0] ? new Date(blocks[0].start) : new Date(0);
      base.setHours(0, 0, 0, 0);
      return base.getTime();
    })();
    const minuteOf = (iso: string) => (new Date(iso).getTime() - dayStart) / 60_000;
    const map = new Map<string, { block: DayCalendarBlock; from: number; to: number }[]>();
    for (const block of blocks) {
      const from = Math.max(startMin, minuteOf(block.start));
      const to = Math.min(endMin, minuteOf(block.end));
      if (to <= from) continue;
      const list = map.get(block.column) ?? [];
      list.push({ block, from, to });
      map.set(block.column, list);
    }
    return new Map([...map].map(([key, list]) => [key, place(list, startMin)]));
  }, [blocks, day, startMin, endMin]);

  if (columns.length === 0) return <p className="data-empty">{emptyText}</p>;

  const total = (endHour - startHour) * HOUR_PX;
  const now = nowMinutes !== null && nowMinutes !== undefined && nowMinutes >= startMin && nowMinutes <= endMin ? ((nowMinutes - startMin) / 60) * HOUR_PX : null;

  return (
    <div className="table-scroll sch-cal-scroll" role="group" aria-label={label} tabIndex={0}>
      <div className="sch-cal" style={{ ['--sch-cols' as string]: columns.length }}>
        <div className="sch-cal-head sch-cal-corner" aria-hidden="true" />
        {columns.map((c) => (
          <div key={c.key} className="sch-cal-head" data-tip={c.label}>
            {c.label}
          </div>
        ))}
        <div className="sch-cal-hours" style={{ height: total }} aria-hidden="true">
          {hours.map((h) => (
            <span key={h} className="sch-cal-hour" style={{ top: (h - startHour) * HOUR_PX }}>
              {hourLabel(h)}
            </span>
          ))}
        </div>
        {columns.map((c) => (
          <div key={c.key} className="sch-cal-lane" style={{ height: total }}>
            {(byColumn.get(c.key) ?? []).map((p, i) => {
              const text = `${KIND_LABEL[p.block.kind]}: ${p.block.label}, ${p.block.status}`;
              const style: React.CSSProperties = { top: p.top, height: p.height, left: `calc(${(p.lane / p.lanes) * 100}% + 2px)`, width: `calc(${100 / p.lanes}% - 4px)` };
              const cls = `sch-cal-block is-${p.block.kind} s-${p.block.status.toLowerCase().replace(/[^a-z]+/g, '-')}`;
              return onSelect ? (
                <button key={i} type="button" className={cls} style={style} aria-label={text} data-tip={text} onClick={() => onSelect(p.block)}>
                  <span className="sch-cal-text">{p.block.label}</span>
                </button>
              ) : (
                <div key={i} className={cls} style={style} role="img" aria-label={text} data-tip={text}>
                  <span className="sch-cal-text">{p.block.label}</span>
                </div>
              );
            })}
          </div>
        ))}
        {now !== null && (
          <div className="sch-cal-now" style={{ marginTop: now }} aria-hidden="true" />
        )}
      </div>
    </div>
  );
};
