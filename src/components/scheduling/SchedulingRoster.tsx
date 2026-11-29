import React, { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Plus, UserPlus, X } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { coordinatorService, schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DutyTitle, SchedulingOnDuty, SchedulingRoster, SchedulingRosterEntry, SchedulingShift, SchedulingStaff } from '../../types';
import { isoDay } from '../../utils/clinicDate';
import { tableMin } from '../../utils/layout';
import { SHIFT_LABEL, canAdminScheduling } from '../../utils/scheduling';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';

const SHIFTS: SchedulingShift[] = ['morning', 'evening', 'night', 'on-call'];
const SHIFT_TONE: Record<SchedulingShift, string> = { morning: 'blue', evening: 'purple', night: 'gray', 'on-call': 'orange' };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const addDays = (iso: string, n: number): string => {
  const d = parse(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
/** The Monday on or before a day. */
const mondayOf = (iso: string): string => addDays(iso, -((parse(iso).getUTCDay() + 6) % 7));
const dayLabel = (iso: string): string => parse(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });

interface DialogProps {
  date: string;
  staff: SchedulingStaff[];
  titles: DutyTitle[];
  staffId?: string;
  /** The shown week's entries: an entry the person already holds is pre-filled, not replaced with a blank one. */
  entries: SchedulingRosterEntry[];
  onClose(): void;
  onDone(): void;
}

/** Adds (or changes) one roster entry. The server's message shows on a refusal. */
const EntryDialog: React.FC<DialogProps> = ({ date, staff, titles, staffId, entries, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [who, setWho] = useState(staffId ?? '');
  const [day, setDay] = useState(date);
  const [shift, setShift] = useState<SchedulingShift>('morning');
  const first = entries.find((e) => e.staffId === staffId && e.date === date && e.shift === 'morning');
  const [held, setHeld] = useState<string[]>(first?.titles ?? []);
  const [note, setNote] = useState(first?.note ?? '');
  const person = staff.find((s) => s._id === who);
  const existing = entries.find((e) => e.staffId === who && e.date === day && e.shift === shift);
  // Choosing someone, a day or a shift they already hold fills in that entry's titles and note.
  // The key is the entry's content, so a background refresh of the week doesn't wipe what is being typed.
  const existingKey = JSON.stringify(existing ? [existing.titles, existing.note ?? ''] : [[], '']);
  const [shownKey, setShownKey] = useState(existingKey);
  if (shownKey !== existingKey) {
    const [t, n] = JSON.parse(existingKey) as [string[], string];
    setShownKey(existingKey);
    setHeld(t);
    setNote(n);
  }

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!who) return;
    const ok = await run('save', async () => {
      await schedulingService.setRosterEntry({ date: day, shift, staffId: who, departmentCode: person?.departmentCode || undefined, titles: held, note: note.trim() || undefined });
      return true;
    });
    if (ok) {
      onDone();
      onClose();
    }
  };
  return (
    <LabDialogShell title="Add to roster" icon={<UserPlus size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={send} noValidate>
        <div className="modal-body">
          <div>
            <label className="form-label" htmlFor={`${uid}-who`}>
              Staff member *
            </label>
            <select id={`${uid}-who`} className="form-select" value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Choose…</option>
              {staff
                .filter((s) => s.active)
                .map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name}
                    {s.departmentCode ? ` (${s.departmentCode})` : ''}
                  </option>
                ))}
            </select>
          </div>
          <div className="cols-2">
            <div>
              <label className="form-label" htmlFor={`${uid}-day`}>
                Day
              </label>
              <input id={`${uid}-day`} type="date" className="input-field" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-shift`}>
                Shift
              </label>
              <select id={`${uid}-shift`} className="form-select" value={shift} onChange={(e) => setShift(e.target.value as SchedulingShift)}>
                {SHIFTS.map((s) => (
                  <option key={s} value={s}>
                    {SHIFT_LABEL[s]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="form-label">Duty titles held on this shift</legend>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
              {titles.length === 0 && <span className="bagent-hint">No duty titles are set up.</span>}
              {titles.map((t) => (
                <label key={t.key} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 'var(--fs-sm)' }}>
                  <input type="checkbox" checked={held.includes(t.key)} onChange={(e) => setHeld(e.target.checked ? [...held, t.key] : held.filter((k) => k !== t.key))} />
                  {t.label}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label className="form-label" htmlFor={`${uid}-note`}>
              Note
            </label>
            <input id={`${uid}-note`} className="input-field" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          {error && (
            <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!who || busy !== null}>
            {busy ? 'Saving…' : 'Add to roster'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};

interface Props {
  version: number;
  onChanged(): void;
}

/** The week's duty roster (staff by day), on-call cover, and who holds each duty title now. Admins edit. */
export const SchedulingRosterPanel: React.FC<Props> = ({ version, onChanged }) => {
  const { user, showToast } = useApp();
  const isAdmin = canAdminScheduling(user?.role ?? '');
  const { busy, error: actionError, run } = useErAction();
  const [from, setFrom] = useState(() => mondayOf(isoDay()));
  const [roster, setRoster] = useState<SchedulingRoster | null>(null);
  const [staff, setStaff] = useState<SchedulingStaff[]>([]);
  const [onDuty, setOnDuty] = useState<SchedulingOnDuty[] | null>(null);
  const [titles, setTitles] = useState<DutyTitle[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [adding, setAdding] = useState<{ date: string; staffId?: string } | null>(null);
  const [removing, setRemoving] = useState<SchedulingRosterEntry | null>(null);

  useEffect(() => {
    let alive = true;
    schedulingService
      .roster(from)
      .then((r) => {
        if (!alive) return;
        setRoster(r);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [from, version, tries]);

  useEffect(() => {
    let alive = true;
    schedulingService.dutyNow().then((d) => alive && setOnDuty(d)).catch(() => alive && setOnDuty([]));
    schedulingService.staff().then((s) => alive && setStaff(s)).catch(() => undefined);
    coordinatorService.titles().then((t) => alive && setTitles(t)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [version, tries]);

  const reload = useCallback(() => {
    setTries((n) => n + 1);
    onChanged();
  }, [onChanged]);

  const days = useMemo(() => roster?.days ?? Array.from({ length: 7 }, (_, i) => addDays(from, i)), [roster, from]);
  const titleLabel = useCallback((key: string) => titles.find((t) => t.key === key)?.label ?? key, [titles]);

  // Rows: everyone on the roster this week, plus (for admins) every active staff member so a blank week can be filled.
  const rows = useMemo(() => {
    const byStaff = new Map<string, { id: string; name: string; entries: SchedulingRosterEntry[] }>();
    for (const s of staff) if (s.active && isAdmin) byStaff.set(s._id, { id: s._id, name: s.name, entries: [] });
    for (const e of roster?.entries ?? []) {
      const row = byStaff.get(e.staffId) ?? { id: e.staffId, name: e.staffName, entries: [] };
      row.entries.push(e);
      byStaff.set(e.staffId, row);
    }
    return [...byStaff.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [roster, staff, isAdmin]);

  const onCall = useMemo(() => {
    const out = new Map<string, SchedulingRosterEntry[]>();
    for (const e of roster?.entries ?? []) {
      if (e.shift !== 'on-call') continue;
      const k = e.departmentCode || 'General';
      out.set(k, [...(out.get(k) ?? []), e]);
    }
    return [...out.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [roster]);

  // Every duty title: the rostered holders now, else the fixed holders, else it falls to admins.
  const holders = useMemo(() => {
    const rostered = new Map<string, string[]>();
    for (const d of onDuty ?? []) for (const t of d.titles) rostered.set(t, [...(rostered.get(t) ?? []), d.name]);
    const keys = new Set<string>([...titles.map((t) => t.key), ...rostered.keys()]);
    return [...keys]
      .map((key) => {
        const fixed = titles.find((t) => t.key === key)?.holderNames ?? [];
        const r = rostered.get(key) ?? [];
        return { key, kind: r.length ? 'Rostered' : fixed.length ? 'Fixed' : 'Falls to admins', names: r.length ? r : fixed.length ? fixed : ['Admins'] };
      })
      .sort((a, b) => titleLabel(a.key).localeCompare(titleLabel(b.key)));
  }, [onDuty, titles, titleLabel]);

  const remove = async (e: SchedulingRosterEntry) => {
    const ok = await run(`rm-${e.id}`, () => schedulingService.removeRosterEntry(e.id));
    if (ok) {
      showToast(`${e.staffName} removed from ${SHIFT_LABEL[e.shift].toLowerCase()} on ${dayLabel(e.date)}`, 'success');
      reload();
    }
  };
  const copy = async () => {
    const res = await run('copy', () => schedulingService.copyWeek(addDays(from, -7), from));
    if (res) {
      showToast(`Copied ${res.copied} ${res.copied === 1 ? 'entry' : 'entries'} from last week${res.skipped ? `, ${res.skipped} skipped` : ''}`, 'success');
      reload();
    }
  };

  return (
    <div className="bagent-grid" style={{ display: 'flex', flexDirection: 'column' }}>
      <section className="medios-card bagent-card sch-card" aria-label="Duty roster">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Duty roster</h3>
            <span className="bagent-hint">
              {dayLabel(days[0])} to {dayLabel(days[days.length - 1])}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="sch-seg" role="group" aria-label="Week">
              <button type="button" aria-label="Previous week" onClick={() => setFrom(addDays(from, -7))}>
                <ChevronLeft size={14} />
              </button>
              <button type="button" aria-pressed={from === mondayOf(isoDay())} onClick={() => setFrom(mondayOf(isoDay()))}>
                This week
              </button>
              <button type="button" aria-label="Next week" onClick={() => setFrom(addDays(from, 7))}>
                <ChevronRight size={14} />
              </button>
            </div>
            {isAdmin && (
              <>
                <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => void copy()}>
                  <Copy size={14} /> Copy last week
                </button>
                <button type="button" className="btn-primary btn-sm" onClick={() => setAdding({ date: days.includes(isoDay()) ? isoDay() : days[0] })}>
                  <Plus size={14} /> Add to roster
                </button>
              </>
            )}
          </div>
        </div>
        {actionError && (
          <p role="alert" className="cs-error">
            {actionError}
          </p>
        )}
        {error ? (
          <p className="data-empty" role="alert">
            {error}{' '}
            <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          </p>
        ) : roster === null ? (
          <p className="data-empty" role="status">
            Loading…
          </p>
        ) : rows.length === 0 ? (
          <p className="data-empty">No one is rostered this week.{isAdmin ? ' Use Copy last week or Add to roster.' : ''}</p>
        ) : (
          <div className="table-scroll" style={tableMin(900)}>
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Staff</th>
                  {days.map((d, i) => (
                    <th key={d} scope="col">
                      {WEEKDAYS[i]} <span className="bagent-hint">{dayLabel(d)}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <th scope="row" style={{ textAlign: 'left', whiteSpace: 'nowrap' }}>
                      {r.name}
                    </th>
                    {days.map((d) => {
                      const mine = r.entries.filter((e) => e.date === d);
                      return (
                        <td key={d}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-start' }}>
                            {mine.map((e) => (
                              <span key={e.id} className={`status-pill sm ${SHIFT_TONE[e.shift]}`} title={e.titles.length ? e.titles.map(titleLabel).join(', ') : undefined}>
                                {SHIFT_LABEL[e.shift]}
                                {e.titles.length > 0 && ' *'}
                                {isAdmin && (
                                  <button type="button" aria-label={`Remove ${r.name}, ${SHIFT_LABEL[e.shift]}, ${dayLabel(d)}`} disabled={busy !== null} onClick={() => setRemoving(e)} style={{ marginLeft: 4, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: 24, minHeight: 24 }}>
                                    <X size={11} />
                                  </button>
                                )}
                              </span>
                            ))}
                            {isAdmin && (
                              <button type="button" className="cs-ib" style={{ width: 24, height: 24 }} aria-label={`Add ${r.name} on ${dayLabel(d)}`} onClick={() => setAdding({ date: d, staffId: r.id })}>
                                <Plus size={12} />
                              </button>
                            )}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="co-note">* holds a duty title that shift (hover to see which).</p>
      </section>

      <div className="cols-2">
        <section className="medios-card bagent-card sch-card" aria-label="On-call cover">
          <div className="card-header-row">
            <h3 className="card-title">On call this week</h3>
          </div>
          {onCall.length === 0 ? (
            <p className="data-empty">No on-call cover is rostered.</p>
          ) : (
            <ul className="sch-conflicts">
              {onCall.map(([dept, list]) => (
                <li key={dept} className="sch-conflict">
                  <strong>{dept}</strong>
                  <span>
                    {list
                      .sort((a, b) => a.date.localeCompare(b.date))
                      .map((e) => `${dayLabel(e.date)}: ${e.staffName}`)
                      .join(' · ')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="medios-card bagent-card sch-card" aria-label="Duty titles now">
          <div className="card-header-row">
            <h3 className="card-title">Who holds each duty title now</h3>
          </div>
          {onDuty === null ? (
            <p className="data-empty" role="status">
              Loading…
            </p>
          ) : holders.length === 0 ? (
            <p className="data-empty">No duty titles are set up.</p>
          ) : (
            <ul className="sch-conflicts">
              {holders.map((h) => (
                <li key={h.key} className="sch-conflict">
                  <strong>{titleLabel(h.key)}</strong>
                  <span>
                    {h.names.join(', ')} <span className={`status-pill sm ${h.kind === 'Rostered' ? 'blue' : h.kind === 'Fixed' ? 'gray' : 'orange'}`}>{h.kind}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {removing && (
        <LabDialogShell title="Remove from roster" icon={<X size={18} />} busy={busy !== null} onClose={() => setRemoving(null)}>
          <div className="modal-body">
            <p style={{ fontSize: 'var(--fs-sm)' }}>
              Remove {removing.staffName} from {SHIFT_LABEL[removing.shift].toLowerCase()} on {dayLabel(removing.date)}?
            </p>
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={() => setRemoving(null)}>
              Keep
            </button>
            <button
              type="button"
              className="btn-danger-soft"
              disabled={busy !== null}
              onClick={async () => {
                await remove(removing);
                setRemoving(null);
              }}
            >
              Remove
            </button>
          </div>
        </LabDialogShell>
      )}
      {adding && <EntryDialog entries={roster?.entries ?? []} date={adding.date} staffId={adding.staffId} staff={staff} titles={titles} onClose={() => setAdding(null)} onDone={reload} />}
    </div>
  );
};
