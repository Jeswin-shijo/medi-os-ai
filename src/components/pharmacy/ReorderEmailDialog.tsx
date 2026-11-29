import React, { useEffect, useId, useState } from 'react';
import { Copy, Download, Mail, RefreshCw } from 'lucide-react';
import { pharmacyAgentService } from '../../services';
import { errorMessage } from '../../services/api';
import { useApp } from '../../context/appContextCore';
import type { PharmacyReorderDraft } from '../../types';
import { LabDialogShell } from '../lab/LabDialogShell';

const SUPPLIER_KEY = 'mediosPharmacySupplierEmail';
const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}$/;

const remembered = (): string => {
  try {
    return localStorage.getItem(SUPPLIER_KEY) ?? '';
  } catch {
    return '';
  }
};

/**
 * A purchase-order email for every product below its reorder level. Nothing is sent from the
 * app: staff edit it, then copy it, open it in their email app, or save it as a draft (.eml).
 */
export const ReorderEmailDialog: React.FC<{ onClose(): void }> = ({ onClose }) => {
  const uid = useId();
  const { showToast } = useApp();
  const [to, setTo] = useState(remembered);
  const [draft, setDraft] = useState<PharmacyReorderDraft | null>(null);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (email: string) => {
    setBusy(true);
    setError(null);
    try {
      const d = await pharmacyAgentService.reorderDraft(EMAIL.test(email.trim()) ? email.trim() : undefined);
      setDraft(d);
      setSubject(d.subject);
      setBody(d.body);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    void load(to);
    // Once on open; "Refresh list" reloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toValid = EMAIL.test(to.trim());
  const remember = () => {
    try {
      if (toValid) localStorage.setItem(SUPPLIER_KEY, to.trim());
    } catch {
      // Not remembered; the draft still works.
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`To: ${to}\nSubject: ${subject}\n\n${body}`);
      showToast('Email copied. Paste it into your email.');
    } catch {
      showToast('Could not copy. Select the text and copy it instead.', 'error');
    }
  };

  const openMail = () => {
    remember();
    const url = `mailto:${encodeURIComponent(to.trim())}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (url.length > 1900) showToast('The list is long; some email apps cut it. Use Download draft if it looks short.', 'info');
    window.location.href = url;
  };

  /** An unsent message file: Outlook, Thunderbird and Apple Mail open it as a draft ready to send. */
  const download = () => {
    remember();
    const b64 = (s: string) => btoa(unescape(encodeURIComponent(s)));
    const eml = [
      `To: ${to.trim()}`,
      `Subject: =?UTF-8?B?${b64(subject)}?=`,
      'X-Unsent: 1',
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      b64(body.replace(/\r?\n/g, '\r\n')).replace(/.{76}/g, '$&\r\n'),
      ''
    ].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([eml], { type: 'message/rfc822' }));
    a.download = `pharmacy-reorder-${new Date().toISOString().slice(0, 10)}.eml`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    showToast('Draft saved. Open the .eml file to send it from your email app.');
  };

  return (
    <LabDialogShell title="Reorder email to supplier" icon={<Mail size={18} color="var(--blue-text)" aria-hidden="true" />} busy={false} onClose={onClose} className="ph-reorder-dialog">
      <div className="modal-body admit-body ph-order-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="bagent-hint" style={{ margin: 0 }}>
          Every medicine below its reorder level, with a quantity that brings it to twice the level. Nothing is sent from MediOS: check it, then send it from your email.
        </p>
        <div>
          <label className="form-label" htmlFor={`${uid}-to`}>Supplier email</label>
          <input id={`${uid}-to`} className="input-field" type="email" value={to} placeholder="orders@supplier.in" onChange={(e) => setTo(e.target.value)} onBlur={remember} />
          {!toValid && to.trim() && <p className="admit-error" role="alert">Enter a valid email address.</p>}
        </div>
        {draft && (
          <p style={{ margin: 0, fontSize: 12.5 }}>
            {draft.items.length ? (
              <>
                <strong>{draft.items.length}</strong> medicine{draft.items.length === 1 ? '' : 's'} to order:{' '}
                {draft.items.map((i) => `${i.label} (${i.orderQty})`).join(', ')}
              </>
            ) : (
              'No medicine is below its reorder level.'
            )}
          </p>
        )}
        <div>
          <label className="form-label" htmlFor={`${uid}-subject`}>Subject</label>
          <input id={`${uid}-subject`} className="input-field" value={subject} onChange={(e) => setSubject(e.target.value)} disabled={!draft} />
        </div>
        <div>
          <label className="form-label" htmlFor={`${uid}-body`}>Message</label>
          <textarea
            id={`${uid}-body`}
            className="input-field"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            disabled={!draft}
            rows={14}
            style={{ height: 'auto', fontFamily: 'var(--font-mono, monospace)', fontSize: 12, lineHeight: '17px', resize: 'vertical' }}
          />
        </div>
        {busy && <p className="bagent-hint">Building the list…</p>}
        {error && (
          <p className="admit-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="modal-footer" style={{ flexWrap: 'wrap', gap: 8 }}>
        <button type="button" className="btn-secondary" onClick={() => void load(to)} disabled={busy}>
          <RefreshCw size={14} aria-hidden="true" /> Refresh list
        </button>
        <button type="button" className="btn-secondary" onClick={() => void copy()} disabled={!draft}>
          <Copy size={14} aria-hidden="true" /> Copy
        </button>
        <button type="button" className="btn-secondary" onClick={download} disabled={!draft || !toValid}>
          <Download size={14} aria-hidden="true" /> Download draft (.eml)
        </button>
        <button type="button" className="btn-primary" onClick={openMail} disabled={!draft || !toValid}>
          <Mail size={14} aria-hidden="true" /> Open in email app
        </button>
      </div>
    </LabDialogShell>
  );
};
