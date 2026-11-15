import React, { useEffect, useId, useState } from 'react';
import { Lock } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { coordinatorService, supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RuleView, SupportConfig, SupportOwner, SupportTicketType, SupportTrigger } from '../../types';
import { OWNER_LABEL, TICKET_TYPES, TICKET_TYPE_LABEL, TRIGGER_LABEL } from '../../utils/support';

const CONSENT_RULE = 'support-consent';
const AUTO_RULE = 'support-auto-updates';
const VISITING_MAX = 120;
const OWNERS = Object.keys(OWNER_LABEL) as SupportOwner[];
const TRIGGERS = Object.keys(TRIGGER_LABEL) as SupportTrigger[];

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
  return { saving, error, submit };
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
  cfg: SupportConfig;
  onSaved(c: SupportConfig): void;
}

/** One labelled row: the name and its hint on the left, the input on the right. */
const Row: React.FC<{ name: string; hint?: string; htmlFor?: string; children: React.ReactNode }> = ({ name, hint, htmlFor, children }) => (
  <div className="ls-row">
    <label className="ls-row-name" htmlFor={htmlFor}>
      {name}
      {hint && <small>{hint}</small>}
    </label>
    <span className="ls-inputs">{children}</span>
  </div>
);

/** The locked consent rule and the automatic-updates switch (Coordinator rules; the switch saves at once). */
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
      .then((all) => alive && setRules(all.filter((r) => r.key === CONSENT_RULE || r.key === AUTO_RULE)))
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [tries]);
  const locked = rules?.find((r) => r.key === CONSENT_RULE);
  const auto = rules?.find((r) => r.key === AUTO_RULE);
  const change = async (value: boolean) => {
    setSaving(true);
    setError(null);
    try {
      const next = await coordinatorService.setRule(AUTO_RULE, value);
      setRules((all) => (all ?? []).map((r) => (r.key === AUTO_RULE ? next : r)));
      showToast(`Automatic family updates turned ${value ? 'on' : 'off'}`, 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="medios-card cs-card" aria-label="Patient Support rules">
      <div className="card-header-row">
        <h3 className="card-title">Rules</h3>
      </div>
      {!rules ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading…'}
          {error && (
            <>
              {' '}
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setError(null);
                  setTries((n) => n + 1);
                }}
              >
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
          {auto && (
            <div className="es-rule">
              <span className="co-rule-text">
                <span className="co-rule-label">{auto.label}</span>
                <span className="co-rule-desc">{auto.description}</span>
              </span>
              <label className="switch-label">
                <input
                  type="checkbox"
                  role="switch"
                  checked={auto.value}
                  disabled={saving || auto.locked}
                  aria-label={auto.label}
                  onChange={(e) => void change(e.target.checked)}
                />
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

const Quiet: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const uid = useId();
  const [quietStart, setQuietStart] = useState(cfg.quietStart);
  const [quietEnd, setQuietEnd] = useState(cfg.quietEnd);
  const [stale, setStale] = useState(String(cfg.staleHours));
  const [evening, setEvening] = useState(cfg.eveningAt);
  const s = useSection(async () => {
    // Changed values only: an unchanged one the server would now refuse is never re-sent.
    const patch: Partial<SupportConfig> = {};
    if (quietStart !== cfg.quietStart) patch.quietStart = quietStart;
    if (quietEnd !== cfg.quietEnd) patch.quietEnd = quietEnd;
    if (num(stale) !== cfg.staleHours) patch.staleHours = num(stale);
    if (evening !== cfg.eveningAt) patch.eveningAt = evening;
    onSaved(await supportService.saveSettings(patch));
  }, 'Quiet hours and reminders saved');
  return (
    <section className="medios-card cs-card" aria-label="Quiet hours and reminders">
      <div className="card-header-row">
        <h3 className="card-title">Quiet hours and reminders</h3>
      </div>
      <p className="co-note">Family updates made in the quiet hours wait until they end. 24-hour time of day on the server.</p>
      <Row name="Quiet hours start" htmlFor={`${uid}-qs`}>
        <input id={`${uid}-qs`} className="input-field dis-time" type="time" value={quietStart} onChange={(e) => setQuietStart(e.target.value)} />
      </Row>
      <Row name="Quiet hours end" htmlFor={`${uid}-qe`}>
        <input id={`${uid}-qe`} className="input-field dis-time" type="time" value={quietEnd} onChange={(e) => setQuietEnd(e.target.value)} />
      </Row>
      <Row name="Too old to send" hint="An update older than this is skipped. Whole hours, 1 to 48." htmlFor={`${uid}-st`}>
        <input id={`${uid}-st`} className="input-field" type="number" inputMode="numeric" value={stale} onChange={(e) => setStale(e.target.value)} />
        hours
      </Row>
      <Row name="Reminders go out at" hint="Follow-up and procedure reminders, the evening before." htmlFor={`${uid}-ev`}>
        <input id={`${uid}-ev`} className="input-field dis-time" type="time" value={evening} onChange={(e) => setEvening(e.target.value)} />
      </Row>
      <SaveRow s={s} />
    </section>
  );
};

const Visiting: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const uid = useId();
  const [v, setV] = useState(cfg.visitingHours);
  const s = useSection(async () => onSaved(await supportService.saveSettings({ visitingHours: v })), 'Visiting hours saved');
  return (
    <section className="medios-card cs-card" aria-label="Visiting hours">
      <div className="card-header-row">
        <h3 className="card-title">Visiting hours</h3>
      </div>
      <p className="co-note">
        The text used for {'{visiting}'} in approved answers and family updates. 1 to {VISITING_MAX} characters.
      </p>
      <label className="form-label" htmlFor={`${uid}-vh`}>
        Visiting hours text
      </label>
      <input
        id={`${uid}-vh`}
        className="input-field"
        maxLength={VISITING_MAX}
        value={v}
        aria-describedby={`${uid}-count`}
        onChange={(e) => setV(e.target.value)}
      />
      <p id={`${uid}-count`} className="co-note">
        {v.length}/{VISITING_MAX}
      </p>
      <SaveRow s={s} />
    </section>
  );
};

const Targets: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const uid = useId();
  const [urgent, setUrgent] = useState(String(cfg.urgentMinutes));
  const [normal, setNormal] = useState(String(cfg.normalHours));
  const [workStart, setWorkStart] = useState(cfg.workStart);
  const [workEnd, setWorkEnd] = useState(cfg.workEnd);
  const s = useSection(async () => {
    const patch: Partial<SupportConfig> = {};
    if (num(urgent) !== cfg.urgentMinutes) patch.urgentMinutes = num(urgent);
    if (num(normal) !== cfg.normalHours) patch.normalHours = num(normal);
    if (workStart !== cfg.workStart) patch.workStart = workStart;
    if (workEnd !== cfg.workEnd) patch.workEnd = workEnd;
    onSaved(await supportService.saveSettings(patch));
  }, 'Ticket targets saved');
  return (
    <section className="medios-card cs-card" aria-label="Ticket targets">
      <div className="card-header-row">
        <h3 className="card-title">Ticket targets</h3>
      </div>
      <p className="co-note">First response is due this long after a ticket opens. The Coordinator escalates a ticket that runs past it.</p>
      <Row name="Urgent, clinical and complaint" hint="From opening, at any hour. Whole minutes, 10 to 240." htmlFor={`${uid}-um`}>
        <input id={`${uid}-um`} className="input-field" type="number" inputMode="numeric" value={urgent} onChange={(e) => setUrgent(e.target.value)} />
        min
      </Row>
      <Row name="Everything else" hint="Counted in working hours. Whole hours, 1 to 24." htmlFor={`${uid}-nh`}>
        <input id={`${uid}-nh`} className="input-field" type="number" inputMode="numeric" value={normal} onChange={(e) => setNormal(e.target.value)} />
        hours
      </Row>
      <Row name="Working hours start" htmlFor={`${uid}-ws`}>
        <input id={`${uid}-ws`} className="input-field dis-time" type="time" value={workStart} onChange={(e) => setWorkStart(e.target.value)} />
      </Row>
      <Row name="Working hours end" htmlFor={`${uid}-we`}>
        <input id={`${uid}-we`} className="input-field dis-time" type="time" value={workEnd} onChange={(e) => setWorkEnd(e.target.value)} />
      </Row>
      <SaveRow s={s} />
    </section>
  );
};

const Owners: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const uid = useId();
  const [owners, setOwners] = useState<Record<SupportTicketType, SupportOwner>>({ ...cfg.ownerByType });
  const s = useSection(async () => {
    // The server wants every type when the owners change, so the whole map goes, and only when one differs.
    if (TICKET_TYPES.every((t) => owners[t] === cfg.ownerByType[t])) return onSaved(cfg);
    onSaved(await supportService.saveSettings({ ownerByType: owners }));
  }, 'Owners saved');
  return (
    <section className="medios-card cs-card" aria-label="Owner by type">
      <div className="card-header-row">
        <h3 className="card-title">Owner by type</h3>
      </div>
      <p className="co-note">Who a new ticket of each type goes to first. The owner decides which escalation ladder runs.</p>
      {TICKET_TYPES.map((t) => (
        <Row key={t} name={TICKET_TYPE_LABEL[t]} htmlFor={`${uid}-${t}`}>
          <select
            id={`${uid}-${t}`}
            className="form-select"
            value={owners[t]}
            onChange={(e) => setOwners((o) => ({ ...o, [t]: e.target.value as SupportOwner }))}
          >
            {OWNERS.map((o) => (
              <option key={o} value={o}>
                {OWNER_LABEL[o]}
              </option>
            ))}
          </select>
        </Row>
      ))}
      <SaveRow s={s} />
    </section>
  );
};

const Checkup: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const uid = useId();
  const [day, setDay] = useState(String(cfg.checkupDay));
  const [from, setFrom] = useState(cfg.checkupFrom);
  const [to, setTo] = useState(cfg.checkupTo);
  const s = useSection(async () => {
    const patch: Partial<SupportConfig> = {};
    if (num(day) !== cfg.checkupDay) patch.checkupDay = num(day);
    if (from !== cfg.checkupFrom) patch.checkupFrom = from;
    if (to !== cfg.checkupTo) patch.checkupTo = to;
    onSaved(await supportService.saveSettings(patch));
  }, 'Check-up call settings saved');
  return (
    <section className="medios-card cs-card" aria-label="Check-up call">
      <div className="card-header-row">
        <h3 className="card-title">Check-up call</h3>
      </div>
      <p className="co-note">The call to a patient after going home, only with their consent.</p>
      <Row name="Day after leaving" hint="Whole days, 1 to 7." htmlFor={`${uid}-day`}>
        <input id={`${uid}-day`} className="input-field" type="number" inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} />
        day
      </Row>
      <Row name="Call from" htmlFor={`${uid}-from`}>
        <input id={`${uid}-from`} className="input-field dis-time" type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
      </Row>
      <Row name="Call until" htmlFor={`${uid}-to`}>
        <input id={`${uid}-to`} className="input-field dis-time" type="time" value={to} onChange={(e) => setTo(e.target.value)} />
      </Row>
      <SaveRow s={s} />
    </section>
  );
};

