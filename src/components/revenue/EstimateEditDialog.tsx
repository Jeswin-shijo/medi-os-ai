import React, { useId, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { revenueService } from '../../services';
import { useApp } from '../../context/appContextCore';
import type { RevenueEstimate } from '../../types';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

const MAX_AMOUNT = 1_000_000;
const MAX_EXTRA = 20;

interface Row {
  name: string;
  amount: string;
}

interface Props {
  estimate: RevenueEstimate;
  billNumber: string;
  onClose(): void;
  onDone(): void;
}

/** Change the expected days and the extra lines of one estimate. The agent keeps these when it redrafts. */
export const EstimateEditDialog: React.FC<Props> = ({ estimate, billNumber, onClose, onDone }) => {
  const uid = useId();
  const { showToast } = useApp();
  const { busy, error, run } = useErAction();
  const [days, setDays] = useState(String(estimate.days));
  const [rows, setRows] = useState<Row[]>(estimate.extra.map((l) => ({ name: l.name, amount: String(l.amount) })));
  const stay = estimate.days > 0 || estimate.daysEdited;

  const daysValue = Number(days);
  const daysProblem = stay && (!Number.isInteger(daysValue) || daysValue < 1 || daysValue > 60) ? 'Days: a whole number from 1 to 60.' : '';
  const rowProblem = rows.some((r) => !r.name.trim() || r.name.trim().length > 80 || !Number.isInteger(Number(r.amount)) || Number(r.amount) < 1 || Number(r.amount) > MAX_AMOUNT)
    ? 'Each extra line needs a name (up to 80 characters) and a whole amount from ₹1 to ₹10,00,000.'
    : '';
  const problem = daysProblem || rowProblem;

  const setRow = (i: number, patch: Partial<Row>) => setRows((all) => all.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const ok = await run('save', async () => {
      await revenueService.editEstimate(estimate._id, {
        ...(stay ? { days: daysValue } : {}),
        extra: rows.map((r) => ({ name: r.name.trim(), amount: Number(r.amount) }))
      });
      return true;
    });
    if (!ok) return;
    showToast('Estimate saved.', 'success');
    onDone();
    onClose();
  };

  return (
    <LabDialogShell title={`Edit the estimate, ${billNumber}`} icon={<Pencil size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body admit-body">
          <p className="rev-dlg-sub">The estimate is a price guide. The agent redraws it from current bookings; the days and extra lines you set here are kept.</p>
          {stay && (
            <div>
              <label className="form-label" htmlFor={`${uid}-days`}>Expected stay (days)</label>
              <input id={`${uid}-days`} className="input-field" type="number" inputMode="numeric" min={1} max={60} value={days} onChange={(e) => setDays(e.target.value)} />
            </div>
          )}
          <fieldset className="admit-fieldset">
            <legend className="form-label">Extra lines</legend>
            {rows.length === 0 && <p className="rev-dlg-sub">None. Add anything the agent cannot know, such as a planned procedure.</p>}
            {rows.map((r, i) => (
              <div className="rev-extra-row" key={i}>
                <input className="input-field" aria-label={`Extra line ${i + 1} name`} placeholder="What for" maxLength={80} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} />
                <input className="input-field rev-extra-amt" type="number" inputMode="numeric" aria-label={`Extra line ${i + 1} amount in rupees`} placeholder="₹" value={r.amount} onChange={(e) => setRow(i, { amount: e.target.value })} />
                <button type="button" className="icon-btn" aria-label={`Remove extra line ${i + 1}`} onClick={() => setRows((all) => all.filter((_, k) => k !== i))}>
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
            <button type="button" className="btn-secondary btn-sm rev-add-extra" disabled={rows.length >= MAX_EXTRA} onClick={() => setRows((all) => [...all, { name: '', amount: '' }])}>
              <Plus size={14} aria-hidden="true" /> Add a line
            </button>
          </fieldset>
          {problem && <p className="rev-dlg-sub" role="status" style={{ color: 'var(--red-dark)' }}>{problem}</p>}
        </div>
        {error && (
          <p className="admit-error" role="alert">
            {error}
          </p>
        )}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy !== null || !!problem}>{busy ? 'Saving…' : 'Save estimate'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};
