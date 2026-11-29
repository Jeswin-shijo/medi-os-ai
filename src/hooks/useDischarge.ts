import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/appContextCore';
import { dischargeService } from '../services';
import { errorMessage } from '../services/api';
import type { AgentKey, CoordinatorEvent, DischargeOverview } from '../types';
import { useCoordinatorStream } from './useCoordinator';

/** The Discharge Agent's own events refresh after this long; a burst of them costs one request. */
const DISCHARGE_MS = 300;
/** Bed, lab, pharmacy, scheduling and revenue events tick the checklist lines, so the side load waits a little longer. */
const SIDE_MS = 400;
/** The alert is raised just after the message is sent, so the header bell recounts a moment later. */
const BELL_MS = 800;
/** The agents whose records tick the checklist lines (a line can change without a Discharge message). */
const LINE_AGENTS: readonly AgentKey[] = ['bed', 'lab', 'pharmacy', 'scheduling', 'revenue'];

export interface UseDischarge {
  /** The cards and "Today and tomorrow". */
  overview: DischargeOverview | null;
  /** The first load failed (or the latest did); `reload` tries again. */
  error: string | null;
  live: boolean;
  /** The latest Discharge event, for the diagram's pulse; null until one arrives. */
  lastEvent: CoordinatorEvent | null;
  /** Bumps on each Discharge event, each event from an agent whose records tick the lines, a stream catch-up and a manual reload: tab panels refetch when it changes. */
  version: number;
  /**
   * The same without the manual reloads: the checklist panel refetches on it. After an action of this person's own,
   * the route already answered with the panel (R48), so the reload that follows refreshes only the overview.
   */
  eventVersion: number;
  /** Reload everything now (after an action of this person's own, or Try again). */
  reload: () => void;
}

/**
 * The Discharge page's data. The overview refetches 300 ms after a Coordinator event from `discharge`, and 400 ms after
 * one from `bed`, `lab`, `pharmacy`, `scheduling` or `revenue`: their records tick the checklist lines, and a line can
 * change without a Discharge message (only Ready is announced). Every `discharge` event recounts the header bell after
 * 800 ms.
 */
export function useDischarge(): UseDischarge {
  const [overview, setOverview] = useState<DischargeOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ownEvents, setOwnEvents] = useState(0);
  const [sideEvents, setSideEvents] = useState(0);
  const [manual, setManual] = useState(0);
  const [lastEvent, setLastEvent] = useState<CoordinatorEvent | null>(null);
  const manualRef = useRef(false);
  /**
   * One sequence for both overview loads (W-M1): each takes a number as it is sent, and an answer lands only when it is
   * newer than the one on screen, so a side load sent before a manual reload never replaces that reload's figures (and
   * a newer load that fails still lets an older answer show).
   */
  const sent = useRef(0);
  const shown = useRef(0);
  const take = useCallback((mine: number, next: DischargeOverview): boolean => {
    if (mine <= shown.current) return false;
    shown.current = mine;
    setOverview(next);
    setError(null);
    return true;
  }, []);
  const bellTimers = useRef(new Set<number>());
  const { refreshAlertCount } = useApp();

  const onEvent = useCallback(
    (event: CoordinatorEvent) => {
      if (event.from === 'discharge') {
        setOwnEvents((n) => n + 1);
        setLastEvent(event);
        const t = window.setTimeout(() => {
          bellTimers.current.delete(t);
          void refreshAlertCount();
        }, BELL_MS);
        bellTimers.current.add(t);
      } else if (event.from && LINE_AGENTS.includes(event.from)) {
        setSideEvents((n) => n + 1);
      }
    },
    [refreshAlertCount]
  );
  const { sync, live } = useCoordinatorStream({ onEvent });

  // A recount still waiting when the page closes is cancelled.
  useEffect(() => {
    const timers = bellTimers.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  // The overview refetches on a Discharge event, a stream catch-up or a manual reload.
  const ownVersion = sync + ownEvents + manual;
  useEffect(() => {
    let alive = true;
    const immediate = ownVersion === 0 || manualRef.current;
    manualRef.current = false;
    const timer = window.setTimeout(
      () => {
        const mine = ++sent.current;
        dischargeService
          .overview()
          .then((next) => alive && take(mine, next))
          .catch((err) => alive && mine > shown.current && setError(errorMessage(err)));
      },
      immediate ? 0 : DISCHARGE_MS
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [ownVersion, take]);

  // Events from the agents that tick the lines: the same overview, a little later; a failure keeps what is on screen.
  useEffect(() => {
    if (sideEvents === 0) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      const mine = ++sent.current;
      dischargeService
        .overview()
        .then((next) => alive && take(mine, next))
        .catch(() => {
          // The next event or a reload tries again.
        });
    }, SIDE_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [sideEvents, take]);

  const reload = useCallback(() => {
    manualRef.current = true;
    setManual((n) => n + 1);
  }, []);

  const eventVersion = sync + ownEvents + sideEvents;
  return { overview, error, live, lastEvent, version: eventVersion + manual, eventVersion, reload };
}

/**
 * For Discharge lines on other screens (Beds & Rooms, Patients): bumps on every event that can change a plan's
 * checklist (Discharge's own, and the agents whose records tick the lines) and on a stream catch-up, so the line
 * refetches with it.
 */
export function useDischargeVersion(): number {
  const [events, setEvents] = useState(0);
  const onEvent = useCallback((event: CoordinatorEvent) => {
    if (event.from === 'discharge' || (event.from && LINE_AGENTS.includes(event.from))) setEvents((n) => n + 1);
  }, []);
  const { sync } = useCoordinatorStream({ onEvent });
  return sync + events;
}
