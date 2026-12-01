import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MapPin, Check, BellRing, X, Volume2, VolumeX, Clock, Phone, UserCheck, Stethoscope, PackageCheck, Hourglass } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { ambulanceService } from '../../services';
import { errorMessage } from '../../services/api';
import type { AmbulanceTrip } from '../../types';

/** Only doctors get the emergency popup and can take a case; the rest of the team follows runs on the Ambulance page. */
const ALERT_ROLES = ['doctor'];
const POLL_MS = 6000;
/** "Later" hides an alert for this long; it comes back (with the siren) if it still needs an answer. */
const SNOOZE_MS = 3 * 60_000;
/** While an alert is open and unanswered, the siren sounds again this often (at most RING_MAX times). */
const RING_EVERY_MS = 15_000;
const RING_MAX = 8;
/** "Dr X took this case" notes close by themselves after this long. */
const TAKEN_NOTE_MS = 15_000;
const SNOOZE_KEY = 'mediosAmbAlertSnooze';
const MUTE_KEY = 'mediosAmbAlertMuted';
const TOLD_KEY = 'mediosAmbAlertTold';

const keyOf = (t: AmbulanceTrip) => `${t.id}:${t.phase}`;

const readJson = <T,>(key: string, fallback: T): T => {
  try {
    return (JSON.parse(sessionStorage.getItem(key) ?? 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
};
const writeJson = (key: string, value: unknown) => {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not remembered; at worst an alert shows again after a reload.
  }
};

/**
 * An emergency-vehicle "wail" siren from the Web Audio API: the pitch sweeps up and down, two voices through a
 * low-pass filter so it sounds like a horn rather than a beep. About four seconds.
 */
function playSiren() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const t0 = ctx.currentTime;
    const end = t0 + 4.2;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.exponentialRampToValueAtTime(0.22, t0 + 0.15);
    out.gain.setValueAtTime(0.22, end - 0.3);
    out.gain.exponentialRampToValueAtTime(0.0001, end);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 2400;
    filter.connect(out);
    out.connect(ctx.destination);
    const voices = [
      { type: 'sawtooth' as OscillatorType, gain: 0.35, detune: 0 },
      { type: 'square' as OscillatorType, gain: 0.15, detune: 7 }
    ].map((v) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = v.type;
      o.detune.value = v.detune;
      g.gain.value = v.gain;
      o.connect(g).connect(filter);
      return o;
    });
    for (const o of voices) {
      o.frequency.setValueAtTime(620, t0);
      for (let i = 0; i < 2; i++) {
        const s = t0 + i * 2.05;
        o.frequency.linearRampToValueAtTime(1350, s + 1);
        o.frequency.linearRampToValueAtTime(620, s + 2.05);
      }
      o.start(t0);
      o.stop(end);
    }
    voices[0].onended = () => void ctx.close();
  } catch {
    // Sound is a bonus; the alert still shows.
  }
}

const HEADLINE: Record<AmbulanceTrip['phase'], string> = {
  dispatch: 'Ambulance going to the patient',
  incoming: 'Patient on the way to hospital',
  eta5: 'Arriving in about 5 minutes',
  eta1: 'Arriving now – be at the ER',
  arrived: 'Ambulance has reached the hospital'
};
const clock = (iso: string | Date) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
const arriveAt = (t: AmbulanceTrip) => (t.etaMinutes != null ? clock(new Date(Date.now() + t.etaMinutes * 60_000)) : null);
const fromOf = (t: AmbulanceTrip) => [t.pickupAddress, t.pickupLabel].filter(Boolean).join(' · ') || (t.status === 'to-scene' || t.status === 'dispatched' ? 'Scene location not known yet' : 'Location not given');

