import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, DoorOpen, FastForward, History, Info, ListOrdered, NotebookPen, Pause, Phone, Play, RefreshCw, Search, Stethoscope, Syringe, Users, Zap } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { clockSince, eyeApi, FLOW, minutesSince, pctChange, PRIORITY_LABEL, PRIORITY_TONE, QUEUE_LABEL, STAGE_LABEL, timeOf, type Priority, type QueueData, type QueueRow } from '../eyeApi';
import { doctorsOf, useEye, type EyeScreen } from '../eyeCtx';
import { Avatar, BarChart, KpiTile, Panel, Tabs } from '../eyeKit';

type Tab = 'all' | 'screening' | 'consultation' | 'diagnostics' | 'surgery' | 'followUp';
const DESKS: { stage: string; label: string }[] = [
  { stage: 'vision', label: 'Vision screening' },
  { stage: 'doctor', label: 'Doctor' },
  { stage: 'counselling', label: 'Counselling' },
  { stage: 'optical', label: 'Optical' },
  { stage: 'billing', label: 'Billing' }
];
const OPEN_FOR: Partial<Record<string, EyeScreen>> = { vision: 'workup', dilation: 'consult', doctor: 'consult', optical: 'optical', billing: 'billing', counselling: 'surgery' };

const statusTone = (r: QueueRow) => (r.queueStatus === 'in-progress' ? 'green' : r.queueStatus === 'called' ? 'cyan' : r.queueStatus === 'on-hold' ? 'orange' : 'blue');

