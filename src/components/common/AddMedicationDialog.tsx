import React, { useId, useState } from 'react';
import { Pill } from 'lucide-react';
import { medicationService } from '../../services';
import type { Medication } from '../../types';
import { dobFromInput, isoDay } from '../../utils/clinicDate';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

interface Props {
  uhid: string;
  patientName: string;
  onClose(): void;
  onDone(med: Medication): void;
}

/**
 * A medicine the patient already takes (started elsewhere or before this hospital's records).
 * New medicines from a doctor here come from the prescription, which updates this list itself.
 */
export const AddMedicationDialog: React.FC<Props> = ({ uhid, patientName, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [medicine, setMedicine] = useState('');
  const [dose, setDose] = useState('');
  const [frequency, setFrequency] = useState<NonNullable<Medication['frequency']>>('OD');
  const [indication, setIndication] = useState('');
  const [startDate, setStartDate] = useState('');
  const [instructions, setInstructions] = useState('');

  const problem = !medicine.trim() ? 'Name the medicine.' : !dose.trim() ? 'Give the dose, e.g. 500 mg.' : startDate > isoDay() ? 'The start date cannot be in the future.' : '';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const saved = await run('save', () =>
      medicationService.create({
        uhid,
        medicine: medicine.trim(),
        dose: dose.trim(),
        frequency,
        duration: 'Ongoing',
        route: 'Oral',
        instructions: instructions.trim(),
        indication: indication.trim(),
        status: 'Active',
        ...(startDate && { startDate: dobFromInput(startDate) }),
      })
    );
    if (!saved) return;
    onDone(saved);
    onClose();
  };

  return (
    <LabDialogShell title="Add a current medicine" icon={<Pill size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body admit-body">
          <p className="rev-dlg-sub">{patientName} · a medicine already being taken (old records, another doctor)</p>
          <div className="ph-line-grid">
            <div>
              <label className="form-label" htmlFor={`${uid}-med`}>Medicine *</label>
              <input id={`${uid}-med`} className="input-field" maxLength={60} value={medicine} onChange={(e) => setMedicine(e.target.value)} placeholder="e.g. Metformin" />
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-dose`}>Dose *</label>
              <input id={`${uid}-dose`} className="input-field" maxLength={30} value={dose} onChange={(e) => setDose(e.target.value)} placeholder="e.g. 500 mg" />
            </div>
          </div>
          <div className="ph-line-grid">
            <div>
              <label className="form-label" htmlFor={`${uid}-freq`}>How often</label>
              <select id={`${uid}-freq`} className="input-field" value={frequency} onChange={(e) => setFrequency(e.target.value as NonNullable<Medication['frequency']>)}>
                {['OD', 'BD', 'TDS', 'QID', 'HS', 'SOS'].map((f) => <option key={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-start`}>Started on</label>
              <input id={`${uid}-start`} className="input-field" type="date" max={isoDay()} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-ind`}>For</label>
            <input id={`${uid}-ind`} className="input-field" maxLength={60} value={indication} onChange={(e) => setIndication(e.target.value)} placeholder="e.g. Type 2 diabetes" />
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-ins`}>Instructions</label>
            <input id={`${uid}-ins`} className="input-field" maxLength={100} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="e.g. After food" />
          </div>
          {problem && (medicine || dose) && <p className="admit-hint">{problem}</p>}
        </div>
        {error && <p className="admit-error" role="alert">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>{busy ? 'Saving…' : 'Add medicine'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};
