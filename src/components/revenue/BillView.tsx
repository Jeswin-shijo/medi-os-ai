import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, PlusCircle, Printer, Wallet } from 'lucide-react';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import { useApp } from '../../context/appContextCore';
import type { RevenueBillView, RevenueChargeLine, RevenueCorrection, RevenueCorrectionKind, RevenueFinalWarning, RevenuePayment, RevenueRefund } from '../../types';
import { displayDateTime } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
import { formatRupees } from '../../utils/money';
import { printReceipt, printBill, printEstimate } from '../../utils/revenuePrint';
import {
  BILL_KIND_LABEL,
  CATEGORY_LABEL,
  CATEGORY_ORDER,
  CORRECTION_KIND_LABEL,
  PAYMENT_KIND_LABEL,
  PAY_MODE_LABEL,
  REFUND_STATE_LABEL,
  balanceText,
  needsFinalFirst,
  sourceLabel
} from '../../utils/revenue';
import { ReasonDialog } from '../scheduling/ReasonDialog';
import { AddChargeDialog } from './AddChargeDialog';
import { CorrectionDialog } from './CorrectionDialog';
import { FinalBillPanel } from './FinalBillPanel';
import { RefundDialog } from './RefundDialog';
import { TakePaymentDialog } from './TakePaymentDialog';

const STATE_TONE: Record<string, string> = { open: 'blue', final: 'purple', settled: 'green' };
const REFUND_TONE: Record<RevenueRefund['state'], string> = { requested: 'orange', approved: 'blue', paid: 'green', rejected: 'gray', void: 'gray' };

type Dialog =
  | { type: 'pay'; suggested?: number }
  | { type: 'charge' }
  | { type: 'correct'; kinds: RevenueCorrectionKind[]; line?: RevenueChargeLine }
  | { type: 'cancel'; payment: RevenuePayment }
  | { type: 'refund'; refund: RevenueRefund };

/** What a correction changes, in words. */
function describe(c: RevenueCorrection): string {
  switch (c.kind) {
    case 'change':
      return [c.qty !== undefined && `quantity ${c.qty}`, c.unitPrice !== undefined && `price ${formatRupees(c.unitPrice)}`].filter(Boolean).join(', ') || 'change';
    case 'discount':
      return c.percent !== undefined ? `${c.percent}% off` : `${formatRupees(c.amount ?? 0)} off`;
    case 'writeoff':
      return `${formatRupees(c.amount ?? 0)} written off`;
    default:
      return 'whole charge cancelled';
  }
}

const CorrectionNote: React.FC<{ c: RevenueCorrection }> = ({ c }) => (
  <p className="rev-corr">
    <span className={`status-pill sm ${c.state === 'pending' ? 'orange' : c.state === 'approved' ? 'green' : 'gray'}`}>
      {c.state === 'pending' ? 'Waiting for approval' : c.state === 'approved' ? 'Applied' : c.state === 'rejected' ? 'Rejected' : 'Void'}
    </span>{' '}
    {CORRECTION_KIND_LABEL[c.kind]}: {describe(c)} <span className="er-sub">· {c.reason} · {c.requestedBy.name}</span>
    {c.state === 'void' && c.voidReason && <span className="er-sub"> · {c.voidReason}</span>}
  </p>
);

interface Props {
  billId: string;
  /** Changes when the list or the stream says something moved. */
  version: number;
  /** Called after anything of this person's own changed the bill, so the list and the overview refresh. */
  onChanged(): void;
}

