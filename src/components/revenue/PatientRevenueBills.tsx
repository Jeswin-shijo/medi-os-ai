import React, { useCallback, useEffect, useState } from 'react';
import { useCoordinatorStream } from '../../hooks/useCoordinator';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CoordinatorEvent, RevenueBill } from '../../types';
import { displayDateTime } from '../../utils/clinicDate';
import { balanceText, BILL_KIND_LABEL } from '../../utils/revenue';
import { BillView } from './BillView';

const STATE_TONE: Record<string, string> = { open: 'blue', final: 'purple', settled: 'green' };

/** The Billing screen's Revenue bills for one patient: a short list and the chosen bill (the Revenue page's BillView). Desk only. */
export const PatientRevenueBills: React.FC<{ uhid?: string }> = ({ uhid }) => {
  const [bills, setBills] = useState<RevenueBill[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [events, setEvents] = useState(0);
  const [mine, setMine] = useState(0);

  const onEvent = useCallback((e: CoordinatorEvent) => {
    if (e.from === 'revenue') setEvents((n) => n + 1);
  }, []);
  const { sync } = useCoordinatorStream({ onEvent });
  const version = sync + events + mine;

  useEffect(() => {
    if (!uhid) return;
    let alive = true;
    revenueService
      .bills({ q: uhid })
      .then((all) => {
        if (!alive) return;
        // The search also matches names and bill numbers: keep only this patient's own bills.
        const own = all.filter((b) => b.patientUhid === uhid);
        setBills(own);
        setSelected((cur) => (cur && own.some((b) => b._id === cur) ? cur : own[0]?._id ?? null));
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [uhid, version]);

  if (!uhid) {
    return (
      <section className="medios-card bagent-card" aria-label="Running bills">
        <h3 className="card-title">Running bills</h3>
        <p className="data-empty">Choose a patient to see their bills.</p>
      </section>
    );
  }

  return (
    <section className="medios-card bagent-card" aria-label="Running bills">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Running bills</h3>
          <span className="bagent-hint">Kept by the Revenue Agent: charges, deposits, payments and the final bill.</span>
        </div>
        {bills && <span className="status-pill sm blue">{bills.length} bill{bills.length === 1 ? '' : 's'}</span>}
      </div>
      {error ? (
        <p className="data-empty" role="alert">
          {error}{' '}
          <button type="button" className="btn-secondary btn-sm" onClick={() => setMine((n) => n + 1)}>Try again</button>
        </p>
      ) : !bills ? (
        <p className="data-empty">Loading the bills…</p>
      ) : bills.length === 0 ? (
        <p className="data-empty">No running bill for this patient yet.</p>
      ) : (
        <>
          <ul className="rev-pbills" aria-label="This patient's bills">
            {bills.map((b) => {
              const bal = balanceText(b.totals.balance, b.state);
              return (
                <li key={b._id}>
                  <button type="button" className={`rev-pbill${selected === b._id ? ' is-selected' : ''}`} aria-pressed={selected === b._id} onClick={() => setSelected(b._id)}>
                    <span className="rev-pbill-num">{b.number}</span>
                    <span className="er-sub">{BILL_KIND_LABEL[b.kind] ?? b.kind} · {displayDateTime(new Date(b.openedAt))}</span>
                    <span className="rev-pbill-tags">
                      <span className={`status-pill sm ${STATE_TONE[b.state] ?? 'gray'}`}>{b.state === 'final' ? 'Final' : b.state === 'settled' ? 'Settled' : 'Open'}</span>
                      <span className={`rev-tone-${bal.tone}`}>{bal.text}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {selected && <BillView key={selected} billId={selected} version={version} onChanged={() => setMine((n) => n + 1)} />}
        </>
      )}
    </section>
  );
};
