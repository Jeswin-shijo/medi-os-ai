import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Printer, Ban } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RevenuePaymentRow } from '../../types';
import { displayTime } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
import { formatRupees } from '../../utils/money';
import { PAYMENT_KIND_LABEL, PAY_MODE_LABEL, canAdminRevenue } from '../../utils/revenue';
import { printReceipt } from '../../utils/revenuePrint';
import { ReasonDialog } from '../scheduling/ReasonDialog';

interface Props {
  version: number;
  onChanged(): void;
}

/** The Payments tab: the clinic day's receipts by mode, reprint, and (admin) cancel with a reason. */
export const RevenuePayments: React.FC<Props> = ({ version, onChanged }) => {
  const { user, showToast } = useApp();
  const admin = canAdminRevenue(user?.role ?? '');
  const [rows, setRows] = useState<RevenuePaymentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<RevenuePaymentRow | null>(null);
  const [mine, setMine] = useState(0);

  const load = useCallback(() => {
    revenueService
      .payments()
      .then((r) => {
        setRows(r);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);
  useEffect(() => {
    load();
  }, [load, version, mine]);

  const groups = useMemo(() => {
    const by = new Map<string, RevenuePaymentRow[]>();
    for (const r of rows ?? []) by.set(r.mode, [...(by.get(r.mode) ?? []), r]);
    const order = ['cash', 'upi', 'card', 'kiosk'];
    return [...by.entries()]
      .sort(([a], [b]) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99))
      .map(([mode, list]) => {
        const live = list.filter((p) => !p.cancelled);
        return { mode, list, count: live.length, total: live.reduce((t, p) => t + p.amount, 0) };
      });
  }, [rows]);
  const grand = groups.reduce((t, g) => t + g.total, 0);

  const reprint = async (p: RevenuePaymentRow) => {
    setActionError(null);
    try {
      printReceipt(await revenueService.receipt(p.id));
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  return (
    <div className="rev-body rev-bills">
      <section className="medios-card bagent-card" aria-label="Payments today">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Payments today</h3>
            <span className="bagent-hint">Every receipt of the clinic day, newest first, grouped by how it was paid. Cancelled receipts stay listed but are not counted.</span>
          </div>
          {rows && <span className="status-pill sm green">{formatRupees(grand)} received</span>}
        </div>
        {(error || actionError) && (
          <p className="data-empty" role="alert">
            {error ?? actionError}{' '}
            {error && <button type="button" className="btn-secondary btn-sm" onClick={load}>Try again</button>}
          </p>
        )}
        {!rows && !error ? (
          <p className="data-empty">Loading the payments…</p>
        ) : rows && rows.length === 0 ? (
          <p className="data-empty">No payment has been taken today.</p>
        ) : (
          rows && (
            <>
              <div className="rev-mode-totals">
                {groups.map((g) => (
                  <div key={g.mode} className="rev-mode-total">
                    <span className="rev-mode-name">{PAY_MODE_LABEL[g.mode] ?? g.mode}</span>
                    <span className="rev-mode-amt">{formatRupees(g.total)}</span>
                    <span className="er-sub">{g.count} receipt{g.count === 1 ? '' : 's'}</span>
                  </div>
                ))}
              </div>
              {groups.map((g) => (
                <div key={g.mode} className="rev-mode-group">
                  <h4 className="rev-sub-title">{PAY_MODE_LABEL[g.mode] ?? g.mode}</h4>
                  <div className="table-scroll" style={tableMin(720)}>
                    <table className="data-table lab-table">
                      <thead>
                        <tr>
                          <th scope="col">Receipt</th>
                          <th scope="col">Patient</th>
                          <th scope="col">For</th>
                          <th scope="col" className="rev-money">Amount</th>
                          <th scope="col">Received by</th>
                          <th scope="col"><span className="sr-only">Actions</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {g.list.map((p) => (
                          <tr key={p.id} className={p.cancelled ? 'rev-cancelled' : undefined}>
                            <td className="lab-num">
                              {p.receiptNumber}
                              <span className="er-sub lab-block">{p.billNumber} · {displayTime(new Date(p.at))}</span>
                            </td>
                            <td>
                              <span className="er-name">{p.patientName}</span>
                              <span className="er-sub lab-block">{p.patientUhid}</span>
                            </td>
                            <td>
                              {PAYMENT_KIND_LABEL[p.kind] ?? p.kind}
                              {p.reference && <span className="er-sub lab-block">ref {p.reference}</span>}
                              {p.cancelled && (
                                <span className="er-sub lab-block">
                                  <span className="status-pill sm gray">Cancelled</span> {p.cancelledReason}
                                </span>
                              )}
                            </td>
                            <td className="rev-money lab-num">{formatRupees(p.amount)}</td>
                            <td>{p.receivedBy}</td>
                            <td className="rev-act">
                              <button type="button" className="btn-secondary btn-sm" onClick={() => void reprint(p)} aria-label={`Reprint receipt ${p.receiptNumber}`}>
                                <Printer size={13} aria-hidden="true" /> Reprint
                              </button>
                              {/* A settled bill's payment cannot be cancelled: money back after settling is a refund (R18). */}
                              {admin && !p.cancelled && p.billState !== 'settled' && (
                                <button type="button" className="btn-danger-soft btn-sm" onClick={() => setCancelling(p)} aria-label={`Cancel receipt ${p.receiptNumber}`}>
                                  <Ban size={13} aria-hidden="true" /> Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
              <p className="co-note">A reprinted receipt shows the bill&apos;s balance now, not the balance on the day it was paid.</p>
            </>
          )
        )}
      </section>
      {cancelling && (
        <ReasonDialog
          title="Cancel this payment?"
          summary={`${cancelling.receiptNumber}: ${formatRupees(cancelling.amount)} by ${PAY_MODE_LABEL[cancelling.mode] ?? cancelling.mode}. The receipt stays on record, marked cancelled.`}
          keepLabel="Keep payment"
          confirmLabel="Cancel payment"
          submit={(reason) => revenueService.cancelPayment(cancelling.id, reason)}
          onClose={() => setCancelling(null)}
          onDone={() => {
            showToast('Payment cancelled.', 'success');
            setMine((n) => n + 1);
            onChanged();
          }}
        />
      )}
    </div>
  );
};
