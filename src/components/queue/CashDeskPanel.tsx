import React, { useCallback, useEffect, useState } from 'react';
import { Banknote, Check, Printer, TriangleAlert, X } from 'lucide-react';
import { receptionService } from '../../services';
import { errorMessage } from '../../services/api';
import { OpVisit } from '../../types';
import { minutesSince } from '../../utils/queue';

interface Props {
  /** How often to refresh, the same as the board. */
  pollMs: number;
  now: number;
  showToast: (message: string, tone?: 'success' | 'error' | 'info' | 'warning') => void;
  onPrint: (visit: OpVisit) => void;
  /** Called after a confirm or cancel so the board shows the new token at once. */
  onChanged: () => void;
}

const PAID_BY: Record<string, string> = { UPI: 'UPI', CASH: 'cash', CARD: 'card' };

/** What a needs-attention row says: what is missing, and whether the server still retries it or the desk must act. */
const attention = (v: OpVisit) => {
  if (!v.token) return 'Payment recorded — the token is still being issued. Refresh in a moment; if it stays, check the API log.';
  if (!v.billByHand) return `Paid, token ${v.token.label} issued, but the payment is not on the bill yet. It is retried automatically; if it stays, check the API log.`;
  // The OP number carries the visit's day, as its slip shows it.
  const paid = [`paid ₹${v.fee}`, v.method && `by ${PAID_BY[v.method] ?? v.method}`].filter(Boolean).join(' ');
  return `${v.opNumber ? `Visit ${v.opNumber}: ${paid}` : paid.charAt(0).toUpperCase() + paid.slice(1)}, token ${v.token.label}, but the payment never reached a bill and is no longer retried. Add the consultation and the payment by hand on the Revenue page.`;
};

/** Cash at the counter: patients who chose "pay cash" at the kiosk and show a four-digit code here. */
export const CashDeskPanel: React.FC<Props> = ({ pollMs, now, showToast, onPrint, onChanged }) => {
  const [visits, setVisits] = useState<OpVisit[] | null>(null);
  const [stuck, setStuck] = useState<OpVisit[]>([]);
  const [paid, setPaid] = useState<OpVisit | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [stuckFailed, setStuckFailed] = useState(false);

  // The two lists settle on their own: a failure of one must not hide the other.
  const load = useCallback(
    () =>
      Promise.allSettled([receptionService.visits({ status: 'awaiting-cash' }), receptionService.visits({ status: 'needs-attention' })]).then(([waiting, attention]) => {
        if (waiting.status === 'fulfilled') setVisits(waiting.value);
        setFailed(waiting.status === 'rejected');
        if (attention.status === 'fulfilled') setStuck(attention.value);
        setStuckFailed(attention.status === 'rejected');
      }),
    []
  );

  useEffect(() => {
    load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, pollMs);
    return () => window.clearInterval(timer);
  }, [load, pollMs]);

  const run = async (id: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(id);
    try {
      await action();
    } catch (err) {
      showToast(errorMessage(err), 'error');
    } finally {
      setBusy(null);
      load();
      onChanged();
    }
  };

  const confirm = (v: OpVisit) =>
    run(v.id, async () => {
      const done = await receptionService.confirmCash(v.id);
      setPaid(done);
      showToast(done.token ? `Paid. Token ${done.token.label} for ${done.doctor.name}` : 'Paid. The token is still being issued.', 'success');
    });

  const cancel = (v: OpVisit) => {
    if (!window.confirm(`Cancel the cash visit for ${v.patient.name}? No token will be issued.`)) return;
    return run(v.id, async () => {
      await receptionService.cancel(v.id);
      showToast(`Visit for ${v.patient.name} cancelled`, 'info');
    });
  };

  return (
    <div className="medios-card" style={{ padding: visits && !visits.length && !paid && !stuck.length ? '10px 14px' : 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <h3 style={{ fontSize: 'var(--fs-h3)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
        <Banknote size={18} color="var(--blue-text)" />
        Cash at the counter
        {!!visits?.length && (
          <span className="badge-pill" style={{ backgroundColor: 'var(--orange-light)', color: 'var(--orange-dark)' }}>
            {visits.length} waiting to pay
          </span>
        )}
      </h3>

      {failed && <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--red-dark)' }}>Cash list not updating. Trying again.</p>}

      {paid && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--green-light)' }}>
          <Check size={16} color="var(--green-dark)" />
          <div style={{ flex: 1, minWidth: 0, fontSize: 'var(--fs-sm)' }}>
            <div style={{ fontWeight: 600 }}>
              {paid.patient.name} paid
              {paid.token && (
                <>
                  : token <span style={{ fontFamily: 'var(--font-mono)' }}>{paid.token.label}</span>
                </>
              )}
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>{paid.doctor.name}</div>
          </div>
          {paid.token && (
            <button className="btn-outline-blue btn-sm" style={{ borderColor: 'var(--border-strong)' }} onClick={() => onPrint(paid)}>
              <Printer size={13} />
              Print slip
            </button>
          )}
          <button className="icon-btn" style={{ width: 28, height: 28 }} aria-label="Dismiss" onClick={() => setPaid(null)}>
            <X size={13} />
          </button>
        </div>
      )}

      {visits?.map((v) => {
        const waited = minutesSince(v.createdAt, now);
        return (
          <div key={v.id} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 0', borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{ fontFamily: 'var(--font-mono)', fontSize: 30, fontWeight: 600, letterSpacing: 3, color: 'var(--blue-text)', backgroundColor: 'var(--blue-light)', borderRadius: 'var(--radius-md)', padding: '2px 10px' }}
                aria-label={`Code ${v.paymentCode ?? ''}`}
              >
                {v.paymentCode ?? '----'}
              </div>
              <div style={{ flex: 1, minWidth: 0, fontSize: 'var(--fs-sm)' }}>
                <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.patient.name}</div>
                <div style={{ fontSize: 'var(--fs-2xs)', color: 'var(--text-muted)' }}>
                  {v.doctor.name} · ₹{v.fee} · {v.kioskName || 'Kiosk'} · waiting {waited ?? 'a while'}
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn-primary btn-sm" style={{ flex: 1 }} disabled={!!busy} onClick={() => confirm(v)}>
                <Check size={13} />
                Confirm ₹{v.fee} received
              </button>
              <button className="btn-danger-soft btn-sm" disabled={!!busy} onClick={() => cancel(v)}>
                Cancel
              </button>
            </div>
          </div>
        );
      })}
      {visits && !visits.length && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>No one is waiting to pay cash.</p>}
      {!visits && !failed && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>Loading…</p>}

      {stuckFailed && <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--red-dark)' }}>The needs-attention list is not updating.</p>}
      {stuck.length > 0 && (
        <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 'var(--fs-sm)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--orange-dark)' }}>
            <TriangleAlert size={14} />
            Needs attention
          </div>
          {stuck.map((v) => (
            <div key={v.id} style={{ fontSize: 'var(--fs-xs)', color: v.billByHand ? 'var(--red-dark)' : 'var(--text-secondary)', lineHeight: 1.4 }}>
              <strong>{v.patient.name}</strong> · {v.doctor.name}. {attention(v)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
