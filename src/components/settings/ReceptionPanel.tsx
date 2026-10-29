import React, { useState } from 'react';
import { CheckCircle2, RefreshCw, Save, TabletSmartphone } from 'lucide-react';
import { opdService, receptionService, settingsService } from '../../services';
import { errorMessage } from '../../services/api';
import { useLoader } from '../../hooks/useLoader';
import { useApp } from '../../context/appContextCore';
import type { OpDoctor, ReceptionSettings } from '../../types';
import { Field, SectionTitle, Select, Toggle } from '../screens/SettingsScreen';

const INPUT: React.CSSProperties = { height: 32, fontSize: 12.5, padding: '0 11px' };

type Provider = 'sample' | 'none';
const providerLine = (label: string, p: Provider) => `${label}: ${p === 'sample' ? 'SAMPLE mode' : 'off'}`;

const METHODS: { key: keyof ReceptionSettings['methods']; label: string; desc: string }[] = [
  { key: 'upi', label: 'UPI', desc: 'Patient scans a QR code on the kiosk.' },
  { key: 'cash', label: 'Cash', desc: 'Patient pays at the counter; staff confirm in Token Queue.' },
  { key: 'card', label: 'Card', desc: 'Patient pays on the card machine.' }
];

export const ReceptionPanel: React.FC = () => {
  const { user, showToast } = useApp();
  const isAdmin = user?.role === 'admin';
  const [form, setForm] = useState<ReceptionSettings | null>(null);
  const [doctors, setDoctors] = useState<OpDoctor[]>([]);
  const [providers, setProviders] = useState<{ paymentProvider: Provider; smsProvider: Provider } | null>(null);
  const [idle, setIdle] = useState('60');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { loading } = useLoader(
    () => Promise.all([settingsService.getSettings(), opdService.doctors({ activeOnly: true }), receptionService.status().catch(() => null)]),
    ([s, d, status]) => {
      setForm(s.reception);
      setIdle(String(s.reception.idleSeconds));
      setDoctors(d);
      setProviders(status);
    },
    []
  );

  if (!form) return <p className="data-empty">{loading ? 'Loading kiosk settings…' : 'Kiosk settings could not be loaded.'}</p>;

  const set = <K extends keyof ReceptionSettings>(key: K, value: ReceptionSettings[K]) => {
    setForm(f => f && { ...f, [key]: value });
    setSaved(false);
  };
  const setMethod = (key: keyof ReceptionSettings['methods'], on: boolean) => set('methods', { ...form.methods, [key]: on });

  const save = async () => {
    const seconds = Number(idle);
    if (!Number.isInteger(seconds) || seconds < 30 || seconds > 300) return setError('Inactivity must be between 30 and 300 seconds.');
    if (!form.methods.upi && !form.methods.cash && !form.methods.card) return setError('Keep at least one way to pay switched on.');
    setSaving(true);
    setError(null);
    try {
      // The API merges per section, so the whole reception object goes back, never a partial one.
      const next = await settingsService.saveReception({ ...form, idleSeconds: seconds });
      setForm(next.reception);
      setIdle(String(next.reception.idleSeconds));
      setSaved(true);
      showToast('Kiosk settings saved', 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const ro = !isAdmin;
  const doctorOptions = [{ value: '', label: 'First active doctor' }, ...doctors.map(d => ({ value: d.id, label: d.name }))];

  return (
    <div className="medios-card" style={{ padding: '14px 18px 18px' }}>
      <SectionTitle
        icon={TabletSmartphone}
        color="var(--blue-text)"
        title="Reception Kiosk"
        subtitle={ro ? 'Only an administrator can change these settings.' : 'Payments, defaults and wording for the self-service kiosk'}
        right={isAdmin ? (
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {saved && <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: 'var(--green-dark)', fontWeight: 500 }}><CheckCircle2 size={16} /> Saved!</span>}
            <button className="btn-primary" onClick={save} disabled={saving}>
              {saving ? <RefreshCw className="animate-spin" size={16} /> : <Save size={16} />}
              <span>Save</span>
            </button>
          </span>
        ) : undefined}
      />
      <div className="divider" style={{ margin: '14px 0 16px' }} />

      {providers && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16 }}>
          <span className={`badge-pill ${providers.paymentProvider === 'sample' ? 'badge-blue' : ''}`}>{providerLine('Payments', providers.paymentProvider)}</span>
          <span className={`badge-pill ${providers.smsProvider === 'sample' ? 'badge-blue' : ''}`}>{providerLine('SMS', providers.smsProvider)}</span>
        </div>
      )}

      <div className="cols-2" style={{ gap: 18, alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="form-label">Ways to pay</div>
          {METHODS.map(m => (
            <div key={m.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '10px 14px', backgroundColor: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{m.label}</div>
                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)', marginTop: 2 }}>{m.desc}</div>
              </div>
              <Toggle checked={form.methods[m.key]} onChange={v => setMethod(m.key, v)} label={m.label} disabled={ro} />
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Field label="Default doctor">
            {ro ? <div style={{ fontSize: 12.5 }}>{doctors.find(d => d.id === form.defaultDoctorId)?.name ?? 'First active doctor'}</div>
              : <Select value={form.defaultDoctorId} onChange={v => set('defaultDoctorId', v)} options={doctorOptions} />}
          </Field>
          <Field label="UPI payee name">
            <input className="input-field" style={INPUT} disabled={ro} value={form.upiPayeeName} onChange={e => set('upiPayeeName', e.target.value)} />
          </Field>
          <Field label="Tracking page address">
            <input className="input-field" style={INPUT} disabled={ro} value={form.trackingBaseUrl} placeholder={window.location.origin} onChange={e => set('trackingBaseUrl', e.target.value.trim().replace(/\/+$/, ''))} />
            <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>Used for the tracking link in SMS. Leave empty to send no link.</div>
          </Field>
          <Field label="Return to start after (seconds, 30 to 300)">
            <input className="input-field" style={{ ...INPUT, width: 120 }} inputMode="numeric" disabled={ro} value={idle} onChange={e => { setIdle(e.target.value.replace(/\D/g, '')); setSaved(false); }} />
          </Field>
          <Field label="Slip footer">
            <input className="input-field" style={INPUT} disabled={ro} value={form.slipFooter} onChange={e => set('slipFooter', e.target.value)} />
          </Field>
        </div>
      </div>
      {error && <p className="login-error" role="alert" style={{ margin: '14px 0 0' }}>{error}</p>}
    </div>
  );
};
