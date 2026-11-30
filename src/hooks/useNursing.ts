import { DependencyList, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { errorMessage } from '../services/api';
import { useApp } from '../context/appContextCore';
import { nursingService } from '../services/nursing';

// ---------- the ward the nurse is looking at (shared by every nurse screen, remembered per browser) ----------

const WARD_KEY = 'mediosNurseWard';
let currentWard = (() => {
  try {
    return localStorage.getItem(WARD_KEY) ?? '';
  } catch {
    return '';
  }
})();
const listeners = new Set<() => void>();

export function setNurseWard(code: string) {
  currentWard = code;
  try {
    localStorage.setItem(WARD_KEY, code);
  } catch {
    // Not remembered; the choice still holds for this visit.
  }
  listeners.forEach((l) => l());
}

/** The ward code chosen in the nurse header ('' for every ward). */
export function useNurseWard(): [string, (code: string) => void] {
  const ward = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => currentWard
  );
  return [ward, setNurseWard];
}

// ---------- live data ----------

/** Bumped by any nurse action so every open board reloads at once. */
const changeListeners = new Set<() => void>();
export function announceNursingChange() {
  changeListeners.forEach((l) => l());
}

/**
 * Loads a nurse board when the screen mounts and when `deps` change, then again every `pollMs` (the ward moves on
 * its own: doses fall due, vitals go overdue) and after any nurse action anywhere. The last good data stays on screen
 * while a reload runs; a failed reload shows a toast once and keeps the old data.
 */
export function useNurseData<T>(load: () => Promise<T>, deps: DependencyList, pollMs = 30_000) {
  const { showToast } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(load);
  latest.current = load;
  const seq = useRef(0);
  const failedOnce = useRef(false);

  const run = useCallback(
    (quiet: boolean) => {
      const mine = ++seq.current;
      if (!quiet) setLoading(true);
      return latest
        .current()
        .then((d) => {
          if (mine !== seq.current) return;
          setData(d);
          setError(null);
          failedOnce.current = false;
        })
        .catch((err) => {
          if (mine !== seq.current) return;
          const msg = errorMessage(err);
          setError(msg);
          if (!failedOnce.current) showToast(msg, 'error');
          failedOnce.current = true;
        })
        .finally(() => {
          if (mine === seq.current) setLoading(false);
        });
    },
    [showToast]
  );

  useEffect(() => {
    run(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') run(true);
    }, pollMs);
    const onChange = () => run(true);
    changeListeners.add(onChange);
    return () => {
      window.clearInterval(id);
      changeListeners.delete(onChange);
    };
  }, [run, pollMs]);

  return { data, error, loading, reload: () => run(true), setData };
}

/**
 * Runs one nurse action: shows its success message, tells every board to reload, and shows a refusal as a toast
 * (and returns false) so the dialog can stay open.
 */
export function useNurseAction() {
  const { showToast } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(
    async (key: string, action: () => Promise<unknown>, success?: string) => {
      setBusy(key);
      try {
        await action();
        if (success) showToast(success, 'success');
        announceNursingChange();
        return true;
      } catch (err) {
        showToast(errorMessage(err), 'error');
        return false;
      } finally {
        setBusy(null);
      }
    },
    [showToast]
  );
  return { busy, run };
}

/** The sidebar's red badges for a nurse: immediate items, overdue work and open patient requests. Off for other roles. */
export function useNurseBadges(on: boolean) {
  const [ward] = useNurseWard();
  const [badges, setBadges] = useState<{ immediate: number; overdue: number; openRequests: number } | null>(null);
  useEffect(() => {
    if (!on) return;
    let live = true;
    const load = () =>
      nursingService
        .priority(ward)
        .then((p) =>
          nursingService.requests(ward).then((r) => {
            if (live) setBadges({ immediate: p.counts.immediate, overdue: p.counts.overdue, openRequests: r.counts.open });
          })
        )
        .catch(() => {});
    void load();
    const id = window.setInterval(() => document.visibilityState === 'visible' && void load(), 45_000);
    changeListeners.add(load);
    return () => {
      live = false;
      window.clearInterval(id);
      changeListeners.delete(load);
    };
  }, [on, ward]);
  return badges;
}

/** A clock that ticks every 30 seconds, for "2 min ago" and countdowns. */
export function useMinuteClock(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return now;
}