export const EyeQueueScreen: React.FC = () => {
  const { go, toast, staff, settings } = useEye();
  const [q, setQ] = useState<QueueData | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [sel, setSel] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [doctor, setDoctor] = useState('');
  const [desk, setDesk] = useState('doctor');
  const [deskDoctor, setDeskDoctor] = useState('');
  const [room, setRoom] = useState('');
  const [, tick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [noteFor, setNoteFor] = useState<QueueRow | null>(null);
  const [noteText, setNoteText] = useState('');

  const load = useCallback(() => eyeApi.queue().then(setQ).catch((e) => toast(errorMessage(e), 'error')), [toast]);
  useEffect(() => {
    load();
    const a = window.setInterval(load, 20_000);
    const b = window.setInterval(() => tick((x) => x + 1), 1_000);
    return () => {
      window.clearInterval(a);
      window.clearInterval(b);
    };
  }, [load]);

  const rows = useMemo(() => {
    if (!q) return [];
    return q.rows.filter((r) => {
      if (tab === 'screening' && r.stage !== 'vision') return false;
      if (tab === 'consultation' && !['dilation', 'doctor'].includes(r.stage)) return false;
      if (tab === 'diagnostics' && !r.hasPendingTests) return false;
      if (tab === 'surgery' && !(r.surgeryAdvised || r.stage === 'counselling')) return false;
      if (tab === 'followUp' && !['review', 'post-op'].includes(r.visitType)) return false;
      if (dept && r.department !== dept) return false;
      if (doctor && r.doctor !== doctor) return false;
      if (search && !`${r.patientName} ${r.mrn} ${r.token}`.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [q, tab, dept, doctor, search]);

  const current = q?.rows.find((r) => r.id === sel) ?? null;

  const act = async (action: string, extra: Record<string, unknown> = {}) => {
    if (!current) return;
    setBusy(true);
    try {
      await eyeApi.queueAction(current.id, { action, ...extra });
      toast(`Token ${current.token}: ${action === 'room' ? `sent to ${extra.room}` : action}`, 'success');
      await load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const callNext = async () => {
    setBusy(true);
    try {
      const v = await eyeApi.callNext({ stage: desk, doctor: deskDoctor || undefined, room: room || undefined });
      toast(`Calling token ${v.token} — ${v.patientName}${v.room ? ` to ${v.room}` : ''}`, 'success');
      setSel(v.id);
      await load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  const nextStage = async () => {
    if (!current) return;
    const i = FLOW.indexOf(current.stage);
    const next = FLOW[i + 1];
    if (!next) return;
    try {
      await eyeApi.moveStage(current.id, next);
      toast(`Token ${current.token} → ${STAGE_LABEL[next]}`, 'success');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  if (!q) return <div className="eye-empty">Loading the queue…</div>;
  const c = q.counts;
  const waitOf = (r: QueueRow) => minutesSince(r.queuedAt);
  const target = q.quickInfo.targetMinutes;
  const roomsList = (settings?.rooms ?? q.rooms).filter((r) => ['Consultation', 'Refraction', 'Diagnostics', 'Counselling'].includes(r.type));

  return (
    <div className="eye-stack">
      <div className="eye-tiles">
        <KpiTile icon={Users} tone="blue" label="Total OP Patients" value={q.quickInfo.todayOp} delta={pctChange(q.quickInfo.todayOp, q.prev.todayOp)} sub={`${c.all} still in clinic`} />
        <KpiTile icon={Clock} tone="green" label="Waiting for Consultation" value={c.waitingConsultation} delta={pctChange(c.waitingConsultation, q.prev.waitingConsultation)} sub="dilation + doctor queue" onClick={() => setTab('consultation')} />
        <KpiTile icon={Stethoscope} tone="purple" label="In Consultation" value={c.inConsultation} sub={`${c.byPriority.urgent} urgent · ${c.byPriority.high} high`} />
        <KpiTile icon={Syringe} tone="orange" label="Surgery Today" value={c.surgeriesToday} delta={pctChange(c.surgeriesToday, q.prev.surgeriesToday)} sub="on today's OT list" onClick={() => go('surgery')} />
        <KpiTile icon={CheckCircle2} tone="cyan" label="Completed Today" value={c.completed} delta={pctChange(c.completed, q.prev.completed)} sub={q.quickInfo.avgWaitMinutes != null ? `avg wait ${q.quickInfo.avgWaitMinutes} min` : ''} />
      </div>

      <div className="eye-grid" style={{ gridTemplateColumns: 'minmax(0, 1fr) 330px', alignItems: 'start' }}>
        <Panel
          title="OP Queue"
          icon={ListOrdered}
          live
          action={
            <button className="eye-icon-btn" onClick={load} aria-label="Refresh">
              <RefreshCw size={14} />
            </button>
          }
        >
          <div className="eye-row" style={{ marginBottom: 10 }}>
            <Tabs<Tab>
              value={tab}
              onChange={setTab}
              options={[
                { id: 'all', label: `All (${c.all})` },
                { id: 'screening', label: `Screening (${c.screening})` },
                { id: 'consultation', label: `Consultation (${c.consultation})` },
                { id: 'diagnostics', label: `Diagnostics (${c.diagnostics})` },
                { id: 'surgery', label: `Surgery (${c.surgery})` },
                { id: 'followUp', label: `Follow-up (${c.followUp})` }
              ]}
            />
          </div>
          <div className="eye-row" style={{ marginBottom: 10 }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
              <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
              <input className="eye-input" style={{ paddingLeft: 30 }} placeholder="Search name, UHID or token" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search queue" />
            </div>
            <select className="eye-select" style={{ width: 200 }} value={dept} onChange={(e) => setDept(e.target.value)} aria-label="Department">
              <option value="">All departments</option>
              {(settings?.departments ?? []).map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <select className="eye-select" style={{ width: 200 }} value={doctor} onChange={(e) => setDoctor(e.target.value)} aria-label="Doctor">
              <option value="">All doctors</option>
              {doctorsOf(staff).map((d) => (
                <option key={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          {rows.length === 0 ? (
            <div className="eye-empty">No one in this queue.</div>
          ) : (
            <div className="eye-table-wrap">
              <table className="eye-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Patient name</th>
                    <th>UHID</th>
                    <th>Department</th>
                    <th>Doctor</th>
                    <th>Priority</th>
                    <th>Waiting</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const w = waitOf(r);
                    return (
                      <tr key={r.id} className={sel === r.id ? 'selected' : ''} onClick={() => setSel(r.id)} style={{ cursor: 'pointer' }}>
                        <td>
                          <span className="eye-token" style={{ width: 30, height: 30 }}>
                            {r.token}
                          </span>
                        </td>
                        <td>
                          <div className="eye-row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                            <Avatar name={r.patientName} size={30} />
                            <div>
                              <b>{r.patientName}</b>
                              <div className="eye-muted">
                                {r.age}/{r.sex?.[0]} · {r.visitType}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="eye-num">{r.mrn}</td>
                        <td>{r.department}</td>
                        <td>{r.doctor ? r.doctor.replace('Dr. ', 'Dr. ') : '—'}</td>
                        <td>
                          <span className={`eye-pill ${PRIORITY_TONE[r.priority]}`}>{PRIORITY_LABEL[r.priority]}</span>
                        </td>
                        <td className="eye-num" style={{ color: w > target * 2 ? 'var(--red-dark)' : w > target ? 'var(--orange-dark)' : undefined }}>
                          {clockSince(r.queuedAt)}
                        </td>
                        <td>
                          <span className={`eye-pill ${statusTone(r)}`}>
                            {r.queueStatus === 'waiting' ? STAGE_LABEL[r.stage] : QUEUE_LABEL[r.queueStatus]}
                          </span>
                          {r.room && <div className="eye-muted">Room {r.room}</div>}
                        </td>
                        <td>
                          <button
                            className="eye-btn sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSel(r.id);
                            }}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="eye-stack">
          <Panel title="Call next patient" icon={Phone}>
            <div className="eye-form" style={{ gridTemplateColumns: '1fr' }}>
              <div className="eye-field">
                <label htmlFor="q-desk">Desk</label>
                <select id="q-desk" className="eye-select" value={desk} onChange={(e) => setDesk(e.target.value)}>
                  {DESKS.map((d) => (
                    <option key={d.stage} value={d.stage}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
              {desk === 'doctor' && (
                <div className="eye-field">
                  <label htmlFor="q-doc">Doctor</label>
                  <select id="q-doc" className="eye-select" value={deskDoctor} onChange={(e) => setDeskDoctor(e.target.value)}>
                    <option value="">Any doctor</option>
                    {doctorsOf(staff).map((d) => (
                      <option key={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="eye-field">
                <label htmlFor="q-room">Room</label>
                <select id="q-room" className="eye-select" value={room} onChange={(e) => setRoom(e.target.value)}>
                  <option value="">Keep assigned room</option>
                  {roomsList.map((r) => (
                    <option key={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <button className="eye-btn primary" style={{ width: '100%', justifyContent: 'center', marginTop: 10, padding: 12 }} disabled={busy} onClick={callNext}>
              <ArrowRight size={16} /> Next Patient
            </button>
            <p className="eye-muted" style={{ marginBottom: 0 }}>Urgent first, then high, then whoever has waited longest. Dilating patients are skipped until 30 minutes are up.</p>
          </Panel>

          {current ? (
            <Panel title={`Token ${current.token}`} icon={Info}>
              <div className="eye-row" style={{ flexWrap: 'nowrap', gap: 12 }}>
                <Avatar name={current.patientName} size={56} />
                <div>
                  <b style={{ fontSize: 16 }}>{current.patientName}</b>
                  <div className="eye-muted">
                    UHID {current.mrn} · {current.age} y | {current.sex}
                  </div>
                  <span className={`eye-pill ${statusTone(current)}`} style={{ marginTop: 4 }}>
                    {current.queueStatus === 'waiting' ? `Waiting · ${STAGE_LABEL[current.stage]}` : QUEUE_LABEL[current.queueStatus]}
                  </span>
                </div>
              </div>
              <div className="eye-list" style={{ marginTop: 10 }}>
                {[
                  ['Department', current.department],
                  ['Doctor', current.doctor || '—'],
                  ['Room', current.room || '—'],
                  ['Complaint', current.complaint || '—'],
                  ['In clinic', `${current.inClinicMinutes} min`]
                ].map(([k, v]) => (
                  <div key={k} className="eye-row" style={{ justifyContent: 'space-between', fontSize: 13 }}>
                    <span className="eye-muted">{k}</span>
                    <b style={{ textAlign: 'right' }}>{v}</b>
                  </div>
                ))}
                <div className="eye-row" style={{ justifyContent: 'space-between' }}>
                  <span className="eye-muted">Waiting time</span>
                  <b className="eye-num" style={{ fontSize: 22, color: '#22d3ee' }}>
                    {clockSince(current.queuedAt)}
                  </b>
                </div>
              </div>
              <div className="eye-grid c2" style={{ gap: 6, marginTop: 10 }}>
                <button className="eye-btn green" disabled={busy} onClick={() => act('call')}>
                  <Phone size={13} /> Call
                </button>
                <button className="eye-btn" disabled={busy} onClick={() => act('start')}>
                  <Play size={13} /> Start
                </button>
                {current.queueStatus === 'on-hold' ? (
                  <button className="eye-btn" disabled={busy} onClick={() => act('resume')}>
                    <Play size={13} /> Resume
                  </button>
                ) : (
                  <button className="eye-btn" disabled={busy} onClick={() => act('hold')}>
                    <Pause size={13} /> Hold
                  </button>
                )}
                <button className="eye-btn" disabled={busy} onClick={() => act('skip')}>
                  <FastForward size={13} /> Skip
                </button>
              </div>
              <div className="eye-row" style={{ marginTop: 8 }}>
                <select className="eye-select" style={{ flex: 1 }} defaultValue="" onChange={(e) => e.target.value && act('room', { room: e.target.value })} aria-label="Send to room">
                  <option value="">Send to room…</option>
                  {roomsList.map((r) => (
                    <option key={r.name} value={r.name}>
                      {r.name} ({r.type})
                    </option>
                  ))}
                </select>
                <select className="eye-select" style={{ width: 110 }} value={current.priority} onChange={(e) => act('priority', { priority: e.target.value as Priority })} aria-label="Priority">
                  {(['urgent', 'high', 'normal', 'low'] as Priority[]).map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_LABEL[p]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="eye-row" style={{ marginTop: 8 }}>
                {OPEN_FOR[current.stage] && (
                  <button className="eye-btn primary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => go(OPEN_FOR[current.stage]!, { visitId: current.id, patientId: current.patientId })}>
                    <DoorOpen size={13} /> Open {STAGE_LABEL[current.stage]}
                  </button>
                )}
                <button className="eye-btn" onClick={nextStage}>
                  <ArrowRight size={13} /> Next stage
                </button>
              </div>
              <div className="eye-grid c2" style={{ gap: 6, marginTop: 8 }}>
                <button className="eye-btn" style={{ justifyContent: 'center', borderColor: 'var(--purple-border)' }} onClick={() => go('records', { patientId: current.patientId })}>
                  <History size={13} /> View History
                </button>
                <button className="eye-btn" style={{ justifyContent: 'center', borderColor: 'var(--orange-border)' }} onClick={() => setNoteFor(current)}>
                  <NotebookPen size={13} /> Add Note
                </button>
              </div>
              {(current.notes ?? []).length > 0 && (
                <div className="eye-list" style={{ marginTop: 8 }}>
                  {[...(current.notes ?? [])].reverse().slice(0, 3).map((n, i) => (
                    <div key={i} className="eye-item" style={{ flexDirection: 'column', alignItems: 'stretch', padding: '6px 10px' }}>
                      <small className="eye-muted">
                        {timeOf(n.at)} · {n.by}
                      </small>
                      <span style={{ fontSize: 12.5 }}>{n.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          ) : (
            <Panel title="Patient" icon={Info}>
              <div className="eye-empty">Pick a patient in the queue, or call the next one.</div>
            </Panel>
          )}
        </div>
      </div>

      <div className="eye-dash-4" style={{ gridTemplateColumns: 'minmax(0,1.2fr) minmax(0,1.3fr) minmax(0,1fr) minmax(0,1fr)' }}>
        <Panel title="Waiting Rooms Status" icon={DoorOpen}>
          <div className="eye-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 8 }}>
            {[
              ['Waiting', q.rows.filter((r) => r.queueStatus === 'waiting').length],
              ['With doctor', c.inConsultation],
              ['Tests pending', c.diagnostics],
              ['Counselling', q.rows.filter((r) => r.stage === 'counselling').length]
            ].map(([l, n]) => (
              <div key={l as string} className="eye-item" style={{ flexDirection: 'column', textAlign: 'center', gap: 4, padding: 10 }}>
                <small className="eye-muted">{l}</small>
                <b style={{ fontSize: 24 }}>{n}</b>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Department Queue" icon={ListOrdered}>
          {q.byDepartment.length ? <BarChart labelAll ariaLabel="Patients waiting by department" colorByIndex data={q.byDepartment.slice(0, 6).map((d) => ({ label: d.name.replace(' Ophthalmology', '').replace(' & IOL', ''), value: d.count }))} height={150} /> : <div className="eye-empty">Empty.</div>}
        </Panel>
        <Panel title="Quick Info" icon={Info}>
          {[
            ['Avg waiting time', q.quickInfo.avgWaitMinutes != null ? `${q.quickInfo.avgWaitMinutes} min` : '—'],
            ['Longest wait now', `${q.quickInfo.longestWaitMinutes} min`],
            ["Today's OP", q.quickInfo.todayOp],
            [`Seen within ${target} min`, q.quickInfo.onTimePct != null ? `${q.quickInfo.onTimePct}%` : '—']
          ].map(([k, v]) => (
            <div key={k as string} className="eye-row" style={{ justifyContent: 'space-between', padding: '6px 0', fontSize: 13 }}>
              <span className="eye-muted">{k}</span>
              <b style={{ color: '#3ef0b8' }}>{v}</b>
            </div>
          ))}
        </Panel>
        <Panel title="Queue Summary" icon={Zap}>
          {(['urgent', 'high', 'normal', 'low'] as Priority[]).map((p) => (
            <div key={p} className="eye-row" style={{ justifyContent: 'space-between', padding: '5px 0' }}>
              <span className={`eye-pill ${PRIORITY_TONE[p]}`}>{PRIORITY_LABEL[p]}</span>
              <b style={{ fontSize: 18 }}>{c.byPriority[p]}</b>
            </div>
          ))}
          <div className="eye-row" style={{ justifyContent: 'space-between', padding: '5px 0' }}>
            <span className="eye-pill green">Completed</span>
            <b style={{ fontSize: 18 }}>{c.completed}</b>
          </div>
        </Panel>
      </div>

      {noteFor && (
        <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="qn-t" onClick={(e) => e.target === e.currentTarget && setNoteFor(null)}>
          <div className="eye-modal">
            <h2 id="qn-t">Note · token {noteFor.token} · {noteFor.patientName}</h2>
            <textarea className="eye-textarea" autoFocus value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="e.g. Needs wheelchair; came with daughter; hard of hearing" aria-label="Note" />
            <div className="eye-modal-actions">
              <button className="eye-btn" onClick={() => setNoteFor(null)}>
                Cancel
              </button>
              <button
                className="eye-btn primary"
                disabled={!noteText.trim()}
                onClick={async () => {
                  try {
                    await eyeApi.addNote(noteFor.id, noteText);
                    toast('Note added', 'success');
                    setNoteFor(null);
                    setNoteText('');
                    load();
                  } catch (e) {
                    toast(errorMessage(e), 'error');
                  }
                }}
              >
                <NotebookPen size={13} /> Save note
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
