import React, { useId, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { dischargeService } from '../../services';
import type { DischargeDetail } from '../../types';
import { clinicNow, displayDay, isoDay } from '../../utils/clinicDate';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const NOTE_MAX = 300;

interface TargetDateDialogProps {
  planId: string;
  patientName: string;
  /** The plan's target day now, YYYY-MM-DD. */
  targetDay: string;
  onClose(): void;
  /** The plan's checklist panel as the server now holds it (R48). */
  onDone(detail: DischargeDetail): void;
}

/** A doctor or an admin moves the target day: today or later, with an optional note kept in the plan's log. */
export const TargetDateDialog: React.FC<TargetDateDialogProps> = ({ planId, patientName, targetDay, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const today = isoDay(clinicNow());
  const [day, setDay] = useState(targetDay < today ? today : targetDay);
  const [note, setNote] = useState('');
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(day) && day >= today;
  const ready = dayOk && day !== targetDay;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const detail = await run('target', () => dischargeService.setTarget(planId, day, note.trim() || undefined));
    if (!detail) return;
    onDone(detail);
    onClose();
  };

  return (
    <LabDialogShell title="Change the target day" icon={<CalendarClock size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--fs-sm)' }}>
            {patientName}&apos;s target day is <strong>{displayDay(targetDay)}</strong>. The morning reminder moves with it.
          </p>
          <div>
            <label className="form-label" htmlFor={`${uid}-day`}>
              New target day *
            </label>
            <input id={`${uid}-day`} type="date" className="input-field" style={{ maxWidth: 200 }} min={today} value={day} onChange={(e) => setDay(e.target.value)} aria-invalid={!dayOk} />
            {!dayOk && <span className="er-sub lab-block">Choose today or a later day.</span>}
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-note`}>
              Note
            </label>
            <input id={`${uid}-note`} type="text" className="input-field" maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Waiting for the wound review" />
          </div>
          {error && (
            <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!ready || busy !== null}>
            {busy ? 'Saving…' : 'Change target'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
