import React from 'react';
import { AlertTriangle, BellRing, CheckCircle2, ChevronRight, ClipboardCheck, HeartPulse, Home, Package, Pill, Siren, Users } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import { useApp } from '../../../context/appContextCore';
import type { ScreenId } from '../../../types';
import { Avatar } from '../../common/Avatar';
import { EmptyState, LoadingRows, NurseHeader, StatusChip, ago, dueText, fmtTime } from '../NurseUi';
import { useTaskRunner } from '../TaskRunner';
import { taskIcon } from './PriorityQueueScreen';

export const NurseDashboardScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock();
  const { user, setActiveScreen } = useApp();
  const { data, loading, reload } = useNurseData(() => nursingService.dashboard(ward), [ward], 20_000);
  const runner = useTaskRunner();
  const c = data?.counts;
  const go = (s: ScreenId) => () => setActiveScreen(s);
  const hour = new Date(now).getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={Home}
        title={`${greet}, ${(user?.name ?? 'Nurse').replace(/^Nurse\s+/i, '').split(' ')[0]}`}
        subtitle={data ? `${data.shift.label} (${data.shift.hours}) · ends ${fmtTime(data.shift.end)}` : 'Your ward at a glance'}
        onRefresh={reload}
        refreshing={loading}
      />
      <div className="nr-kpis nr-kpis-row nr-kpis-6">
        {(
          [
            ['My patients', c?.patients, Users, 'blue', 'nurse-patients', c ? `${c.critical} critical · ${c.watch} watch` : ''],
            ['Immediate', c?.immediate, Siren, 'red', 'nurse-priority', c ? `${c.overdue} overdue` : ''],
            ['Doses due', c?.dosesDue, Pill, 'amber', 'nurse-mar', c ? `${c.dosesOverdue} overdue · ${c.dosesGiven} given` : ''],
            ['Patient requests', c?.openRequests, BellRing, 'violet', 'nurse-requests', c ? `${c.urgentRequests} urgent` : ''],
            ['Completed today', c?.completedToday, CheckCircle2, 'green', 'nurse-tasks', 'doses, vitals, samples, tasks'],
            ['Supply alerts', c ? c.lowStock + c.equipmentDown : undefined, Package, 'cyan', 'nurse-supplies', c ? `${c.lowStock} low stock · ${c.equipmentDown} equipment` : '']
          ] as const
        ).map(([label, value, Icon, tone, screen, sub]) => (
          <button key={label} type="button" className={`nr-kpi nr-kpi-big nr-tone-${tone}`} onClick={go(screen as ScreenId)}>
            <span className="nr-kpi-icon"><Icon size={26} /></span>
            <span className="nr-kpi-text">
              <span className="nr-kpi-label">{label}</span>
              <span className="nr-kpi-value">{value ?? '—'}</span>
              <small className="nr-kpi-hint">{sub}</small>
            </span>
          </button>
        ))}
      </div>
      {!data ? (
        <LoadingRows rows={6} />
      ) : (
        <div className="nr-dash">
          <section className="nr-card nr-dash-queue">
            <div className="nr-io-head">
              <h3 className="nr-card-title"><Siren size={18} className="nr-text-red" /> Do next</h3>
              <button type="button" className="nr-link" onClick={go('nurse-priority')}>Priority queue →</button>
            </div>
            {data.queue.length === 0 ? (
              <EmptyState icon={CheckCircle2} title="All caught up" text="Nothing due in the next two hours." />
            ) : (
              <ul className="nr-dash-list">
                {data.queue.map((i) => {
                  const Icon = taskIcon(i.kind);
                  return (
                    <li key={i.id} className={`nr-dash-item nr-row-${i.bucket}`}>
                      <span className={`nr-bucket-dot nr-bucket-${i.bucket}`} />
                      <Icon size={20} />
                      <span className="nr-dash-text">
                        <b>{i.title} – {i.patientName}</b>
                        <small>{i.bedShort} · {i.reason || i.detail}</small>
                      </span>
                      <span className={i.timing === 'overdue' ? 'nr-text-red' : 'nr-text-amber'}>{dueText(i.dueAt, now)}</span>
                      <button type="button" className={i.bucket === 'immediate' ? 'nr-btn-go' : 'nr-btn-view'} disabled={runner.busy === i.id} onClick={() => void runner.open(i)}>
                        {runner.verb(i)} <ChevronRight size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
          <section className="nr-card nr-dash-side">
            <div className="nr-io-head">
              <h3 className="nr-card-title"><BellRing size={18} /> Patient requests</h3>
              <button type="button" className="nr-link" onClick={go('nurse-requests')}>All →</button>
            </div>
            {data.requests.length === 0 ? (
              <p className="nr-muted">No open requests.</p>
            ) : (
              <ul className="nr-alert-list">
                {data.requests.map((r) => (
                  <li key={r.id}>
                    <span className={r.priority === 'urgent' ? 'nr-dot-red' : r.priority === 'high' ? 'nr-dot-amber' : 'nr-dot-blue'} />
                    <span><b>{r.patientName} ({r.bedShort}) – {r.typeLabel}</b><small>{r.status === 'in-progress' ? `${r.assignedTo} attending` : 'Waiting'} · {ago(r.raisedAt, now)}</small></span>
                  </li>
                ))}
              </ul>
            )}
            <div className="nr-io-head nr-mt">
              <h3 className="nr-card-title"><Package size={18} /> Supplies</h3>
              <button type="button" className="nr-link" onClick={go('nurse-supplies')}>Store →</button>
            </div>
            {data.supplyAlerts.length === 0 ? (
              <p className="nr-muted">Store and equipment OK.</p>
            ) : (
              <ul className="nr-alert-list">
                {data.supplyAlerts.map((a, i) => (
                  <li key={i}><span className={a.severity === 'critical' ? 'nr-dot-red' : 'nr-dot-amber'} /><span><b>{a.text}</b></span></li>
                ))}
              </ul>
            )}
          </section>
          <section className="nr-card nr-dash-patients">
            <div className="nr-io-head">
              <h3 className="nr-card-title"><Users size={18} /> My patients</h3>
              <button type="button" className="nr-link" onClick={go('nurse-patients')}>All patients →</button>
            </div>
            {data.patients.length === 0 ? (
              <EmptyState title="No patients on this ward" text="Admitted patients appear here when they get a bed." />
            ) : (
              <div className="nr-pcards">
                {data.patients.map((p) => (
                  <button key={p.uhid} type="button" className={`nr-pcard nr-pcard-${p.status}`} onClick={go('nurse-patients')}>
                    <span className="nr-pcard-top">
                      <Avatar name={p.name} size={40} radius="10px" />
                      <span><b>{p.name}</b><small>{p.bedShort} · {p.age ?? '—'}/{p.gender?.[0]}</small></span>
                      <StatusChip status={p.status} label={p.statusLabel} size="sm" />
                    </span>
                    {p.latest ? (
                      <span className="nr-pcard-vitals">
                        <span><HeartPulse size={13} /> {p.latest.heartRate}</span>
                        <span>BP {p.latest.bpSystolic}/{p.latest.bpDiastolic}</span>
                        <span>SpO₂ {p.latest.spo2 ?? '—'}%</span>
                      </span>
                    ) : (
                      <span className="nr-muted nr-small">No vitals yet</span>
                    )}
                    {p.allergies.length > 0 && <span className="nr-pcard-allergy"><AlertTriangle size={12} /> {p.allergies.join(', ')}</span>}
                    <span className="nr-pcard-next">
                      <ClipboardCheck size={13} /> {p.nextTask ? `${p.nextTask.title} · ${dueText(p.nextTask.dueAt, now)}` : 'Nothing due'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
      {runner.dialogs}
    </div>
  );
};
