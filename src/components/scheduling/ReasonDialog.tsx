import React, { useId, useState } from 'react';
import { X } from 'lucide-react';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';

interface ReasonDialogProps {
  title: string;
  /** What is being cancelled, shown above the field. */
  summary: React.ReactNode;
  keepLabel: string;
  confirmLabel: string;
  maxLength?: number;
  submit(reason: string): Promise<unknown>;
  onClose(): void;
  onDone(): void;
}

/** A cancel dialog: the reason is required and kept with the record. The server's message shows on a refusal. */
export const ReasonDialog: React.FC<ReasonDialogProps> = ({ title, summary, keepLabel, confirmLabel, maxLength = 300, submit, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [reason, setReason] = useState('');
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) return;
    const ok = await run('cancel', async () => {
      await submit(reason.trim());
      return true;
    });
    if (ok) {
      onDone();
      onClose();
    }
  };
  return (
    <LabDialogShell title={title} icon={<X size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={send} noValidate>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--fs-sm)' }}>{summary}</p>
          <div>
            <label className="form-label" htmlFor={`${uid}-reason`}>
              Reason *
            </label>
            <input id={`${uid}-reason`} type="text" className="input-field" maxLength={maxLength} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Patient no longer needs it" />
          </div>
          {error && (
            <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            {keepLabel}
          </button>
          <button type="submit" className="btn-danger-soft" disabled={!reason.trim() || busy !== null}>
            {busy ? 'Cancelling…' : confirmLabel}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
