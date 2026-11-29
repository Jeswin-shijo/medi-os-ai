import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { coordinatorService, schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RuleView, SchedulingCatalogue, SchedulingConfig, SchedulingDoctor, SchedulingPriority, SchedulingRoom, SchedulingShift, SchedulingStaff } from '../../types';
import { displayDateTime } from '../../utils/clinicDate';
import { PRIORITY_LABEL, SHIFT_LABEL } from '../../utils/scheduling';
import { LeaveList } from './LeaveList';

const BUMP_KEY = 'emergency-bump';
const SHIFTS: SchedulingShift[] = ['morning', 'evening', 'night', 'on-call'];
const PRIORITIES: SchedulingPriority[] = ['stat', 'urgent', 'routine'];

/** Number text for the server; empty becomes 0 so the server's own message explains the problem. */
const num = (v: string): number => (v.trim() === '' ? 0 : Number(v));

/** A block's moment (ISO UTC from the API) as clinic-local text, as the room board shows it. */
const blockTime = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : displayDateTime(d);
};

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

const Shifts: React.FC<{ cfg: SchedulingConfig; onSaved(c: SchedulingConfig): void }> = ({ cfg, onSaved }) => {
  const [v, setV] = useState(cfg.shifts);
  const s = useSection(async () => onSaved(await schedulingService.saveSettings({ shifts: v })), 'Shift times saved');
  return (
    <section className="medios-card cs-card" aria-label="Shifts">
      <div className="card-header-row">
        <h3 className="card-title">Shifts</h3>
      </div>
      <p className="co-note">When each shift starts and ends. A night shift may end the next morning.</p>
      {SHIFTS.map((k) => (
        <div className="ls-row" key={k}>
          <span className="ls-row-name">{SHIFT_LABEL[k]}</span>
          <span className="ls-inputs">
            <input aria-label={`${SHIFT_LABEL[k]} start`} className="input-field" type="time" style={{ width: 128 }} value={v[k].start} onChange={(e) => setV({ ...v, [k]: { ...v[k], start: e.target.value } })} />
            to
            <input aria-label={`${SHIFT_LABEL[k]} end`} className="input-field" type="time" style={{ width: 128 }} value={v[k].end} onChange={(e) => setV({ ...v, [k]: { ...v[k], end: e.target.value } })} />
          </span>
        </div>
      ))}
      <SaveRow s={s} label="Save shifts" />
    </section>
  );
};

const Targets: React.FC<{ cfg: SchedulingConfig; onSaved(c: SchedulingConfig): void }> = ({ cfg, onSaved }) => {
  const [consult, setConsult] = useState(() => Object.fromEntries(PRIORITIES.map((p) => [p, String(cfg.consultTargets[p])])));
  const [wait, setWait] = useState({ stat: String(cfg.waitTargets.stat), urgent: String(cfg.waitTargets.urgent) });
  const s = useSection(
    async () =>
      onSaved(
        await schedulingService.saveSettings({
          consultTargets: { stat: num(consult.stat), urgent: num(consult.urgent), routine: num(consult.routine) },
          waitTargets: { stat: num(wait.stat), urgent: num(wait.urgent) }
        })
      ),
    'Targets saved'
  );
  return (
    <section className="medios-card cs-card" aria-label="Targets">
      <div className="card-header-row">
        <h3 className="card-title">Targets</h3>
      </div>
      <h4 className="ls-group">Consult: minutes to be seen</h4>
      {PRIORITIES.map((p) => (
        <div className="ls-row" key={p}>
          <span className="ls-row-name">{PRIORITY_LABEL[p]}</span>
          <span className="ls-inputs">
            <input aria-label={`Consult ${PRIORITY_LABEL[p]} target minutes`} className="input-field" type="number" inputMode="numeric" value={consult[p]} onChange={(e) => setConsult({ ...consult, [p]: e.target.value })} />
            min
          </span>
        </div>
      ))}
      <h4 className="ls-group">Booking wait: minutes to find a procedure time</h4>
      {(['stat', 'urgent'] as const).map((p) => (
        <div className="ls-row" key={p}>
          <span className="ls-row-name">{PRIORITY_LABEL[p]}</span>
          <span className="ls-inputs">
            <input aria-label={`Booking wait ${PRIORITY_LABEL[p]} target minutes`} className="input-field" type="number" inputMode="numeric" value={wait[p]} onChange={(e) => setWait({ ...wait, [p]: e.target.value })} />
            min
          </span>
        </div>
      ))}
      <SaveRow s={s} label="Save targets" />
    </section>
  );
};

