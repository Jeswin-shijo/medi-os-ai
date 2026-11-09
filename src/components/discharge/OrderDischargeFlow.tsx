import React, { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DischargePatientLine } from '../../types';
import { LabDialogShell } from '../lab/LabDialogShell';
import type { PatientLite } from '../scheduling/PatientPicker';
import { OrderDischargeDialog } from './OrderDischargeDialog';
import { useOpenDischarge } from './useOpenDischarge';

/** A plan read slower than this shows "Finding the discharge plan…"; a quick one goes straight to the order dialog. */
const SLOW_MS = 300;

interface OrderDischargeFlowProps {
  patient: PatientLite;
  onClose(): void;
}

/**
 * "Order discharge" from the Patients screen: finds the patient's discharge plan (GET /discharge/patients/:id/line),
 * then opens the Discharge page's own order dialog. A patient with no plan in progress, or whose order is already
 * open, gets a plain note with Open discharge instead; the order route's own refusal (a 409, say) shows in the dialog.
 * A slow read shows "Finding the discharge plan…" meanwhile.
 */
export const OrderDischargeFlow: React.FC<OrderDischargeFlowProps> = ({ patient, onClose }) => {
  const { showToast } = useApp();
  const openDischarge = useOpenDischarge();
  /** undefined while the plan is found; null with no plan in progress. */
  const [line, setLine] = useState<DischargePatientLine | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), SLOW_MS);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    dischargeService
      .patientLine(patient.id)
      .then((next) => {
        if (!alive) return;
        setLine(next);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [patient.id, tries]);

  if (line && !line.orderId) {
    return (
      <OrderDischargeDialog
        planId={line.planId}
        patient={patient}
        onClose={onClose}
        onDone={(detail) => showToast(`Discharge ordered for ${detail.plan.patient.name}. The checklist is on the Discharge page.`, 'success')}
      />
    );
  }

  const icon = <LogOut size={18} color="var(--blue-text)" aria-hidden="true" />;
  if (line === undefined && !error) {
    // A quick read shows nothing first, so no dialog flashes up before the order dialog; a slow one says it is working.
    if (!slow) return null;
    return (
      <LabDialogShell title="Order discharge" icon={icon} busy={false} onClose={onClose}>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--fs-sm)' }} role="status">
            Finding {patient.name}&apos;s discharge plan…
          </p>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </LabDialogShell>
    );
  }
  const text = error
    ? `The discharge plan could not be loaded: ${error}`
    : line
      ? `A discharge order is already open for ${patient.name}: ${line.done} of ${line.required} done. Follow it on the Discharge page.`
      : `${patient.name} has no discharge plan in progress. A plan opens when the patient is given a bed.`;
  return (
    <LabDialogShell title="Order discharge" icon={icon} busy={false} onClose={onClose}>
      <div className="modal-body">
        <p style={{ fontSize: 'var(--fs-sm)' }} role={error ? 'alert' : 'status'}>
          {text}
        </p>
      </div>
      <div className="modal-footer">
        {error && (
          <button type="button" className="btn-secondary" onClick={() => { setError(null); setTries((n) => n + 1); }}>
            Try again
          </button>
        )}
        <button type="button" className={line ? 'btn-secondary' : 'btn-primary'} onClick={onClose}>
          Close
        </button>
        {line && (
          <button type="button" className="btn-primary" onClick={() => { onClose(); openDischarge(line.planId); }}>
            Open discharge
          </button>
        )}
      </div>
    </LabDialogShell>
  );
};
