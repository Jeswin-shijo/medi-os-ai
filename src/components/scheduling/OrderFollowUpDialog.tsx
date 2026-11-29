import React, { useEffect, useId, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SchedulingCatalogue, SchedulingDoctor } from '../../types';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';
import { PatientPicker, type PatientLite } from './PatientPicker';

type FollowUpResult = Awaited<ReturnType<typeof schedulingService.orderFollowUp>>;

interface OrderFollowUpDialogProps {
  initialPatient?: PatientLite;
  /** The patient cannot be changed (opened from a patient's own row or visit). */
  lockPatient?: boolean;
  /** Book into this existing follow-up row instead of creating another. */
  followUpId?: string;
  onClose(): void;
  onDone(result: FollowUpResult): void;
}

const NOTE_MAX = 300;

/** Order a follow-up visit in N days with a doctor or a department; the agent books the first free slot or waitlists. */
export const OrderFollowUpDialog: React.FC<OrderFollowUpDialogProps> = ({ initialPatient, lockPatient, followUpId, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [catalogue, setCatalogue] = useState<SchedulingCatalogue | null>(null);
  const [doctors, setDoctors] = useState<SchedulingDoctor[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [patient, setPatient] = useState<PatientLite | null>(initialPatient ?? null);
  const [doctorId, setDoctorId] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [days, setDays] = useState('7');
  const [note, setNote] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([schedulingService.catalogue(), schedulingService.doctors({ activeOnly: true })])
      .then(([c, d]) => {
        if (!alive) return;
        setCatalogue(c);
        setDoctors(d);
        setLoadError(null);
      })
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [tries]);

  const n = Number(days);
  const daysOk = Number.isInteger(n) && n >= 1 && n <= 365;
  const ready = !!patient && daysOk && (!!doctorId || !!departmentCode);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !ready) return;
    const result = await run('save', () =>
      schedulingService.orderFollowUp({
        patientId: patient.id,
        inDays: n,
        ...(followUpId ? { followUpId } : {}),
        ...(doctorId ? { doctorId } : { departmentCode }),
        ...(note.trim() ? { note: note.trim() } : {})
      })
    );
    if (result) {
      onDone(result);
      onClose();
    }
  };

  return (
    <LabDialogShell title="Order follow-up" icon={<CalendarClock size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="modal-body" style={{ overflowY: 'auto' }}>
          {loadError ? (
            <div role="alert" className="data-empty">
              <p>{loadError}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((x) => x + 1)}>
                Try again
              </button>
            </div>
          ) : !catalogue ? (
            <p className="data-empty" role="status">
              Loading doctors…
            </p>
          ) : (
            <>
              <PatientPicker patient={patient} onChange={setPatient} locked={lockPatient && !!initialPatient} />
              <div className="cols-2" style={{ gap: 12 }}>
                <div>
                  <label className="form-label" htmlFor={`${uid}-doc`}>
                    Doctor
                  </label>
                  <select id={`${uid}-doc`} className="form-select" value={doctorId} onChange={(e) => setDoctorId(e.target.value)}>
                    <option value="">Any doctor of the department</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="form-label" htmlFor={`${uid}-dept`}>
                    Department{doctorId ? '' : ' *'}
                  </label>
                  <select id={`${uid}-dept`} className="form-select" value={departmentCode} disabled={!!doctorId} onChange={(e) => setDepartmentCode(e.target.value)}>
                    <option value="">{doctorId ? 'Set by the doctor' : 'Choose a department'}</option>
                    {catalogue.departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="form-label" htmlFor={`${uid}-days`}>
                  In how many days *
                </label>
                <input id={`${uid}-days`} type="number" min={1} max={365} step={1} className="input-field" style={{ maxWidth: 140 }} value={days} onChange={(e) => setDays(e.target.value)} aria-invalid={!daysOk} />
                {!daysOk && <span className="er-sub lab-block">Enter a whole number from 1 to 365.</span>}
              </div>
              <div>
                <label className="form-label" htmlFor={`${uid}-note`}>
                  Note
                </label>
                <input id={`${uid}-note`} type="text" className="input-field" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Review blood pressure" />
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
            {busy ? 'Ordering…' : 'Order follow-up'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
