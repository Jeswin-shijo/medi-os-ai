import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Bot,
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Eye,
  Star,
  Clock,
  Cpu,
  FileBarChart,
  FlaskConical,
  Glasses,
  ListOrdered,
  Microscope,
  Pill,
  Receipt,
  ScanEye,
  Scissors,
  BedDouble,
  Stethoscope,
  Syringe,
  UserPlus,
  Users,
  Wrench,
  XCircle,
  Zap
} from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, hms, pctChange, PRIORITY_LABEL, PRIORITY_TONE, type CommandCenter, type Equipment } from '../eyeApi';
import { EquipmentIcon, RobotArt } from '../eyeArt2';
import { useEye, type EyeScreen } from '../eyeCtx';
import { KpiTile, LineChart, Meter, Panel, Tabs } from '../eyeKit';

const REFRESH_MS = 30_000;
const FLOW_ICON: Record<string, React.ElementType> = {
  registration: ClipboardList,
  screening: ScanEye,
  consultation: Stethoscope,
  diagnostics: FlaskConical,
  treatment: ClipboardList,
  surgery: Scissors,
  optical: Glasses,
  billing: Receipt,
  done: CheckCircle2,
  followup: CalendarPlus
};
const FLOW_SCREEN: Record<string, EyeScreen> = {
  registration: 'reception',
  screening: 'workup',
  consultation: 'consult',
  diagnostics: 'investigations',
  treatment: 'flow',
  surgery: 'surgery',
  optical: 'optical',
  billing: 'billing',
  done: 'flow',
  followup: 'recalls'
};
const EQ_TONE: Record<Equipment['status'], string> = { available: 'green', 'in-use': 'blue', maintenance: 'orange' };
const EQ_LABEL: Record<Equipment['status'], string> = { available: 'Available', 'in-use': 'In use', maintenance: 'Maintenance' };

/** A large glowing iris, drawn (no image file). */
export const IrisArt: React.FC = () => (
  <svg className="eye-iris" viewBox="0 0 400 300" aria-hidden="true">
    <defs>
      <radialGradient id="irisG" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#000" />
        <stop offset="22%" stopColor="#020a16" />
        <stop offset="26%" stopColor="#1a7cff" />
        <stop offset="55%" stopColor="#0b4fb0" />
        <stop offset="80%" stopColor="#0a2f6b" />
        <stop offset="100%" stopColor="#041733" />
      </radialGradient>
      <radialGradient id="glowG" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#3aa0ff" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#3aa0ff" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="200" cy="150" rx="190" ry="105" fill="url(#glowG)" />
    <path d="M10 150 Q200 -10 390 150 Q200 310 10 150 Z" fill="#06142b" stroke="#2a82ff" strokeOpacity="0.6" strokeWidth="2" />
    <circle cx="200" cy="150" r="96" fill="url(#irisG)" />
    {Array.from({ length: 90 }, (_, i) => {
      const a = (i / 90) * Math.PI * 2;
      const r1 = 30 + (i % 3) * 3;
      const r2 = 92 - (i % 5) * 4;
      return <line key={i} x1={200 + Math.cos(a) * r1} y1={150 + Math.sin(a) * r1} x2={200 + Math.cos(a) * r2} y2={150 + Math.sin(a) * r2} stroke={i % 2 ? '#5fb6ff' : '#8fd0ff'} strokeOpacity={0.35 + (i % 4) * 0.08} strokeWidth="1" />;
    })}
    <circle cx="200" cy="150" r="28" fill="#000" />
    <circle cx="188" cy="138" r="9" fill="#fff" opacity="0.85" />
    <circle cx="214" cy="160" r="3" fill="#fff" opacity="0.5" />
  </svg>
);

