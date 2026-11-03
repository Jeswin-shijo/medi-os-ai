/** Escapes text for the HTML written into a print frame. */
export const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Prints a finished HTML body from a hidden frame (no pop-up), like `printTokenSlip`. `html` is the body and its own
 * <style>; the page is A4. The frame is removed after printing, and the app keeps focus.
 */
export function printDocument(title: string, html: string): void {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>@page { size: A4; margin: 14mm; }</style></head><body>${html}</body></html>`);
  doc.close();
  const win = frame.contentWindow!;
  const remove = () => {
    frame.remove();
    window.focus();
  };
  win.addEventListener('afterprint', () => window.setTimeout(remove, 100));
  window.setTimeout(() => win.print(), 50);
  window.setTimeout(remove, 60_000);
}