/** The moving scene: an ambulance on a running road, light bar flashing red and blue. */
const AmbulanceScene: React.FC<{ parked?: boolean }> = ({ parked }) => (
  <div className={`emg-scene${parked ? ' is-parked' : ''}`} aria-hidden="true">
    <div className="emg-skyline" />
    <div className="emg-road">
      <div className="emg-lane" />
    </div>
    <div className="emg-speedlines">
      <i />
      <i />
      <i />
    </div>
    <svg className="emg-amb" viewBox="0 0 120 60" width="120" height="60">
      <ellipse className="emg-beam emg-beam-red" cx="52" cy="6" rx="22" ry="7" />
      <ellipse className="emg-beam emg-beam-blue" cx="68" cy="6" rx="22" ry="7" />
      <path d="M8 18 h64 v-4 a3 3 0 0 1 3 -3 h4 a3 3 0 0 1 3 3 v4 h12 l14 14 h4 a3 3 0 0 1 3 3 v10 a3 3 0 0 1 -3 3 H8 a3 3 0 0 1 -3 -3 V21 a3 3 0 0 1 3 -3 z" fill="#ffffff" />
      <path d="M92 18 l14 14 H92 z" fill="#9ad7ff" />
      <rect x="5" y="38" width="107" height="4" fill="#ef4444" />
      <rect x="34" y="22" width="5" height="14" rx="1" fill="#ef4444" />
      <rect x="29.5" y="26.5" width="14" height="5" rx="1" fill="#ef4444" />
      <rect className="emg-lamp emg-lamp-red" x="58" y="12" width="7" height="4" rx="1.5" />
      <rect className="emg-lamp emg-lamp-blue" x="66" y="12" width="7" height="4" rx="1.5" />
      <g className="emg-wheel" style={{ transformOrigin: '28px 49px' }}>
        <circle cx="28" cy="49" r="7" fill="#111827" />
        <circle cx="28" cy="49" r="3" fill="#9ca3af" />
        <rect x="27" y="43" width="2" height="12" fill="#6b7280" />
      </g>
      <g className="emg-wheel" style={{ transformOrigin: '92px 49px' }}>
        <circle cx="92" cy="49" r="7" fill="#111827" />
        <circle cx="92" cy="49" r="3" fill="#9ca3af" />
        <rect x="91" y="43" width="2" height="12" fill="#6b7280" />
      </g>
    </svg>
  </div>
);

/**
 * Emergency alerts on every page. An urgent or critical ambulance run alerts everyone until a doctor takes the case
 * ("I'll take this case"); the others are then told who took it and get no more alerts for that patient. The doctor
 * who took it is alerted again when the patient is on the way in, 5 minutes out, 1 minute out, and on arrival.
 * A new alert plays a siren (repeating while unanswered, unless muted) and a desktop notification when the tab is hidden.
 */
