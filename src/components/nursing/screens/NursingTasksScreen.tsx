import React, { useMemo, useState } from 'react';
import { AlarmClock, BellRing, CheckCircle2, ClipboardCheck, ClipboardPlus, Clock, HeartPulse, ListChecks, NotebookPen, RotateCcw, Timer, XCircle } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseAction, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import type { WardTask } from '../../../types/nursing';
import { EmptyState, LoadingRows, NurseHeader, PatientCell, PriorityChip, Ring, SearchBox, Tabs, TimingText, fmtTime, matches } from '../NurseUi';
import { PatientPanel, usePatientOptions } from '../PatientPanel';
import { useTaskRunner } from '../TaskRunner';
import { AddNoteDialog, AddTaskDialog, RaiseRequestDialog, RecordVitalsDialog } from '../NurseDialogs';
import { taskIcon } from './PriorityQueueScreen';

type Filter = 'all' | 'pending' | 'overdue' | 'completed';

const STATUS_TEXT: Record<string, string> = { pending: 'Pending', 'in-progress': 'In progress', completed: 'Completed', cancelled: 'Cancelled' };

export const NursingTasksScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock();
  const { data, loading, reload } = useNurseData(() => nursingService.tasks(ward), [ward]);
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'task' | 'vitals' | 'note' | 'request'>(null);
  const runner = useTaskRunner();
  const { run, busy } = useNurseAction();
  const all = data?.tasks ?? [];
  const open = all.filter((t) => t.status === 'pending' || t.status === 'in-progress');
  const tasks = useMemo(
    () =>
      all.filter(
        (t) =>
          matches(q, t.patientName, t.uhid, t.title, t.detail, t.bedShort) &&
          (filter === 'all'
            ? true
            : filter === 'completed'
              ? t.status === 'completed' || t.status === 'cancelled'
              : filter === 'overdue'
                ? (t.status === 'pending' || t.status === 'in-progress') && t.timing === 'overdue'
                : (t.status === 'pending' || t.status === 'in-progress') && t.timing !== 'overdue')
      ),
    [all, q, filter]
  );
  const selected: WardTask | null = all.find((t) => t.id === sel) ?? tasks[0] ?? null;
  const c = data?.counts;
  const opts = usePatientOptions();

  const stored = (t: WardTask) => t.source === 'task';

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={ClipboardCheck}
        title="Nursing Tasks"
        subtitle="Your assigned care tasks, with vitals, doses and samples the ward owes"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: 'Total today', value: c?.total ?? '—', icon: ListChecks, tone: 'blue' },
          { label: 'Completed', value: c?.completed ?? '—', icon: CheckCircle2, tone: 'green' },
          { label: 'Pending', value: c?.pending ?? '—', icon: Clock, tone: 'amber' },
          { label: 'Overdue', value: c?.overdue ?? '—', icon: AlarmClock, tone: 'red' }
        ]}
        actions={
          <button type="button" className="btn-primary" onClick={() => setDialog('task')}>
            <ClipboardPlus size={16} /> Add task
          </button>
        }
      />
      <div className="nr-layout">
        <div className="nr-main nr-stack">
          <section className="nr-card">
            <div className="nr-toolbar">
              <Tabs<Filter>
                label="Filter tasks"
                value={filter}
                onChange={setFilter}
                tabs={[
                  { id: 'all', label: 'All tasks', count: all.length },
                  { id: 'pending', label: 'Pending', count: c?.pending },
                  { id: 'overdue', label: 'Overdue', count: c?.overdue },
                  { id: 'completed', label: 'Completed' }
                ]}
              />
              <SearchBox value={q} onChange={setQ} placeholder="Search tasks…" />
            </div>
            {loading && !data ? (
              <LoadingRows />
            ) : tasks.length === 0 ? (
              <EmptyState icon={CheckCircle2} title={filter === 'completed' ? 'Nothing completed yet today' : 'No tasks here'} text="Add a task, or wait for doses and vitals to fall due." />
            ) : (
              <div className="nr-table-wrap">
                <table className="nr-table">
                  <thead>
                    <tr>
                      <th>Priority</th>
                      <th>Task details</th>
                      <th>Patient</th>
                      <th>Ward / Bed</th>
                      <th>Due time</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tasks.map((t) => {
                      const Icon = taskIcon(t.kind);
                      const closed = t.status === 'completed' || t.status === 'cancelled';
                      return (
                        <tr key={t.id} className={`${!closed && t.timing === 'overdue' ? 'nr-row-overdue' : !closed && t.priority === 'high' ? 'nr-row-high' : ''}${selected?.id === t.id ? ' is-selected' : ''}`} onClick={() => setSel(t.id)}>
                          <td><PriorityChip priority={t.priority} /></td>
                          <td>
                            <span className="nr-task-cell">
                              <Icon size={18} />
                              <span>
                                {t.title}
                                <small>{t.detail}</small>
                              </span>
                            </span>
                          </td>
                          <td><PatientCell name={t.patientName} sub={`${t.age ?? '—'} / ${t.gender?.[0] ?? ''}`} size={32} /></td>
                          <td>{t.bedShort}</td>
                          <td>{closed ? <span className="nr-muted">{fmtTime(t.completedAt)}</span> : <TimingText dueAt={t.dueAt} timing={t.timing} now={now} />}</td>
                          <td>
                            <span className={`nr-state nr-state-${closed ? t.status : t.timing === 'overdue' ? 'overdue' : t.status}`}>
                              {closed ? STATUS_TEXT[t.status] : t.timing === 'overdue' ? 'Overdue' : t.timing === 'later' || t.timing === 'upcoming' ? 'Upcoming' : STATUS_TEXT[t.status]}
                            </span>
                          </td>
                          <td>
                            {closed ? (
                              stored(t) && (
                                <button type="button" className="nr-btn-ghost" disabled={busy === t.id} onClick={(e) => { e.stopPropagation(); void run(t.id, () => nursingService.taskAction(t.id, { action: 'reopen' }), 'Task reopened'); }}>
                                  <RotateCcw size={14} /> Reopen
                                </button>
                              )
                            ) : (
                              <button type="button" className="nr-btn-view" disabled={runner.busy === t.id} onClick={(e) => { e.stopPropagation(); setSel(t.id); void runner.open(t); }}>
                                {runner.verb(t)} →
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <div className="nr-grid-2">
            <section className="nr-card">
              <h3 className="nr-card-title">Task summary</h3>
              <div className="nr-summary">
                <Ring value={c?.completed ?? 0} total={(c?.total ?? 0) || 1} label="Completed" size={130} center={<><strong>{c?.total ?? 0}</strong><small>Total</small></>} />
                <ul className="nr-legend">
                  <li><i className="nr-bg-green" /> Completed <b>{c?.completed ?? 0}</b></li>
                  <li><i className="nr-bg-amber" /> Pending <b>{c?.pending ?? 0}</b></li>
                  <li><i className="nr-bg-red" /> Overdue <b>{c?.overdue ?? 0}</b></li>
                  {c && <li className="nr-muted nr-small">Done: {c.completedBreakdown.doses} doses · {c.completedBreakdown.vitals} vitals · {c.completedBreakdown.samples} samples · {c.completedBreakdown.tasks} tasks</li>}
                </ul>
              </div>
            </section>
            <section className="nr-card">
              <h3 className="nr-card-title">Care alerts <span className="nr-count-red">{open.filter((t) => t.timing === 'overdue').length}</span></h3>
              <ul className="nr-alert-list">
                {open.filter((t) => t.timing === 'overdue').slice(0, 4).map((t) => (
                  <li key={t.id}>
                    <span className="nr-dot-red" />
                    <span>
                      <b>{t.patientName} – {t.title.toLowerCase()} overdue</b>
                      <small>Since {fmtTime(t.dueAt)}</small>
                    </span>
                  </li>
                ))}
                {open.filter((t) => t.timing === 'overdue').length === 0 && <li className="nr-muted">No overdue care. Well done.</li>}
              </ul>
              <p className="nr-tip">💡 Tip: complete high-priority tasks first to keep patients safe.</p>
            </section>
          </div>
        </div>
        <div className="nr-side-stack">
          {selected && (
            <PatientPanel
              uhid={selected.uhid}
              initialTab="tasks"
              footer={
                selected.status === 'pending' || selected.status === 'in-progress' ? (
                  <>
                    <button type="button" className="btn-primary" disabled={runner.busy === selected.id} onClick={() => (stored(selected) ? void runner.complete(selected) : void runner.open(selected))}>
                      <CheckCircle2 size={16} /> {stored(selected) ? 'Mark as completed' : runner.verb(selected)}
                    </button>
                    {stored(selected) && selected.priority !== 'urgent' && (
                      <button type="button" className="btn-secondary" disabled={runner.busy === selected.id} onClick={() => void runner.snooze(selected)}>
                        <Timer size={16} /> Snooze 15 min
                      </button>
                    )}
                    {stored(selected) && (
                      <button type="button" className="nr-btn-ghost" disabled={busy === selected.id} onClick={() => void run(selected.id, () => nursingService.taskAction(selected.id, { action: 'cancel' }), 'Task cancelled')}>
                        <XCircle size={16} /> Cancel
                      </button>
                    )}
                  </>
                ) : undefined
              }
            />
          )}
          <section className="nr-card">
            <h3 className="nr-card-title">Quick actions</h3>
            <div className="nr-quick-grid">
              <button type="button" onClick={() => setDialog('vitals')}><HeartPulse size={22} />Record vitals</button>
              <button type="button" onClick={() => setDialog('note')}><NotebookPen size={22} />Add note</button>
              <button type="button" onClick={() => setDialog('request')}><BellRing size={22} />Log request</button>
              <button type="button" onClick={() => setDialog('task')}><ClipboardPlus size={22} />Add task</button>
            </div>
          </section>
        </div>
      </div>
      {runner.dialogs}
      {dialog === 'task' && <AddTaskDialog patients={opts} onClose={() => setDialog(null)} />}
      {dialog === 'vitals' && <RecordVitalsDialog patients={opts} uhid={selected?.uhid} onClose={() => setDialog(null)} />}
      {dialog === 'note' && <AddNoteDialog patients={opts} uhid={selected?.uhid} onClose={() => setDialog(null)} />}
      {dialog === 'request' && <RaiseRequestDialog patients={opts} uhid={selected?.uhid} onClose={() => setDialog(null)} />}
    </div>
  );
};
