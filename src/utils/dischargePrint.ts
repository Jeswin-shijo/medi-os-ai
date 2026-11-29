import { dischargeService, settingsService } from '../services';
import type { DischargeGatePass, DischargeSummaryView } from '../types';
import { displayDateTime } from './clinicDate';
import { escapeHtml as h, printDocument } from './print';

/**
 * The header a discharge printout carries (the gate pass and the summary): Settings → Discharge's gate-pass header,
 * or, while that is empty (its default), the hospital's name from Settings, as design 4.5 asks the pass to show. ''
 * when neither can be read; the print then says "MediOS Hospital", as Revenue's do.
 */
export async function printHeader(header: string): Promise<string> {
  if (header.trim()) return header;
  try {
    return (await settingsService.getSettings()).hospital?.name ?? '';
  } catch {
    return '';
  }
}

/** The summary's header: the gate pass's view carries its own, so the summary reads Settings → Discharge for it. */
export async function summaryHeader(): Promise<string> {
  let header = '';
  try {
    header = (await dischargeService.settings()).gatePassHeader ?? '';
  } catch {
    // The hospital's name instead (printHeader).
  }
  return printHeader(header);
}

// Revenue's print style (utils/revenuePrint.ts): the hospital header over a 2 px rule, a letter-spaced title, a
// two-column facts grid and a dashed footer; plus the gate pass's facts table and money line, and the summary's sections.
const STYLE = `<style>
  body { font-family: 'IBM Plex Sans', Arial, sans-serif; color: #111; font-size: 12px; margin: 0; }
  .hd { border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 14px; }
  .hd .n { font-size: 16px; font-weight: 700; white-space: pre-line; }
  h1 { font-size: 22px; letter-spacing: .14em; margin: 0 0 10px; }
  .meta { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 24px; margin-bottom: 14px; }
  .meta span { color: #555; }
  .note { border: 1px solid #999; padding: 6px 8px; margin-bottom: 12px; }
  .ft { margin-top: 22px; font-size: 10px; color: #555; border-top: 1px dashed #999; padding-top: 6px; }
  .title { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .reprint { border: 2px solid #111; padding: 2px 8px; font-size: 12px; font-weight: 700; letter-spacing: .14em; }
  .no { font-size: 18px; font-weight: 700; letter-spacing: .04em; margin: -4px 0 12px; }
  .facts { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  .facts th, .facts td { text-align: left; vertical-align: top; padding: 5px 6px; border-bottom: 1px solid #ccc; }
  .facts th { width: 36%; font-weight: 400; color: #555; }
  .facts td { font-weight: 600; }
  .money { border: 2px solid #111; padding: 8px 10px; font-size: 14px; font-weight: 700; margin-bottom: 14px; }
  .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-top: 30px; }
  .sign div { border-top: 1px solid #111; padding-top: 4px; font-size: 10px; color: #555; }
  h2 { font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: #444; margin: 14px 0 4px; }
  .text { white-space: pre-line; margin: 0; line-height: 1.45; }
  .signed { margin-top: 18px; font-weight: 600; }
</style>`;

const head = (header: string) => `<div class="hd"><div class="n">${h(header || 'MediOS Hospital')}</div></div>`;
/** A clinic-clock time the API gives as ISO ("26 Sep 2026, 11:15 AM"). */
const at = (iso: string) => h(displayDateTime(new Date(iso)));

/**
 * The GATE PASS, on A5. Every fact is the server's: the number, the admitted and planned leaving times (clinic clock),
 * and the money line, printed as it comes. A reprint says REPRINT and is a copy of the first pass, so "Issued" stays
 * the first print's person and time.
 */
export function printGatePass(view: DischargeGatePass): void {
  const html = `${STYLE}${head(view.header)}<div class="title"><h1>GATE PASS</h1>${view.reprint ? '<span class="reprint">REPRINT</span>' : ''}</div>
<div class="no">${h(view.number)}</div>
<table class="facts"><tbody>
  <tr><th>Patient</th><td>${h(view.patient.name)}</td></tr>
  <tr><th>UHID</th><td>${h(view.patient.uhid)}</td></tr>
  <tr><th>Bed</th><td>${h(view.bedLabel)}</td></tr>
  <tr><th>Admitted</th><td>${at(view.admittedAt)}</td></tr>
  <tr><th>Planned leaving</th><td>${at(view.plannedLeaveAt)}</td></tr>
</tbody></table>
<div class="money">${h(view.billLine)}</div>
<div class="meta"><div><span>Issued by</span> ${h(view.issuedBy)}</div><div><span>Issued</span> ${at(view.issuedAt)}</div></div>
<div class="sign"><div>Issued by (signature)</div><div>Checked at the gate</div></div>
<div class="ft">${view.reprint ? `Reprinted ${h(displayDateTime())}: a copy of the pass issued above.` : 'Show this pass at the gate.'}</div>`;
  printDocument(`Gate pass ${view.number}`, html, { size: 'A5' });
}

/**
 * The summary (discharge summary, transfer letter, against-advice note or death summary), on A4: each section that has
 * text, in the editor's order (the course paragraph, then the doctor's note), then who signed it and when. An unsigned
 * draft says DRAFT; one kept after its order was cancelled says ARCHIVED.
 */
export function printSummary(summary: DischargeSummaryView, header: string): void {
  const sections = summary.layout
    .map((item) => {
      const text = (item.key === 'course' ? summary.course.text : summary.sections[item.key])?.trim();
      return text ? `<h2>${h(item.label)}</h2><p class="text">${h(text)}</p>` : '';
    })
    .join('');
  const signed = summary.signedBy && summary.signedAt ? `<p class="signed">Signed by ${h(summary.signedBy.name)} on ${at(summary.signedAt)}</p>` : '';
  const html = `${STYLE}${head(header)}<h1>${h(summary.title.toUpperCase())}</h1>
${summary.archivedAt ? `<div class="note"><b>ARCHIVED</b>: the discharge order was cancelled after this was signed. Kept for the record.</div>` : !signed ? '<div class="note"><b>DRAFT</b>: not signed yet.</div>' : ''}
${sections}
${signed}
<div class="ft">Printed ${h(displayDateTime())}.</div>`;
  printDocument(summary.title, html);
}