export const EmergencyAlerts: React.FC = () => {
  const { user, setActiveScreen, showToast } = useApp();
  const enabled = !!user && ALERT_ROLES.includes(user.role);
  const me = user?.id ?? '';
  const [alerts, setAlerts] = useState<AmbulanceTrip[]>([]);
  const [taken, setTaken] = useState<AmbulanceTrip[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [muted, setMuted] = useState(() => readJson(MUTE_KEY, false));
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() => ('Notification' in window ? Notification.permission : 'unsupported'));
  const shown = useRef(new Set<string>());
  const first = useRef(true);
  const mutedRef = useRef(muted);
  const rings = useRef(0);
  const [, setTick] = useState(0);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const check = useCallback(() => {
    ambulanceService
      .alerts()
      .then((trips) => {
        const snoozes = readJson<Record<string, number>>(SNOOZE_KEY, {});
        const told = readJson<string[]>(TOLD_KEY, []);
        const now = Date.now();
        const serious = trips.filter((t) => t.priority === 'critical' || t.priority === 'urgent');

        // Taken by someone else: no more alerts for this patient, just one note saying who took it.
        const takenByOthers = serious.filter((t) => t.assignedTo && t.assignedTo.userId !== me);
        const newlyTaken = takenByOthers.filter((t) => !told.includes(t.id));
        if (newlyTaken.length) {
          writeJson(TOLD_KEY, [...told, ...newlyTaken.map((t) => t.id)].slice(-100));
          // Only worth saying to someone who could have seen the alert (not on first load for old runs).
          const worth = newlyTaken.filter((t) => !first.current || t.status !== 'arrived');
          if (worth.length) {
            setTaken((cur) => [...cur, ...worth]);
            window.setTimeout(() => setTaken((cur) => cur.filter((x) => !worth.some((w) => w.id === x.id))), TAKEN_NOTE_MS);
          }
        }

        // Open alerts: not taken by anyone (everyone sees it) or taken by me (my follow-up alerts).
        const open = serious.filter(
          (t) =>
            (!t.assignedTo || t.assignedTo.userId === me) &&
            !t.acks.some((a) => a.userId === me && a.phase === t.phase) &&
            !(snoozes[keyOf(t)] > now)
        );
        const fresh = open.filter((t) => !shown.current.has(keyOf(t)));
        open.forEach((t) => shown.current.add(keyOf(t)));
        if (fresh.length && !first.current) {
          rings.current = 1;
          if (!mutedRef.current) playSiren();
          navigator.vibrate?.([400, 150, 400, 150, 400]);
          if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
            for (const t of fresh) {
              const n = new Notification(`🚨 ${HEADLINE[t.phase]}${t.etaMinutes != null && t.phase !== 'arrived' ? ` · ${t.etaMinutes} min` : ''}`, {
                body: `${t.complaint}${t.ageSex ? ` · ${t.ageSex}` : ''}\nFrom: ${fromOf(t)} · 🚑 ${t.vehicle}`,
                tag: keyOf(t),
                requireInteraction: true
              });
              n.onclick = () => {
                window.focus();
                n.close();
              };
            }
          }
        }
        if (!open.length) rings.current = 0;
        first.current = false;
        setAlerts(open);
      })
      .catch(() => {
        // The next check tries again.
      });
  }, [me]);

  useEffect(() => {
    if (!enabled) return;
    check();
    const t = window.setInterval(check, POLL_MS);
    const c = window.setInterval(() => setTick((n) => n + 1), 30_000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(c);
    };
  }, [enabled, check]);

  // Keep sounding while an alert is open and unanswered, a few times at most.
  const hasOpen = alerts.length > 0;
  useEffect(() => {
    if (!enabled || !hasOpen) return;
    const t = window.setInterval(() => {
      if (mutedRef.current || rings.current === 0 || rings.current >= RING_MAX) return;
      rings.current += 1;
      playSiren();
    }, RING_EVERY_MS);
    return () => window.clearInterval(t);
  }, [enabled, hasOpen]);

  if (!enabled || (!alerts.length && !taken.length)) return null;

  const ack = async (t: AmbulanceTrip) => {
    setBusy(t.id);
    try {
      const after = await ambulanceService.ack(t.id);
      setAlerts((a) => a.filter((x) => x.id !== t.id));
      if (after.assignedTo && after.assignedTo.userId !== me) showToast(`${after.assignedTo.name} had already taken this case.`, 'info');
      else if (!t.assignedTo) showToast(`You took this case (${t.vehicle}). Other doctors are told; you will get the arrival alerts.`);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    } finally {
      setBusy(null);
    }
  };
  const later = (t: AmbulanceTrip) => {
    writeJson(SNOOZE_KEY, { ...readJson<Record<string, number>>(SNOOZE_KEY, {}), [keyOf(t)]: Date.now() + SNOOZE_MS });
    // When it comes back it counts as new: the siren sounds again.
    shown.current.delete(keyOf(t));
    setAlerts((a) => a.filter((x) => x.id !== t.id));
  };
  const toggleMute = () => {
    setMuted((m) => {
      writeJson(MUTE_KEY, !m);
      return !m;
    });
  };

  return (
    <div className="emg-stack" role="alert" aria-live="assertive">
      {taken.map((t) => (
        <div key={`taken-${t.id}`} className="emg-taken">
          <UserCheck size={22} />
          <div>
            <b>{t.assignedTo?.name} took this emergency</b>
            <span>
              {t.complaint} · 🚑 {t.vehicle}. You will not get more alerts for this patient.
            </span>
          </div>
          <button aria-label="Close" onClick={() => setTaken((cur) => cur.filter((x) => x.id !== t.id))}>
            <X size={16} />
          </button>
        </div>
      ))}

      {alerts.slice(0, 2).map((t) => {
        const mine = t.assignedTo?.userId === me;
        const who = [t.patientName, t.ageSex].filter(Boolean).join(' · ');
        const onBoard = !!t.pickedUpAt || t.status === 'to-hospital' || t.status === 'arrived';
        const toPatient = !onBoard;
        const at = arriveAt(t);
        return (
          <div key={keyOf(t)} className={`emg-card phase-${t.phase}`}>
            <div className="emg-top">
              <span className="emg-live">
                <i /> EMERGENCY · {t.priority.toUpperCase()}
              </span>
              <span className="emg-vehicle">
                🚑 {t.vehicle} · {t.code}
                {t.source === 'driver' ? ' · started by driver' : ''}
              </span>
              <button className="emg-mute" onClick={toggleMute} aria-label={muted ? 'Turn siren on' : 'Mute siren'} title={muted ? 'Siren off' : 'Siren on'}>
                {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>
            </div>

            <AmbulanceScene parked={t.phase === 'arrived'} />

            <div className="emg-main">
              <div className="emg-text">
                <h3>{HEADLINE[t.phase]}</h3>
                <p className="emg-case">{t.complaint}</p>
                {who && <p className="emg-who">{who}</p>}
              </div>
              {t.phase !== 'arrived' && (
                <div className="emg-eta">
                  <Clock size={15} />
                  <b>{t.etaMinutes != null ? t.etaMinutes : '–'}</b>
                  <span>min</span>
                  <small>{toPatient ? 'to patient' : 'to hospital'}</small>
                </div>
              )}
            </div>

            <dl className="emg-facts">
              <div>
                <dt>
                  <MapPin size={13} /> From
                </dt>
                <dd>{fromOf(t)}</dd>
              </div>
              <div>
                <dt>
                  {onBoard ? <PackageCheck size={13} /> : <Hourglass size={13} />} Patient
                </dt>
                <dd className={onBoard ? 'emg-ok' : ''}>{onBoard ? `On board${t.pickedUpAt ? ` since ${clock(t.pickedUpAt)}` : ''}` : 'Not picked up yet'}</dd>
              </div>
              {t.phase !== 'arrived' && (
                <div>
                  <dt>
                    <Clock size={13} /> {toPatient ? 'Reaches patient' : 'Reaches hospital'}
                  </dt>
                  <dd>
                    {t.etaMinutes != null ? `in ${t.etaMinutes} min${at ? ` · ~${at}` : ''}` : 'waiting for GPS'}
                    {t.distanceKm != null ? ` · ${t.distanceKm} km` : ''}
                  </dd>
                </div>
              )}
              <div>
                <dt>
                  <Phone size={13} /> Driver
                </dt>
                <dd>
                  {t.driverName}
                  {t.driverPhone && (
                    <a href={`tel:${t.driverPhone}`} className="emg-call">
                      Call
                    </a>
                  )}
                </dd>
              </div>
            </dl>

            {mine && (
              <p className="emg-others">
                <Stethoscope size={14} /> You took this case at {clock(t.assignedTo!.at)}
              </p>
            )}

            <div className="emg-actions">
              <button className="emg-btn emg-primary" disabled={busy === t.id} onClick={() => void ack(t)}>
                <Check size={17} /> {mine ? (t.phase === 'arrived' ? 'OK, going to ER' : 'OK') : "I'll take this case"}
              </button>
              <button className="emg-btn" onClick={() => setActiveScreen('ambulance', { fromNav: true })}>
                <MapPin size={16} /> Live map
              </button>
              <button className="emg-btn emg-ghost" onClick={() => later(t)} title="Hide for 3 minutes">
                <X size={15} /> Later
              </button>
            </div>
          </div>
        );
      })}
      {alerts.length > 2 && <div className="emg-more">+{alerts.length - 2} more emergencies on the Ambulance page</div>}
      {alerts.length > 0 && perm === 'default' && (
        <button className="emg-perm" onClick={() => Notification.requestPermission().then(setPerm).catch(() => {})}>
          <BellRing size={14} /> Get these alerts even when this tab is in the background
        </button>
      )}
    </div>
  );
};
