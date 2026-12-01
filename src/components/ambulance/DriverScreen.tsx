import React, { useCallback, useEffect, useRef, useState } from 'react';
import { API_URL } from '../../services/api';
import type { AmbulanceBase, AmbulanceStatus, AmbulanceTrip } from '../../types';

/** Send a position at most this often (the phone may report every second). */
const SEND_EVERY_MS = 5000;

type DriverTrip = AmbulanceTrip & { hospital: AmbulanceBase };

const STEP: Partial<Record<AmbulanceStatus, { next: AmbulanceStatus; en: string; ta: string }>> = {
  dispatched: { next: 'at-scene', en: 'Reached the patient', ta: 'நோயாளி இடத்துக்கு வந்துட்டேன்' },
  'to-scene': { next: 'at-scene', en: 'Reached the patient', ta: 'நோயாளி இடத்துக்கு வந்துட்டேன்' },
  'at-scene': { next: 'to-hospital', en: 'Patient on board, going to hospital', ta: 'நோயாளி ஏறிட்டாங்க, hospital போறேன்' },
  'to-hospital': { next: 'arrived', en: 'Reached the hospital', ta: 'Hospital வந்துட்டேன்' }
};
const STATUS_TEXT: Record<AmbulanceStatus, string> = {
  dispatched: 'Dispatched · அனுப்பப்பட்டது',
  'to-scene': 'Going to patient · நோயாளிகிட்ட போறீங்க',
  'at-scene': 'With patient · நோயாளிகிட்ட இருக்கீங்க',
  'to-hospital': 'Going to hospital · Hospital போறீங்க',
  arrived: 'Reached hospital · வந்துட்டீங்க',
  cancelled: 'Cancelled · ரத்து செய்யப்பட்டது'
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-MediOS-Client': 'driver', ...(init?.headers ?? {}) }
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message ?? `Error ${res.status}`);
  return (body?.data ?? body) as T;
}

const maps = (dest: { lat: number; lng: number } | null, address?: string) =>
  dest ? `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=driving` : address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null;

/**
 * The ambulance driver's page, opened from the link the hospital sent (no sign-in). It shares the phone's GPS while
 * the run is on, and has one big button for the next step. Labels are in English and Tamil.
 */
