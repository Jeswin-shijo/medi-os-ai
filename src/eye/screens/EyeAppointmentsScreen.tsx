import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, CalendarClock, CalendarDays, CalendarPlus, CheckCircle2, ChevronLeft, ChevronRight, Clock, Filter, Hourglass, LogIn, Phone, Search, UserX, Users, XCircle } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, niceDate, pctChange, todayIso, type Appointment, type AppointmentStats, type AppointmentStatus, type EyePatient, type PatientFile } from '../eyeApi';
import { doctorsOf, useEye } from '../eyeCtx';
import { Avatar, BarChart, Donut, KpiTile, Panel, Tabs } from '../eyeKit';

type Range = 'today' | 'tomorrow' | 'week' | 'upcoming' | 'date';
const STATUS_TONE: Record<AppointmentStatus, string> = { confirmed: 'green', pending: 'orange', cancelled: 'red', completed: 'blue', 'no-show': '' };
const STATUS_LABEL: Record<AppointmentStatus, string> = { confirmed: 'Confirmed', pending: 'Pending', cancelled: 'Cancelled', completed: 'Checked in', 'no-show': 'No-show' };
const SOURCES = ['Phone', 'WhatsApp', 'Walk-in desk', 'Website', 'Camp referral', 'Doctor referral'];

