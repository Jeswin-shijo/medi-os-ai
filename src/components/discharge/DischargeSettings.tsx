import React, { useEffect, useId, useState } from 'react';
import { Lock } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { coordinatorService, dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DischargeConfig, RuleView } from '../../types';

const LOCKED_RULE = 'discharge-dependency-checks';
const REMINDER_RULE = 'discharge-morning-reminder';
const SIGNS_MAX = 1000;
const HEADER_MAX = 120;

/** Number text for the server; empty becomes 0 so the server's own message explains the problem. */
const num = (v: string): number => (v.trim() === '' ? 0 : Number(v));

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

interface CardProps {
  cfg: DischargeConfig;
  onSaved(c: DischargeConfig): void;
}

/** The locked rule and the morning-reminder switch (Coordinator rules; the switch saves at once). */
const Rules: React.FC = () => {
  const { showToast } = useApp();
  const [rules, setRules] = useState<RuleView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let alive = true;
    coordinatorService
      .rules()
      .then((all) => alive && setRules(all.filter((r) => r.key === LOCKED_RULE || r.key === REMINDER_RULE)))
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [tries]);
  const locked = rules?.find((r) => r.key === LOCKED_RULE);
  const reminder = rules?.find((r) => r.key === REMINDER_RULE);
  const change = async (value: boolean) => {
    setSaving(true);
    setError(null);
    try {
      const next = await coordinatorService.setRule(REMINDER_RULE, value);
      setRules((all) => (all ?? []).map((r) => (r.key === REMINDER_RULE ? next : r)));
      showToast(`The morning reminder turned ${value ? 'on' : 'off'}`, 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="medios-card cs-card" aria-label="Discharge rules">
      <div className="card-header-row">
        <h3 className="card-title">Rules</h3>
      </div>
      {!rules ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading…'}
          {error && (
            <>
              {' '}
              <button type="button" className="btn-secondary btn-sm" onClick={() => { setError(null); setTries((n) => n + 1); }}>
                Try again
              </button>
            </>
          )}
        </p>
      ) : (
        <div className="dis-rules">
          {locked && (
            <div className="es-rule">
              <span className="co-rule-text">
                <span className="co-rule-label">{locked.label}</span>
                <span className="co-rule-desc">{locked.description}</span>
              </span>
              <span className="status-pill sm green">
                <Lock size={11} aria-hidden="true" /> {locked.value ? 'Locked on' : 'Locked off'}
              </span>
            </div>
          )}
          {reminder && (
            <div className="es-rule">
              <span className="co-rule-text">
                <span className="co-rule-label">{reminder.label}</span>
                <span className="co-rule-desc">{reminder.description}</span>
              </span>
              <label className="switch-label">
                <input type="checkbox" role="switch" checked={reminder.value} disabled={saving || reminder.locked} aria-label={reminder.label} onChange={(e) => void change(e.target.checked)} />
                <span className="switch-slider" />
              </label>
            </div>
          )}
        </div>
      )}
      {rules && error && (
        <p className="cs-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
};

const Targets: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const [leave, setLeave] = useState(String(cfg.leaveMinutes));
  const [summary, setSummary] = useState(String(cfg.summaryMinutes));
  const s = useSection(async () => {
    // Changed values only: an unchanged one the server would now refuse is never re-sent.
    const patch: Partial<DischargeConfig> = {};
    if (num(leave) !== cfg.leaveMinutes) patch.leaveMinutes = num(leave);
    if (num(summary) !== cfg.summaryMinutes) patch.summaryMinutes = num(summary);
    onSaved(await dischargeService.saveSettings(patch));
  }, 'Discharge targets saved');
  return (
    <section className="medios-card cs-card" aria-label="Clock targets">
      <div className="card-header-row">
        <h3 className="card-title">Clock targets</h3>
      </div>
      <p className="co-note">
        Both clocks start when the discharge window opens: the planned leaving time less the order-to-leaving target, or the order itself if that is later. The Coordinator escalates a clock that runs past its target.
      </p>
      <div className="ls-row">
        <span className="ls-row-name">
          Order to leaving
          <small>From the window opening to the patient leaving. Whole minutes, 30 to 720.</small>
        </span>
        <span className="ls-inputs">
          <input className="input-field" type="number" inputMode="numeric" aria-label="Order to leaving target, minutes" value={leave} onChange={(e) => setLeave(e.target.value)} />
          min
        </span>
      </div>
      <div className="ls-row">
        <span className="ls-row-name">
          Summary signed
          <small>From the window opening to the doctor signing the summary. Whole minutes, 15 to 480.</small>
        </span>
        <span className="ls-inputs">
          <input className="input-field" type="number" inputMode="numeric" aria-label="Summary signed target, minutes" value={summary} onChange={(e) => setSummary(e.target.value)} />
          min
        </span>
      </div>
      <SaveRow s={s} label="Save targets" />
    </section>
  );
};

const Reminder: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const uid = useId();
  const [v, setV] = useState(cfg.reminderTime);
  const s = useSection(async () => onSaved(await dischargeService.saveSettings({ reminderTime: v })), 'Reminder time saved');
  return (
    <section className="medios-card cs-card" aria-label="Morning reminder">
      <div className="card-header-row">
        <h3 className="card-title">Morning reminder</h3>
      </div>
      <p className="co-note">
        On a stay&apos;s target day, at this time, while there is no discharge order yet, a shared task in Tasks &amp; Alerts names the bed and the admission&apos;s doctor
        (when the rule above is on). It is not sent to the doctor alone. 24-hour clinic time.
      </p>
      <div className="ls-row">
        <label className="ls-row-name" htmlFor={`${uid}-time`}>
          Remind at
        </label>
        <span className="ls-inputs">
          <input id={`${uid}-time`} className="input-field dis-time" type="time" value={v} onChange={(e) => setV(e.target.value)} />
        </span>
      </div>
      <SaveRow s={s} />
    </section>
  );
};

const WarningSigns: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const uid = useId();
  const [v, setV] = useState(cfg.warningSigns);
  const s = useSection(async () => onSaved(await dischargeService.saveSettings({ warningSigns: v })), 'Warning signs saved');
  return (
    <section className="medios-card cs-card" aria-label="Warning signs">
      <div className="card-header-row">
        <h3 className="card-title">Warning signs</h3>
      </div>
      <p className="co-note">The Warning signs section that starts every Home, Transfer and Against-advice summary: when to come back at once. The doctor can still change it on one summary. 1 to {SIGNS_MAX} characters.</p>
      <label className="form-label" htmlFor={`${uid}-signs`}>
        Warning signs text
      </label>
      <textarea id={`${uid}-signs`} className="input-field dis-signs" rows={5} maxLength={SIGNS_MAX} value={v} aria-describedby={`${uid}-count`} onChange={(e) => setV(e.target.value)} />
      <p id={`${uid}-count`} className="co-note">
        {v.length}/{SIGNS_MAX}
      </p>
      <SaveRow s={s} />
    </section>
  );
};

