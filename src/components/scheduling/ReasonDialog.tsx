import React, { useId, useState } from 'react';
import { X } from 'lucide-react';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';

interface ReasonDialogProps {
  title: string;
  /** What the reason is for, shown above the field. */
  summary: React.ReactNode;
  keepLabel: string;
  confirmLabel: string;
  maxLength?: number;
  /** The confirm button's text while it runs (default "Cancelling…"). */
  busyLabel?: string;
  /** The reason field's example (default "e.g. Patient no longer needs it"). */
  placeholder?: string;
  /** The title's icon (default ×). */
  icon?: React.ReactNode;
  /** The confirm button's class (default `btn-danger-soft`). */
  confirmClass?: string;
  /** More fields under the reason, such as a time; their values live with the caller and reach it through `submit`. */
  children?: React.ReactNode;
  /** False while those fields are not filled in: the confirm stays off (default true). */
  ready?: boolean;
  submit(reason: string): Promise<unknown>;
  onClose(): void;
  onDone(): void;
}

/**
 * A reason dialog: the person says why (cancelling, an override, a patient who left without discharge), the reason is
 * required and kept with the record, and optional fields can sit under it. The server's message shows on a refusal.
 */
export const ReasonDialog: React.FC<ReasonDialogProps> = ({
  title,
  summary,
  keepLabel,
  confirmLabel,
  maxLength = 300,
  busyLabel = 'Cancelling…',
  placeholder = 'e.g. Patient no longer needs it',
  icon = <X size={18} />,
  confirmClass = 'btn-danger-soft',
  children,
  ready = true,
  submit,
  onClose,
  onDone
}) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [reason, setReason] = useState('');
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() || !ready) return;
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
    <LabDialogShell title={title} icon={icon} busy={busy !== null} onClose={onClose}>
      <form onSubmit={send} noValidate>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--fs-sm)' }}>{summary}</p>
          <div>
            <label className="form-label" htmlFor={`${uid}-reason`}>
              Reason *
            </label>
            <input id={`${uid}-reason`} type="text" className="input-field" maxLength={maxLength} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={placeholder} />
          </div>
          {children}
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
          <button type="submit" className={confirmClass} disabled={!reason.trim() || !ready || busy !== null}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