const Bump: React.FC = () => {
  const { showToast } = useApp();
  const [rule, setRule] = useState<RuleView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let alive = true;
    coordinatorService
      .rules()
      .then((rules) => alive && setRule(rules.find((r) => r.key === BUMP_KEY) ?? null))
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, []);
  const change = async (value: boolean) => {
    setSaving(true);
    setError(null);
    try {
      setRule(await coordinatorService.setRule(BUMP_KEY, value));
      showToast(`Emergencies may bump planned procedures turned ${value ? 'on' : 'off'}`, 'success');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="medios-card cs-card" aria-label="Emergency bumping">
      <div className="card-header-row">
        <h3 className="card-title">Emergencies</h3>
      </div>
      {!rule ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading…'}
        </p>
      ) : (
        <div className="es-rule">
          <span className="co-rule-text">
            <span className="co-rule-label">{rule.label}</span>
            <span className="co-rule-desc">{rule.description}</span>
          </span>
          <label className="switch-label">
            <input type="checkbox" role="switch" checked={rule.value} disabled={saving || rule.locked} aria-label={rule.label} onChange={(e) => void change(e.target.checked)} />
            <span className="switch-slider" />
          </label>
        </div>
      )}
      {rule && error && (
        <p className="cs-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
};

const Rooms: React.FC<{ cfg: SchedulingConfig; rooms: SchedulingRoom[]; onSaved(c: SchedulingConfig): void; reloadRooms(): void }> = ({ cfg, rooms, onSaved, reloadRooms }) => {
  const [v, setV] = useState(() => Object.fromEntries(rooms.map((r) => [r.key, { open: cfg.roomHours[r.key]?.open ?? r.open, close: cfg.roomHours[r.key]?.close ?? r.close, turnover: String(cfg.roomHours[r.key]?.turnover ?? r.turnover) }])));
  const s = useSection(
    async () => onSaved(await schedulingService.saveSettings({ roomHours: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { open: x.open, close: x.close, turnover: num(x.turnover) }])) })),
    'Room hours saved'
  );
  const [block, setBlock] = useState<{ room: string; from: string; to: string; reason: string }>({ room: rooms[0]?.key ?? '', from: '', to: '', reason: '' });
  const blockOp = useSection(async () => {
    await schedulingService.blockRoom(block.room, { from: block.from, to: block.to, reason: block.reason.trim() || undefined });
    setBlock({ ...block, from: '', to: '', reason: '' });
    reloadRooms();
  }, 'Room blocked');
  const [removeError, setRemoveError] = useState<string | null>(null);
  const unblock = async (id: string) => {
    setRemoveError(null);
    try {
      await schedulingService.removeRoomBlock(id);
      reloadRooms();
    } catch (err) {
      setRemoveError(errorMessage(err));
    }
  };
  return (
    <section className="medios-card cs-card" aria-label="Rooms">
      <div className="card-header-row">
        <h3 className="card-title">Room hours, turnover and blocks</h3>
      </div>
      <p className="co-note">Opening hours and cleaning time between cases, in minutes.</p>
      {rooms.map((r) => (
        <div className="ls-row" key={r.key}>
          <span className="ls-row-name">{r.name}</span>
          <span className="ls-inputs">
            <input aria-label={`${r.name} opens`} className="input-field" type="time" style={{ width: 128 }} value={v[r.key].open} onChange={(e) => setV({ ...v, [r.key]: { ...v[r.key], open: e.target.value } })} />
            to
            <input aria-label={`${r.name} closes`} className="input-field" type="time" style={{ width: 128 }} value={v[r.key].close} onChange={(e) => setV({ ...v, [r.key]: { ...v[r.key], close: e.target.value } })} />
            <input aria-label={`${r.name} turnover minutes`} className="input-field" type="number" inputMode="numeric" value={v[r.key].turnover} onChange={(e) => setV({ ...v, [r.key]: { ...v[r.key], turnover: e.target.value } })} />
            min
          </span>
        </div>
      ))}
      <SaveRow s={s} label="Save room hours" />
      <h4 className="ls-group">Blocks (maintenance, cleaning)</h4>
      {rooms.flatMap((r) => r.blocks.map((b) => ({ r, b }))).length === 0 && <p className="bagent-hint">No blocks set.</p>}
      <ul className="sch-conflicts">
        {rooms.flatMap((r) =>
          r.blocks.map((b) => (
            <li key={b.id} className="sch-conflict" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>
                <strong>{r.name}</strong>: {blockTime(b.from)} to {blockTime(b.to)}
                {b.reason ? `, ${b.reason}` : ''}
              </span>
              <button type="button" className="cs-ib" aria-label={`Remove block on ${r.name}`} onClick={() => void unblock(b.id)}>
                <Trash2 size={14} />
              </button>
            </li>
          ))
        )}
      </ul>
      {removeError && (
        <p className="cs-error" role="alert">
          {removeError}
        </p>
      )}
      <div className="cols-2" style={{ marginTop: 8 }}>
        <select aria-label="Room to block" className="form-select" value={block.room} onChange={(e) => setBlock({ ...block, room: e.target.value })}>
          {rooms.map((r) => (
            <option key={r.key} value={r.key}>
              {r.name}
            </option>
          ))}
        </select>
        <input aria-label="Block reason" className="input-field" placeholder="Reason" maxLength={300} value={block.reason} onChange={(e) => setBlock({ ...block, reason: e.target.value })} />
        <input aria-label="Block from" className="input-field" type="datetime-local" value={block.from} onChange={(e) => setBlock({ ...block, from: e.target.value })} />
        <input aria-label="Block to" className="input-field" type="datetime-local" value={block.to} onChange={(e) => setBlock({ ...block, to: e.target.value })} />
      </div>
      <SaveRow s={blockOp} label="Block room" />
    </section>
  );
};

