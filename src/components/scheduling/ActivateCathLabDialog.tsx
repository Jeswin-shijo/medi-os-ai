import React, { useState } from 'react';
import { Siren } from 'lucide-react';
import { schedulingService } from '../../services';
import type { SchedulingProcedure } from '../../types';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';
import { PatientPicker, type PatientLite } from './PatientPicker';

interface ActivateCathLabDialogProps {
  initialPatient?: PatientLite;
  /** The patient cannot be changed (opened from a patient's own screen). */
  lockPatient?: boolean;
  onClose(): void;
  onDone(procedure: SchedulingProcedure): void;
}

/** Activate the cath lab: a STAT coronary angiography. A confirm step names the patient and warns about bumping. */
export const ActivateCathLabDialog: React.FC<ActivateCathLabDialogProps> = ({ initialPatient, lockPatient, onClose, onDone }) => {
  const { busy, error, run } = useErAction();
  const [patient, setPatient] = useState<PatientLite | null>(initialPatient ?? null);
  const [step, setStep] = useState<'pick' | 'confirm'>('pick');
  const [note, setNote] = useState('');

  const activate = async () => {
    if (!patient) return;
    const proc = await run('activate', () => schedulingService.activateCathLab(patient.id, note.trim() || undefined));
    if (proc) {
      onDone(proc);
      onClose();
    }
  };

  return (
    <LabDialogShell title="Activate cath lab" icon={<Siren size={18} />} busy={busy !== null} onClose={onClose}>
      <div className="modal-body">
        {step === 'pick' ? (
          <>
            <PatientPicker patient={patient} onChange={setPatient} locked={lockPatient && !!initialPatient} />
            <div>
              <label className="form-label" htmlFor="cath-note">
                Note
              </label>
              <input id="cath-note" type="text" className="input-field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Anterior STEMI" />
            </div>
          </>
        ) : (
          <div role="alert" style={{ fontSize: 'var(--fs-sm)', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <p>
              Activate the cath lab for <strong>{patient?.name}</strong> · {patient?.uhid}?
            </p>
            <p style={{ color: 'var(--text-secondary)' }}>
              A STAT coronary angiography starts as soon as the lab is free, and the team is paged now. Any planned case in its way moves to the waitlist.
            </p>
          </div>
        )}
        {error && (
          <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
            {error}
          </p>
        )}
      </div>
      <div className="modal-footer">
        {step === 'confirm' ? (
          <button type="button" className="btn-secondary" onClick={() => setStep('pick')} disabled={busy !== null}>
            Back
          </button>
        ) : (
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
        )}
        {step === 'pick' ? (
          <button type="button" className="btn-primary" disabled={!patient} onClick={() => setStep('confirm')}>
            Continue
          </button>
        ) : (
          <button type="button" className="btn-primary" style={{ background: "var(--red-rose)" }} disabled={busy !== null} onClick={activate}>
            {busy ? 'Activating…' : 'Activate cath lab'}
          </button>
        )}
      </div>
    </LabDialogShell>
  );
};
