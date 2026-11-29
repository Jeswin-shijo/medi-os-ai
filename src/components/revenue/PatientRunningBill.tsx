import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { useCoordinatorStream } from '../../hooks/useCoordinator';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CoordinatorEvent, RevenuePatientTotal } from '../../types';
import { formatRupees } from '../../utils/money';
import { balanceText, canReadRevenue, canSeeRevenueTotal, stageRevenueBill } from '../../utils/revenue';

interface Props {
  patientId: string;
  /** `section` is a block of its own (the ER panel); `line` is a single line for a card. */
  variant?: 'section' | 'line';
}

/**
 * One line for a patient: "Running bill ₹X · paid ₹Y · Balance due ₹Z". Admin, front desk, doctor and nurse see it
 * (GET /revenue/patients/:id/total); only admin and front desk get "Open bill". Pharmacist and lab get nothing.
 * Refreshes after a Revenue event.
 */
export const PatientRunningBill: React.FC<Props> = ({ patientId, variant = 'section' }) => {
  const { user, setActiveScreen } = useApp();
  const role = user?.role ?? '';
  const allowed = canSeeRevenueTotal(role);
  const [total, setTotal] = useState<RevenuePatientTotal | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [events, setEvents] = useState(0);
  const [manual, setManual] = useState(0);
  const [opening, setOpening] = useState(false);

  const onEvent = useCallback((e: CoordinatorEvent) => {
    if (e.from === 'revenue') setEvents((n) => n + 1);
  }, []);
  const { sync } = useCoordinatorStream({ onEvent });
  const version = sync + events + manual;

  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    const timer = window.setTimeout(
      () => {
        revenueService
          .patientTotal(patientId)
          .then((t) => {
            if (!alive) return;
            setTotal(t);
            setError(null);
          })
          .catch((err) => alive && setError(errorMessage(err)));
      },
      version === 0 ? 0 : 300
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [allowed, patientId, version]);

  if (!allowed) return null;

  const openBill = async () => {
    if (!total || opening) return;
    setOpening(true);
    try {
      const found = await revenueService.bills({ q: total.billNumber });
      stageRevenueBill(found.find((b) => b.number === total.billNumber)?._id);
      setActiveScreen('revenue-agent');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setOpening(false);
    }
  };

  const bal = total ? balanceText(total.balance, 'open') : null;
  const body = error ? (
    <span className="er-error" role="alert">
      {error}{' '}
      <button type="button" className="text-link" onClick={() => setManual((n) => n + 1)}>Try again</button>
    </span>
  ) : total === undefined ? (
    <span className="er-hint">Loading the bill…</span>
  ) : total === null ? (
    <span className="er-hint">No bill yet.</span>
  ) : (
    <>
      <span className="lpt-name">
        Running bill <strong>{formatRupees(total.charges)}</strong> · paid <strong>{formatRupees(total.payments)}</strong>
        {variant === 'section' && <span className="er-hint lpt-dose"> {total.billNumber}</span>}
      </span>
      {bal && <span className={`rev-balance rev-tone-${bal.tone}`}>{bal.text}</span>}
      {canReadRevenue(role) && (
        <button type="button" className="text-link" style={{ fontSize: 12, whiteSpace: 'nowrap' }} disabled={opening} onClick={() => void openBill()}>
          Open bill
        </button>
      )}
    </>
  );

  if (variant === 'line') return <div className="lpt-row rev-runline" aria-label="Running bill">{body}</div>;
  return (
    <section className="er-section" aria-label="Running bill">
      <div className="er-section-head">
        <h4 className="er-section-title">Bill</h4>
      </div>
      <div className="lpt-row rev-runline">{body}</div>
    </section>
  );
};
