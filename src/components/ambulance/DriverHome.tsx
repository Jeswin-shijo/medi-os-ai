import React, { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { ambulanceService } from '../../services';
import { errorMessage } from '../../services/api';
import { DriverScreen } from './DriverScreen';

const VEHICLE_KEY = 'mediosDriverVehicle';
const CASES: { en: string; ta: string }[] = [
  { en: 'Road accident', ta: 'விபத்து' },
  { en: 'Chest pain', ta: 'நெஞ்சு வலி' },
  { en: 'Breathing difficulty', ta: 'மூச்சுத் திணறல்' },
  { en: 'Unconscious', ta: 'மயக்கம்' },
  { en: 'Pregnancy / labour', ta: 'பிரசவம்' },
  { en: 'Burns', ta: 'தீக்காயம்' },
  { en: 'Fall / fracture', ta: 'விழுந்து அடி' },
  { en: 'Stroke signs', ta: 'பக்கவாதம்' },
  { en: 'Poisoning / bite', ta: 'விஷம் / கடி' }
];

const readVehicle = () => {
  try {
    return localStorage.getItem(VEHICLE_KEY) ?? '';
  } catch {
    return '';
  }
};

/** The phone's position once, with a clear message when it is not available. */
const here = () =>
  new Promise<GeolocationPosition>((resolve, reject) => {
    if (!('geolocation' in navigator)) return reject(new Error('This phone cannot share location.'));
    if (!window.isSecureContext) return reject(new Error('Location needs the https address of the app.'));
    navigator.geolocation.getCurrentPosition(resolve, (e) => reject(new Error(e.code === e.PERMISSION_DENIED ? 'Allow location for this site, then try again.' : 'No GPS fix yet. Step outside and try again.')), {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 10000
    });
  });

/**
 * The ambulance driver's app (driver accounts see only this). One big button starts an emergency from where the
 * ambulance is: "Patient on board" heads to the hospital and alerts the doctors straight away; "Going to an
 * emergency" starts a run to a scene. Then the run page shares GPS until the hospital is reached.
 */
export const DriverHome: React.FC = () => {
  const { user, signOut } = useApp();
  const [active, setActive] = useState<{ id: string; token: string } | null>(null);
  const [checking, setChecking] = useState(true);
  const [vehicle, setVehicle] = useState(readVehicle);
  const [cases, setCases] = useState<string[]>([]);
  const [ageSex, setAgeSex] = useState('');
  const [landmark, setLandmark] = useState('');
  const [priority, setPriority] = useState<'critical' | 'urgent'>('critical');
  const [busy, setBusy] = useState<'to-hospital' | 'to-scene' | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A run still open (this phone or another) comes back on sign-in.
  useEffect(() => {
    ambulanceService
      .driverResume()
      .then((r) => r && setActive({ id: r.trip.id, token: r.driverToken }))
      .catch(() => {})
      .finally(() => setChecking(false));
  }, []);

  const go = async (mode: 'to-hospital' | 'to-scene') => {
    setError(null);
    if (!vehicle.trim()) return setError('Enter the ambulance number first. ஆம்புலன்ஸ் எண் போடுங்க.');
    try {
      localStorage.setItem(VEHICLE_KEY, vehicle.trim());
    } catch {
      // Not remembered; the driver types it next time.
    }
    setBusy(mode);
    try {
      const pos = await here();
      const { trip, driverToken } = await ambulanceService.driverStart({
        vehicle: vehicle.trim(),
        mode,
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        complaint: cases.join(', ') || undefined,
        ageSex: ageSex.trim() || undefined,
        landmark: landmark.trim() || undefined,
        priority
      });
      setActive({ id: trip.id, token: driverToken });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const header = (
    <header className="drv-app-head">
      <div>
        <b>🚑 {user?.name}</b>
        <small>Ambulance driver</small>
      </div>
      <button onClick={signOut} aria-label="Sign out">
        <LogOut size={18} />
      </button>
    </header>
  );

  if (active) {
    return (
      <div className="drv-app">
        {header}
        <DriverScreen
          tripId={active.id}
          token={active.token}
          autoStart
          onClose={() => {
            setActive(null);
            setCases([]);
            setAgeSex('');
            setLandmark('');
          }}
        />
      </div>
    );
  }

  return (
    <div className="drv-app">
      {header}
      <div className="drv-page">
        {checking ? (
          <div className="drv-center">Loading…</div>
        ) : (
          <>
            <label className="drv-field">
              <span>Ambulance number · ஆம்புலன்ஸ் எண்</span>
              <input value={vehicle} onChange={(e) => setVehicle(e.target.value.toUpperCase())} placeholder="TN 74 AB 1234" autoComplete="off" />
            </label>

            <div className="drv-card">
              <span className="drv-label">What happened? (tap, optional) · என்ன ஆச்சு?</span>
              <div className="drv-chips">
                {CASES.map((c) => {
                  const on = cases.includes(c.en);
                  return (
                    <button key={c.en} className={on ? 'on' : ''} aria-pressed={on} onClick={() => setCases((cur) => (on ? cur.filter((x) => x !== c.en) : [...cur, c.en]))}>
                      {c.en}
                      <small>{c.ta}</small>
                    </button>
                  );
                })}
              </div>
              <div className="drv-row">
                <label className="drv-field">
                  <span>Age / sex</span>
                  <input value={ageSex} onChange={(e) => setAgeSex(e.target.value)} placeholder="45 M" />
                </label>
                <label className="drv-field">
                  <span>Priority</span>
                  <div className="drv-seg">
                    {(['critical', 'urgent'] as const).map((p) => (
                      <button key={p} className={priority === p ? `on pri-${p}` : ''} onClick={() => setPriority(p)}>
                        {p === 'critical' ? 'Critical' : 'Urgent'}
                      </button>
                    ))}
                  </div>
                </label>
              </div>
              <label className="drv-field">
                <span>Landmark (optional) · அடையாளம்</span>
                <input value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Near … bus stand" />
              </label>
            </div>

            {error && <p className="drv-error">{error}</p>}

            <button className="drv-btn drv-btn-sos" disabled={!!busy} onClick={() => void go('to-hospital')}>
              {busy === 'to-hospital' ? 'Getting GPS…' : '🚨 Patient on board → Hospital'}
              <small>நோயாளி ஏறிட்டாங்க, hospital போறேன்</small>
            </button>
            <button className="drv-btn drv-btn-scene" disabled={!!busy} onClick={() => void go('to-scene')}>
              {busy === 'to-scene' ? 'Getting GPS…' : '🚑 Going to an emergency'}
              <small>Emergency இடத்துக்கு போறேன்</small>
            </button>
            <p className="drv-hint">The doctors are alerted at once, with your live location. டாக்டர்களுக்கு உடனே alert போகும்.</p>
          </>
        )}
      </div>
    </div>
  );
};
