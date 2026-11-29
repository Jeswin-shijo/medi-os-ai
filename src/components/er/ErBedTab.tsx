import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { bedRequestService, bedService } from '../../services';
import { errorMessage } from '../../services/api';
import type { BedRequest, ErBoard, ErVisit, TypeRow } from '../../types';
import { REQUEST_STATE_META, TONE_PILL, meterTone } from '../../utils/beds';
import { COLOUR_LABEL, durationText, minutesSince } from '../../utils/er';
import { MeterBar } from '../beds/charts/MeterBar';

interface ErBedTabProps {
  board: ErBoard | null;
  /** Refetch the bed requests and units with it. */
  refreshKey: number;
  onOpen(visit: ErVisit): void;
  onOpenBedAgent(): void;
}

/** Bed Allocation: ER patients the doctor decided to admit, what the Bed Agent is doing for each, and the free beds by unit. */
export const ErBedTab: React.FC<ErBedTabProps> = ({ board, refreshKey, onOpen, onOpenBedAgent }) => {
  const [requests, setRequests] = useState<BedRequest[] | null>(null);
  const [units, setUnits] = useState<TypeRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    let alive = true;
    Promise.all([bedRequestService.list({ type: 'admission' }), bedService.overview()])
      .then(([r, o]) => {
        if (!alive) return;
        setRequests(r.filter((x) => x.open));
        setUnits(o.byType);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const waiting = (board?.visits ?? []).filter((v) => v.status === 'waiting-bed').sort((a, b) => (a.disposition?.at ?? a.arrivedAt).localeCompare(b.disposition?.at ?? b.arrivedAt));
  const requestOf = (v: ErVisit) => requests?.find((r) => r.patientId === v.patientId);

  return (
    <div className="bagent-overview er-body">
      <section className="medios-card bagent-card er-card" aria-label="ER patients waiting for a bed">
        <div className="card-header-row">
          <h3 className="card-title">Waiting for a bed ({waiting.length})</h3>
          <button type="button" className="text-link er-link-icon" onClick={onOpenBedAgent}>
            Open the Bed Agent <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
        {error && <p className="data-empty" role="alert">{requests ? `Showing the last figures loaded. ${error}` : error}</p>}
        {!board ? (
          <p className="data-empty">Loading…</p>
        ) : waiting.length === 0 ? (
          <p className="data-empty">Nobody in the ER is waiting for a bed. Admit on a visit hands the patient to the Bed Agent.</p>
        ) : (
          <div className="table-scroll er-bed-scroll">
            <table className="data-table er-bed-table">
              <thead>
                <tr>
                  <th scope="col">Patient</th>
                  <th scope="col">Triage</th>
                  <th scope="col">Waiting</th>
                  <th scope="col">Bed request</th>
                  <th scope="col">Bed</th>
                </tr>
              </thead>
              <tbody>
                {waiting.map((v) => {
                  const r = requestOf(v);
                  const meta = r ? REQUEST_STATE_META[r.state] : null;
                  return (
                    <tr key={v.id}>
                      <td>
                        <button type="button" className="er-select" onClick={() => onOpen(v)}>
                          <span className="er-name">{v.patientName}</span>
                          <span className="er-sub">
                            {v.patientUhid}
                            {v.bayName ? ` · ${v.bayName}` : ''}
                          </span>
                        </button>
                      </td>
                      <td>{v.colour ? <span className={`tri-tag is-${v.colour}`}>{COLOUR_LABEL[v.colour]}</span> : '—'}</td>
                      <td className="er-time">{durationText(minutesSince(v.disposition?.at ?? v.arrivedAt, now))}</td>
                      <td>
                        {meta && r ? (
                          <span className="er-bed-state">
                            <span className={`status-pill sm ${TONE_PILL[meta.tone]}`}>{meta.label}</span>
                            {r.stateReason && <span className="er-sub">{r.stateReason}</span>}
                          </span>
                        ) : requests ? (
                          <span className="er-sub">No open request found</span>
                        ) : (
                          '…'
                        )}
                      </td>
                      <td>{r?.assignedBedLabel ?? '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="medios-card bagent-card er-card" aria-label="Free beds by unit">
        <div className="card-header-row">
          <h3 className="card-title">Free beds by unit</h3>
          <span className="bagent-hint">From the Bed Agent, live</span>
        </div>
        {!units ? (
          <p className="data-empty">{error ?? 'Loading…'}</p>
        ) : (
          <ul className="er-units">
            {units.map((u) => (
              <li key={u.type} className={`er-unit is-${meterTone(u.occupied, u.total)}`}>
                <span className="er-unit-name">{u.label}</span>
                <span className="er-unit-free">
                  <strong>{u.free}</strong> free of {u.total}
                </span>
                <MeterBar value={u.occupied} max={u.total} label={`${u.label}: ${u.occupied} of ${u.total} occupied`} />
                <span className="er-sub">
                  {u.cleaning ? `${u.cleaning} cleaning` : 'None cleaning'}
                  {u.blocked ? ` · ${u.blocked} blocked` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
