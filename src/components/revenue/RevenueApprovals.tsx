import React, { useCallback, useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { coordinatorService, revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { Approval, RevenueBillView, RevenueChargeLine, RevenueCorrection, RevenueRefund } from '../../types';
import { toClinicClock, displayDateTime } from '../../utils/clinicDate';
import { formatRupees } from '../../utils/money';
import { CORRECTION_KIND_LABEL, balanceText, canAdminRevenue } from '../../utils/revenue';

interface Detail {
  view: RevenueBillView;
  correction?: RevenueCorrection;
  refund?: RevenueRefund;
  line?: RevenueChargeLine;
}

interface Row {
  approval: Approval;
  detail: Detail | null;
}

interface Props {
  version: number;
  onChanged(): void;
}

/** "BL-0008: Discount 10%" starts with the bill's number; the approval's source holds only the correction or refund id. */
const billNumberOf = (summary: string): string | null => /^([A-Za-z]+-\d+):/.exec(summary)?.[1] ?? null;

async function detailOf(a: Approval): Promise<Detail | null> {
  const number = billNumberOf(a.summary);
  if (!number || !a.source) return null;
  const bills = await revenueService.bills({ q: number });
  const bill = bills.find((b) => b.number === number);
  if (!bill) return null;
  const view = await revenueService.bill(bill._id);
  const correction = a.type === 'revenue.correction' ? view.corrections.find((c) => c._id === a.source?.id) : undefined;
  const refund = a.type === 'revenue.refund' ? view.refunds.find((r) => r._id === a.source?.id) : undefined;
  const line = correction?.line ? view.lines.find((l) => l._id === correction.line) : undefined;
  return { view, correction, refund, line };
}

/** What the correction asks for, in words. */
function change(c: RevenueCorrection, line?: RevenueChargeLine): string {
  switch (c.kind) {
    case 'change':
      return `Change ${line ? `“${line.name}”` : 'a charge'} to ${[c.qty !== undefined && `quantity ${c.qty}`, c.unitPrice !== undefined && `price ${formatRupees(c.unitPrice)}`].filter(Boolean).join(' and ') || 'new values'}`;
    case 'reversal':
      return `Cancel the whole charge${line ? ` “${line.name}” (${formatRupees(line.amount)})` : ''}`;
    case 'discount':
      return c.percent !== undefined ? `Discount ${c.percent}%${line ? ` on “${line.name}”` : ' on the bill'}` : `Discount ${formatRupees(c.amount ?? 0)}${line ? ` on “${line.name}”` : ' on the bill'}`;
    default:
      return `Write off ${formatRupees(c.amount ?? 0)} of the unpaid balance`;
  }
}

/** The Approvals tab: pending corrections and refunds. An admin approves or rejects; the desk reads. */
export const RevenueApprovals: React.FC<Props> = ({ version, onChanged }) => {
  const { user, showToast } = useApp();
  const admin = canAdminRevenue(user?.role ?? '');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [mine, setMine] = useState(0);

  const load = useCallback(() => {
    coordinatorService
      .approvals('open')
      .then(async (all) => {
        const mineOnly = all.filter((a) => a.type === 'revenue.correction' || a.type === 'revenue.refund');
        const withDetail = await Promise.all(mineOnly.map(async (approval) => ({ approval, detail: await detailOf(approval).catch(() => null) })));
        setRows(withDetail);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(() => {
    load();
  }, [load, version, mine]);

  const act = async (a: Approval, decision: 'approved' | 'rejected') => {
    if (busy) return;
    setBusy(a.id);
    setRowError((e) => ({ ...e, [a.id]: '' }));
    try {
      await coordinatorService.act(a.id, decision);
      showToast(decision === 'approved' ? 'Approved.' : 'Rejected. Nothing on the bill changed.', 'success');
      setMine((n) => n + 1);
      onChanged();
    } catch (err) {
      // The approval stays open: the message says why, and the list refreshes in case the bill moved.
      setRowError((e) => ({ ...e, [a.id]: errorMessage(err) }));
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
              {rows.map(({ approval: a, detail }) => {
                const c = detail?.correction;
                const r = detail?.refund;
                const bal = detail ? balanceText(detail.view.bill.totals.balance, detail.view.bill.state) : null;
                return (
                  <li key={a.id} className="rev-appr">
                    <div className="rev-est-head">
                      <div className="rev-bill-id">
                        <span className="er-name">
                          {a.type === 'revenue.refund' ? 'Refund' : c ? CORRECTION_KIND_LABEL[c.kind] : 'Correction'}
                          {detail && <> · {detail.view.bill.number}</>}
                        </span>
                        <span className="er-sub lab-block">
                          {detail ? `${detail.view.bill.patientName} (${detail.view.bill.patientUhid}) · ` : ''}{a.createdAt ? `asked ${displayDateTime(new Date(toClinicClock(a.createdAt)))}` : 'asked'}
                        </span>
                      </div>
                      <span className="status-pill sm orange">Waiting</span>
                    </div>
                    {c ? (
                      <dl className="rev-appr-facts">
                        <div><dt>Change</dt><dd>{change(c, detail?.line)}</dd></div>
                        <div><dt>Amount</dt><dd>{c.amount !== undefined ? formatRupees(c.amount) : c.percent !== undefined ? `${c.percent}%` : c.delta !== undefined ? formatRupees(c.delta) : '—'}</dd></div>
                        <div><dt>Reason</dt><dd>{c.reason}</dd></div>
                        <div><dt>Asked by</dt><dd>{c.requestedBy.name}</dd></div>
                        {bal && <div><dt>Bill now</dt><dd>{bal.text}</dd></div>}
                      </dl>
                    ) : r ? (
                      <dl className="rev-appr-facts">
                        <div><dt>Refund</dt><dd>{r.number}</dd></div>
                        <div><dt>Amount</dt><dd>{formatRupees(r.amount)}</dd></div>
                        <div><dt>Asked by</dt><dd>{r.requestedBy?.name ?? '—'}</dd></div>
                        {bal && <div><dt>Bill now</dt><dd>{bal.text}</dd></div>}
                      </dl>
                    ) : (
                      <p className="rev-dlg-sub">{a.summary} (the bill&apos;s detail could not be found)</p>
                    )}
                    {rowError[a.id] && (
                      <p className="cs-error" role="alert">
                        {rowError[a.id]}
                      </p>
                    )}
                    {admin && (
                      <div className="rev-actions">
                        <button type="button" className="btn-primary btn-sm" disabled={busy !== null} onClick={() => void act(a, 'approved')}>
                          <Check size={13} aria-hidden="true" /> {busy === a.id ? 'Working…' : 'Approve'}
                        </button>
                        <button type="button" className="btn-danger-soft btn-sm" disabled={busy !== null} onClick={() => void act(a, 'rejected')}>
                          <X size={13} aria-hidden="true" /> Reject
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        )}
      </section>
    </div>
  );
};
