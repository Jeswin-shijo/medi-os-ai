import { useEffect, useRef, useState } from 'react';
import { BellRing, CircleAlert, CircleCheck, Hourglass, Link2Off, Stethoscope, DoorOpen, WifiOff } from 'lucide-react';
import { TrackView } from '../types';
import { TrackError, trackApi } from './trackApi';
import './track.css';

// The patient's own page at /track#<code>, opened from the QR on the OP slip on a
// phone. No sign-in: the code in the link is the only credential. It refreshes every
// 10 s (the API allows 30 requests a minute per address) and pauses while the tab is hidden.

const POLL_MS = 10_000;

const readCode = () => decodeURIComponent(window.location.hash.replace(/^#/, '')).trim();

const roomText = (room: string) => (/\broom\b/i.test(room) ? room : `Room ${room}`);

type Load =
  /** `unreachable`: the first look-up failed; it keeps trying. */
  | { kind: 'loading'; unreachable?: boolean }
  | { kind: 'invalid' }
  | { kind: 'ok'; view: TrackView; stale: boolean };

export default function TrackPage() {
  const [code, setCode] = useState(readCode);
  const [state, setLoad] = useState<Load>({ kind: 'loading' });
  const load: Load = code ? state : { kind: 'invalid' };
  const buzzedFor = useRef<string>('');

  useEffect(() => {
    const onHash = () => {
      setLoad({ kind: 'loading' });
      setCode(readCode());
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title = 'Your token';
  }, []);

  useEffect(() => {
    if (!code) return;
    let alive = true;
    let timer: number | undefined;

    const tick = async () => {
      window.clearTimeout(timer);
      try {
        const view = await trackApi.get(code);
        if (!alive) return;
        setLoad({ kind: 'ok', view, stale: false });
      } catch (e) {
        if (!alive) return;
        if (e instanceof TrackError && e.status === 404) {
          setLoad({ kind: 'invalid' });
          return; // a wrong link will not become right: stop asking
        }
        // Not reached: a token on screen is kept (marked stale); a first look-up that failed says so instead of "Finding…" for ever.
        setLoad((prev) => (prev.kind === 'ok' ? { ...prev, stale: true } : prev.kind === 'loading' ? { kind: 'loading', unreachable: true } : prev));
      }
      if (alive && !document.hidden) timer = window.setTimeout(tick, POLL_MS);
    };
    const onVisible = () => {
      if (!document.hidden) void tick();
      else window.clearTimeout(timer);
    };

    void tick();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
    };
  }, [code]);

  const view = load.kind === 'ok' ? load.view : null;
  const calledNow = !!view && !view.ended && view.status === 'called';
  const callKey = view ? `${view.label}|${view.calledAt ?? ''}` : '';

  // One buzz per call, not one per refresh.
  useEffect(() => {
    if (calledNow && buzzedFor.current !== callKey) {
      buzzedFor.current = callKey;
      navigator.vibrate?.(200);
    }
  }, [calledNow, callKey]);

  return (
    <div className="tp-root">
      <header className="tp-header">
        <Stethoscope size={22} aria-hidden="true" />
        <span>{view?.hospitalName ?? 'Hospital queue'}</span>
      </header>
      <main className="tp-main" aria-live="polite">
        {load.kind === 'loading' && <p className="tp-loading">Finding your token…</p>}
        {load.kind === 'invalid' && (
          <Notice tone="warn" icon={<Link2Off size={44} aria-hidden="true" />} title="This link is not valid" text="Please scan the code on your slip again, or ask the front desk." />
        )}
        {view && <TokenCard view={view} />}
      </main>
      {((load.kind === 'ok' && load.stale) || (load.kind === 'loading' && load.unreachable)) && (
        <p className="tp-stale" role="status">
          <WifiOff size={16} aria-hidden="true" /> Cannot reach the hospital. Trying again…
        </p>
      )}
    </div>
  );
}

function TokenCard({ view }: { view: TrackView }) {
  if (view.ended) {
    return <Notice tone="quiet" icon={<Hourglass size={44} aria-hidden="true" />} label={view.label} title="This token has ended" text="It was for an earlier day. Ask the front desk if you need a new one." />;
  }
  if (view.status === 'done') {
    return <Notice tone="good" icon={<CircleCheck size={44} aria-hidden="true" />} label={view.label} title="Your consultation is complete" text="Thank you for visiting. Take care." />;
  }
  if (view.status === 'cancelled') {
    return <Notice tone="quiet" icon={<CircleAlert size={44} aria-hidden="true" />} label={view.label} title="This token was cancelled" text="Please ask the front desk if this is a mistake." />;
  }

  const called = view.status === 'called';
  const room = view.room ? roomText(view.room) : '';
  return (
    <section className={`tp-card ${called ? 'tp-called' : ''}`}>
      {called ? (
        <div className="tp-banner">
          <BellRing size={30} aria-hidden="true" />
          <div>
            <h1>It&apos;s your turn</h1>
            <p>{room ? `Please go to ${room}` : 'Please go to the doctor’s room'}</p>
          </div>
        </div>
      ) : (
        <p className="tp-kicker">Your token</p>
      )}
      <p className="tp-label" aria-label={`Token ${view.label}`}>{view.label}</p>
      {!called && (
        <p className="tp-ahead">
          {view.ahead === 0 ? 'You are next' : view.ahead === 1 ? '1 person ahead of you' : `${view.ahead} people ahead of you`}
        </p>
      )}
      <dl className="tp-facts">
        <div>
          <dt><Stethoscope size={18} aria-hidden="true" /> Doctor</dt>
          <dd>{view.doctorName}{view.department ? <span className="tp-sub">{view.department}</span> : null}</dd>
        </div>
        {room && (
          <div>
            <dt><DoorOpen size={18} aria-hidden="true" /> Room</dt>
            <dd>{room}</dd>
          </div>
        )}
      </dl>
      {!called && view.nowServing && (
        <p className="tp-serving">
          Now serving <strong>{view.nowServing}</strong>{room ? <> in {room}</> : null}
        </p>
      )}
    </section>
  );
}

function Notice({ icon, title, text, label, tone }: { icon: React.ReactNode; title: string; text: string; label?: string; tone: 'good' | 'quiet' | 'warn' }) {
  return (
    <section className={`tp-card tp-notice tp-${tone}`}>
      <div className="tp-notice-icon">{icon}</div>
      {label && <p className="tp-label tp-label-small">{label}</p>}
      <h1>{title}</h1>
      <p className="tp-notice-text">{text}</p>
    </section>
  );
}