/** One bill: the itemised lines by category, corrections beside their lines, payments, refunds and the final-bill panel. */
export const BillView: React.FC<Props> = ({ billId, version, onChanged }) => {
  const { user, showToast } = useApp();
  const admin = user?.role === 'admin';
  const [view, setView] = useState<RevenueBillView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<RevenueFinalWarning[] | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);

  const load = useCallback(() => {
    revenueService
      .bill(billId)
      .then((v) => {
        setView(v);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [billId]);

  // The bill loads on mount (RevenueBills keys this by bill) and again when the page's version moves.
  useEffect(() => {
    load();
  }, [load, version]);

  const changed = () => {
    load();
    onChanged();
  };

  const byLine = useMemo(() => {
    const map = new Map<string, RevenueCorrection[]>();
    for (const c of view?.corrections ?? []) if (c.line) map.set(c.line, [...(map.get(c.line) ?? []), c]);
    return map;
  }, [view]);

  if (error && !view) {
    return (
      <p className="data-empty" role="alert">
        {error}{' '}
        <button type="button" className="btn-secondary btn-sm" onClick={load}>
          Try again
        </button>
      </p>
    );
  }
  if (!view) return <p className="data-empty">Loading the bill…</p>;

  const { bill, lines, payments, refunds, corrections } = view;
  // One estimate per bill: drafted for a stay or a booked procedure, on any kind of bill.
  const estimate = view.estimates[0] ?? null;
  const settled = bill.state === 'settled';
  const bal = balanceText(bill.totals.balance, bill.state);
  const staged = needsFinalFirst(bill.kind);
  const canWriteOff = !settled && bill.totals.balance > 0 && (!staged || bill.state === 'final');
  const needsPrice = lines.some((l) => l.needsPrice && !l.reversed);
  const pending = corrections.filter((c) => c.state === 'pending').length;
  const owesRefund = bill.state === 'final' && bill.totals.balance < 0;
  const billLevel = corrections.filter((c) => !c.line);
  const ask = bill.state === 'open' && bill.depositAsk?.amount && bill.totals.payments === 0 ? bill.depositAsk.amount : bill.topupAsk?.amount && !bill.topupAsk.metAt ? bill.topupAsk.amount : undefined;

  const printTheBill = async () => {
    setPrintError(null);
    try {
      const cfg = await revenueService.settings();
      printBill(view, cfg.receiptHeader);
    } catch (err) {
      setPrintError(errorMessage(err));
    }
  };
  const printTheEstimate = async () => {
    if (!estimate) return;
    setPrintError(null);
    try {
      const cfg = await revenueService.settings();
      printEstimate(estimate, { header: cfg.receiptHeader, billNumber: bill.number, patientName: bill.patientName, patientUhid: bill.patientUhid });
    } catch (err) {
      setPrintError(errorMessage(err));
    }
  };
  const printAReceipt = async (p: RevenuePayment) => {
    setPrintError(null);
    try {
      printReceipt(await revenueService.receipt(p._id));
    } catch (err) {
      setPrintError(errorMessage(err));
    }
  };

  return (
    <div className="rev-bill">
      <div className="rev-bill-head">
        <div className="rev-bill-id">
          <h3 className="card-title">
            {bill.patientName} <span className="er-sub">{bill.patientUhid}</span>
          </h3>
          <p className="er-sub">
            {bill.number} · {BILL_KIND_LABEL[bill.kind] ?? bill.kind} · opened {displayDateTime(new Date(bill.openedAt))}
          </p>
        </div>
        <div className="rev-bill-state">
          <span className={`status-pill sm ${STATE_TONE[bill.state] ?? 'gray'}`}>{bill.state === 'final' ? 'Final' : bill.state === 'settled' ? 'Settled' : 'Open'}</span>
          <span className={`rev-balance rev-tone-${bal.tone}`}>{bal.text}</span>
        </div>
      </div>

      <div className="rev-actions">
        {!settled && !owesRefund && (
          <button type="button" className="btn-primary btn-sm" onClick={() => setDialog({ type: 'pay', suggested: ask })}>
            <Wallet size={14} aria-hidden="true" /> Take payment
          </button>
        )}
        {!settled && (
          <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog({ type: 'charge' })}>
            <PlusCircle size={14} aria-hidden="true" /> Add charge
          </button>
        )}
        {!settled && lines.some((l) => !l.reversed) && (
          <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog({ type: 'correct', kinds: ['discount'] })}>
            Ask for discount
          </button>
        )}
        {canWriteOff && (
          <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog({ type: 'correct', kinds: ['writeoff'] })}>
            Write off balance
          </button>
        )}
        <button type="button" className="btn-secondary btn-sm" onClick={() => void printTheBill()}>
          <Printer size={14} aria-hidden="true" /> Print {bill.state === 'open' ? 'bill' : 'final bill'}
        </button>
      </div>
      {printError && (
        <p className="er-error" role="alert">
          {printError}
        </p>
      )}

      {pending > 0 && (
        <p className="rev-notice" role="status">
          {pending} correction{pending === 1 ? ' is' : 's are'} waiting for approval. The bill is held open until an admin decides.
        </p>
      )}

      <FinalBillPanel
        view={view}
        warnings={warnings}
        onPrepared={(v, w) => {
          setView(v);
          setWarnings(w);
          onChanged();
        }}
        onRefresh={changed}
      />

      {needsPrice && (
        <p className="rev-notice" role="status">
          Some lines have no price yet, so the total may change. Use Correct → Change price on the line to set it; ₹0 confirms the line is free. An admin approves it.
        </p>
      )}

      <div className="split split-early rev-split" style={{ ['--split-side' as string]: 'minmax(300px, 360px)' }}>
        <section className="rev-main" aria-label="Charges">
          <h4 className="rev-sub-title">Charges</h4>
          {lines.length === 0 ? (
            <p className="data-empty">Nothing has been charged yet.</p>
          ) : (
            <div className="table-scroll" style={tableMin(620)}>
              <table className="data-table lab-table rev-charges">
                <thead>
                  <tr>
                    <th scope="col">Charge</th>
                    <th scope="col" className="rev-money">Qty</th>
                    <th scope="col" className="rev-money">Price</th>
                    <th scope="col" className="rev-money">Amount</th>
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                {CATEGORY_ORDER.map((cat) => {
                  const rows = lines.filter((l) => l.category === cat);
                  if (!rows.length) return null;
                  return (
                    <tbody key={cat}>
                      <tr className="rev-cat">
                        <th scope="rowgroup" colSpan={3}>{CATEGORY_LABEL[cat]}</th>
                        <td className="rev-money">{formatRupees(rows.reduce((t, l) => t + l.amount, 0))}</td>
                        <td />
                      </tr>
                      {rows.map((l) => {
                        const notes = byLine.get(l._id) ?? [];
                        const canCorrect = !settled && !l.reversed && l.source.type !== 'correction' && l.category !== 'discount' && l.category !== 'write-off';
                        return (
                          <React.Fragment key={l._id}>
                            <tr className={l.reversed ? 'rev-cancelled' : undefined}>
                              <td>
                                <span className="er-name">{l.name}</span>
                                {l.needsPrice && !l.reversed && <span className="status-pill sm orange rev-tag">Needs price</span>}
                                {l.reversed && <span className="status-pill sm gray rev-tag">Reversed</span>}
                                <span className="er-sub lab-block">
                                  {sourceLabel(l.source.type)} · {displayDateTime(new Date(l.chargedAt))}
                                  {l.reason ? ` · ${l.reason}` : ''}
                                </span>
                              </td>
                              <td className="rev-money lab-num">{l.qty}</td>
                              <td className="rev-money lab-num">{l.needsPrice ? '—' : formatRupees(l.unitPrice)}</td>
                              <td className="rev-money lab-num">{formatRupees(l.amount)}</td>
                              <td className="rev-act">
                                {canCorrect && (
                                  <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog({ type: 'correct', kinds: ['change', 'reversal', 'discount'], line: l })} aria-label={`Correct ${l.name}`}>
                                    <Pencil size={13} aria-hidden="true" /> Correct
                                  </button>
                                )}
                              </td>
                            </tr>
                            {notes.length > 0 && (
                              <tr className="rev-notes-row">
                                <td colSpan={5}>
                                  {notes.map((c) => (
                                    <CorrectionNote key={c._id} c={c} />
                                  ))}
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  );
                })}
              </table>
            </div>
          )}
          {billLevel.length > 0 && (
            <div className="rev-bill-corr">
              <h4 className="rev-sub-title">Bill-level corrections</h4>
              {billLevel.map((c) => (
                <CorrectionNote key={c._id} c={c} />
              ))}
            </div>
          )}
        </section>

        <aside className="rev-side" aria-label="Totals, payments, refunds and estimate">
          <dl className="rev-totals">
            <div><dt>Charges</dt><dd>{formatRupees(bill.totals.charges)}</dd></div>
            <div><dt>Discounts</dt><dd>{formatRupees(bill.totals.discounts)}</dd></div>
            <div><dt>Paid</dt><dd>{formatRupees(bill.totals.payments)}</dd></div>
            {bill.totals.refunds > 0 && <div><dt>Refunded</dt><dd>{formatRupees(bill.totals.refunds)}</dd></div>}
            <div className="rev-totals-bal"><dt>{bal.label}</dt><dd className={`rev-tone-${bal.tone}`}>{bill.totals.balance === 0 ? '' : formatRupees(Math.abs(bill.totals.balance))}</dd></div>
          </dl>

          <h4 className="rev-sub-title">Payments</h4>
          {payments.length === 0 ? (
            <p className="data-empty">No payment yet.</p>
          ) : (
            <ul className="rev-lines">
              {payments.map((p) => (
                <li key={p._id} className={`rev-line${p.cancelled ? ' rev-cancelled-line' : ''}`}>
                  <span className="rev-line-top">
                    <span className="rev-line-name">{p.receiptNumber}</span>
                    <b>{formatRupees(p.amount)}</b>
                  </span>
                  <span className="er-sub">
                    {PAY_MODE_LABEL[p.mode] ?? p.mode} · {PAYMENT_KIND_LABEL[p.kind] ?? p.kind} · {displayDateTime(new Date(p.at))} · {p.by.name}
                    {p.reference ? ` · ref ${p.reference}` : ''}
                  </span>
                  {p.cancelled ? (
                    <span className="er-sub">Cancelled by {p.cancelled.by.name}: {p.cancelled.reason}</span>
                  ) : null}
                  <span className="rev-actions">
                    <button type="button" className="btn-secondary btn-sm" onClick={() => void printAReceipt(p)}>
                      <Printer size={13} aria-hidden="true" /> Receipt
                    </button>
                    {admin && !p.cancelled && !settled && (
                      <button type="button" className="btn-danger-soft btn-sm" onClick={() => setDialog({ type: 'cancel', payment: p })}>
                        Cancel payment
                      </button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}

          {refunds.length > 0 && (
            <>
              <h4 className="rev-sub-title">Refunds</h4>
              <ul className="rev-lines">
                {refunds.map((r) => (
                  <li key={r._id} className="rev-line">
                    <span className="rev-line-top">
                      <span className="rev-line-name">{r.number}</span>
                      <b>{formatRupees(r.paid?.amount ?? r.amount)}</b>
                    </span>
                    <span>
                      <span className={`status-pill sm ${REFUND_TONE[r.state]}`}>{r.state === 'void' ? 'Void' : REFUND_STATE_LABEL[r.state]}</span>
                      {r.state === 'void' && <span className="er-sub"> {r.voidReason ? `${r.voidReason}. ` : ''}Void — nothing left to refund</span>}
                      {r.state === 'paid' && r.paid && <span className="er-sub"> {PAY_MODE_LABEL[r.paid.mode] ?? r.paid.mode} · {r.paid.by.name}</span>}
                    </span>
                    {r.state === 'approved' && (
                      <span className="rev-actions">
                        <button type="button" className="btn-primary btn-sm" onClick={() => setDialog({ type: 'refund', refund: r })}>
                          Pay refund
                        </button>
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}

          {estimate && (
            <section className="rev-bill-est" aria-label="Estimate">
              <h4 className="rev-sub-title">Estimate</h4>
              <dl className="rev-totals rev-est-totals">
                <div>
                  <dt>Estimated total</dt>
                  <dd>{formatRupees(estimate.total)}</dd>
                </div>
                <div>
                  <dt>Likely range</dt>
                  <dd>
                    {formatRupees(estimate.low)} to {formatRupees(estimate.high)}
                  </dd>
                </div>
              </dl>
              <ul className="rev-lines">
                {estimate.lines.map((l, i) => (
                  <li key={`${l.name}-${i}`} className="rev-line">
                    <span className="rev-line-top">
                      <span className="rev-line-name">{l.name}</span>
                      <span className="lab-num">{formatRupees(l.amount)}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="er-sub rev-est-note">
                A price guide, not a bill · drafted {displayDateTime(new Date(estimate.at))}. The days and extra lines are edited in the Estimates tab.
              </p>
              <span className="rev-actions">
                <button type="button" className="btn-secondary btn-sm" onClick={() => void printTheEstimate()}>
                  <Printer size={13} aria-hidden="true" /> Print estimate
                </button>
              </span>
            </section>
          )}
        </aside>
      </div>

      {dialog?.type === 'pay' && <TakePaymentDialog bill={bill} suggested={dialog.suggested} onClose={() => setDialog(null)} onDone={changed} />}
      {dialog?.type === 'charge' && <AddChargeDialog bill={bill} onClose={() => setDialog(null)} onDone={changed} />}
      {dialog?.type === 'correct' && <CorrectionDialog bill={bill} line={dialog.line} kinds={dialog.kinds} onClose={() => setDialog(null)} onDone={changed} />}
      {dialog?.type === 'refund' && <RefundDialog mode="pay" billId={bill._id} refund={dialog.refund} onClose={() => setDialog(null)} onDone={changed} />}
      {dialog?.type === 'cancel' && (
        <ReasonDialog
          title="Cancel this payment?"
          summary={`${dialog.payment.receiptNumber}: ${formatRupees(dialog.payment.amount)} by ${PAY_MODE_LABEL[dialog.payment.mode] ?? dialog.payment.mode}. The receipt stays on record, marked cancelled.`}
          keepLabel="Keep payment"
          confirmLabel="Cancel payment"
          submit={(reason) => revenueService.cancelPayment(dialog.payment._id, reason)}
          onClose={() => setDialog(null)}
          onDone={() => {
            showToast('Payment cancelled.', 'success');
            changed();
          }}
        />
      )}
    </div>
  );
};
