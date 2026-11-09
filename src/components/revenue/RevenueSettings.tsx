import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RevenueConfig, RevenueWardGroup } from '../../types';
import { formatRupees } from '../../utils/money';

/** Number text for the server; empty becomes 0 so the server's own message explains the problem. */
const num = (v: string): number => (v.trim() === '' ? 0 : Number(v));

const GROUPS: { key: RevenueWardGroup; label: string }[] = [
  { key: 'general', label: 'General wards' },
  { key: 'private', label: 'Private and deluxe rooms' },
  { key: 'critical', label: 'ICU and HDU' }
];
/** The ward types with a stay and an allowance (the emergency room has none). */
const WARDS: { key: string; label: string }[] = [
  { key: 'general', label: 'General' },
  { key: 'paediatric', label: 'Paediatric' },
  { key: 'maternity', label: 'Maternity' },
  { key: 'private', label: 'Private' },
  { key: 'twin', label: 'Twin sharing' },
  { key: 'deluxe', label: 'Deluxe' },
  { key: 'isolation', label: 'Isolation' },
  { key: 'icu', label: 'ICU' },
  { key: 'hdu', label: 'HDU' }
];
const CLOCKS: { key: 'final' | 'topup' | 'refund'; label: string; hint: string }[] = [
  { key: 'final', label: 'Final bill', hint: 'Minutes from the request to a prepared final bill.' },
  { key: 'topup', label: 'Top-up', hint: 'Minutes the family has to pay a top-up before it escalates.' },
  { key: 'refund', label: 'Refund', hint: 'Minutes from approval until the refund is paid back.' }
];

/** A card that saves one section and shows the server's refusal next to its own button. */
function useSection(save: () => Promise<unknown>, done: string) {
  const { showToast } = useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await save();
      showToast(done, 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  return { saving, error, setError, submit };
}

const SaveRow: React.FC<{ s: { saving: boolean; error: string | null; submit(): void }; label?: string }> = ({ s, label = 'Save' }) => (
  <>
    {s.error && (
      <p className="cs-error" role="alert">
        {s.error}
      </p>
    )}
    <div className="cs-actions es-end">
      <button type="button" className="btn-primary" disabled={s.saving} onClick={() => void s.submit()}>
        {s.saving ? 'Saving…' : label}
      </button>
    </div>
  </>
);

/** Changed entries only: unchanged ones are left out so a value the server would now refuse is never re-sent. */
function changed(next: Record<string, string>, saved: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of Object.keys(next)) if (num(next[k]) !== saved[k]) out[k] = num(next[k]);
  return out;
}
const asText = (r: Record<string, number>, keys: string[]): Record<string, string> => Object.fromEntries(keys.map((k) => [k, String(r[k] ?? 0)]));

interface CardProps {
  cfg: RevenueConfig;
  onSaved(c: RevenueConfig): void;
}

const Deposits: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const [v, setV] = useState(() => asText(cfg.deposits, GROUPS.map((g) => g.key)));
  const s = useSection(async () => onSaved(await revenueService.saveSettings({ deposits: changed(v, cfg.deposits) } as Partial<RevenueConfig>)), 'Deposits saved');
  return (
    <section className="medios-card cs-card" aria-label="Deposits">
      <div className="card-header-row">
        <h3 className="card-title">Deposits</h3>
      </div>
      <p className="co-note">What the desk asks for when a patient is admitted, by kind of ward. Whole rupees, 0 to 1,00,00,000. Emergency stays are never asked for a deposit.</p>
      {GROUPS.map((g) => (
        <div className="ls-row" key={g.key}>
          <span className="ls-row-name">{g.label}</span>
          <span className="ls-inputs">
            ₹
            <input className="input-field" type="number" inputMode="numeric" aria-label={`Deposit, ${g.label}`} value={v[g.key]} onChange={(e) => setV({ ...v, [g.key]: e.target.value })} />
          </span>
        </div>
      ))}
      <SaveRow s={s} />
    </section>
  );
};

const Estimates: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const keys = WARDS.map((w) => w.key);
  const [stay, setStay] = useState(() => asText(cfg.stay, keys));
  const [allow, setAllow] = useState(() => asText(cfg.allowance, keys));
  const s = useSection(
    async () => onSaved(await revenueService.saveSettings({ stay: changed(stay, cfg.stay), allowance: changed(allow, cfg.allowance) } as Partial<RevenueConfig>)),
    'Estimate defaults saved'
  );
  return (
    <section className="medios-card cs-card" aria-label="Estimate defaults">
      <div className="card-header-row">
        <h3 className="card-title">Estimate defaults</h3>
      </div>
      <p className="co-note">
        An estimate of a stay uses the expected days and a daily allowance for tests and medicines, per ward. Days 1 to 60; allowance 0 to {formatRupees(1000000)} a day. The desk can still change the days on one estimate.
      </p>
      {WARDS.map((w) => (
        <div className="ls-row" key={w.key}>
          <span className="ls-row-name">{w.label}</span>
          <span className="ls-inputs">
            <input className="input-field" type="number" inputMode="numeric" aria-label={`Expected days, ${w.label}`} value={stay[w.key]} onChange={(e) => setStay({ ...stay, [w.key]: e.target.value })} />
            days · ₹
            <input className="input-field" type="number" inputMode="numeric" aria-label={`Daily allowance, ${w.label}`} value={allow[w.key]} onChange={(e) => setAllow({ ...allow, [w.key]: e.target.value })} />
            a day
          </span>
        </div>
      ))}
      <SaveRow s={s} />
    </section>
  );
};