export const EyeDashboardScreen: React.FC = () => {
  const { go, toast, settings } = useEye();
  const [d, setD] = useState<CommandCenter | null>(null);
  const [range, setRange] = useState<'today' | 'week'>('today');

  useEffect(() => {
    let live = true;
    const load = () =>
      eyeApi
        .command()
        .then((x) => live && setD(x))
        .catch((e) => live && toast(errorMessage(e), 'error'));
    load();
    const t = window.setInterval(load, REFRESH_MS);
    return () => {
      live = false;
      window.clearInterval(t);
    };
  }, [toast]);

  const setEquipment = async (e: Equipment) => {
    const next: Equipment['status'] = e.status === 'available' ? 'in-use' : e.status === 'in-use' ? 'maintenance' : 'available';
    try {
      await eyeApi.setEquipment(e.id, next);
      setD((cur) => (cur ? { ...cur, equipment: cur.equipment.map((x) => (x.id === e.id ? { ...x, status: next } : x)) } : cur));
      toast(`${e.name}: ${EQ_LABEL[next]}`, 'success');
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  };

  if (!d) return <div className="eye-empty">Loading the command center…</div>;
  const k = d.kpis;

  return (
    <div className="eye-stack">
      <div className="eye-tiles">
        <KpiTile icon={Users} tone="blue" label="Total OP Patients" value={k.totalOp.value} delta={pctChange(k.totalOp.value, k.totalOp.prev)} sub="vs same time yesterday" onClick={() => go('queue')} />
        <KpiTile icon={Clock} tone="green" label="Waiting for Consultation" value={k.waitingConsultation.value} delta={pctChange(k.waitingConsultation.value, k.waitingConsultation.prev)} sub={`${k.completedToday.value} completed today`} onClick={() => go('queue')} />
        <KpiTile icon={Microscope} tone="purple" label="Investigations Pending" value={k.investigationsPending.value} delta={pctChange(k.investigationsPending.value, k.investigationsPending.prev)} sub="waiting for images or report" onClick={() => go('investigations')} />
        <KpiTile icon={Syringe} tone="orange" label="Surgeries Today" value={k.surgeriesToday.value} delta={pctChange(k.surgeriesToday.value, k.surgeriesToday.prev)} sub={d.otReadiness != null ? `OT readiness ${d.otReadiness}%` : 'OT list'} onClick={() => go('surgery')} />
        <KpiTile icon={BedDouble} tone="cyan" label="Post-Op Patients" value={k.postOp.value} delta={pctChange(k.postOp.value, k.postOp.prev)} sub="operated in the last 7 days" onClick={() => go('nursing')} />
      </div>

      <div className="eye-dash-2">
        <Panel title="Patient Flow Journey" icon={Activity} live>
          <div className="eye-journey">
            {d.flow.map((f, i) => {
              const Icon = FLOW_ICON[f.key] ?? ClipboardList;
              return (
                <React.Fragment key={f.key}>
                  {i > 0 && <ArrowRight size={18} className="eye-journey-arrow" aria-hidden="true" />}
                  <button className={`eye-journey-step${f.key === 'done' ? ' done' : ''}`} onClick={() => go(FLOW_SCREEN[f.key] ?? 'flow')}>
                    <span className="eye-journey-dot">
                      <Icon size={24} />
                    </span>
                    <span>{f.label}</span>
                    <b>({f.count})</b>
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </Panel>
        <Panel
          title="AI Eye Care Assistant"
          icon={Bot}
          className="eye-ai-card"
          action={
            <button className="eye-btn sm" onClick={() => go('insights')}>
              AI brief <ArrowRight size={12} />
            </button>
          }
        >
          <div className="eye-row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start', gap: 10 }}>
            <div style={{ flexShrink: 0 }}>
              <RobotArt size={78} />
            </div>
            <p className="eye-bubble">{d.assistant.headline}</p>
          </div>
          <div className="eye-list">
            {d.assistant.checks.map((c) => (
              <div key={c.text} className="eye-row" style={{ fontSize: 13, gap: 8, flexWrap: 'nowrap' }}>
                {c.ok ? <CheckCircle2 size={16} color="var(--green-emerald)" /> : <XCircle size={16} color="var(--red-rose)" />}
                <span>{c.text}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="eye-dash-3">
        <Panel
          title="Priority Queue"
          icon={ListOrdered}
          action={
            <button className="eye-btn sm" onClick={() => go('queue')}>
              View all <ArrowRight size={12} />
            </button>
          }
        >
          {d.priorityQueue.length === 0 ? (
            <div className="eye-empty">No one waiting.</div>
          ) : (
            <div className="eye-table-wrap">
              <table className="eye-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Patient</th>
                    <th>UHID</th>
                    <th>Priority</th>
                    <th>Waiting</th>
                  </tr>
                </thead>
                <tbody>
                  {d.priorityQueue.slice(0, 6).map((r, i) => (
                    <tr key={r.id} style={{ cursor: 'pointer' }} onClick={() => go('queue')}>
                      <td style={{ color: i < 2 ? 'var(--red-dark)' : undefined }}>{i + 1}</td>
                      <td>
                        <b>{r.patientName}</b>
                        <div className="eye-muted">{r.department}</div>
                      </td>
                      <td className="eye-num">{r.mrn}</td>
                      <td>
                        <span className={`eye-pill ${PRIORITY_TONE[r.priority]}`}>{PRIORITY_LABEL[r.priority]}</span>
                      </td>
                      <td className="eye-num">{hms(r.waitMinutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <div className="eye-hero">
          <IrisArt />
          <div className="eye-hero-text">
            <h2>Advanced Eye Care Powered by AI</h2>
            <ul>
              <li>
                <CheckCircle2 size={15} color="var(--green-emerald)" /> AI second opinion at every consultation
              </li>
              <li>
                <CheckCircle2 size={15} color="var(--green-emerald)" /> Fundus & OCT photos read in seconds
              </li>
              <li>
                <CheckCircle2 size={15} color="var(--green-emerald)" /> Tamil & English patient leaflets
              </li>
            </ul>
            {settings?.hospitalName && <p className="eye-muted" style={{ margin: '10px 0 0' }}>{settings.hospitalName} · {settings.branches.join(' · ')}</p>}
          </div>
        </div>

        <Panel title="Alerts & Notifications" icon={Zap}>
          <div className="eye-row" style={{ gap: 8, marginBottom: 6 }}>
            {(['critical', 'warning', 'info', 'good'] as const).map((lv) => {
              const n = d.alerts.filter((a) => a.level === lv).length;
              return (
                <span key={lv} className="eye-alert-count">
                  <span className={`eye-alert-ic ${lv}`}>{lv === 'critical' ? '!' : lv === 'warning' ? '⚠' : lv === 'good' ? '✓' : 'i'}</span>
                  <b>{n}</b>
                </span>
              );
            })}
          </div>
          {d.alerts.length === 0 ? (
            <div className="eye-empty">All clear.</div>
          ) : (
            <div style={{ maxHeight: 290, overflowY: 'auto' }}>
              {d.alerts.map((a, i) => (
                <button key={i} className="eye-alert-row" onClick={() => go(a.screen as EyeScreen)}>
                  <span className={`eye-alert-ic ${a.level}`} aria-label={a.level}>
                    {a.level === 'critical' ? '!' : a.level === 'warning' ? '⚠' : a.level === 'good' ? '✓' : 'i'}
                  </span>
                  <span>
                    <b>{a.title}</b>
                    <small>{a.detail}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <div className="eye-dash-4">
        <Panel title="Department Status" icon={Activity} live>
          {d.departmentStatus.map((s) => (
            <Meter key={s.name} label={s.name} pct={s.pct} />
          ))}
          <p className="eye-muted" style={{ margin: '6px 0 0' }}>Share of today's work finished at each desk.</p>
        </Panel>

        <Panel title="Room & Equipment Status" icon={Cpu} action={<button className="eye-btn sm" onClick={() => go('settings')}>All</button>}>
          <div className="eye-equip">
            {d.equipment.slice(0, 8).map((e) => (
              <button key={e.id} className="eye-equip-item" onClick={() => setEquipment(e)} title="Click to change status">
                {e.status === 'maintenance' ? <Wrench size={30} /> : <EquipmentIcon kind={`${e.kind} ${e.name}`} />}
                <b>{e.name}</b>
                <span className={`eye-pill ${EQ_TONE[e.status]}`}>{EQ_LABEL[e.status]}</span>
              </button>
            ))}
          </div>
        </Panel>

        <Panel
          title="Surgery Schedule"
          icon={Syringe}
          action={
            <button className="eye-btn sm" onClick={() => go('surgery')}>
              View all <ArrowRight size={12} />
            </button>
          }
        >
          {d.surgerySchedule.length === 0 ? (
            <div className="eye-empty">No surgery today.</div>
          ) : (
            <table className="eye-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Patient</th>
                  <th>Procedure</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {d.surgerySchedule.slice(0, 5).map((s) => (
                  <tr key={s.id}>
                    <td className="eye-num">{s.time || '—'}</td>
                    <td>{s.patientName}</td>
                    <td>
                      {s.procedure.split(' + ')[0]} <span className={`eye-side-tag ${s.eye.toLowerCase()}`}>{s.eye}</span>
                    </td>
                    <td>
                      <span className={`eye-pill ${s.status === 'done' ? 'green' : s.status === 'in-ot' ? 'purple' : s.status === 'pre-op' ? 'orange' : 'blue'}`}>{s.status === 'in-ot' ? 'In OT' : s.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {d.otReadiness != null && (
            <div style={{ marginTop: 10 }}>
              <Meter label="OT readiness" pct={d.otReadiness} />
            </div>
          )}
        </Panel>

        <Panel
          title="Analytics Overview"
          icon={FileBarChart}
          action={
            <Tabs<'today' | 'week'>
              value={range}
              onChange={setRange}
              options={[
                { id: 'today', label: 'Today' },
                { id: 'week', label: '7 days' }
              ]}
            />
          }
        >
          {range === 'today' ? (
            <LineChart
              ariaLabel="Check-ins and surgeries by hour today"
              labels={d.hourly.map((h) => `${h.hour > 12 ? h.hour - 12 : h.hour}${h.hour >= 12 ? 'pm' : 'am'}`)}
              series={[
                { name: 'OP visits', values: d.hourly.map((h) => h.visits) },
                { name: 'Surgeries', values: d.hourly.map((h) => h.surgeries) }
              ]}
            />
          ) : (
            <LineChart
              ariaLabel="OP visits and surgeries per day, last 7 days"
              labels={d.weekly.map((w) => new Date(`${w.date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short' }))}
              series={[
                { name: 'OP visits', values: d.weekly.map((w) => w.visits) },
                { name: 'Surgeries', values: d.weekly.map((w) => w.surgeries) }
              ]}
            />
          )}
        </Panel>
      </div>

      <div className="eye-grid" style={{ gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 1fr)' }}>
      <Panel title="Quick Actions" icon={Zap}>
        <div className="eye-quick">
          {(
            [
              ['Add Appointment', CalendarPlus, 'appointments'],
              ['Register Patient', UserPlus, 'reception'],
              ['Vision Screening', ScanEye, 'workup'],
              ['Order Investigation', Microscope, 'investigations'],
              ['Schedule Surgery', Syringe, 'surgery'],
              ['Optical Order', Glasses, 'optical'],
              ['Dispense Medicines', Pill, 'pharmacy'],
              ['View Reports', FileBarChart, 'reports']
            ] as [string, React.ElementType, EyeScreen][]
          ).map(([label, Icon, to]) => (
            <button key={label} className="eye-quick-btn" onClick={() => go(to)}>
              <Icon size={26} />
              {label}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="Eye Care Highlights" icon={Star}>
        <div className="eye-row" style={{ flexWrap: 'nowrap', gap: 14 }}>
          <div className="eye-brand-mark" style={{ width: 64, height: 64, flexShrink: 0 }}>
            <Eye size={30} />
          </div>
          <div style={{ flex: 1 }}>
            {[
              ['Patient satisfaction', d.highlights.satisfactionPct != null ? `${d.highlights.satisfactionPct}%` : '—', `${d.highlights.feedbackCount} ratings · ${d.highlights.averageRating ?? '—'}★ (30 days)`, true],
              ['Average wait time', d.highlights.avgWaitMinutes != null ? `${d.highlights.avgWaitMinutes} min` : '—', d.highlights.avgWaitYesterday != null ? `yesterday ${d.highlights.avgWaitYesterday} min` : 'check-in to doctor', d.highlights.avgWaitMinutes != null && d.highlights.avgWaitYesterday != null && d.highlights.avgWaitMinutes <= d.highlights.avgWaitYesterday],
              ['Surgery success rate', d.highlights.surgerySuccessPct != null ? `${d.highlights.surgerySuccessPct}%` : '—', `${d.highlights.surgeries90} surgeries, 90 days, no complication`, true]
            ].map(([label, value, sub, good]) => (
              <div key={label as string} className="eye-row" style={{ justifyContent: 'space-between', padding: '5px 0', flexWrap: 'nowrap' }}>
                <span>
                  <span style={{ fontSize: 13.5 }}>{label}</span>
                  <small className="eye-muted" style={{ display: 'block' }}>{sub}</small>
                </span>
                <b style={{ fontSize: 18, color: good ? '#3ef0b8' : 'var(--orange-dark)' }}>
                  {value} {label === 'Average wait time' ? (good ? '↓' : '↑') : '↑'}
                </b>
              </div>
            ))}
          </div>
        </div>
        <p className="eye-slogan">Advanced Eye Care. Powered by AI.</p>
      </Panel>
      </div>
    </div>
  );
};