const Switches: React.FC<CardProps> = ({ cfg, onSaved }) => {
  const [on, setOn] = useState<Record<SupportTrigger, boolean>>({ ...cfg.triggers });
  const s = useSection(async () => {
    const changed = TRIGGERS.filter((t) => on[t] !== cfg.triggers[t]);
    if (!changed.length) return onSaved(cfg);
    onSaved(await supportService.saveSettings({ triggers: Object.fromEntries(changed.map((t) => [t, on[t]])) as Record<SupportTrigger, boolean> }));
  }, 'Update switches saved');
  return (
    <section className="medios-card cs-card" aria-label="Update switches">
      <div className="card-header-row">
        <h3 className="card-title">Update switches</h3>
      </div>
      <p className="co-note">Which events send a family update (with consent). An event that is switched off is skipped.</p>
      <div className="dis-rules">
        {TRIGGERS.map((t) => (
          <label key={t} className="es-rule">
            <span className="co-rule-label">{TRIGGER_LABEL[t]}</span>
            <span className="switch-label">
              <input
                type="checkbox"
                role="switch"
                checked={on[t]}
                aria-label={TRIGGER_LABEL[t]}
                onChange={(e) => setOn((o) => ({ ...o, [t]: e.target.checked }))}
              />
              <span className="switch-slider" />
            </span>
          </label>
        ))}
      </div>
      <SaveRow s={s} />
    </section>
  );
};

/** Settings → Patient Support (admin): the rules, quiet hours, visiting hours, ticket targets, owners, check-up call and update switches. */
export const SupportSettings: React.FC = () => {
  const [cfg, setCfg] = useState<SupportConfig | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let alive = true;
    supportService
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
          {loadError ?? 'Loading the Patient Support settings…'}
          {loadError && (
            <>
              {' '}
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setLoadError(null);
                  setTries((n) => n + 1);
                }}
              >
                Try again
              </button>
            </>
          )}
        </p>
      </div>
    );
  }
  // Each card keeps its own draft; a save replaces the saved values the cards compare against.
  const saved = (c: SupportConfig) => setCfg(c);
  return (
    <div className="cs-wrap">
      <Rules />
      <Quiet cfg={cfg} onSaved={saved} />
      <Visiting cfg={cfg} onSaved={saved} />
      <Targets cfg={cfg} onSaved={saved} />
      <Owners cfg={cfg} onSaved={saved} />
      <Checkup cfg={cfg} onSaved={saved} />
      <Switches cfg={cfg} onSaved={saved} />
    </div>
  );
};
