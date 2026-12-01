import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Ambulance, Copy, LocateFixed, MapPin, MessageCircle, Phone, Plus, Send, X, Clock, Navigation, TriangleAlert, Link2 } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { ambulanceService } from '../../services';
import { errorMessage } from '../../services/api';
import type { AmbulanceBase, AmbulanceDispatchInput, AmbulancePriority, AmbulanceStatus, AmbulanceTrip } from '../../types';
import { ScreenHeader } from '../common/ScreenHeader';
import { AmbulanceMap, STALE_MS } from '../ambulance/AmbulanceMap';
import { AlertNumbersPanel } from '../ambulance/AlertNumbersPanel';

const POLL_MS = 5000;

const STATUS_LABEL: Record<AmbulanceStatus, string> = {
  dispatched: 'Dispatched',
  'to-scene': 'Going to patient',
  'at-scene': 'With patient',
  'to-hospital': 'Coming to hospital',
  arrived: 'Reached hospital',
  cancelled: 'Cancelled'
};
const STATUS_TONE: Record<AmbulanceStatus, string> = {
  dispatched: 'gray',
  'to-scene': 'blue',
  'at-scene': 'orange',
  'to-hospital': 'red',
  arrived: 'green',
  cancelled: 'gray'
};
const PRIORITY_LABEL: Record<AmbulancePriority, string> = { critical: 'Critical', urgent: 'Urgent', normal: 'Normal' };

const ago = (now: number, iso?: string | null) => {
  if (!iso) return 'no GPS yet';
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
};
const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** The link the driver opens on their phone (no sign-in). */
const driverLink = (id: string, token: string) => `${window.location.origin}${window.location.pathname}?driver=${encodeURIComponent(id)}&t=${encodeURIComponent(token)}`;

/**
 * Ambulance dispatch and live tracking. The front desk or ER dispatches a vehicle and sends the driver a link; the
 * driver's phone shares its GPS, and this page shows where each ambulance is, how far, and when it will arrive.
 */
