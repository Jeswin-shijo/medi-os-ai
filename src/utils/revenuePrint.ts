import type { RevenueBillView, RevenueChargeLine, RevenueEstimate, RevenueReceipt } from '../types';
import { displayDateTime } from './clinicDate';
import { formatRupees } from './money';
import { escapeHtml as h, printDocument } from './print';
import { BILL_KIND_LABEL, CATEGORY_LABEL, CATEGORY_ORDER, PAY_MODE_LABEL, PAYMENT_KIND_LABEL, balanceText } from './revenue';

const STYLE = `<style>
  body { font-family: 'IBM Plex Sans', Arial, sans-serif; color: #111; font-size: 12px; margin: 0; }
  .hd { border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 14px; }
  .hd .n { font-size: 16px; font-weight: 700; white-space: pre-line; }
  h1 { font-size: 22px; letter-spacing: .14em; margin: 0 0 10px; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; margin-bottom: 14px; }
  .meta span { color: #555; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { text-align: left; padding: 5px 6px; border-bottom: 1px solid #ccc; }
  th { font-size: 10px; text-transform: uppercase; letter-spacing: .06em; color: #444; }
  .r { text-align: right; }
  .cat td { background: #f1f1f1; font-weight: 700; }
  .rev { text-decoration: line-through; color: #777; }
  .tot td { border-bottom: 0; padding: 3px 6px; }
  .tot .big td { font-size: 14px; font-weight: 700; border-top: 2px solid #111; padding-top: 6px; }
  .note { border: 1px solid #999; padding: 6px 8px; margin-bottom: 12px; }
  .ft { margin-top: 22px; font-size: 10px; color: #555; border-top: 1px dashed #999; padding-top: 6px; }
  .big-amount { font-size: 26px; font-weight: 700; margin: 8px 0 14px; }
</style>`;

const head = (header: string) => `<div class="hd"><div class="n">${h(header || 'MediOS Hospital')}</div></div>`;

const linesByCategory = (lines: RevenueChargeLine[]): string =>
  CATEGORY_ORDER.map((cat) => {
    const rows = lines.filter((l) => l.category === cat);
    if (!rows.length) return '';
    const sum = rows.reduce((t, l) => t + l.amount, 0);
    return `<tr class="cat"><td colspan="3">${h(CATEGORY_LABEL[cat])}</td><td class="r">${h(formatRupees(sum))}</td></tr>${rows
      .map(
        (l) =>
          `<tr class="${l.reversed ? 'rev' : ''}"><td>${h(l.name)}${l.needsPrice ? ' (price to be confirmed)' : ''}${l.reversed ? ' (reversed)' : ''}</td><td class="r">${l.qty}</td><td class="r">${h(formatRupees(l.unitPrice))}</td><td class="r">${h(formatRupees(l.amount))}</td></tr>`
      )
      .join('')}`;
  }).join('');

/** The itemised BILL (or the final bill), by category, with payments and the balance now. */
export function printBill(view: RevenueBillView, header: string): void {
  const { bill, lines, payments, refunds } = view;
  const live = payments.filter((p) => !p.cancelled);
  const needsPrice = lines.some((l) => l.needsPrice && !l.reversed);
  const bal = balanceText(bill.totals.balance, bill.state);
  const refundsPaid = refunds.filter((r) => r.state === 'paid');
  const html = `${STYLE}${head(header)}<h1>${bill.state === 'open' ? 'BILL' : 'FINAL BILL'}</h1>
<div class="meta">
  <div><span>Patient</span> ${h(bill.patientName)} (${h(bill.patientUhid)})</div><div><span>Bill no.</span> ${h(bill.number)}</div>
  <div><span>Type</span> ${h(BILL_KIND_LABEL[bill.kind] ?? bill.kind)}</div><div><span>Printed</span> ${h(displayDateTime())}</div>
</div>
${needsPrice ? '<div class="note">Some charges are still waiting for a price, so the total may change.</div>' : ''}
<table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Price</th><th class="r">Amount</th></tr></thead><tbody>${linesByCategory(lines)}</tbody></table>
<table class="tot"><tbody>
  <tr><td>Charges</td><td class="r">${h(formatRupees(bill.totals.charges))}</td></tr>
  <tr><td>Discounts</td><td class="r">${h(formatRupees(bill.totals.discounts))}</td></tr>
  <tr><td>Paid</td><td class="r">${h(formatRupees(bill.totals.payments))}</td></tr>
  ${bill.totals.refunds ? `<tr><td>Refunded</td><td class="r">${h(formatRupees(bill.totals.refunds))}</td></tr>` : ''}
  <tr class="big"><td>${h(bal.label)}</td><td class="r">${bill.totals.balance === 0 ? '' : h(formatRupees(Math.abs(bill.totals.balance)))}</td></tr>
</tbody></table>
${
  live.length
    ? `<table><thead><tr><th>Receipt</th><th>Mode</th><th>Kind</th><th class="r">Amount</th></tr></thead><tbody>${live
        .map((p) => `<tr><td>${h(p.receiptNumber)}</td><td>${h(PAY_MODE_LABEL[p.mode] ?? p.mode)}</td><td>${h(PAYMENT_KIND_LABEL[p.kind] ?? p.kind)}</td><td class="r">${h(formatRupees(p.amount))}</td></tr>`)
        .join('')}</tbody></table>`
    : ''
}
${refundsPaid.length ? `<p>Refunds paid: ${refundsPaid.map((r) => h(`${r.number} ${formatRupees(r.paid?.amount ?? r.amount)}`)).join(', ')}</p>` : ''}
<div class="ft">This is a computer-generated bill.</div>`;
  printDocument(`Bill ${bill.number}`, html);
}

