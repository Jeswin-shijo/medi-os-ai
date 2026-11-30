import React, { useMemo, useState } from 'react';
import { Activity, AlertTriangle, BarChart3, CheckCircle2, ChevronRight, HeartPulse, MonitorDot, NotebookPen, Pill, ShieldAlert, Stethoscope } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseAction, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import { useApp } from '../../../context/appContextCore';
import { LabDialogShell } from '../../lab/LabDialogShell';
import type { VitalsRow } from '../../../types/nursing';
import { Avatar } from '../../common/Avatar';
import { EmptyState, LoadingRows, NurseHeader, SearchBox, Tabs, TrendChart, VitalsTiles, ago, fmtDateTime, fmtTime, matches } from '../NurseUi';
import { usePatientOptions } from '../PatientPanel';
import { AddNoteDialog, RecordVitalsDialog } from '../NurseDialogs';

type Range = 1 | 6 | 12 | 24;
type Tab = 'trend' | 'readings' | 'notes';

const Spark: React.FC<{ row: VitalsRow }> = ({ row }) => {
  const pts = row.series.map((s) => s.heartRate);
  if (pts.length < 2) return <span className="nr-spark-empty">—</span>;
  const lo = Math.min(...pts) - 5;
  const hi = Math.max(...pts) + 5;
  const d = pts.map((v, i) => `${i ? 'L' : 'M'}${(i / (pts.length - 1)) * 96},${28 - ((v - lo) / (hi - lo)) * 26}`).join(' ');
  const color = row.status === 'critical' ? '#ff5a6e' : row.status === 'watch' ? '#ffb21e' : '#10d6a3';
  return (
    <svg width="96" height="30" aria-hidden="true">
      <path d={d} fill="none" stroke={color} strokeWidth={2} style={{ filter: `drop-shadow(0 0 3px ${color})` }} />
    </svg>
  );
};

