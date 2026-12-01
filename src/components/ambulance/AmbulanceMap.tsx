import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { AmbulanceBase, AmbulanceTrip } from '../../types';

interface Props {
  base: AmbulanceBase | null;
  trips: AmbulanceTrip[];
  /** The trip whose route and pick-up are drawn, and which the map follows. */
  selected: AmbulanceTrip | null;
  onSelect?: (id: string) => void;
  /** Click on the map to choose a point (setting the hospital, or a pick-up). */
  onPick?: (lat: number, lng: number) => void;
  height?: number | string;
}

const icon = (html: string, cls: string) => L.divIcon({ html, className: `amb-pin ${cls}`, iconSize: [36, 36], iconAnchor: [18, 18] });
const HOSPITAL = icon('🏥', 'amb-pin-hospital');
const PICKUP = icon('📍', 'amb-pin-pickup');
const ambIcon = (selected: boolean, stale: boolean) => icon('🚑', `amb-pin-amb${selected ? ' is-selected' : ''}${stale ? ' is-stale' : ''}`);

/** Nagercoil, when the hospital location is not set yet. */
const FALLBACK: L.LatLngExpression = [8.1833, 77.4119];
/** A position older than this is drawn faded: the phone may have lost signal. */
export const STALE_MS = 60_000;

/**
 * The live map (OpenStreetMap tiles through Leaflet): the hospital, every ambulance on the road, and the chosen run's
 * route and pick-up point. It follows the chosen ambulance as it moves.
 */
export const AmbulanceMap: React.FC<Props> = ({ base, trips, selected, onSelect, onPick, height = 460 }) => {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const fittedFor = useRef<string | null>(null);
  const pickRef = useRef(onPick);
  const selectRef = useRef(onSelect);
  useEffect(() => {
    pickRef.current = onPick;
    selectRef.current = onSelect;
  }, [onPick, onSelect]);

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, { zoomControl: true, attributionControl: true }).setView(FALLBACK, 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    m.on('click', (e: L.LeafletMouseEvent) => pickRef.current?.(e.latlng.lat, e.latlng.lng));
    map.current = m;
    // The container may size after mount (tabs, grid); let Leaflet measure again.
    const t = window.setTimeout(() => m.invalidateSize(), 200);
    return () => {
      window.clearTimeout(t);
      m.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const points: L.LatLngExpression[] = [];
    if (base?.lat != null && base.lng != null) {
      L.marker([base.lat, base.lng], { icon: HOSPITAL, title: base.label || 'Hospital', zIndexOffset: 100 }).bindTooltip(base.label || 'Hospital').addTo(g);
      points.push([base.lat, base.lng]);
    }
    if (selected?.track && selected.track.length > 1) {
      L.polyline(
        selected.track.map((p) => [p.lat, p.lng] as L.LatLngTuple),
        { color: '#3b82f6', weight: 5, opacity: 0.85 }
      ).addTo(g);
    }
    if (selected?.pickup) {
      L.marker([selected.pickup.lat, selected.pickup.lng], { icon: PICKUP, title: 'Pick-up' }).bindTooltip(selected.pickupAddress || 'Pick-up').addTo(g);
      points.push([selected.pickup.lat, selected.pickup.lng]);
    }
    const now = Date.now();
    for (const t of trips) {
      if (!t.last) continue;
      const isSel = t.id === selected?.id;
      const stale = now - new Date(t.last.at).getTime() > STALE_MS;
      const mk = L.marker([t.last.lat, t.last.lng], { icon: ambIcon(isSel, stale), zIndexOffset: isSel ? 500 : 200, title: t.vehicle })
        .bindTooltip(`${t.vehicle} · ${t.status === 'arrived' ? 'arrived' : t.etaMinutes != null ? `${t.etaMinutes} min` : t.status.replace('-', ' ')}`, { permanent: isSel, direction: 'top', offset: [0, -16] })
        .addTo(g);
      mk.on('click', () => selectRef.current?.(t.id));
      if (isSel || !selected) points.push([t.last.lat, t.last.lng]);
    }
    // Fit once per chosen run; afterwards just keep the ambulance in view as it moves.
    const key = selected?.id ?? 'all';
    if (fittedFor.current !== key && points.length) {
      fittedFor.current = key;
      if (points.length === 1) m.setView(points[0], 15);
      else m.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 16 });
    } else if (selected?.last && !m.getBounds().pad(-0.15).contains([selected.last.lat, selected.last.lng])) {
      m.panTo([selected.last.lat, selected.last.lng]);
    }
  }, [base, trips, selected]);

  return <div ref={el} className="amb-map" style={{ height }} role="application" aria-label="Ambulance map" />;
};