const Threshold: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const [v, setV] = useState(String(cfg.topupThreshold));
  const s = useSection(async () => onSaved(await revenueService.saveSettings({ topupThreshold: num(v) })), 'Top-up threshold saved');
  return (
    <section className="medios-card cs-card" aria-label="Top-up threshold">
      <div className="card-header-row">
        <h3 className="card-title">Top-up threshold</h3>
      </div>
      <p className="co-note">When the charges reach this share of what the patient has paid in, the agent asks the desk for a top-up. A whole percent, 50 to 100.</p>
      <div className="ls-row">
        <span className="ls-row-name">Ask for a top-up at</span>
        <span className="ls-inputs">
          <input className="input-field" type="number" inputMode="numeric" aria-label="Top-up threshold, percent" value={v} onChange={(e) => setV(e.target.value)} />%
        </span>
      </div>
      <SaveRow s={s} />
    </section>
  );
};

const Grace: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const [v, setV] = useState(String(cfg.graceHours));
  // 0 is a real choice here (no grace), so an empty box is refused rather than saved as 0.
  const s = useSection(async () => {
    if (v.trim() === '') throw new Error('Give the checkout grace in whole hours, from 0 to 24.');
    onSaved(await revenueService.saveSettings({ graceHours: num(v) }));
  }, 'Checkout grace saved');
  return (
    <section className="medios-card cs-card" aria-label="Checkout grace">
      <div className="card-header-row">
        <h3 className="card-title">Checkout grace</h3>
      </div>
      <p className="co-note">
        When a stay&apos;s bill is settled while its discharge order is in progress, no new bed day or nursing period is charged for this long after, so a patient waiting for the gate pass or transport is not billed again. Whole hours, 0 to 24.
      </p>
      <div className="ls-row">
        <span className="ls-row-name">Checkout grace (hours)</span>
        <span className="ls-inputs">
          <input className="input-field" type="number" inputMode="numeric" aria-label="Checkout grace, hours" value={v} onChange={(e) => setV(e.target.value)} />
          hours
        </span>
      </div>
      <SaveRow s={s} />
    </section>
  );
};

const Clocks: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const [v, setV] = useState(() => asText(cfg.clocks, CLOCKS.map((c) => c.key)));
  const s = useSection(async () => onSaved(await revenueService.saveSettings({ clocks: changed(v, cfg.clocks) } as Partial<RevenueConfig>)), 'Clock targets saved');
  return (
    <section className="medios-card cs-card" aria-label="Clock targets">
      <div className="card-header-row">
        <h3 className="card-title">Clock targets</h3>
      </div>
      <p className="co-note">Minutes, 1 to 10080. The Coordinator escalates a task that runs past its target.</p>
      {CLOCKS.map((c) => (
        <div className="ls-row" key={c.key}>
          <span className="ls-row-name">
            {c.label}
            <small>{c.hint}</small>
          </span>
          <span className="ls-inputs">
            <input className="input-field" type="number" inputMode="numeric" aria-label={`${c.label} target, minutes`} value={v[c.key]} onChange={(e) => setV({ ...v, [c.key]: e.target.value })} />
            min
          </span>
        </div>
      ))}
      <SaveRow s={s} />
    </section>
  );
};

const Header: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const [v, setV] = useState(cfg.receiptHeader);
  const s = useSection(async () => onSaved(await revenueService.saveSettings({ receiptHeader: v })), 'Receipt header saved');
  return (
    <section className="medios-card cs-card" aria-label="Receipt header">
      <div className="card-header-row">
        <h3 className="card-title">Receipt header</h3>
      </div>
      <p className="co-note">The first lines of every printed bill, receipt and estimate. Up to 120 characters.</p>
      <label className="form-label" htmlFor="rev-header">Header text</label>
      <input id="rev-header" className="input-field" maxLength={120} value={v} onChange={(e) => setV(e.target.value)} />
      <p className="co-note">{v.length}/120</p>
      <SaveRow s={s} />
    </section>
  );
};

/** Settings → Revenue (admin): deposits, estimate defaults, top-up threshold, checkout grace, clock targets and the receipt header. */
export const RevenueSettings: React.FC = () => {
  const [cfg, setCfg] = useState<RevenueConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    revenueService
      .settings()
      .then((c) => alive && setCfg(c))
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [tries]);

  if (!cfg) {
    return (
      <div className="cs-wrap">
        <p className="data-empty" role={loadError ? 'alert' : undefined}>
          {loadError ?? 'Loading the revenue settings…'}
          {loadError && (
            <>
              {' '}
              <button type="button" className="btn-secondary btn-sm" onClick={() => { setLoadError(null); setTries((n) => n + 1); }}>
                Try again
              </button>
            </>
          )}
        </p>
      </div>
    );
  }
  // Each card keeps its own draft; the key restarts a card from the saved values after it saves.
  const saved = (c: RevenueConfig) => setCfg(c);
  return (
    <div className="cs-wrap">
      <p className="co-note">
        Doctor fees are set in Settings → Departments, and ward bed rates in the Bed Agent. Prices of other items are on the Revenue Agent&apos;s Price list.
      </p>
      <Deposits cfg={cfg} onSaved={saved} />
      <Estimates cfg={cfg} onSaved={saved} />
      <Threshold cfg={cfg} onSaved={saved} />
      <Grace cfg={cfg} onSaved={saved} />
      <Clocks cfg={cfg} onSaved={saved} />
      <Header cfg={cfg} onSaved={saved} />
    </div>
  );
};