export const VitalsMonitoringScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock();
  const [range, setRange] = useState<Range>(12);
  const { data, loading, reload } = useNurseData(() => nursingService.vitals(ward, range), [ward, range], 30_000);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('trend');
  const [dialog, setDialog] = useState<null | 'vitals' | 'note' | 'doctor'>(null);
  const { setActiveScreen } = useApp();
  const opts = usePatientOptions();
  const rows = useMemo(() => (data?.rows ?? []).filter((r) => matches(q, r.name, r.uhid, r.bedShort)), [data, q]);
  const row = (data?.rows ?? []).find((r) => r.uhid === sel) ?? rows[0] ?? null;
  const c = data?.counts;
  const from = new Date(now - range * 3600_000).toISOString();
  const latestAlert = row ? data?.alerts.find((a) => a.uhid === row.uhid) : null;

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={Activity}
        title="Vitals Monitoring"
        subtitle="Real-time patient vitals and early-warning alerts"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: 'Monitored', value: c?.monitored ?? '—', icon: HeartPulse, tone: 'blue' },
          { label: 'Alerts', value: c?.alerts ?? '—', icon: AlertTriangle, tone: 'red' },
          { label: 'Watch', value: c?.watch ?? '—', icon: ShieldAlert, tone: 'amber' },
          { label: 'Stable', value: c?.stable ?? '—', icon: CheckCircle2, tone: 'green' }
        ]}
        actions={
          <div className="nr-seg nr-seg-sm" role="radiogroup" aria-label="Time range">
            {([1, 6, 12, 24] as Range[]).map((h) => (
              <button key={h} type="button" role="radio" aria-checked={range === h} className={range === h ? 'is-on' : ''} onClick={() => setRange(h)}>
                {h}h
              </button>
            ))}
          </div>
        }
      />
      <div className="nr-layout nr-layout-wide">
        <section className="nr-card nr-list-col">
          <SearchBox value={q} onChange={setQ} placeholder="Search patient, UHID or bed…" />
          {loading && !data ? (
            <LoadingRows rows={5} />
          ) : rows.length === 0 ? (
            <EmptyState title="No patients" />
          ) : (
            <ul className="nr-vlist">
              {rows.map((r) => (
                <li key={r.uhid}>
                  <button type="button" className={`nr-vrow nr-vrow-${r.status}${row?.uhid === r.uhid ? ' is-selected' : ''}`} onClick={() => setSel(r.uhid)}>
                    <span className="nr-person-avatar">
                      <Avatar name={r.name} size={40} radius="10px" />
                      {r.status !== 'stable' && <span className="nr-vrow-bang">!</span>}
                    </span>
                    <span className="nr-vrow-id">
                      <b>{r.name}</b>
                      <small>UHID: {r.uhid}</small>
                      <small>Bed: {r.bedShort}{r.overdue ? ' · due' : ''}</small>
                    </span>
                    {r.latest ? (
                      <span className="nr-vrow-nums">
                        <span className={r.latest.heartRate > 110 || r.latest.heartRate < 50 ? 'nr-text-red' : ''}><HeartPulse size={13} /> {r.latest.heartRate}<small>bpm</small></span>
                        <span className={r.latest.bpSystolic < 100 || r.latest.bpSystolic >= 160 ? 'nr-text-amber' : ''}>{r.latest.bpSystolic}/{r.latest.bpDiastolic}<small>mmHg</small></span>
                        <span className={(r.latest.spo2 ?? 100) < 94 ? 'nr-text-amber' : ''}>{r.latest.spo2 ?? '—'}<small>%</small></span>
                      </span>
                    ) : (
                      <span className="nr-muted nr-small">No vitals yet</span>
                    )}
                    <Spark row={r} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="nr-foot-note">Showing {rows.length} of {data?.rows.length ?? 0} patients</p>
        </section>
        {row ? (
          <div className="nr-main nr-stack">
            <section className="nr-card nr-vhead">
              <Avatar name={row.name} size={72} radius="12px" />
              <div className="nr-vhead-id">
                <div className="nr-vhead-name">
                  <h2>{row.name}</h2>
                  {row.status !== 'stable' && <span className={`nr-risk nr-risk-${row.status}`}>{row.status === 'critical' ? 'High risk' : 'Watch'}</span>}
                  {row.score != null && <span className="nr-muted">EWS {row.score}</span>}
                </div>
                <p>UHID: {row.uhid} · Age: {row.age ?? '—'} · {row.gender}</p>
                <p>{row.wardName} · Bed: {row.bedShort} · {row.doctor}</p>
              </div>
              {latestAlert ? (
                <div className={`nr-valert nr-valert-${row.status}`}>
                  <AlertTriangle size={22} />
                  <span>
                    <b>Vitals alert</b>
                    <small>{latestAlert.text}</small>
                    <small>{fmtTime(latestAlert.at)}</small>
                  </span>
                  <ChevronRight size={16} />
                </div>
              ) : (
                <div className="nr-valert nr-valert-stable">
                  <CheckCircle2 size={22} />
                  <span><b>No alerts</b><small>{row.latest ? `Last ${ago(row.latest.at, now)}` : 'Awaiting first set'}</small></span>
                </div>
              )}
            </section>
            <VitalsTiles v={row.latest} previous={row.previous} />
            <section className="nr-card">
              <Tabs<Tab> label="Vitals view" value={tab} onChange={setTab} tabs={[{ id: 'trend', label: 'Vitals trend' }, { id: 'readings', label: 'Readings', count: row.series.length }, { id: 'notes', label: 'Notes' }]} />
              {tab === 'trend' && (
                <TrendChart
                  label={`${row.name}'s vitals over ${range} hours`}
                  height={220}
                  from={from}
                  to={new Date(now).toISOString()}
                  series={[
                    { key: 'hr', label: 'HR', color: '#ff5a6e', points: row.series.map((s) => ({ at: s.at, value: s.heartRate })) },
                    { key: 'sys', label: 'BP (sys)', color: '#3d8bff', points: row.series.map((s) => ({ at: s.at, value: s.bpSystolic })) },
                    { key: 'spo2', label: 'SpO₂', color: '#10d6a3', points: row.series.map((s) => ({ at: s.at, value: s.spo2 ?? null })) }
                  ]}
                />
              )}
              {tab === 'readings' &&
                (row.series.length ? (
                  <div className="nr-table-wrap">
                    <table className="nr-table nr-table-compact">
                      <thead>
                        <tr><th>Time</th><th>BP</th><th>HR</th><th>SpO₂</th><th>Temp</th><th>RR</th><th>By</th></tr>
                      </thead>
                      <tbody>
                        {[...row.series].reverse().map((s) => (
                          <tr key={s.id}>
                            <td>{fmtDateTime(s.at)}</td>
                            <td>{s.bpSystolic}/{s.bpDiastolic}</td>
                            <td>{s.heartRate}</td>
                            <td>{s.spo2 ?? '—'}</td>
                            <td>{s.temperature ?? '—'}</td>
                            <td>{s.respiratoryRate ?? '—'}</td>
                            <td>{s.recordedBy || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState title={`No readings in the last ${range} hours`} />
                ))}
              {tab === 'notes' &&
                (row.series.some((s) => s.notes) ? (
                  <ul className="nr-mini-list">
                    {[...row.series].reverse().filter((s) => s.notes).map((s) => (
                      <li key={s.id}><p>{s.notes}</p><span className="nr-muted">{s.recordedBy} · {fmtDateTime(s.at)}</span></li>
                    ))}
                  </ul>
                ) : (
                  <EmptyState title="No notes with these readings" />
                ))}
            </section>
            <div className="nr-grid-2">
              <section className="nr-card">
                <h3 className="nr-card-title">Recent alerts</h3>
                <ul className="nr-alert-list">
                  {(data?.alerts ?? []).slice(0, 5).map((a, i) => (
                    <li key={`${a.uhid}-${i}`}>
                      <span className={a.status === 'critical' ? 'nr-dot-red' : 'nr-dot-amber'} />
                      <span><b>{a.name} ({a.bedShort}) – {a.text}</b><small>{fmtTime(a.at)}</small></span>
                    </li>
                  ))}
                  {!data?.alerts.length && <li className="nr-muted">No vitals outside limits.</li>}
                </ul>
              </section>
              <section className="nr-card">
                <h3 className="nr-card-title">Quick actions</h3>
                <div className="nr-quick-grid nr-quick-2">
                  <button type="button" onClick={() => setDialog('vitals')}><Activity size={20} />Record vitals</button>
                  <button type="button" onClick={() => setTab('readings')}><BarChart3 size={20} />View trends</button>
                  <button type="button" onClick={() => setDialog('doctor')}><Stethoscope size={20} />Notify doctor</button>
                  <button type="button" onClick={() => setDialog('note')}><NotebookPen size={20} />Add note</button>
                  <button type="button" onClick={() => setActiveScreen('nurse-mar')}><Pill size={20} />Medication</button>
                  <button type="button" onClick={() => setActiveScreen('nurse-priority')}><MonitorDot size={20} />Priority queue</button>
                </div>
              </section>
            </div>
          </div>
        ) : (
          <section className="nr-card nr-main"><EmptyState title="Choose a patient" /></section>
        )}
      </div>
      {dialog === 'vitals' && row && <RecordVitalsDialog patients={opts} uhid={row.uhid} onClose={() => setDialog(null)} />}
      {dialog === 'note' && row && <AddNoteDialog patients={opts} uhid={row.uhid} onClose={() => setDialog(null)} />}
      {dialog === 'doctor' && row && <NotifyDoctorDialog row={row} onClose={() => setDialog(null)} />}
    </div>
  );
};

/** "Notify doctor": records a critical nursing note about the vitals, which the doctor reviews and the handover shows. */
const NotifyDoctorDialog: React.FC<{ row: VitalsRow; onClose: () => void }> = ({ row, onClose }) => {
  const { busy, run } = useNurseAction();
  const v = row.latest;
  const doctor = row.doctor ? `Dr. ${row.doctor.replace(/^Dr\.?\s*/i, '')}` : 'Doctor';
  const [text, setText] = useState(
    `${doctor} informed: ${row.flags.length ? row.flags.join('; ') : 'vitals review requested'}${v ? ` (BP ${v.bpSystolic}/${v.bpDiastolic}, HR ${v.heartRate}, SpO₂ ${v.spo2 ?? '—'}%, at ${fmtTime(v.at)})` : ''}. Awaiting orders.`
  );
  const submit = async () => {
    const ok = await run('save', () => nursingService.addNote({ uhid: row.uhid, type: 'critical', text: text.trim(), tags: ['Escalation', 'Vitals'], important: true }), 'Doctor notified – critical note recorded for review');
    if (ok) onClose();
  };
  return (
    <LabDialogShell title="Notify doctor" icon={<Stethoscope size={18} color="var(--blue-text)" />} busy={busy !== null} onClose={onClose}>
      <div className="modal-body">
        <p className="nr-muted">
          Records a critical nursing note for <b>{row.name}</b> ({row.bedShort}); the doctor sees it to review, and it goes on the handover. Call the doctor as well for anything urgent.
        </p>
        <textarea className="input-field" rows={4} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} aria-label="Message" />
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
        <button type="button" className="btn-primary" onClick={() => void submit()} disabled={busy !== null || text.trim().length < 3}>{busy ? 'Saving…' : 'Record and notify'}</button>
      </div>
    </LabDialogShell>
  );
};
