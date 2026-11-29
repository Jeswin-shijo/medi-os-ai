import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/appContextCore';
import { supportService } from '../services';
import { errorMessage } from '../services/api';
import type { AgentKey, CoordinatorEvent, SupportOverview } from '../types';
import { useCoordinatorStream } from './useCoordinator';

/** Patient Support's own events refresh after this long; a burst of them costs one request. */
const SUPPORT_MS = 300;
/** Bed, scheduling, revenue and discharge events make family updates and check-up calls, so the side load waits a little longer. */
const SIDE_MS = 400;
/** An urgent ticket's alert is raised just after the message is sent, so the header bell recounts a moment later. */
const BELL_MS = 800;
/** The agents whose messages Patient Support turns into family updates and check-up calls (an update can be made without a Patient Support message). */
const SIDE_AGENTS: readonly AgentKey[] = ['bed', 'scheduling', 'revenue', 'discharge'];

export interface UseSupport {
  /** The cards, the queues, the workflow and the insights. */
  overview: SupportOverview | null;
  /** The first load failed (or the latest did); `reload` tries again. */
  error: string | null;
  live: boolean;
  /** The latest Patient Support event, for the diagram's pulse; null until one arrives. */
  lastEvent: CoordinatorEvent | null;
  /** Bumps on each Patient Support event, each event from an agent whose messages make updates, a stream catch-up and a manual reload: tab panels refetch when it changes. */
  version: number;
  /** The same without the manual reloads: a detail panel that already shows the route's answer refetches only on it. */
  eventVersion: number;
  /** Reload everything now (after an action of this person's own, or Try again). */
  reload: () => void;
}

/**
 * The Patient Support page's data. The overview refetches 300 ms after a Coordinator event from `patient-support`, and
 * 400 ms after one from `bed`, `scheduling`, `revenue` or `discharge`: their messages make family updates and check-up
 * calls. Every `patient-support` event recounts the header bell after 800 ms.
 */
export function useSupport(): UseSupport {
  const [overview, setOverview] = useState<SupportOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ownEvents, setOwnEvents] = useState(0);
  const [sideEvents, setSideEvents] = useState(0);
  const [manual, setManual] = useState(0);
  const [lastEvent, setLastEvent] = useState<CoordinatorEvent | null>(null);
  const manualRef = useRef(false);
  /**
   * One sequence for both overview loads: each takes a number as it is sent, and an answer lands only when it is newer
   * than the one on screen, so a side load sent before a manual reload never replaces that reload's figures.
   */
  const sent = useRef(0);
  const shown = useRef(0);
  const take = useCallback((mine: number, next: SupportOverview): boolean => {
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
      if (event.from === 'patient-support') {
        setOwnEvents((n) => n + 1);
        setLastEvent(event);
        const t = window.setTimeout(() => {
          bellTimers.current.delete(t);
          void refreshAlertCount();
        }, BELL_MS);
        bellTimers.current.add(t);
      } else if (event.from && SIDE_AGENTS.includes(event.from)) {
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

  // The overview refetches on a Patient Support event, a stream catch-up or a manual reload.
  const ownVersion = sync + ownEvents + manual;
  useEffect(() => {
    let alive = true;
    const immediate = ownVersion === 0 || manualRef.current;
    manualRef.current = false;
    const timer = window.setTimeout(
      () => {
        const mine = ++sent.current;
        supportService
          .overview()
          .then((next) => alive && take(mine, next))
          .catch((err) => alive && mine > shown.current && setError(errorMessage(err)));
      },
      immediate ? 0 : SUPPORT_MS
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [ownVersion, take]);

  // Events from the agents whose messages make updates: the same overview, a little later; a failure keeps what is on screen.
  useEffect(() => {
    if (sideEvents === 0) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      const mine = ++sent.current;
      supportService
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
