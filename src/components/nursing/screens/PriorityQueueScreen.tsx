import React, { useMemo, useState } from 'react';
import { AlarmClock, BellRing, CalendarDays, CheckCircle2, ChevronRight, Droplet, FlaskConical, HeartPulse, Pill, Siren, Clock, ListTodo } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import type { QueueBucket, QueueItem } from '../../../types/nursing';
import { EmptyState, LoadingRows, NurseHeader, PatientCell, Tabs, dueText } from '../NurseUi';
import { PatientPanel } from '../PatientPanel';
import { useTaskRunner } from '../TaskRunner';

const BUCKET: Record<QueueBucket, { label: string; icon: React.FC<{ size?: number }> }> = {
  immediate: { label: 'Immediate', icon: Siren },
  overdue: { label: 'Overdue', icon: AlarmClock },
  'due-soon': { label: 'Due soon', icon: Clock },
  upcoming: { label: 'Upcoming', icon: CalendarDays }
};

export const taskIcon = (kind: string) =>
  kind === 'vitals' ? HeartPulse : kind === 'medication' ? Pill : kind === 'sample' ? FlaskConical : kind === 'request' ? BellRing : kind === 'iv' ? Droplet : ListTodo;

export const PriorityQueueScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock();
  const { data, loading, reload } = useNurseData(() => nursingService.priority(ward), [ward], 20_000);
  const [bucket, setBucket] = useState<'all' | QueueBucket>('all');
  const [sel, setSel] = useState<string | null>(null);
  const runner = useTaskRunner();
  const items = useMemo(() => (data?.items ?? []).filter((i) => bucket === 'all' || i.bucket === bucket), [data, bucket]);
  const selected: QueueItem | null = (data?.items ?? []).find((i) => i.id === sel) ?? items[0] ?? null;
  const c = data?.counts;
  const urgent = (c?.immediate ?? 0) + (c?.overdue ?? 0);

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={HeartPulse}
        title="Priority Queue"
        subtitle="Every task ranked by urgency: vitals by early-warning score, doses by the clock, calls by waiting time"
        onRefresh={reload}
        refreshing={loading}
        actions={urgent > 0 ? <span className="nr-urgent-pill"><Siren size={16} /> {urgent} urgent</span> : null}
      />
      <div className="nr-kpis nr-kpis-row">
        {(
          [
            ['immediate', 'Immediate', c?.immediate, 'red', Siren],
            ['due-soon', 'Due soon', c?.dueSoon, 'amber', Clock],
            ['overdue', 'Overdue', c?.overdue, 'violet', AlarmClock],
            ['upcoming', 'Upcoming', c?.upcoming, 'blue', CalendarDays]
          ] as const
        ).map(([id, label, value, tone, Icon]) => (
          <button key={id} type="button" className={`nr-kpi nr-kpi-big nr-tone-${tone}${bucket === id ? ' is-active' : ''}`} onClick={() => setBucket((b) => (b === id ? 'all' : id))} aria-pressed={bucket === id}>
            <span className="nr-kpi-icon"><Icon size={26} /></span>
            <span className="nr-kpi-text">
              <span className="nr-kpi-label">{label}</span>
              <span className="nr-kpi-value">{value ?? '—'}</span>
            </span>
            <ChevronRight size={16} className="nr-kpi-go" />
          </button>
        ))}
        <div className="nr-kpi nr-kpi-big nr-tone-green">
          <span className="nr-kpi-icon"><CheckCircle2 size={26} /></span>
          <span className="nr-kpi-text">
            <span className="nr-kpi-label">Completed today</span>
            <span className="nr-kpi-value">{c?.completedToday ?? '—'}</span>
          </span>
        </div>
      </div>
      <div className="nr-layout">
        <section className="nr-card nr-main">
          <Tabs
            label="Filter"
            value={bucket}
            onChange={setBucket}
            tabs={[
              { id: 'all', label: 'All', count: data?.items.length },
              { id: 'immediate', label: 'Immediate', count: c?.immediate },
              { id: 'due-soon', label: 'Due soon', count: c?.dueSoon },
              { id: 'overdue', label: 'Overdue', count: c?.overdue },
              { id: 'upcoming', label: 'Upcoming', count: c?.upcoming }
            ]}
          />
          {loading && !data ? (
            <LoadingRows />
          ) : items.length === 0 ? (
            <EmptyState icon={CheckCircle2} title="Nothing waiting here" text="New work appears as doses fall due, vitals go overdue and patients call." />
          ) : (
            <div className="nr-table-wrap">
              <table className="nr-table">
                <thead>
                  <tr>
                    <th>Priority</th>
                    <th>Patient</th>
                    <th>Task</th>
                    <th>Due in</th>
                    <th>Ward / Bed</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => {
                    const B = BUCKET[i.bucket];
                    const Icon = taskIcon(i.kind);
                    return (
                      <tr key={i.id} className={`nr-row-${i.bucket}${selected?.id === i.id ? ' is-selected' : ''}`} onClick={() => setSel(i.id)}>
                        <td>
                          <span className={`nr-bucket nr-bucket-${i.bucket}`}>
                            <B.icon size={18} />
                            {B.label}
                          </span>
                        </td>
                        <td>
                          <PatientCell name={i.patientName} uhid={i.uhid} sub={`${i.age ?? '—'} / ${i.gender?.[0] ?? ''}`} />
                        </td>
                        <td>
                          <span className="nr-task-cell">
                            <Icon size={18} />
                            <span>
                              {i.title}
                              <small>{i.reason || i.detail}</small>
                            </span>
                          </span>
                        </td>
                        <td>
                          <span className={i.timing === 'overdue' ? 'nr-text-red' : i.bucket === 'due-soon' ? 'nr-text-amber' : 'nr-text-blue'}>{dueText(i.dueAt, now)}</span>
                        </td>
                        <td>{i.bedShort}</td>
                        <td>
                          <button
                            type="button"
                            className={i.bucket === 'immediate' ? 'nr-btn-go' : 'nr-btn-view'}
                            disabled={runner.busy === i.id}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSel(i.id);
                              void runner.open(i);
                            }}
                          >
                            {i.bucket === 'immediate' ? 'Go now' : runner.verb(i)} <ChevronRight size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="nr-foot-note">Refreshes every 20 seconds · Showing {items.length} of {data?.items.length ?? 0} items</p>
        </section>
        {selected && (
          <PatientPanel
            uhid={selected.uhid}
            footer={
              <div className="nr-progress-card">
                <div>
                  <b>{selected.title}</b>
                  <small>{selected.detail}</small>
                  {selected.status === 'in-progress' && <small className="nr-text-green">In progress{selected.startedAt ? ` since ${new Date(selected.startedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}` : ''}</small>}
                </div>
                <button type="button" className="btn-primary" disabled={runner.busy === selected.id} onClick={() => void runner.open(selected)}>
                  {runner.verb(selected)}
                </button>
              </div>
            }
          />
        )}
      </div>
      {runner.dialogs}
    </div>
  );
};
