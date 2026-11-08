import React, { useId, useState } from 'react';
import { HandHeart } from 'lucide-react';
import { dischargeService } from '../../services';
import type { DischargeDetail } from '../../types';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const FIELD_MAX = 100;

interface BodyReceiverDialogProps {
  orderId: string;
  patientName: string;
  onClose(): void;
  /** The plan's checklist panel as the server now holds it (R48). */
  onDone(detail: DischargeDetail): void;
}

/** A nurse or an admin marks "Body handed over" done, with who received the body and how they are related. */
export const BodyReceiverDialog: React.FC<BodyReceiverDialogProps> = ({ orderId, patientName, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('');
  const ready = !!name.trim() && !!relationship.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const detail = await run('receiver', () => dischargeService.tick(orderId, 'body-handover', { state: 'done', receiver: { name: name.trim(), relationship: relationship.trim() } }));
    if (!detail) return;
    onDone(detail);
    onClose();
  };

  return (
    <LabDialogShell title="Body handed over" icon={<HandHeart size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body">
          <p style={{ fontSize: 'var(--fs-sm)' }}>Who received {patientName}&apos;s body? Their name and relationship are kept on the checklist.</p>
          <div className="cols-2" style={{ gap: 12 }}>
            <div>
              <label className="form-label" htmlFor={`${uid}-name`}>
                Received by *
              </label>
              <input id={`${uid}-name`} type="text" className="input-field" autoComplete="off" maxLength={FIELD_MAX} value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-rel`}>
                Relationship *
              </label>
              <input id={`${uid}-rel`} type="text" className="input-field" autoComplete="off" maxLength={FIELD_MAX} value={relationship} onChange={(e) => setRelationship(e.target.value)} placeholder="e.g. Son" />
            </div>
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
            {busy ? 'Saving…' : 'Mark done'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
