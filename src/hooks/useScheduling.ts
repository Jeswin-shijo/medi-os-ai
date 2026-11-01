import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../context/appContextCore';
import { schedulingService } from '../services';
import { errorMessage } from '../services/api';
import type { CoordinatorEvent, SchedulingOverview } from '../types';
import { useCoordinatorStream } from './useCoordinator';

/** The Scheduling Agent's own events refresh after this long; a burst of them costs one request. */
const SCHEDULING_MS = 300;
/** ER, bed and pharmacy events move a patient or a procedure, so the side load waits a little longer. */
const SIDE_MS = 400;
/** The alert is raised just after the message is sent, so the header bell recounts a moment later. */
const BELL_MS = 800;

export interface UseScheduling {
  /** The overview of the day shown (`day` defaults to the clinic day). */
  overview: SchedulingOverview | null;
  /** The first load failed (or the latest did); `reload` tries again. */
  error: string | null;
  live: boolean;
  /** The latest Scheduling event, for the diagram's pulse; null until one arrives. */
  lastEvent: CoordinatorEvent | null;
  /** Bumps on each Scheduling event, a stream catch-up and a manual reload; tab panels refetch when it changes. */
  version: number;
  /** Reload everything now (after an action of this person's own, or Try again). */
  reload: () => void;
}

/**
 * The Scheduling page's data. The overview refetches 300 ms after a Coordinator event from `scheduling`, and 400 ms
 * after one from `er`, `bed` or `pharmacy`. Every `scheduling` event recounts the header bell after 800 ms. Bookings,
 * roster and room-block edits send no message, so panels refresh through `reload` after the user's own action.
 */
export function useScheduling(day?: string): UseScheduling {
  const [overview, setOverview] = useState<SchedulingOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ownEvents, setOwnEvents] = useState(0);
  const [sideEvents, setSideEvents] = useState(0);
  const [manual, setManual] = useState(0);
  const [lastEvent, setLastEvent] = useState<CoordinatorEvent | null>(null);
  const manualRef = useRef(false);
  const bellTimers = useRef(new Set<number>());
  const { refreshAlertCount } = useApp();

  const onEvent = useCallback(
    (event: CoordinatorEvent) => {
      if (event.from === 'scheduling') {
        setOwnEvents((n) => n + 1);
        setLastEvent(event);
        const t = window.setTimeout(() => {
          bellTimers.current.delete(t);
          void refreshAlertCount();
        }, BELL_MS);
        bellTimers.current.add(t);
      } else if (event.from === 'er' || event.from === 'bed' || event.from === 'pharmacy') {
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

  // Everything refetches on a Scheduling event, a stream catch-up, a manual reload or a new day.
  const version = sync + ownEvents + manual;
  useEffect(() => {
    let alive = true;
    const immediate = version === 0 || manualRef.current;
    manualRef.current = false;
    const timer = window.setTimeout(
      () => {
        schedulingService
          .overview(day)
          .then((next) => {
            if (!alive) return;
            setOverview(next);
            setError(null);
          })
          .catch((err) => alive && setError(errorMessage(err)));
      },
      immediate ? 0 : SCHEDULING_MS
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [version, day]);

  // ER, bed and pharmacy events: the same overview, a little later; a failure keeps what is on screen.
  useEffect(() => {
    if (sideEvents === 0) return;
    let alive = true;
    const timer = window.setTimeout(() => {
      schedulingService
        .overview(day)
        .then((next) => alive && setOverview(next))
        .catch(() => {
          // The next event or a reload tries again.
        });
    }, SIDE_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [sideEvents, day]);

  const reload = useCallback(() => {
    manualRef.current = true;
    setManual((n) => n + 1);
  }, []);

  return { overview, error, live, lastEvent, version, reload };
}