const GatePassHeader: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const uid = useId();
  const [v, setV] = useState(cfg.gatePassHeader);
  const s = useSection(async () => onSaved(await dischargeService.saveSettings({ gatePassHeader: v })), 'Gate-pass header saved');
  return (
    <section className="medios-card cs-card" aria-label="Gate-pass header">
      <div className="card-header-row">
        <h3 className="card-title">Gate-pass header</h3>
      </div>
      <p className="co-note">The first line of every printed gate pass and discharge summary. Leave it empty to print the hospital&apos;s name from Settings → Hospital. Up to {HEADER_MAX} characters.</p>
      <label className="form-label" htmlFor={`${uid}-header`}>
        Header text
      </label>
      <input id={`${uid}-header`} className="input-field" maxLength={HEADER_MAX} value={v} placeholder="Empty: the hospital's name" aria-describedby={`${uid}-count`} onChange={(e) => setV(e.target.value)} />
      <p id={`${uid}-count`} className="co-note">
        {v.length}/{HEADER_MAX}
      </p>
      <SaveRow s={s} />
    </section>
  );
};

/** Settings → Discharge (admin): the rules, the clock targets, the morning reminder, the warning signs and the gate-pass header. */
export const DischargeSettings: React.FC = () => {
  const [cfg, setCfg] = useState<DischargeConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    dischargeService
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
          {loadError ?? 'Loading the discharge settings…'}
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
  // Each card keeps its own draft; a save replaces the saved values the cards compare against.
  const saved = (c: DischargeConfig) => setCfg(c);
  return (
    <div className="cs-wrap">
      <Rules />
      <Targets cfg={cfg} onSaved={saved} />
      <Reminder cfg={cfg} onSaved={saved} />
      <WarningSigns cfg={cfg} onSaved={saved} />
      <GatePassHeader cfg={cfg} onSaved={saved} />
    </div>
  );
};