const Procedures: React.FC<{ cfg: SchedulingConfig; catalogue: SchedulingCatalogue; onSaved(c: SchedulingConfig): void }> = ({ cfg, catalogue, onSaved }) => {
  const [v, setV] = useState(() => Object.fromEntries(catalogue.procedures.map((p) => [p.key, String(cfg.procedureMinutes[p.key] ?? p.minutes)])));
  const s = useSection(async () => onSaved(await schedulingService.saveSettings({ procedureMinutes: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, num(x)])) })), 'Procedure minutes saved');
  return (
    <section className="medios-card cs-card" aria-label="Procedure minutes">
      <div className="card-header-row">
        <h3 className="card-title">Procedure minutes</h3>
      </div>
      {catalogue.procedures.map((p) => (
        <div className="ls-row" key={p.key}>
          <span className="ls-row-name">{p.name}</span>
          <span className="ls-inputs">
            <input aria-label={`${p.name} minutes`} className="input-field" type="number" inputMode="numeric" value={v[p.key]} onChange={(e) => setV({ ...v, [p.key]: e.target.value })} />
            min
          </span>
        </div>
      ))}
      <SaveRow s={s} label="Save minutes" />
    </section>
  );
};

const StaffEdit: React.FC<{
  member: SchedulingStaff;
  catalogue: SchedulingCatalogue;
  onSave(change: { name: string; departmentCode: string; userId: string | null }): Promise<boolean>;
  onDone(): void;
}> = ({ member, catalogue, onSave, onDone }) => {
  const [name, setName] = useState(member.name);
  const [dept, setDept] = useState(member.departmentCode);
  const [userId, setUserId] = useState(member.userId ?? '');
  const [logins, setLogins] = useState<{ id: string; name: string; email: string; role: string }[] | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let alive = true;
    schedulingService
      .staffLogins(member._id)
      .then((l) => alive && setLogins(l))
      .catch((err) => alive && setLoginError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [member._id]);
  const canSave = name.trim().length > 0 && !saving;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
      <div className="cols-2">
        <input aria-label={`${member.name} name`} className="input-field" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <select aria-label={`${member.name} department`} className="form-select" value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">No department</option>
          {catalogue.departments.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <select aria-label={`${member.name} login`} className="form-select" value={userId} onChange={(e) => setUserId(e.target.value)}>
        <option value="">No login</option>
        {(logins ?? []).map((l) => (
          <option key={l.id} value={l.id}>
            {l.name} ({l.role}, {l.email})
          </option>
        ))}
      </select>
      {loginError && (
        <p className="cs-error" role="alert">
          {loginError}
        </p>
      )}
      <div className="cs-actions es-end">
        <button
          type="button"
          className="btn-primary btn-sm"
          disabled={!canSave}
          onClick={async () => {
            setSaving(true);
            const ok = await onSave({ name: name.trim(), departmentCode: dept, userId: userId || null });
            setSaving(false);
            if (ok) onDone();
          }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
};

const StaffCard: React.FC<{ catalogue: SchedulingCatalogue }> = ({ catalogue }) => {
  const { showToast } = useApp();
  const [staff, setStaff] = useState<SchedulingStaff[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [dept, setDept] = useState('');
  const load = useCallback(() => schedulingService.staff().then(setStaff).catch((err) => setError(errorMessage(err))), []);
  useEffect(() => {
    void load();
  }, [load]);
  // The API replaces the whole record, so every save sends all of it and changes only the edited field.
  const full = (m: SchedulingStaff, change: Partial<Pick<SchedulingStaff, 'skills' | 'active' | 'name' | 'departmentCode'>> & { userId?: string | null } = {}) => {
    const userId = change.userId === undefined ? m.userId : change.userId;
    return {
      id: m._id,
      name: change.name ?? m.name,
      skills: change.skills ?? m.skills,
      departmentCode: change.departmentCode ?? m.departmentCode,
      ...(userId ? { userId } : { userId: null }),
      active: change.active ?? m.active
    };
  };
  const [editing, setEditing] = useState<string | null>(null);
  const save = async (body: Parameters<typeof schedulingService.saveStaff>[0]) => {
    setError(null);
    try {
      await schedulingService.saveStaff(body);
      await load();
      return true;
    } catch (err) {
      setError(errorMessage(err));
      return false;
    }
  };
  return (
    <section className="medios-card cs-card" aria-label="Staff and skills">
      <div className="card-header-row">
        <h3 className="card-title">Staff and skills</h3>
      </div>
      <p className="co-note">Procedures need a team with the right skills on the roster.</p>
      {staff === null ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading…'}
        </p>
      ) : (
        <ul className="sch-conflicts">
          {staff.map((m) => (
            <li key={m._id} className="sch-conflict" style={{ opacity: m.active ? 1 : 0.6 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'space-between' }}>
                <strong>
                  {m.name} <span className="bagent-hint">{m.departmentCode || 'No department'}</span>
                </strong>
                <span className="bagent-hint">{m.userId ? 'Has a login' : 'No login: cannot be paged or hold a duty title'}</span>
                <button type="button" className="btn-secondary btn-sm" aria-expanded={editing === m._id} onClick={() => setEditing(editing === m._id ? null : m._id)}>
                  {editing === m._id ? 'Close' : 'Edit'}
                </button>
              </span>
              {editing === m._id && <StaffEdit key={m._id} member={m} catalogue={catalogue} onSave={(change) => save(full(m, change))} onDone={() => setEditing(null)} />}
              <span style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 12px' }}>
                {catalogue.skills.map((sk) => (
                  <label key={sk.key} style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                    <input
                      type="checkbox"
                      checked={m.skills.includes(sk.key)}
                      onChange={(e) => void save(full(m, { skills: e.target.checked ? [...m.skills, sk.key] : m.skills.filter((k) => k !== sk.key) }))}
                    />
                    {sk.label}
                  </label>
                ))}
                <label style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                  <input type="checkbox" checked={m.active} onChange={(e) => void save(full(m, { active: e.target.checked }))} />
                  Active
                </label>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="cols-2" style={{ marginTop: 8 }}>
        <input aria-label="New staff member name" className="input-field" placeholder="New staff member" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <select aria-label="New staff member department" className="form-select" value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">No department</option>
          {catalogue.departments.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name}
            </option>
          ))}
        </select>
      </div>
      <div className="cs-actions es-end">
        <button
          type="button"
          className="btn-secondary"
          disabled={!name.trim()}
          onClick={async () => {
            if (await save({ name: name.trim(), departmentCode: dept || undefined })) {
              showToast('Staff member added', 'success');
              setName('');
            }
          }}
        >
          <Plus size={14} /> Add staff member
        </button>
      </div>
      {error && staff !== null && (
        <p className="cs-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
};

const SlotLengths: React.FC = () => {
  const { showToast } = useApp();
  const [doctors, setDoctors] = useState<SchedulingDoctor[] | null>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    schedulingService
      .doctors({ activeOnly: true })
      .then((d) => {
        if (!alive) return;
        setDoctors(d);
        setDraft(Object.fromEntries(d.map((x) => [x.id, String(x.slotMinutes)])));
      })
      .catch((err) => alive && setLoadError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, []);
  const save = async (d: SchedulingDoctor) => {
    setErrors((e) => ({ ...e, [d.id]: '' }));
    try {
      const next = await schedulingService.setDoctorProfile(d.id, { slotMinutes: num(draft[d.id]) });
      setDoctors((list) => (list ?? []).map((x) => (x.id === d.id ? { ...x, slotMinutes: next.slotMinutes } : x)));
      showToast(`${d.name}: slot length saved`, 'success');
    } catch (err) {
      setErrors((e) => ({ ...e, [d.id]: errorMessage(err) }));
    }
  };
  return (
    <section className="medios-card cs-card" aria-label="Slot length and leave per doctor">
      <div className="card-header-row">
        <h3 className="card-title">Slot length and leave per doctor</h3>
      </div>
      {!doctors ? (
        <p className="data-empty" role={loadError ? 'alert' : undefined}>
          {loadError ?? 'Loading…'}
        </p>
      ) : (
        doctors.map((d) => (
          <div key={d.id}>
            <div className="ls-row">
              <span className="ls-row-name">{d.name}</span>
              <span className="ls-inputs">
                <input aria-label={`${d.name} slot minutes`} className="input-field" type="number" inputMode="numeric" value={draft[d.id] ?? ''} onChange={(e) => setDraft({ ...draft, [d.id]: e.target.value })} />
                min
                <button type="button" className="btn-secondary btn-sm" disabled={draft[d.id] === String(d.slotMinutes)} onClick={() => void save(d)}>
                  Save
                </button>
              </span>
            </div>
            {d.leave.length > 0 && (
              <div style={{ margin: '0 0 8px' }}>
                <LeaveList doctor={d} leave={d.leave} onChanged={(leave) => setDoctors((list) => (list ?? []).map((x) => (x.id === d.id ? { ...x, leave } : x)))} />
              </div>
            )}
            {errors[d.id] && (
              <p className="cs-error" role="alert">
                {errors[d.id]}
              </p>
            )}
          </div>
        ))
      )}
    </section>
  );
};

/** Settings → Scheduling (admin): shifts, targets, rooms and blocks, procedure minutes, staff and skills, slot lengths and the bump rule. */
export const SchedulingSettings: React.FC = () => {
  const [cfg, setCfg] = useState<SchedulingConfig | null>(null);
  const [catalogue, setCatalogue] = useState<SchedulingCatalogue | null>(null);
  const [rooms, setRooms] = useState<SchedulingRoom[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let alive = true;
    Promise.all([schedulingService.settings(), schedulingService.catalogue(), schedulingService.rooms()])
      .then(([c, cat, r]) => {
        if (!alive) return;
        setCfg(c);
        setCatalogue(cat);
        setRooms(r);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [tries]);
  const reloadRooms = useCallback(() => {
    schedulingService.rooms().then(setRooms).catch(() => undefined);
  }, []);

  if (!cfg || !catalogue || !rooms) {
    return (
      <p className="data-empty" role={error ? 'alert' : undefined}>
        {error ?? 'Loading…'}
        {error && (
          <>
            {' '}
            <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          </>
        )}
      </p>
    );
  }
  return (
    <div className="cs-wrap">
      <Bump />
      <div className="cols-2" style={{ alignItems: 'start' }}>
        <Shifts cfg={cfg} onSaved={setCfg} />
        <Targets cfg={cfg} onSaved={setCfg} />
      </div>
      <Rooms cfg={cfg} rooms={rooms} onSaved={setCfg} reloadRooms={reloadRooms} />
      <div className="cols-2" style={{ alignItems: 'start' }}>
        <Procedures cfg={cfg} catalogue={catalogue} onSaved={setCfg} />
        <SlotLengths />
      </div>
      <StaffCard catalogue={catalogue} />
    </div>
  );
};
