import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Ticket, Play, Check, SkipForward, ChevronDown, ChevronUp, Star, Volume2 } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { opdService, queueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { OpDoctor, QueueBoard, QueueToken } from '../../types';

const POLL_MS = 8000;
/** The same key the Token Queue screen uses for "My room". */
const ROOM_KEY = 'medios.queue.room';
const HIDE_KEY = 'medios.queue.bar.collapsed';

const readLocal = (k: string) => {
  try {
    return localStorage.getItem(k) ?? '';
  } catch {
    return '';
  }
};
const writeLocal = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    // Not remembered; the bar still works.
  }
};
const since = (iso?: string) => {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m < 1 ? 'just now' : `${m} min`;
};

/**
 * The doctor's own token line on every page: who is with them now, who is next, how many are waiting, and one tap
 * to call the next patient (which also opens that patient's consultation). The room comes from the doctor's OPD
 * profile; a doctor without one picks a room once.
 */
export const DoctorQueueBar: React.FC = () => {
  const { user, activeScreen, patients, navigateToPatientScreen, showToast } = useApp();
  const enabled = user?.role === 'doctor';
  const [board, setBoard] = useState<QueueBoard | null>(null);
  const [me, setMe] = useState<OpDoctor | null>(null);
  const [room, setRoom] = useState(readLocal(ROOM_KEY));
  const [collapsed, setCollapsed] = useState(readLocal(HIDE_KEY) === '1');
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);

  // The doctor's OPD profile gives their room and their line.
  useEffect(() => {
    if (!enabled) return;
    opdService
      .doctors({ activeOnly: true })
      .then((list) => {
        const mine = list.find((d) => d.userId === user?.id) ?? null;
        setMe(mine);
        if (mine?.room) setRoom(mine.room);
      })
      .catch(() => {});
  }, [enabled, user?.id]);

  const load = useCallback(() => {
    queueService
      .getBoard()
      .then(setBoard)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!enabled) return;
    load();
    const t = window.setInterval(load, POLL_MS);
    const c = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(c);
    };
  }, [enabled, load]);

  const { current, waiting } = useMemo(() => {
    const tokens = board?.tokens ?? [];
    const current = tokens.find((t) => t.status === 'called' && t.counter === room) ?? null;
    // My line: tokens for me, for my room, or for the hospital-wide line (no room), in serving order.
    const mine = (t: QueueToken) => (me ? t.doctorId === me.id : false) || (room ? t.room === room : false) || (!t.doctorId && !t.room);
    const waiting = tokens
      .filter((t) => t.status === 'waiting' && mine(t))
      .sort((a, b) => Number(b.priority) - Number(a.priority) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    return { current, waiting };
  }, [board, room, me]);

  if (!enabled || activeScreen === 'queue') return null;

  const openPatient = (t: QueueToken) => {
    const p = patients.find((x) => x.uhid === t.uhid);
    if (p) navigateToPatientScreen('consultation', p);
  };

  const act = async (what: 'next' | 'done' | 'skip' | 'recall') => {
    if (!room) return showToast('Choose your room first.', 'info');
    setBusy(true);
    try {
      if (what === 'next') {
        const res = await queueService.callNext(room, current?.id);
        if (res.called) {
          showToast(`Called ${res.called.label} · ${res.called.patientName}`);
          openPatient(res.called);
        } else showToast('No one is waiting.', 'info');
      } else if (current) {
        if (what === 'done') await queueService.complete(current.id);
        if (what === 'skip') await queueService.skip(current.id);
        if (what === 'recall') await queueService.recall(current.id);
      }
      load();
    } catch (err) {
      showToast(errorMessage(err), 'error');
      load();
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    setCollapsed((c) => {
      writeLocal(HIDE_KEY, c ? '0' : '1');
      return !c;
    });
  };

  const next = waiting[0];
  const rooms = board?.settings.counters ?? [];

  if (collapsed) {
    return (
      <button className="dq-pill" onClick={toggle} aria-label="Show my token queue">
        <Ticket size={15} />
        {current ? <b>Now {current.label}</b> : <span>No one with you</span>}
        <span>· {waiting.length} waiting</span>
        <ChevronDown size={15} />
      </button>
    );
  }

  return (
    <div className="dq-bar" role="region" aria-label="My token queue">
      <div className="dq-room">
        <Ticket size={18} />
        {me?.room ? (
          <span>{me.room}</span>
        ) : (
          <select
            aria-label="My room"
            value={room}
            onChange={(e) => {
              setRoom(e.target.value);
              writeLocal(ROOM_KEY, e.target.value);
            }}
          >
            <option value="">Choose room</option>
            {rooms.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        )}
      </div>

      <div className={`dq-now${current ? ' on' : ''}`}>
        <small>NOW</small>
        {current ? (
          <button className="dq-token" onClick={() => openPatient(current)} title="Open consultation">
            <b>{current.label}</b>
            <span>
              {current.patientName}
              {current.priority && <Star size={12} fill="currentColor" />}
            </span>
            <em>with you {since(current.calledAt)}</em>
          </button>
        ) : (
          <span className="dq-empty">No one with you</span>
        )}
      </div>

      <div className="dq-next">
        <small>NEXT</small>
        {next ? (
          <span className="dq-token is-next">
            <b>{next.label}</b>
            <span>
              {next.patientName}
              {next.priority && <Star size={12} fill="currentColor" />}
            </span>
            <em>waiting {since(next.createdAt)}</em>
          </span>
        ) : (
          <span className="dq-empty">No one waiting</span>
        )}
        {waiting.length > 1 && <span className="dq-more">+{waiting.length - 1} more</span>}
      </div>

      <div className="dq-actions">
        {current && (
          <>
            <button className="dq-btn" disabled={busy} onClick={() => void act('recall')} title="Announce again">
              <Volume2 size={15} />
            </button>
            <button className="dq-btn" disabled={busy} onClick={() => void act('skip')} title="Patient did not come">
              <SkipForward size={15} /> Skip
            </button>
            <button className="dq-btn" disabled={busy} onClick={() => void act('done')}>
              <Check size={15} /> Done
            </button>
          </>
        )}
        <button className="dq-btn dq-primary" disabled={busy || !room || !next} onClick={() => void act('next')}>
          <Play size={15} fill="currentColor" /> {current ? 'Done & call next' : 'Call next'}
        </button>
        <button className="dq-collapse" onClick={toggle} aria-label="Hide my token queue">
          <ChevronUp size={16} />
        </button>
      </div>
    </div>
  );
};
