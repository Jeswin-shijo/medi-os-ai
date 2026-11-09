import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { useDischargeVersion } from '../../hooks/useDischarge';
import { dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DischargePatientLine } from '../../types';
import { KIND_LABEL, STATUS_LABEL, STATUS_PILL, canReadDischarge, leavingAt } from '../../utils/discharge';
import { useOpenDischarge } from './useOpenDischarge';

/** Discharge changes settle for this long before the line reloads; a burst of events costs one request. */
const RELOAD_MS = 300;

interface Props {
  patientId: string;
  /** The box around the line (the Patients card style); nothing is drawn while there is no plan in progress. */
  boxStyle?: React.CSSProperties;
}

/**
 * One line for a patient: "Discharge 5 of 7 done · leaving ~10:30 AM", the shown status and Open discharge
 * (GET /discharge/patients/:patientId/line). The route answers null with no plan in progress: then nothing shows.
 * Admin, doctor, nurse and front desk see it; pharmacist and lab get nothing. Refreshes after every event that can
 * change a checklist.
 */
export const PatientDischargeLine: React.FC<Props> = ({ patientId, boxStyle }) => {
  const { user } = useApp();
  const allowed = canReadDischarge(user?.role ?? '');
  const openDischarge = useOpenDischarge();
  const version = useDischargeVersion();
  /** The line as loaded for this patient; `line` null with no plan in progress. */
  const [loaded, setLoaded] = useState<{ patientId: string; line: DischargePatientLine | null } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    const timer = window.setTimeout(
      () => {
        dischargeService
          .patientLine(patientId)
          .then((line) => {
            if (!alive) return;
            setLoaded({ patientId, line });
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
  }, [allowed, patientId, version, tries]);

  if (!allowed) return null;
  const line = loaded?.patientId === patientId ? loaded.line : null;

  let body: React.ReactNode;
  if (error && !line) {
    body = (
      <span className="er-error" role="alert">
        Discharge: {error}{' '}
        <button type="button" className="text-link" onClick={() => setTries((n) => n + 1)}>
          Try again
        </button>
      </span>
    );
  } else if (!line) {
    return null;
  } else {
    const ordered = !!line.orderId;
    const kind = line.kind && line.kind !== 'home' ? ` (${KIND_LABEL[line.kind]})` : '';
    body = (
      <>
        <span className="lpt-name">
          Discharge{kind}{' '}
          {ordered ? (
            <>
              <strong>
                {line.done} of {line.required} done
              </strong>
              {line.plannedLeaveAt && line.kind !== 'died' && ` · leaving ${leavingAt(line.plannedLeaveAt)}`}
            </>
          ) : (
            <span className="er-hint">no order yet</span>
          )}
        </span>
        <span className={`status-pill sm ${STATUS_PILL[line.status]}`}>{STATUS_LABEL[line.status]}</span>
        <button type="button" className="text-link" style={{ fontSize: 12, whiteSpace: 'nowrap' }} onClick={() => openDischarge(line.planId)}>
          Open discharge
        </button>
      </>
    );
  }
  return (
    <div style={boxStyle}>
      <div className="lpt-row rev-runline" aria-label="Discharge">
        {body}
      </div>
    </div>
  );
};