export const DriverScreen: React.FC<{
  tripId: string;
  token: string;
  /** The driver app: start sharing GPS as soon as the run is open (the driver already tapped to start it). */
  autoStart?: boolean;
  /** The driver app: back to its home once the run is over. */
  onClose?: () => void;
}> = ({ tripId, token, autoStart, onClose }) => {
  const autoStarted = useRef(false);
  const startRef = useRef<() => Promise<void>>(async () => {});
  const [trip, setTrip] = useState<DriverTrip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const watchId = useRef<number | null>(null);
  const lastSentRef = useRef(0);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);

  const load = useCallback(() => {
    call<DriverTrip>(`/ambulance/driver/${encodeURIComponent(tripId)}?token=${encodeURIComponent(token)}`)
      .then((t) => {
        setTrip(t);
        setError(null);
        if (autoStart && !autoStarted.current && t.status !== 'arrived' && t.status !== 'cancelled') {
          autoStarted.current = true;
          void startRef.current();
        }
      })
      .catch((e: Error) => setError(e.message));
  }, [tripId, token, autoStart]);

  useEffect(() => {
    load();
    const t = window.setInterval(load, 15000);
    const c = window.setInterval(() => setNow(Date.now()), 1000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(c);
    };
  }, [load]);

  const stop = useCallback(() => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setSharing(false);
    void wakeLock.current?.release().catch(() => {});
    wakeLock.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const start = async () => {
    setGpsError(null);
    if (!('geolocation' in navigator)) return setGpsError('This phone cannot share location.');
    if (!window.isSecureContext) return setGpsError('Location needs a secure (https) link. Ask the hospital for the https link.');
    try {
      // Keep the screen on so the phone keeps sending while driving.
      const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
      wakeLock.current = (await nav.wakeLock?.request('screen')) ?? null;
    } catch {
      // Not supported; sharing still works while the screen is on.
    }
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        setAccuracy(Math.round(p.coords.accuracy));
        const now = Date.now();
        if (now - lastSentRef.current < SEND_EVERY_MS) return;
        lastSentRef.current = now;
        call<{ ok: boolean; status: AmbulanceStatus; etaMinutes: number | null; distanceKm: number | null }>(`/ambulance/driver/${encodeURIComponent(tripId)}/location`, {
          method: 'POST',
          body: JSON.stringify({ token, lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed, heading: p.coords.heading })
        })
          .then((r) => {
            setLastSent(Date.now());
            setGpsError(null);
            setTrip((t) => (t ? { ...t, status: r.status, etaMinutes: r.etaMinutes, distanceKm: r.distanceKm } : t));
            if (!r.ok) stop();
          })
          .catch((e: Error) => setGpsError(`Not sent: ${e.message}`));
      },
      (e) => {
        // A standing vehicle can time out between fixes; that is not worth alarming the driver.
        if (e.code === e.TIMEOUT) return;
        setGpsError(e.code === e.PERMISSION_DENIED ? 'Location permission was denied. Allow location for this site in the browser settings.' : 'GPS signal lost. Move to open sky; sharing resumes by itself.');
      },
      { enableHighAccuracy: true, maximumAge: 2000 }
    );
    setSharing(true);
  };

  useEffect(() => {
    startRef.current = start;
  });

  const advance = async () => {
    const step = trip && STEP[trip.status];
    if (!step) return;
    setBusy(true);
    try {
      const t = await call<AmbulanceTrip>(`/ambulance/driver/${encodeURIComponent(tripId)}/status`, { method: 'POST', body: JSON.stringify({ token, status: step.next }) });
      setTrip((prev) => (prev ? { ...prev, ...t } : prev));
      if (t.status === 'arrived') stop();
    } catch (e) {
      setGpsError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (error) {
    return (
      <div className="drv-page">
        <div className="drv-card drv-center">
          <h1>🚑</h1>
          <h2>Link not working</h2>
          <p>{error}</p>
          <p className="drv-ta">இந்த link வேலை செய்யல. Hospital-ல புது link கேளுங்க.</p>
        </div>
      </div>
    );
  }
  if (!trip) return <div className="drv-page drv-center">Loading…</div>;

  const done = trip.status === 'arrived' || trip.status === 'cancelled';
  const step = STEP[trip.status];
  const toHospital = trip.status === 'to-hospital' || trip.status === 'at-scene';
  const hospital = trip.hospital.lat != null && trip.hospital.lng != null ? { lat: trip.hospital.lat, lng: trip.hospital.lng } : null;
  const navUrl = toHospital ? maps(hospital) : maps(trip.pickup, trip.pickupAddress);
  const sentAgo = lastSent ? Math.max(0, Math.round((now - lastSent) / 1000)) : null;

  return (
    <div className="drv-page">
      <header className="drv-head">
        <div>
          <b>🚑 {trip.vehicle}</b>
          <small>
            {trip.code} · {trip.driverName}
          </small>
        </div>
        <span className={`drv-pri pri-${trip.priority}`}>{trip.priority.toUpperCase()}</span>
      </header>

      <div className="drv-card">
        <div className="drv-status">{STATUS_TEXT[trip.status]}</div>
        {!done && trip.etaMinutes != null && (
          <div className="drv-eta">
            <b>{trip.etaMinutes} min</b>
            <span>
              {trip.distanceKm} km {trip.status === 'to-hospital' ? 'to hospital' : 'to patient'}
            </span>
          </div>
        )}
        <div className="drv-info">
          <span>Emergency · அவசரம்</span>
          <b>{trip.complaint}</b>
          {(trip.patientName || trip.ageSex) && <small>{[trip.patientName, trip.ageSex].filter(Boolean).join(' · ')}</small>}
          {trip.pickupAddress && (
            <>
              <span>Pick-up · எடுக்க வேண்டிய இடம்</span>
              <b>{trip.pickupAddress}</b>
            </>
          )}
          {trip.callerPhone && (
            <a className="drv-link" href={`tel:${trip.callerPhone}`}>
              📞 Call patient side · {trip.callerPhone}
            </a>
          )}
        </div>
        {navUrl && !done && (
          <a className="drv-btn drv-btn-nav" href={navUrl} target="_blank" rel="noreferrer">
            🧭 Navigate {toHospital ? 'to hospital' : 'to patient'}
          </a>
        )}
      </div>

      {!done && (
        <div className="drv-card">
          {!sharing ? (
            <button className="drv-btn drv-btn-gps" onClick={() => void start()}>
              📡 Start sharing location
              <small>Location share பண்ணுங்க</small>
            </button>
          ) : (
            <div className="drv-sharing">
              <span className="drv-pulse" />
              <div>
                <b>Sharing location</b>
                <small>
                  {sentAgo === null ? 'Waiting for GPS…' : `Sent ${sentAgo}s ago`}
                  {accuracy !== null ? ` · ±${accuracy} m` : ''}
                </small>
              </div>
              <button className="drv-stop" onClick={stop}>
                Stop
              </button>
            </div>
          )}
          {gpsError && <p className="drv-error">{gpsError}</p>}
          <p className="drv-hint">Keep this page open while driving. இந்த page-ஐ close பண்ணாதீங்க.</p>
        </div>
      )}

      {step && (
        <button className="drv-btn drv-btn-step" disabled={busy} onClick={() => void advance()}>
          {busy ? 'Saving…' : step.en}
          <small>{step.ta}</small>
        </button>
      )}

      {done && (
        <div className="drv-card drv-center">
          <h2>{trip.status === 'arrived' ? '✅ Run complete' : 'Run cancelled'}</h2>
          <p>{trip.status === 'arrived' ? 'Thank you. நன்றி!' : 'The hospital cancelled this run.'}</p>
          {onClose && (
            <button className="drv-btn drv-btn-nav" onClick={onClose}>
              Back to home
              <small>முகப்புக்கு திரும்ப</small>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