const addDays = (day: string, n: number) => {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const time12 = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
};
const SLOTS = Array.from({ length: 49 }, (_, i) => 8 * 60 + i * 15).map((m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);

const Calendar: React.FC<{ month: string; perDay: Record<string, number>; selected: string; onPick: (d: string) => void; onMonth: (m: string) => void }> = ({ month, perDay, selected, onPick, onMonth }) => {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startDow = first.getDay();
  const days = new Date(y, m, 0).getDate();
  const cells: (string | null)[] = [...Array(startDow).fill(null), ...Array.from({ length: days }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const shift = (n: number) => {
    const d = new Date(y, m - 1 + n, 1);
    onMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  };
  const today = todayIso();
  return (
    <div>
      <div className="eye-row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
        <button className="eye-icon-btn" onClick={() => shift(-1)} aria-label="Previous month">
          <ChevronLeft size={15} />
        </button>
        <b>{first.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b>
        <button className="eye-icon-btn" onClick={() => shift(1)} aria-label="Next month">
          <ChevronRight size={15} />
        </button>
      </div>
      <div className="eye-cal">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <b key={d}>{d}</b>
        ))}
        {cells.map((c, i) =>
          c ? (
            <button key={c} className={`${c === selected ? 'sel' : ''} ${c === today ? 'today' : ''}`} onClick={() => onPick(c)} aria-label={`${niceDate(c)}: ${perDay[c] ?? 0} appointments`} title={`${perDay[c] ?? 0} appointments`}>
              {Number(c.slice(8))}
              {perDay[c] ? <i /> : null}
            </button>
          ) : (
            <span key={`e${i}`} />
          )
        )}
      </div>
    </div>
  );
};

export const EyeAppointmentsScreen: React.FC = () => {
  const { toast, settings, staff, go } = useEye();
  const today = todayIso();
  const [range, setRange] = useState<Range>('today');
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [stats, setStats] = useState<AppointmentStats | null>(null);
  const [list, setList] = useState<Appointment[]>([]);
  const [status, setStatus] = useState<'' | AppointmentStatus>('');
  const [dept, setDept] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Appointment | null>(null);
  const [file, setFile] = useState<PatientFile | null>(null);
  const [resched, setResched] = useState<{ date: string; time: string } | null>(null);
  const [creating, setCreating] = useState(false);

  const span = useMemo((): { from: string; to: string } => {
    if (range === 'tomorrow') return { from: addDays(today, 1), to: addDays(today, 1) };
    if (range === 'week') return { from: today, to: addDays(today, 6) };
    if (range === 'upcoming') return { from: today, to: addDays(today, 30) };
    if (range === 'date') return { from: day, to: day };
    return { from: today, to: today };
  }, [range, day, today]);

  const load = useCallback(() => {
    eyeApi.appointments({ ...span, department: dept || undefined, q: q || undefined }).then(setList).catch((e) => toast(errorMessage(e), 'error'));
    eyeApi.appointmentStats(month).then(setStats).catch(() => undefined);
  }, [span, dept, q, month, toast]);
  useEffect(() => {
    const t = window.setTimeout(load, 200);
    return () => window.clearTimeout(t);
  }, [load]);

  useEffect(() => {
    setResched(null);
    if (!sel?.patientId) return setFile(null);
    eyeApi.patient(sel.patientId).then(setFile).catch(() => setFile(null));
  }, [sel?.patientId, sel?.id]);

  const shown = status ? list.filter((a) => a.status === status) : list;
  const counts = useMemo(() => Object.fromEntries((['confirmed', 'pending', 'cancelled', 'completed', 'no-show'] as AppointmentStatus[]).map((s) => [s, list.filter((a) => a.status === s).length])) as Record<AppointmentStatus, number>, [list]);
  const byDept = useMemo(() => {
    const m: Record<string, number> = {};
    for (const a of list) if (a.status !== 'cancelled') m[a.department] = (m[a.department] ?? 0) + 1;
    return Object.entries(m).map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value).slice(0, 7);
  }, [list]);

  const update = async (a: Appointment, body: Record<string, unknown>, msg: string) => {
    try {
      const x = await eyeApi.updateAppointment(a.id, body);
      setSel(x);
      toast(msg, 'success');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const checkIn = async (a: Appointment) => {
    try {
      const r = await eyeApi.checkInAppointment(a.id);
      toast(`${a.patientName} checked in — token ${r.visit.token}`, 'success');
      setSel(r.appointment);
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <div className="eye-stack">
      <div className="eye-tiles">
        <KpiTile icon={Users} tone="blue" label="Total Appointments Today" value={stats?.today ?? '—'} delta={stats ? pctChange(stats.today, stats.prev.today) : null} sub={`${stats?.tomorrow ?? 0} tomorrow · ${stats?.week ?? 0} this week`} onClick={() => setRange('today')} />
        <KpiTile icon={CheckCircle2} tone="green" label="Confirmed" value={stats?.byStatus.confirmed ?? 0} sub="today, not yet arrived" onClick={() => { setRange('today'); setStatus('confirmed'); }} />
        <KpiTile icon={Clock} tone="purple" label="Pending Confirmation" value={stats?.byStatus.pending ?? 0} sub="call to confirm" onClick={() => { setRange('today'); setStatus('pending'); }} />
        <KpiTile icon={Hourglass} tone="orange" label="Walk-ins" value={stats?.walkIns ?? 0} delta={stats ? pctChange(stats.walkIns, stats.prev.walkIns) : null} sub="came without booking today" />
        <KpiTile icon={CalendarCheck2} tone="cyan" label="Checked in" value={stats?.byStatus.completed ?? 0} delta={stats ? pctChange(stats.byStatus.completed, stats.prev.completed) : null} sub="appointments that arrived" />
      </div>

      <div className="eye-grid" style={{ gridTemplateColumns: '270px minmax(0,1fr) 320px', alignItems: 'start' }}>
        <div className="eye-stack">
          <Panel title="Calendar" icon={CalendarDays}>
            <Calendar
              month={month}
              perDay={stats?.perDay ?? {}}
              selected={range === 'date' ? day : range === 'today' ? today : ''}
              onPick={(d) => {
                setDay(d);
                setRange(d === today ? 'today' : 'date');
              }}
              onMonth={setMonth}
            />
          </Panel>
          <Panel title="Quick Filters" icon={Filter}>
            <div className="eye-list">
              <button className={`eye-item${status === '' ? ' selected' : ''}`} onClick={() => setStatus('')}>
                <div className="eye-item-main">All appointments</div>
                <b>{list.length}</b>
              </button>
              {(['confirmed', 'pending', 'completed', 'cancelled', 'no-show'] as AppointmentStatus[]).map((s) => (
                <button key={s} className={`eye-item${status === s ? ' selected' : ''}`} onClick={() => setStatus(s)}>
                  <span className={`eye-pill ${STATUS_TONE[s]}`}>{STATUS_LABEL[s]}</span>
                  <span className="eye-spacer" />
                  <b>{counts[s]}</b>
                </button>
              ))}
            </div>
          </Panel>
        </div>

        <Panel
          title={range === 'date' ? `Appointments · ${niceDate(day)}` : 'Appointments'}
          icon={CalendarClock}
          action={
            <button className="eye-btn primary sm" onClick={() => setCreating(true)}>
              <CalendarPlus size={13} /> New appointment
            </button>
          }
        >
          <div className="eye-row" style={{ marginBottom: 10 }}>
            <Tabs<Range>
              value={range}
              onChange={(r) => setRange(r)}
              options={[
                { id: 'today', label: `Today (${stats?.today ?? 0})` },
                { id: 'tomorrow', label: `Tomorrow (${stats?.tomorrow ?? 0})` },
                { id: 'week', label: `This week (${stats?.week ?? 0})` },
                { id: 'upcoming', label: 'Next 30 days' }
              ]}
            />
          </div>
          <div className="eye-row" style={{ marginBottom: 10 }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
              <input className="eye-input" style={{ paddingLeft: 30 }} placeholder="Name, phone or UHID" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search appointments" />
            </div>
            <select className="eye-select" style={{ width: 220 }} value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
              <option value="">All departments</option>
              {[...(settings?.departments ?? []), 'Optical'].map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          {shown.length === 0 ? (
            <div className="eye-empty">No appointments here.</div>
          ) : (
            <div className="eye-table-wrap" style={{ maxHeight: 520, overflowY: 'auto' }}>
              <table className="eye-table">
                <thead>
                  <tr>
                    <th>{range === 'today' || range === 'date' || range === 'tomorrow' ? 'Time' : 'Date / time'}</th>
                    <th>Patient</th>
                    <th>UHID</th>
                    <th>Department</th>
                    <th>Doctor</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shown.map((a) => (
                    <tr key={a.id} className={sel?.id === a.id ? 'selected' : ''} onClick={() => setSel(a)} style={{ cursor: 'pointer' }}>
                      <td className="eye-num">
                        {range === 'week' || range === 'upcoming' ? <div className="eye-muted">{niceDate(a.date)}</div> : null}
                        {time12(a.time)}
                      </td>
                      <td>
                        <b>{a.patientName}</b>
                        <div className="eye-muted">{a.reason}</div>
                      </td>
                      <td className="eye-num">{a.mrn || <span className="eye-pill purple">New</span>}</td>
                      <td>{a.department}</td>
                      <td>{a.doctor || '—'}</td>
                      <td>
                        <span className={`eye-pill ${STATUS_TONE[a.status]}`}>{STATUS_LABEL[a.status]}</span>
                      </td>
                      <td>
                        <button className="eye-btn sm">View</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel title="Patient Details" icon={Users}>
          {!sel ? (
            <div className="eye-empty">Pick an appointment.</div>
          ) : (
            <div className="eye-stack" style={{ gap: 10 }}>
              <div className="eye-row" style={{ flexWrap: 'nowrap', gap: 12 }}>
                <Avatar name={sel.patientName} photo={file?.patient.photo} size={64} />
                <div>
                  <b style={{ fontSize: 17 }}>{sel.patientName}</b>
                  <div className="eye-muted">
                    {sel.mrn ? `UHID ${sel.mrn}` : 'New patient'} · {sel.age || '—'} y | {sel.sex || '—'}
                  </div>
                  <span className={`eye-pill ${STATUS_TONE[sel.status]}`}>{STATUS_LABEL[sel.status]}</span>
                </div>
              </div>
              <div className="eye-list">
                {[
                  ['Appointment', `${niceDate(sel.date)}, ${time12(sel.time)}`],
                  ['Doctor', sel.doctor || '—'],
                  ['Department', sel.department],
                  ['Room', sel.room || '—'],
                  ['Booked via', sel.source],
                  ['Phone', sel.phone || '—']
                ].map(([k, v]) => (
                  <div key={k} className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                    <span className="eye-muted">{k}</span>
                    <b>{v}</b>
                  </div>
                ))}
              </div>
              {file && (
                <div>
                  <div className="eye-section-title">Patient history</div>
                  {file.visits.slice(0, 4).map((v) => (
                    <div key={v.id} className="eye-row" style={{ justifyContent: 'space-between', fontSize: 12.5, padding: '3px 0' }}>
                      <span>{niceDate(v.date)}</span>
                      <span className="eye-muted" style={{ textAlign: 'right' }}>
                        {v.department} · {v.diagnoses[0]?.name ?? v.visitType}
                      </span>
                    </div>
                  ))}
                  {file.visits.length === 0 && <p className="eye-muted">First visit.</p>}
                  <button className="eye-btn sm" onClick={() => go('records', { patientId: file.patient.id })}>
                    Full record
                  </button>
                </div>
              )}
              {sel.phone && (
                <a className="eye-btn primary" style={{ justifyContent: 'center' }} href={`tel:${sel.phone}`}>
                  <Phone size={14} /> Call patient
                </a>
              )}
              {sel.status !== 'completed' && sel.status !== 'cancelled' && (
                <div className="eye-grid c2" style={{ gap: 6 }}>
                  {sel.status === 'pending' && (
                    <button className="eye-btn green" onClick={() => update(sel, { status: 'confirmed' }, 'Appointment confirmed')}>
                      <CheckCircle2 size={13} /> Confirm
                    </button>
                  )}
                  {sel.date === today && (
                    <button className="eye-btn primary" onClick={() => checkIn(sel)}>
                      <LogIn size={13} /> Check in
                    </button>
                  )}
                  <button className="eye-btn" onClick={() => setResched({ date: sel.date, time: sel.time })}>
                    <CalendarClock size={13} /> Reschedule
                  </button>
                  {sel.date <= today && (
                    <button className="eye-btn" onClick={() => update(sel, { status: 'no-show' }, 'Marked as no-show')}>
                      <UserX size={13} /> No-show
                    </button>
                  )}
                  <button className="eye-btn danger" onClick={() => window.confirm(`Cancel ${sel.patientName}'s appointment?`) && update(sel, { status: 'cancelled' }, 'Appointment cancelled')}>
                    <XCircle size={13} /> Cancel
                  </button>
                </div>
              )}
              {(sel.status === 'cancelled' || sel.status === 'no-show') && (
                <button className="eye-btn" onClick={() => setResched({ date: today, time: '10:00' })}>
                  <CalendarClock size={13} /> Book again
                </button>
              )}
              {resched && (
                <div className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                  <div className="eye-row">
                    <input className="eye-input" type="date" min={today} value={resched.date} onChange={(e) => setResched({ ...resched, date: e.target.value })} aria-label="New date" style={{ flex: 1 }} />
                    <select className="eye-select" value={resched.time} onChange={(e) => setResched({ ...resched, time: e.target.value })} aria-label="New time" style={{ width: 110 }}>
                      {SLOTS.map((s) => (
                        <option key={s} value={s}>
                          {time12(s)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button className="eye-btn primary sm" onClick={() => update(sel, resched, `Moved to ${niceDate(resched.date)} ${time12(resched.time)}`)}>
                    Save new time
                  </button>
                </div>
              )}
            </div>
          )}
        </Panel>
      </div>

      <div className="eye-dash-4" style={{ gridTemplateColumns: 'minmax(0,1.1fr) minmax(0,1.3fr) minmax(0,1.2fr)' }}>
        <Panel title="Appointment Overview" icon={CalendarCheck2}>
          <Donut
            ariaLabel="Appointments by status"
            data={(['confirmed', 'pending', 'completed', 'cancelled', 'no-show'] as AppointmentStatus[]).map((s) => ({ label: STATUS_LABEL[s], value: counts[s] })).filter((d) => d.value > 0)}
          />
        </Panel>
        <Panel title="Department-wise Appointments" icon={CalendarDays}>
          {byDept.length ? <BarChart ariaLabel="Appointments by department" colorByIndex data={byDept.map((d) => ({ label: d.label.replace(' Ophthalmology', '').replace(' & IOL', ''), value: d.value }))} height={160} /> : <div className="eye-empty">No bookings.</div>}
        </Panel>
        <Panel title="Upcoming (next 3 hours)" icon={Clock}>
          {!stats?.upcoming.length ? (
            <div className="eye-empty">Nothing booked in the next 3 hours.</div>
          ) : (
            <div className="eye-list">
              {stats.upcoming.map((a) => (
                <button key={a.id} className="eye-item" onClick={() => setSel(a)}>
                  <Clock size={14} />
                  <b className="eye-num" style={{ width: 70 }}>
                    {time12(a.time)}
                  </b>
                  <div className="eye-item-main">
                    <b>{a.patientName}</b>
                    <small>
                      {a.department} · {a.doctor || '—'}
                    </small>
                  </div>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>

      {creating && (
        <NewAppointment
          onClose={() => setCreating(false)}
          onDone={(a) => {
            setCreating(false);
            setSel(a);
            if (a.date !== today) {
              setDay(a.date);
              setRange('date');
              setMonth(a.date.slice(0, 7));
            }
            load();
          }}
          departments={[...(settings?.departments ?? []), 'Optical']}
          doctors={doctorsOf(staff)}
        />
      )}
    </div>
  );
};

const NewAppointment: React.FC<{ onClose: () => void; onDone: (a: Appointment) => void; departments: string[]; doctors: { id: string; name: string; department: string; room: string }[] }> = ({ onClose, onDone, departments, doctors }) => {
  const { toast } = useEye();
  const today = todayIso();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<EyePatient[]>([]);
  const [patient, setPatient] = useState<EyePatient | null>(null);
  const [f, setF] = useState({ patientName: '', phone: '', age: '', sex: 'Female', department: departments[0] ?? '', doctor: '', date: today, time: '10:00', source: 'Phone', reason: '', confirmed: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) return setFound([]);
    const t = window.setTimeout(() => eyeApi.patients(q).then((r) => setFound(r.slice(0, 5))).catch(() => undefined), 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const deptDoctors = doctors.filter((d) => !f.department || d.department === f.department);
  const save = async () => {
    setBusy(true);
    try {
      const doc = doctors.find((d) => d.name === f.doctor);
      const a = await eyeApi.createAppointment({ patientId: patient?.id, patientName: f.patientName, phone: f.phone, age: Number(f.age) || 0, sex: f.sex, department: f.department, doctor: f.doctor, room: doc?.room, date: f.date, time: f.time, source: f.source, reason: f.reason, status: f.confirmed ? 'confirmed' : 'pending' });
      toast(`Booked ${a.patientName} on ${niceDate(a.date)} at ${time12(a.time)}`, 'success');
      onDone(a);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="ap-new" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="eye-modal" style={{ width: 'min(720px, 100%)' }}>
        <h2 id="ap-new">New appointment</h2>
        {patient ? (
          <div className="eye-item">
            <Avatar name={patient.name} photo={patient.photo} size={36} />
            <div className="eye-item-main">
              <b>{patient.name}</b>
              <small>
                {patient.mrn} · {patient.age}/{patient.sex?.[0]} · {patient.phone}
              </small>
            </div>
            <button className="eye-btn sm" onClick={() => setPatient(null)}>
              Change
            </button>
          </div>
        ) : (
          <>
            <input className="eye-input" placeholder="Existing patient? Search name, UHID or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find patient" />
            <div className="eye-list" style={{ margin: '6px 0' }}>
              {found.map((p) => (
                <button key={p.id} className="eye-item" onClick={() => setPatient(p)}>
                  <Avatar name={p.name} size={28} />
                  <div className="eye-item-main">
                    <b>{p.name}</b>
                    <small>
                      {p.mrn} · {p.phone}
                    </small>
                  </div>
                </button>
              ))}
            </div>
            <div className="eye-form">
              <div className="eye-field">
                <label htmlFor="na-name">New patient name</label>
                <input id="na-name" className="eye-input" value={f.patientName} onChange={(e) => setF({ ...f, patientName: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="na-phone">Phone</label>
                <input id="na-phone" className="eye-input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="na-age">Age</label>
                <input id="na-age" className="eye-input" type="number" min={0} max={120} value={f.age} onChange={(e) => setF({ ...f, age: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="na-sex">Sex</label>
                <select id="na-sex" className="eye-select" value={f.sex} onChange={(e) => setF({ ...f, sex: e.target.value })}>
                  <option>Female</option>
                  <option>Male</option>
                  <option>Other</option>
                </select>
              </div>
            </div>
          </>
        )}
        <div className="eye-form" style={{ marginTop: 12 }}>
          <div className="eye-field">
            <label htmlFor="na-dept">Department</label>
            <select id="na-dept" className="eye-select" value={f.department} onChange={(e) => setF({ ...f, department: e.target.value, doctor: '' })}>
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="eye-field">
            <label htmlFor="na-doc">Doctor</label>
            <select id="na-doc" className="eye-select" value={f.doctor} onChange={(e) => setF({ ...f, doctor: e.target.value })}>
              <option value="">Any available doctor</option>
              {(deptDoctors.length ? deptDoctors : doctors).map((d) => (
                <option key={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="eye-field">
            <label htmlFor="na-date">Date</label>
            <input id="na-date" className="eye-input" type="date" min={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </div>
          <div className="eye-field">
            <label htmlFor="na-time">Time</label>
            <select id="na-time" className="eye-select" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })}>
              {SLOTS.map((s) => (
                <option key={s} value={s}>
                  {time12(s)}
                </option>
              ))}
            </select>
          </div>
          <div className="eye-field">
            <label htmlFor="na-src">Booked via</label>
            <select id="na-src" className="eye-select" value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })}>
              {SOURCES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="eye-field">
            <label htmlFor="na-reason">Reason</label>
            <input id="na-reason" className="eye-input" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="Review, glasses check…" />
          </div>
          <label className="eye-row full" style={{ gap: 6, fontSize: 13 }}>
            <input type="checkbox" checked={f.confirmed} onChange={(e) => setF({ ...f, confirmed: e.target.checked })} /> Confirmed with the patient
          </label>
        </div>
        <div className="eye-modal-actions">
          <button className="eye-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="eye-btn primary" disabled={busy || (!patient && !f.patientName.trim())} onClick={save}>
            <CalendarPlus size={14} /> Book appointment
          </button>
        </div>
      </div>
    </div>
  );
};
