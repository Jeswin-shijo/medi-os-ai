import React, { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { useDischargeVersion } from '../../hooks/useDischarge';
import { dischargeService } from '../../services';
import { ApiError, errorMessage } from '../../services/api';
import type { BoardBed, DischargeDetail } from '../../types';
import { KIND_LABEL, canOrderDischarge, canReadDischarge, leavingAt } from '../../utils/discharge';
import { OrderDischargeDialog } from './OrderDischargeDialog';
import { useOpenDischarge } from './useOpenDischarge';

/** Discharge changes settle for this long before the line reloads; a burst of events costs one request. */
const RELOAD_MS = 300;

export interface BedDischargeParts {
  /** A `<dt>`/`<dd>` pair for the patient facts while a discharge order is open: "5 of 7 done · leaving ~10:30 AM", with Open discharge. */
  facts: React.ReactNode;
  /** Order discharge: a doctor or an admin, on a real patient whose plan has no order. */
  action: React.ReactNode;
  /** The order dialog while it is open. */
  dialog: React.ReactNode;
}

/**
 * The bed panel's discharge pieces for a real occupant: the checklist line (GET /discharge/admissions/:admissionId),
 * reloaded on every event that can change it, and the doctor's Order discharge, which opens the Discharge page's own
 * order dialog. A sample occupant, or a role that cannot read discharges, gets nothing. The route answers 404 for an
 * admission with no plan: that is "no discharge plan", never an error.
 */
export function useBedDischarge(bed: BoardBed, role: string, onChanged: () => void): BedDischargeParts {
  const { showToast } = useApp();
  const openDischarge = useOpenDischarge();
  const version = useDischargeVersion();
  const patient = bed.state === 'occupied' && bed.patient && !bed.patient.sample ? bed.patient : undefined;
  const admissionId = patient?.admissionId ?? '';
  const enabled = !!admissionId && canReadDischarge(role);
  // An order given or cancelled elsewhere also reloads the board: the line follows the bed's own leaving fields too.
  const leavingKey = patient?.leaving ? `${patient.leaving.orderId}:${patient.leaving.ready}` : '';
  /** The detail as loaded for this admission; `detail` null when it has no plan. */
  const [loaded, setLoaded] = useState<{ admissionId: string; detail: DischargeDetail | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  /** The plan the order dialog was opened for: the dialog shows only while the bed still holds that plan's stay. */
  const [orderingPlan, setOrderingPlan] = useState<string | null>(null);
  // After ordering here, focus goes to the new Open discharge (the Order discharge button that opened the dialog is gone).
  const openRef = useRef<HTMLButtonElement>(null);
  const focusOpen = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const timer = window.setTimeout(
      () => {
        dischargeService
          .byAdmission(admissionId)
          .then((detail) => {
            if (!alive) return;
            setLoaded({ admissionId, detail });
            setError(null);
          })
          .catch((err) => {
            if (!alive) return;
            if (err instanceof ApiError && err.status === 404) {
              setLoaded({ admissionId, detail: null });
              setError(null);
            } else setError(errorMessage(err));
          });
      },
      version === 0 && tries === 0 ? 0 : RELOAD_MS
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [enabled, admissionId, leavingKey, version, tries]);

  const detail = enabled && loaded?.admissionId === admissionId ? loaded.detail : null;
  // Runs after the dialog's own cleanup, which hands focus back to its (now removed) opener.
  useEffect(() => {
    if (!focusOpen.current || !openRef.current) return;
    focusOpen.current = false;
    openRef.current.focus();
  }, [detail]);
  const order = detail?.order && (detail.order.state === 'ordered' || detail.order.state === 'ready') ? detail.order : undefined;

  let facts: React.ReactNode = null;
  if (enabled && error && !order) {
    facts = (
      <>
        <dt>Discharge</dt>
        <dd>
          <span className="er-error" role="alert">
            {error}
          </span>{' '}
          <button type="button" className="text-link" onClick={() => setTries((n) => n + 1)}>
            Try again
          </button>
        </dd>
      </>
    );
  } else if (detail && order) {
    const kind = order.kind === 'home' ? '' : `${KIND_LABEL[order.kind]} · `;
    facts = (
      <>
        <dt>Discharge</dt>
        <dd className="bed-discharge">
          <span>
            {kind}
            {order.done} of {order.required} done
            {order.kind !== 'died' && ` · leaving ${leavingAt(order.plannedLeaveAt)}`}
          </span>
          {order.state === 'ready' && <span className="status-pill sm green">Ready to leave</span>}
          <button ref={openRef} type="button" className="text-link" aria-label={`Open discharge for ${detail.plan.patient.name}`} onClick={() => openDischarge(detail.plan.id)}>
            Open discharge
          </button>
        </dd>
      </>
    );
  }

  const action =
    detail && !order && detail.plan.state !== 'completed' && canOrderDischarge(role) ? (
      <button type="button" className="btn-primary btn-sm" onClick={() => setOrderingPlan(detail.plan.id)}>
        <LogOut size={13} aria-hidden="true" /> Order discharge
      </button>
    ) : null;

  const dialog =
    detail && orderingPlan === detail.plan.id ? (
      <OrderDischargeDialog
        planId={detail.plan.id}
        patient={detail.plan.patient}
        onClose={() => setOrderingPlan(null)}
        onDone={(next) => {
          // R48: the route answers with the plan's checklist, so the line shows it at once; the board reloads for the marker.
          setLoaded({ admissionId, detail: next });
          focusOpen.current = true;
          showToast(`Discharge ordered for ${next.plan.patient.name}.`, 'success');
          onChanged();
        }}
      />
    ) : null;

  return { facts, action, dialog };
}
