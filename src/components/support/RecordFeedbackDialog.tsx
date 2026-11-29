import React, { useId, useState } from 'react';
import { ThumbsUp } from 'lucide-react';
import { supportService } from '../../services';
import type { SupportFeedbackAspect, SupportFeedbackView } from '../../types';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';
import { PatientPicker, type PatientLite } from '../scheduling/PatientPicker';

const COMMENT_MAX = 500;
const ASPECTS: { key: SupportFeedbackAspect; label: string }[] = [
  { key: 'communication', label: 'Communication' },
  { key: 'staff', label: 'Staff' },
  { key: 'waiting', label: 'Waiting time' },
  { key: 'facilities', label: 'Facilities' }
];

/** A 1 to 5 choice as radio buttons; `value` null is "not rated" (an aspect) and `clearable` offers it back. */
const Stars: React.FC<{ legend: string; name: string; value: number | null; onChange(n: number | null): void; clearable?: boolean; disabled?: boolean }> = ({
  legend,
  name,
  value,
  onChange,
  clearable,
  disabled
}) => (
  <fieldset className="sup-q" disabled={disabled}>
    <legend>
      <span className="sup-q-text">{legend}</span>
    </legend>
    <div className="sup-choices">
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={`sup-choice is-ok${value === n ? ' is-on' : ''}`}>
          <input type="radio" name={name} value={n} checked={value === n} onChange={() => onChange(n)} />
          <span>{n}</span>
        </label>
      ))}
      {clearable && value !== null && (
        <button type="button" className="text-link" onClick={() => onChange(null)}>
          Clear
        </button>
      )}
    </div>
  </fieldset>
);

interface RecordFeedbackDialogProps {
  onClose(): void;
  /** The feedback as the server now holds it (a low rating or the tick also opened a complaint ticket). */
  onDone(feedback: SupportFeedbackView): void;
}

/** Record a rating taken at the desk: the patient (optional), the overall rating, four optional aspects, a comment and the complaint tick. */
export const RecordFeedbackDialog: React.FC<RecordFeedbackDialogProps> = ({ onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [patient, setPatient] = useState<PatientLite | null>(null);
  const [overall, setOverall] = useState<number | null>(null);
  const [aspects, setAspects] = useState<Partial<Record<SupportFeedbackAspect, number>>>({});
  const [comment, setComment] = useState('');
  const [complaint, setComplaint] = useState(false);
  const ready = overall !== null;

  const setAspect = (key: SupportFeedbackAspect, n: number | null) =>
    setAspects((a) => {
      const next = { ...a };
      if (n === null) delete next[key];
      else next[key] = n;
      return next;
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (overall === null) return;
    const done = await run('record', () =>
      supportService.recordFeedback({
        patientId: patient?.id,
        overall,
        aspects: Object.keys(aspects).length ? aspects : undefined,
        comment: comment.trim() || undefined,
        complaint: complaint || undefined
      })
    );
    if (!done) return;
    onDone(done);
    onClose();
  };

  return (
    <LabDialogShell title="Record feedback" icon={<ThumbsUp size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body sup-new-form">
          <PatientPicker patient={patient} onChange={setPatient} label="Patient (optional)" />
          <Stars legend="Overall rating *" name={`${uid}-overall`} value={overall} onChange={setOverall} disabled={busy !== null} />
          {ASPECTS.map((a) => (
            <Stars
              key={a.key}
              legend={`${a.label} (optional)`}
              name={`${uid}-${a.key}`}
              value={aspects[a.key] ?? null}
              onChange={(n) => setAspect(a.key, n)}
              clearable
              disabled={busy !== null}
            />
          ))}
          <div>
            <label className="form-label" htmlFor={`${uid}-comment`}>
              Comment
            </label>
            <textarea
              id={`${uid}-comment`}
              className="input-field sup-text"
              rows={3}
              maxLength={COMMENT_MAX}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
            <span className="er-hint">
              {comment.length} / {COMMENT_MAX}
            </span>
          </div>
          <label className="sup-check">
            <input type="checkbox" checked={complaint} onChange={(e) => setComplaint(e.target.checked)} /> This is a complaint
            <span className="er-hint"> (opens a complaint ticket; so does an overall of 1 or 2)</span>
          </label>
          {error && (
            <p className="er-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!ready || busy !== null}>
            {busy ? 'Saving…' : 'Record feedback'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