export const AmbulanceScreen: React.FC = () => {
  const { user, showToast } = useApp();
  const canSetBase = user?.role === 'admin' || user?.role === 'staff';
  const [base, setBase] = useState<AmbulanceBase | null>(null);
  const [trips, setTrips] = useState<AmbulanceTrip[] | null>(null);
  const [history, setHistory] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AmbulanceTrip | null>(null);
  const [dispatching, setDispatching] = useState(false);
  const [link, setLink] = useState<{ trip: AmbulanceTrip; url: string } | null>(null);
  const [placingBase, setPlacingBase] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(() => {
    ambulanceService
      .trips(!history)
      .then((rows) => {
        setTrips(rows);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [history]);

  useEffect(() => {
    ambulanceService.base().then(setBase).catch(() => setBase({ lat: null, lng: null, label: '' }));
  }, []);

  useEffect(() => {
    load();
    const t = window.setInterval(load, POLL_MS);
    return () => window.clearInterval(t);
  }, [load]);

  // The chosen run, with its route, refreshed as it moves.
  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    const get = () =>
      ambulanceService
        .trip(selectedId)
        .then((t) => alive && setDetail(t))
        .catch(() => {});
    get();
    const t = window.setInterval(get, POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(t);
    };
  }, [selectedId]);

  // "12s ago" keeps counting between polls.
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const list = useMemo(() => trips ?? [], [trips]);
  const selected = useMemo(() => {
    if (!selectedId) return null;
    const row = list.find((t) => t.id === selectedId);
    return detail && detail.id === selectedId ? { ...detail, ...(row ?? {}), track: detail.track } : (row ?? null);
  }, [selectedId, detail, list]);

  const saveBase = async (lat: number, lng: number) => {
    try {
      setBase(await ambulanceService.setBase({ lat, lng, label: base?.label || 'Hospital' }));
      setPlacingBase(false);
      showToast('Hospital location saved');
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  };
  const useMyLocationForBase = () => {
    if (!navigator.geolocation) return showToast('This browser cannot read location.', 'error');
    navigator.geolocation.getCurrentPosition(
      (p) => void saveBase(p.coords.latitude, p.coords.longitude),
      (e) => showToast(`Location not available: ${e.message}`, 'error'),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const setStatus = async (t: AmbulanceTrip, status: AmbulanceStatus) => {
    if (status === 'cancelled' && !window.confirm(`Cancel ${t.code} (${t.vehicle})?`)) return;
    try {
      await ambulanceService.setStatus(t.id, status);
      load();
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  };

  const reissue = async (t: AmbulanceTrip) => {
    try {
      const { driverToken } = await ambulanceService.newLink(t.id);
      setLink({ trip: t, url: driverLink(t.id, driverToken) });
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  };

  const baseMissing = base !== null && (base.lat === null || base.lng === null);
  const onRoad = list.filter((t) => t.status !== 'arrived' && t.status !== 'cancelled');

  return (
    <div className="page-scroll-body">
      <ScreenHeader
        title="Ambulance"
        subtitle="Dispatch an ambulance, send the driver a link, and watch it come in live on the map."
        actions={
          <button className="btn-primary" onClick={() => setDispatching(true)}>
            <Plus size={17} />
            <span>Dispatch ambulance</span>
          </button>
        }
      />

      {baseMissing && (
        <div className="amb-notice" role="status">
          <TriangleAlert size={18} />
          <div>
            <b>Set the hospital location first.</b> ETAs to the hospital need it.
            {canSetBase ? ' Use this device’s location (if you are at the hospital), or click the hospital on the map.' : ' Ask the front desk or admin to set it.'}
          </div>
          {canSetBase && (
            <div className="amb-notice-actions">
              <button className="btn-outline-blue" onClick={useMyLocationForBase}>
                <LocateFixed size={16} /> Use my location
              </button>
              <button className={placingBase ? 'btn-primary' : 'btn-outline-blue'} onClick={() => setPlacingBase((v) => !v)}>
                <MapPin size={16} /> {placingBase ? 'Click the map…' : 'Pick on map'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="amb-kpis">
        <div className="amb-kpi">
          <span>On the road</span>
          <b>{history ? '–' : onRoad.length}</b>
        </div>
        <div className="amb-kpi tone-red">
          <span>Coming to hospital</span>
          <b>{history ? '–' : onRoad.filter((t) => t.status === 'to-hospital').length}</b>
        </div>
        <div className="amb-kpi tone-orange">
          <span>Nearest arrival</span>
          <b>
            {(() => {
              const etas = onRoad.filter((t) => t.status === 'to-hospital' && t.etaMinutes != null).map((t) => t.etaMinutes as number);
              return etas.length && !history ? `${Math.min(...etas)} min` : '–';
            })()}
          </b>
        </div>
        <div className="amb-kpi tone-gray">
          <span>No GPS for 1 min+</span>
          <b>{history ? '–' : onRoad.filter((t) => !t.last || now - new Date(t.last.at).getTime() > STALE_MS).length}</b>
        </div>
      </div>

      <AlertNumbersPanel base={base} canEdit={canSetBase} onChange={setBase} />

      <div className="amb-layout">
        <aside className="amb-list">
          <div className="amb-list-tabs" role="tablist">
            <button role="tab" aria-selected={!history} className={!history ? 'active' : ''} onClick={() => setHistory(false)}>
              On the road
            </button>
            <button role="tab" aria-selected={history} className={history ? 'active' : ''} onClick={() => setHistory(true)}>
              All runs
            </button>
          </div>
          {trips === null && !error && <p className="chat-empty-note">Loading…</p>}
          {error && <p className="chat-empty-note">Could not load: {error}</p>}
          {trips && !list.length && (
            <div className="chat-empty-note">
              <Ambulance size={34} />
              <p>{history ? 'No ambulance runs yet.' : 'No ambulance on the road.'}</p>
            </div>
          )}
          {list.map((t) => {
            const stale = !t.last || now - new Date(t.last.at).getTime() > STALE_MS;
            const live = t.status !== 'arrived' && t.status !== 'cancelled';
            return (
              <div key={t.id} className={`amb-card${t.id === selectedId ? ' active' : ''} pri-${t.priority}`} onClick={() => setSelectedId(t.id === selectedId ? null : t.id)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelectedId(t.id)}>
                <div className="amb-card-top">
                  <span className="amb-vehicle">
                    🚑 {t.vehicle}
                    {t.source === 'driver' && <span className="amb-src">driver started</span>}
                  </span>
                  <span className={`amb-status tone-${STATUS_TONE[t.status]}`}>{STATUS_LABEL[t.status]}</span>
                </div>
                <div className="amb-card-mid">
                  <div className="amb-eta">
                    <b>{t.etaMinutes != null && live ? `${t.etaMinutes} min` : '–'}</b>
                    <small>{t.distanceKm != null && live ? `${t.distanceKm} km ${t.status === 'to-hospital' ? 'to hospital' : 'to patient'}` : t.status === 'at-scene' ? 'at the patient' : ''}</small>
                  </div>
                  <div className="amb-card-info">
                    <span>{t.complaint}</span>
                    <small>
                      {[t.patientName, t.ageSex].filter(Boolean).join(' · ') || 'Patient details not given'} · <span className={`pri-tag pri-${t.priority}`}>{PRIORITY_LABEL[t.priority]}</span>
                    </small>
                    {(t.pickupLabel || t.pickupAddress) && <small>From: {[t.pickupAddress, t.pickupLabel].filter(Boolean).join(' · ')}</small>}
                    <small className={t.assignedTo ? 'amb-taken' : 'amb-untaken'}>{t.assignedTo ? `✓ ${t.assignedTo.name} took this case` : 'No doctor has taken this case yet'}</small>
                  </div>
                </div>
                <div className="amb-card-foot">
                  <span className={stale && live ? 'amb-stale' : ''}>
                    <Clock size={13} /> GPS {ago(now, t.last?.at)}
                  </span>
                  <span>
                    {t.driverName}
                    {t.driverPhone && (
                      <a href={`tel:${t.driverPhone}`} onClick={(e) => e.stopPropagation()} className="amb-call" aria-label={`Call ${t.driverName}`}>
                        <Phone size={13} />
                      </a>
                    )}
                  </span>
                </div>
              </div>
            );
          })}
        </aside>

        <section className="amb-main">
          <AmbulanceMap
            base={base}
            trips={list.filter((t) => t.status !== 'cancelled')}
            selected={selected}
            onSelect={setSelectedId}
            onPick={placingBase ? (lat, lng) => void saveBase(lat, lng) : undefined}
            height={460}
          />
          {selected && (
            <div className="amb-detail">
              <div className="amb-detail-head">
                <div>
                  <h3>
                    {selected.code} · {selected.vehicle}
                  </h3>
                  <p>
                    {selected.complaint}
                    {selected.pickupAddress ? ` · Pick-up: ${selected.pickupAddress}` : ''}
                  </p>
                </div>
                <div className="amb-detail-actions">
                  {selected.status === 'to-hospital' && (
                    <button className="btn-primary" onClick={() => void setStatus(selected, 'arrived')}>
                      Mark arrived
                    </button>
                  )}
                  {selected.status !== 'arrived' && selected.status !== 'cancelled' && (
                    <>
                      <button className="btn-outline-blue" onClick={() => void reissue(selected)}>
                        <Link2 size={15} /> Driver link
                      </button>
                      <button className="btn-secondary" onClick={() => void setStatus(selected, 'cancelled')}>
                        Cancel run
                      </button>
                    </>
                  )}
                </div>
              </div>
              <ol className="amb-timeline">
                {selected.events.map((e, i) => (
                  <li key={i}>
                    <span className={`amb-dot tone-${STATUS_TONE[e.status]}`} />
                    <b>{STATUS_LABEL[e.status]}</b>
                    <small>
                      {clock(e.at)} · {e.by === 'driver' ? 'driver' : e.by}
                    </small>
                  </li>
                ))}
              </ol>
              {!!selected.notifications?.length && (
                <p className="amb-er-note">
                  <MessageCircle size={13} /> WhatsApp:{' '}
                  {selected.notifications
                    .map((n) => `${n.phase === 'incoming' ? 'arriving' : 'dispatch'} → ${n.to.replace(/^91/, '')} ${n.status}${n.error ? ` (${n.error})` : ''}`)
                    .join(' · ')}
                </p>
              )}
              {selected.erExpectedId && <p className="amb-er-note">The ER has an expected-arrival card for this patient; its ETA follows the ambulance.</p>}
              {selected.last && (
                <p className="amb-er-note">
                  <Navigation size={13} /> Speed {selected.last.speedKmh ?? 0} km/h · accuracy ±{Math.round(selected.last.accuracy ?? 0)} m · updated {ago(now, selected.last.at)}
                </p>
              )}
            </div>
          )}
        </section>
      </div>

      {dispatching && (
        <DispatchDialog
          base={base}
          onClose={() => setDispatching(false)}
          onDone={(trip, token) => {
            setDispatching(false);
            setSelectedId(trip.id);
            setHistory(false);
            load();
            setLink({ trip, url: driverLink(trip.id, token) });
          }}
        />
      )}
      {link && <DriverLinkDialog trip={link.trip} url={link.url} onClose={() => setLink(null)} />}
    </div>
  );
};

const EMPTY: AmbulanceDispatchInput = { vehicle: '', driverName: '', driverPhone: '', patientName: '', callerPhone: '', complaint: '', ageSex: '', priority: 'urgent', pickupAddress: '' };

/** Dispatch: the vehicle and driver, what the emergency is, and where to pick up (click the map to mark it). */
const DispatchDialog: React.FC<{ base: AmbulanceBase | null; onClose: () => void; onDone: (trip: AmbulanceTrip, token: string) => void }> = ({ base, onClose, onDone }) => {
  const { showToast } = useApp();
  const [f, setF] = useState<AmbulanceDispatchInput>(EMPTY);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof AmbulanceDispatchInput>(k: K, v: AmbulanceDispatchInput[K]) => setF((x) => ({ ...x, [k]: v }));
  const pickupTrip = useMemo(
    () => (f.pickupLat != null && f.pickupLng != null ? ({ id: 'new', pickup: { lat: f.pickupLat, lng: f.pickupLng }, pickupAddress: f.pickupAddress ?? '' } as AmbulanceTrip) : null),
    [f.pickupLat, f.pickupLng, f.pickupAddress]
  );

  const submit = async () => {
    if (!f.vehicle.trim() || !f.driverName.trim() || !f.complaint.trim()) return showToast('Ambulance number, driver and emergency are needed.', 'warning');
    setSaving(true);
    try {
      const { trip, driverToken } = await ambulanceService.dispatch(f);
      onDone(trip, driverToken);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Dispatch ambulance" onClick={onClose}>
      <div className="modal-card amb-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Dispatch ambulance</h3>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="modal-body amb-form">
          <div className="amb-form-grid">
            <label>
              Ambulance number *
              <input className="input-field" placeholder="TN 09 AB 1234" value={f.vehicle} onChange={(e) => set('vehicle', e.target.value)} />
            </label>
            <label>
              Priority
              <select className="form-select" value={f.priority} onChange={(e) => set('priority', e.target.value as AmbulancePriority)}>
                <option value="critical">Critical</option>
                <option value="urgent">Urgent</option>
                <option value="normal">Normal</option>
              </select>
            </label>
            <label>
              Driver name *
              <input className="input-field" value={f.driverName} onChange={(e) => set('driverName', e.target.value)} />
            </label>
            <label>
              Driver mobile
              <input className="input-field" inputMode="tel" placeholder="98765 43210" value={f.driverPhone} onChange={(e) => set('driverPhone', e.target.value)} />
            </label>
            <label className="span-2">
              Emergency *
              <input className="input-field" placeholder="e.g. Chest pain since 30 min, road accident" value={f.complaint} onChange={(e) => set('complaint', e.target.value)} />
            </label>
            <label>
              Patient name
              <input className="input-field" value={f.patientName} onChange={(e) => set('patientName', e.target.value)} />
            </label>
            <label>
              Age / sex
              <input className="input-field" placeholder="58 M" value={f.ageSex} onChange={(e) => set('ageSex', e.target.value)} />
            </label>
            <label>
              Caller mobile
              <input className="input-field" inputMode="tel" value={f.callerPhone} onChange={(e) => set('callerPhone', e.target.value)} />
            </label>
            <label>
              Pick-up address
              <input className="input-field" placeholder="Street, landmark" value={f.pickupAddress} onChange={(e) => set('pickupAddress', e.target.value)} />
            </label>
          </div>
          <p className="amb-form-hint">
            <MapPin size={14} /> Click the map to mark the pick-up point (optional; it gives the ETA to the patient).
            {f.pickupLat != null && (
              <button className="text-link" onClick={() => setF((x) => ({ ...x, pickupLat: undefined, pickupLng: undefined }))}>
                Clear
              </button>
            )}
          </p>
          <AmbulanceMap base={base} trips={[]} selected={pickupTrip} onPick={(lat, lng) => setF((x) => ({ ...x, pickupLat: lat, pickupLng: lng }))} height={240} />
        </div>
        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={saving} onClick={() => void submit()}>
            <Send size={16} /> {saving ? 'Dispatching…' : 'Dispatch & get driver link'}
          </button>
        </div>
      </div>
    </div>
  );
};

/** The driver's link: QR to scan, copy, or send by WhatsApp / SMS. Shown once; a new one can be made later. */
const DriverLinkDialog: React.FC<{ trip: AmbulanceTrip; url: string; onClose: () => void }> = ({ trip, url, onClose }) => {
  const { showToast } = useApp();
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(url, { width: 220, margin: 1 }).then(setQr).catch(() => setQr(''));
  }, [url]);
  const text = `${trip.code} ${trip.vehicle}: ${trip.complaint}${trip.pickupAddress ? `, pick-up ${trip.pickupAddress}` : ''}. Open this link and tap Start sharing location: ${url}`;
  const phone = trip.driverPhone.replace(/\D/g, '');
  const wa = `https://wa.me/${phone.length === 10 ? `91${phone}` : phone}?text=${encodeURIComponent(text)}`;
  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Driver link" onClick={onClose}>
      <div className="modal-card amb-link-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Send the driver this link</h3>
          <button className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">
          <p className="amb-form-hint">
            {trip.driverName} opens it on their phone and taps <b>Start sharing location</b>. No login. It works for 24 hours.
          </p>
          <div className="amb-link-body">
            {qr ? <img src={qr} alt="QR code of the driver link" width={180} height={180} /> : <div className="amb-qr-empty" />}
            <div className="amb-link-actions">
              <code className="amb-link-url">{url}</code>
              <button
                className="btn-outline-blue"
                onClick={() =>
                  navigator.clipboard
                    .writeText(url)
                    .then(() => showToast('Link copied'))
                    .catch(() => showToast('Copy did not work; select the link instead.', 'error'))
                }
              >
                <Copy size={15} /> Copy link
              </button>
              {phone && (
                <>
                  <a className="btn-primary amb-wa" href={wa} target="_blank" rel="noreferrer">
                    <MessageCircle size={15} /> Send on WhatsApp
                  </a>
                  <a className="btn-outline-blue" href={`sms:${trip.driverPhone}?body=${encodeURIComponent(text)}`}>
                    <Send size={15} /> Send SMS
                  </a>
                </>
              )}
            </div>
          </div>
          {window.location.protocol !== 'https:' && window.location.hostname !== 'localhost' && (
            <p className="amb-notice small">
              <TriangleAlert size={15} /> Phones share GPS only on <b>https</b> pages. Open the app over https for drivers.
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
