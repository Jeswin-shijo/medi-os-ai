import React, { useState } from 'react';
import { MessageCircle, Plus, Send, X } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { ambulanceService } from '../../services';
import { errorMessage } from '../../services/api';
import type { AmbulanceBase } from '../../types';

const pretty = (n: string) => {
  const d = n.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : `+${d}`;
};

/**
 * The WhatsApp numbers that get an alert for every urgent or critical ambulance run (dispatched, and again when the
 * patient is on the way in). Front desk and admin edit the list and can send a test message.
 */
export const AlertNumbersPanel: React.FC<{ base: AmbulanceBase | null; canEdit: boolean; onChange: (b: AmbulanceBase) => void }> = ({ base, canEdit, onChange }) => {
  const { showToast } = useApp();
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const numbers = base?.alertNumbers ?? [];
  const provider = base?.whatsappProvider ?? 'none';

  const save = async (next: string[]) => {
    setBusy(true);
    try {
      onChange(await ambulanceService.setAlertNumbers(next));
      return true;
    } catch (err) {
      showToast(errorMessage(err), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    const d = draft.replace(/\D/g, '');
    if (d.length < 10) return showToast('Enter a 10-digit mobile number.', 'warning');
    if (await save([...numbers, d])) setDraft('');
  };
  const test = async () => {
    setBusy(true);
    try {
      const res = await ambulanceService.testAlert();
      const failed = res.filter((r) => r.status === 'failed');
      if (failed.length) showToast(`Not sent to ${failed.map((f) => `${pretty(f.to)} (${f.error})`).join(', ')}`, 'error');
      else if (res.every((r) => r.status === 'simulated')) showToast('Test logged on the server (simulated mode, nothing was sent). See the note below.', 'info');
      else showToast(`Test sent to ${res.length} number${res.length === 1 ? '' : 's'}`);
    } catch (err) {
      showToast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="amb-wa-panel" aria-label="WhatsApp emergency alerts">
      <div className="amb-wa-head">
        <span className="amb-wa-icon">
          <MessageCircle size={18} />
        </span>
        <div>
          <b>WhatsApp emergency alerts</b>
          <small>Every urgent or critical run: when it is dispatched, and when the patient is on the way in.</small>
        </div>
        {canEdit && numbers.length > 0 && (
          <button className="btn-outline-blue" style={{ marginLeft: 'auto' }} disabled={busy} onClick={() => void test()}>
            <Send size={15} /> Send test
          </button>
        )}
      </div>
      <div className="amb-wa-list">
        {numbers.map((n) => (
          <span key={n} className="amb-wa-chip">
            {pretty(n)}
            {canEdit && (
              <button aria-label={`Remove ${pretty(n)}`} disabled={busy} onClick={() => void save(numbers.filter((x) => x !== n))}>
                <X size={13} />
              </button>
            )}
          </span>
        ))}
        {!numbers.length && <span className="amb-wa-empty">No numbers yet.</span>}
        {canEdit && (
          <span className="amb-wa-add">
            <input
              inputMode="tel"
              placeholder="Add mobile number"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void add()}
              aria-label="Add a WhatsApp alert number"
            />
            <button className="btn-primary" disabled={busy || !draft.trim()} onClick={() => void add()} aria-label="Add number">
              <Plus size={15} />
            </button>
          </span>
        )}
      </div>
      {provider !== 'meta' && (
        <p className="amb-wa-note">
          {provider === 'simulated'
            ? 'Simulated mode: alerts are logged on the server, not sent. To send real WhatsApp messages, the server needs WHATSAPP_PROVIDER=meta with a WhatsApp Business (Cloud API) token.'
            : 'WhatsApp alerts are off on the server (WHATSAPP_PROVIDER=none).'}
        </p>
      )}
    </section>
  );
};
