import React, { useCallback, useEffect, useState } from 'react';
import { Check, ExternalLink, X } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { coordinatorService, revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RevenuePendingApproval } from '../../types';
import { displayDateTime, toClinicClock } from '../../utils/clinicDate';
import { formatRupees } from '../../utils/money';
import { CORRECTION_KIND_LABEL, canAdminRevenue } from '../../utils/revenue';

interface Props {
  version: number;
  onChanged(): void;
  /** Open this bill on the Running bills tab. */
  onOpenBill(billId: string): void;
}

/** What the request asks for, in words. */
function change(r: RevenuePendingApproval): string {
  const on = r.line ? ` on “${r.line.name}” (${formatRupees(r.line.amount)})` : ' on the bill';
  switch (r.kind) {
    case 'change':
      return `Change${r.line ? ` “${r.line.name}” (${formatRupees(r.line.amount)})` : ' a charge'} to ${[r.qty !== undefined && `quantity ${r.qty}`, r.unitPrice !== undefined && `price ${formatRupees(r.unitPrice)}`].filter(Boolean).join(' and ') || 'new values'}`;
    case 'reversal':
      return `Cancel the whole charge${r.line ? ` “${r.line.name}” (${formatRupees(r.line.amount)})` : ''}`;
    case 'discount':
      return r.percent !== undefined ? `Discount ${r.percent}%${on}` : `Discount ${formatRupees(r.amount ?? 0)}${on}`;
    case 'writeoff':
      return `Write off ${formatRupees(r.amount ?? 0)} of the unpaid balance`;
    default:
      return `Refund ${formatRupees(r.amount ?? 0)} to the patient`;
  }
}

const amountOf = (r: RevenuePendingApproval): string =>
  r.amount !== undefined ? formatRupees(r.amount) : r.percent !== undefined ? `${r.percent}%` : r.unitPrice !== undefined ? formatRupees(r.unitPrice) : r.qty !== undefined ? `quantity ${r.qty}` : r.line ? formatRupees(r.line.amount) : '—';

/** The Approvals tab: pending corrections and refunds. An admin approves or rejects; the desk reads. */
export const RevenueApprovals: React.FC<Props> = ({ version, onChanged, onOpenBill }) => {
  const { user, showToast } = useApp();
  const admin = canAdminRevenue(user?.role ?? '');
  const [rows, setRows] = useState<RevenuePendingApproval[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [mine, setMine] = useState(0);

  const load = useCallback(() => {
    revenueService
      .pendingApprovals()
      .then((list) => {
        setRows(list);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(() => {
    load();
  }, [load, version, mine]);

  const act = async (a: RevenuePendingApproval, decision: 'approved' | 'rejected') => {
    if (busy) return;
    setBusy(a.approvalId);
    setRowError((e) => ({ ...e, [a.approvalId]: '' }));
    try {
      await coordinatorService.act(a.approvalId, decision);
      showToast(decision === 'approved' ? 'Approved.' : 'Rejected. Nothing on the bill changed.', 'success');
      setMine((n) => n + 1);
      onChanged();
    } catch (err) {
      // The approval stays open: the message says why, and the list refreshes in case the bill moved.
      setRowError((e) => ({ ...e, [a.approvalId]: errorMessage(err) }));
      setMine((n) => n + 1);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rev-body rev-bills">
      <section className="medios-card bagent-card" aria-label="Approvals">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Approvals</h3>
            <span className="bagent-hint">
              Discounts, write-offs, changes and reversals, and refunds wait here for an admin. {admin ? 'An approved correction applies at once.' : 'You can read them; an admin decides.'}
            </span>
          </div>
          {rows && <span className={`status-pill sm ${rows.length ? 'orange' : 'green'}`}>{rows.length} waiting</span>}
        </div>
        {error && (
          <p className="data-empty" role="alert">
            {error} <button type="button" className="btn-secondary btn-sm" onClick={load}>Try again</button>
          </p>
        )}
        {!rows && !error ? (
          <p className="data-empty">Loading the approvals…</p>
        ) : rows && rows.length === 0 ? (
          <p className="data-empty">Nothing is waiting for approval.</p>
        ) : (
          rows && (
            <ul className="rev-appr-list">
              {rows.map((r) => (
                <li key={r.approvalId} className="rev-appr">
                  <div className="rev-est-head">
                    <div className="rev-bill-id">
                      <span className="er-name">
                        {r.type === 'refund' ? 'Refund' : CORRECTION_KIND_LABEL[r.kind] ?? 'Correction'} · {r.bill.number}
                      </span>
                      <span className="er-sub lab-block">
                        {r.bill.patientName} ({r.bill.patientUhid}) · asked {displayDateTime(new Date(toClinicClock(r.requestedAt)))}
                      </span>
                    </div>
                    <span className="status-pill sm orange">Waiting</span>
                  </div>
                  <dl className="rev-appr-facts">
                    <div><dt>Change</dt><dd>{change(r)}</dd></div>
                    <div><dt>Amount</dt><dd>{amountOf(r)}</dd></div>
                    {r.reason && <div><dt>Reason</dt><dd>{r.reason}</dd></div>}
                    <div><dt>Asked by</dt><dd>{r.requestedBy || '—'}</dd></div>
                  </dl>
                  {rowError[r.approvalId] && (
                    <p className="cs-error" role="alert">
                      {rowError[r.approvalId]}
                    </p>
                  )}
                  <div className="rev-actions">
                    {admin && (
                      <>
                        <button type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => void act(r, 'approved')}>
                          <Check size={13} aria-hidden="true" /> {busy === r.approvalId ? 'Working…' : 'Approve'}
                        </button>
                        <button type="button" className="btn-danger-soft btn-sm" disabled={busy !== null} onClick={() => void act(r, 'rejected')}>
                          <X size={13} aria-hidden="true" /> Reject
                        </button>
                      </>
                    )}
                    <button type="button" className="btn-secondary btn-sm" onClick={() => onOpenBill(r.bill.id)}>
                      <ExternalLink size={13} aria-hidden="true" /> Open bill
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )
        )}
      </section>
    </div>
  );
};
