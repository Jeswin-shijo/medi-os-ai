import React, { useEffect, useId, useState } from 'react';
import { Stethoscope } from 'lucide-react';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SchedulingCatalogue, SchedulingConsult, SchedulingPriority } from '../../types';
import { PRIORITY_LABEL } from '../../utils/scheduling';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';
import { PatientPicker, type PatientLite } from './PatientPicker';

const PRIORITIES: SchedulingPriority[] = ['routine', 'urgent', 'stat'];
const REASON_MAX = 500;

interface RequestConsultDialogProps {
  initialPatient?: PatientLite;
  /** The patient cannot be changed (opened from a patient's own screen). */
  lockPatient?: boolean;
  onClose(): void;
  onDone(consult: SchedulingConsult): void;
}

/** Ask another department for a doctor's opinion; the on-call doctor (or the duty doctor) is paged. */
export const RequestConsultDialog: React.FC<RequestConsultDialogProps> = ({ initialPatient, lockPatient, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [catalogue, setCatalogue] = useState<SchedulingCatalogue | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [patient, setPatient] = useState<PatientLite | null>(initialPatient ?? null);
  const [departmentCode, setDepartmentCode] = useState('');
  const [priority, setPriority] = useState<SchedulingPriority>('routine');
  const [reason, setReason] = useState('');

  useEffect(() => {
    let alive = true;
    schedulingService
      .catalogue()
      .then((c) => {
        if (!alive) return;
        setCatalogue(c);
        setLoadError(null);
      })
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [tries]);

  const ready = !!patient && !!departmentCode && reason.trim().length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !ready) return;
    const consult = await run('save', () => schedulingService.requestConsult({ patientId: patient.id, departmentCode, priority, reason: reason.trim() }));
    if (consult) {
      onDone(consult);
      onClose();
    }
  };

  return (
    <LabDialogShell title="Request consult" icon={<Stethoscope size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="modal-body" style={{ overflowY: 'auto' }}>
          {loadError ? (
            <div role="alert" className="data-empty">
              <p>{loadError}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
                Try again
              </button>
            </div>
          ) : !catalogue ? (
            <p className="data-empty" role="status">
              Loading departments…
            </p>
          ) : (
            <>
              <PatientPicker patient={patient} onChange={setPatient} locked={lockPatient && !!initialPatient} />
              <div className="cols-2" style={{ gap: 12 }}>
                <div>
                  <label className="form-label" htmlFor={`${uid}-dept`}>
                    Department *
                  </label>
                  <select id={`${uid}-dept`} className="form-select" value={departmentCode} onChange={(e) => setDepartmentCode(e.target.value)}>
                    <option value="" disabled>
                      Choose a department
                    </option>
                    {catalogue.departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <span className="form-label" id={`${uid}-prio`}>
                    Priority *
                  </span>
                  <div role="radiogroup" aria-labelledby={`${uid}-prio`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {PRIORITIES.map((p) => (
                      <button key={p} type="button" role="radio" aria-checked={priority === p} className={`chip-btn${priority === p ? ' active' : ''}`} onClick={() => setPriority(p)}>
                        {PRIORITY_LABEL[p]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <div>
                <label className="form-label" htmlFor={`${uid}-reason`}>
                  Reason *
                </label>
                <textarea
                  id={`${uid}-reason`}
                  className="input-field"
                  rows={3}
                  maxLength={REASON_MAX}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="What do you want the specialist to look at?"
                />
                <span className="er-sub lab-block" style={{ textAlign: 'right' }}>
                  {reason.length}/{REASON_MAX}
                </span>
              </div>
              {error && (
                <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
                  {error}
                </p>
              )}
            </>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!ready || busy !== null}>
            {busy ? 'Paging…' : 'Request consult'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
