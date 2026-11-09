import React, { useEffect, useState } from 'react';
import { useDischargeVersion } from '../../hooks/useDischarge';
import { bedRequestService } from '../../services';
import { errorMessage } from '../../services/api';
import type { BedRequest, BoardWard, LeavingSoonBed, RoomClass, WardType } from '../../types';
import { roomClassLabel } from '../../utils/beds';
import { leavingAt } from '../../utils/discharge';

/** Discharge and bed changes settle for this long before the list reloads; a burst of events costs one request. */
const RELOAD_MS = 400;

const classLabel = (type: WardType): string => (type === 'isolation' ? 'Isolation room' : roomClassLabel(type));

/**
 * The classes the bed rules fall back to, in order, when the requested one has nothing free: a copy of the backend's
 * NEAREST_CLASSES (src/modules/beds/rules.ts). Only these count as "another class": a ward a need decides (ICU for a
 * ventilator, an isolation room, the paediatric or maternity ward) is the right class for that request, not a fallback.
 */
const NEAREST_CLASSES: Record<RoomClass, readonly RoomClass[]> = {
  general: ['twin', 'private', 'deluxe'],
  twin: ['private', 'general', 'deluxe'],
  private: ['deluxe', 'twin'],
  deluxe: ['private'],
  hdu: ['icu'],
  icu: [],
  maternity: [],
  paediatric: [],
  emergency: []
};

interface LeavingSoonBedsProps {
  /** A waiting request (the list is empty for any other state). */
  request: BedRequest;
  /** The board's wards, to say when a listed bed is in a fallback class rather than the one asked for. */
  wards?: BoardWard[];
}

/**
 * For a request waiting for a bed: the beds whose patient has a discharge order and that the fixed rules would offer
 * once free, soonest first (GET /beds/requests/:id/leaving-soon). Nothing is held; the times are the planned leaving
 * times on the clinic clock, shown and never counted down. The rules may fall back to the nearest class when the
 * requested one has nothing free, so a bed in one of those fallback classes says so.
 */
export const LeavingSoonBeds: React.FC<LeavingSoonBedsProps> = ({ request, wards }) => {
  const version = useDischargeVersion();
  const [beds, setBeds] = useState<LeavingSoonBed[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(
      () => {
        bedRequestService
          .leavingSoon(request.id)
          .then((next) => {
            if (!alive) return;
            setBeds(next);
            setError(null);
          })
          .catch((err) => alive && setError(errorMessage(err)));
      },
      version === 0 && tries === 0 ? 0 : RELOAD_MS
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [request.id, request.stateSince, version, tries]);

  const typeOf = new Map((wards ?? []).map((w) => [w.name, w.type]));
  return (
    <>
      <h4 className="rd-h">Beds leaving soon</h4>
      {error && !beds ? (
        <p className="er-error" role="alert">
          {error}{' '}
          <button type="button" className="text-link" onClick={() => setTries((n) => n + 1)}>
            Try again
          </button>
        </p>
      ) : !beds ? (
        <p className="bagent-hint">Loading…</p>
      ) : beds.length === 0 ? (
        <p className="bagent-hint">No bed that suits this request has a discharge order yet.</p>
      ) : (
        <>
          <ol className="rd-cands" aria-label="Beds whose patient has a discharge order">
            {beds.map((b) => {
              const type = typeOf.get(b.wardName);
              const other = type && type !== request.roomClass && (NEAREST_CLASSES[request.roomClass] as readonly WardType[]).includes(type) ? type : null;
              return (
                <li key={b.bedId}>
                  <span className="rd-cand-bed">{b.bedLabel}</span>
                  <span className="rd-cand-score">Leaving {leavingAt(b.plannedAt)}</span>
                  <span className="rd-cand-why">
                    {b.wardName}
                    {other && <span className="status-pill sm gray lab-tag">Other class: {classLabel(other)}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="bagent-hint">Nothing is held: the Bed Agent places the patient once a bed is free and cleaned.</p>
        </>
      )}
    </>
  );
};