/** The RECEIPT of one payment. A reprint shows the bill's balance now, so the line says so, worded by the bill's state now. */
export function printReceipt(r: RevenueReceipt): void {
  const bal = balanceText(r.balance, r.billState);
  const html = `${STYLE}${head(r.header)}<h1>RECEIPT</h1>
<div class="meta">
  <div><span>Receipt no.</span> ${h(r.receiptNumber)}</div><div><span>Date</span> ${h(displayDateTime(new Date(r.at)))}</div>
  <div><span>Patient</span> ${h(r.patientName)} (${h(r.patientUhid)})</div><div><span>Bill no.</span> ${h(r.billNumber)}</div>
  <div><span>For</span> ${h(PAYMENT_KIND_LABEL[r.kind] ?? r.kind)}</div><div><span>Mode</span> ${h(PAY_MODE_LABEL[r.mode] ?? r.mode)}${r.reference ? ` (ref ${h(r.reference)})` : ''}</div>
  <div><span>Received by</span> ${h(r.receivedBy)}</div>
</div>
${r.cancelled ? `<div class="note"><b>CANCELLED</b> on ${h(displayDateTime(new Date(r.cancelled.at)))} by ${h(r.cancelled.by)}: ${h(r.cancelled.reason)}</div>` : ''}
<div>Amount received</div><div class="big-amount">${h(formatRupees(r.amount))}</div>
<table class="tot"><tbody><tr><td>Balance now</td><td class="r">${h(r.balance > 0 ? formatRupees(r.balance) : bal.text)}</td></tr></tbody></table>
<div class="ft">Thank you. Keep this receipt for your records.</div>`;
  printDocument(`Receipt ${r.receiptNumber}`, html);
}

/** The ESTIMATE: a range, not a promise. */
export function printEstimate(e: RevenueEstimate, ctx: { header: string; billNumber: string; patientName: string; patientUhid: string }): void {
  const rows = e.lines; // the lines already include the desk's extra lines
  const html = `${STYLE}${head(ctx.header)}<h1>ESTIMATE</h1>
<div class="meta">
  <div><span>Patient</span> ${h(ctx.patientName)} (${h(ctx.patientUhid)})</div><div><span>Bill no.</span> ${h(ctx.billNumber)}</div>
  <div><span>Expected stay</span> ${e.days} day${e.days === 1 ? '' : 's'}</div><div><span>Date</span> ${h(displayDateTime(new Date(e.at)))}</div>
</div>
<table><thead><tr><th>Item</th><th class="r">Amount</th></tr></thead><tbody>${rows.map((l) => `<tr><td>${h(l.name)}</td><td class="r">${h(formatRupees(l.amount))}</td></tr>`).join('')}</tbody></table>
<table class="tot"><tbody><tr class="big"><td>Estimated total</td><td class="r">${h(formatRupees(e.total))}</td></tr><tr><td>Likely range</td><td class="r">${h(formatRupees(e.low))} to ${h(formatRupees(e.high))}</td></tr></tbody></table>
<div class="ft">This is an estimate, not a bill. The final amount depends on the treatment given.</div>`;
  printDocument(`Estimate ${ctx.billNumber}`, html);
}
