import React, { useEffect, useState } from 'react';
import { Activity, AlertTriangle, BedDouble, CalendarClock, ClipboardPlus, NotebookPen, Pill, Stethoscope, UserRound, X } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { nursingService } from '../../services/nursing';
import { useNurseData, useNurseWard } from '../../hooks/useNursing';
import type { DoseRow, NursePatientCard, PatientDetail, WardTask } from '../../types/nursing';
import { NOTE_TYPE_LABEL } from '../../utils/nursing';
import { AddTaskDialog, AdministerDialog, PatientOption, RecordVitalsDialog } from './NurseDialogs';
import { EmptyState, LoadingRows, StatusChip, Tabs, TrendChart, VitalsTiles, ageSex, dueText, fmtDateTime, fmtTime } from './NurseUi';

/** Every patient in the chosen ward, as the dialogs' patient list. */
export function usePatientOptions(): PatientOption[] {
  const [ward] = useNurseWard();
  const { data } = useNurseData(() => nursingService.patients(ward), [ward], 120_000);
  return (data?.patients ?? []).map((p) => ({ uhid: p.uhid, name: p.name, bedShort: p.bedShort }));
}

export const DOSE_STATE_TEXT: Record<string, string> = {
  given: 'Given',
  skipped: 'Skipped',
  held: 'Held',
  due: 'Due now',
  overdue: 'Overdue',
  pending: 'Pending',
  upcoming: 'Upcoming',
  prn: 'When needed'
};

export const DoseStateChip: React.FC<{ state: string }> = ({ state }) => <span className={`nr-dose nr-dose-${state}`}>{DOSE_STATE_TEXT[state] ?? state}</span>;

type PanelTab = 'overview' | 'vitals' | 'meds' | 'tasks' | 'notes';

interface PatientPanelProps {
  uhid: string;
  onClose?: () => void;
  /** The tab to open on. */
  initialTab?: PanelTab;
  /** Rendered under the tabs: the screen's own actions for this patient. */
  footer?: React.ReactNode;
  /** A card from the list, shown while the detail loads. */
  card?: NursePatientCard | null;
}

/** The right-hand panel of the nurse screens: the patient, their allergy, vitals trend, doses, open tasks and notes. */
export const PatientPanel: React.FC<PatientPanelProps> = ({ uhid, onClose, initialTab = 'overview', footer, card }) => {
  const [tab, setTab] = useState<PanelTab>(initialTab);
  useEffect(() => setTab(initialTab), [uhid, initialTab]);
  const { data, loading, error } = useNurseData(() => nursingService.patient(uhid), [uhid]);
  const [dialog, setDialog] = useState<null | { kind: 'vitals' } | { kind: 'task' } | { kind: 'dose'; dose: DoseRow }>(null);
  const p = data?.patient ?? card ?? null;
  if (!p) {
    return <aside className="nr-panel">{loading ? <LoadingRows rows={6} /> : <EmptyState title="Patient not found" text={error ?? 'They may have been discharged.'} />}</aside>;
  }
  const opts: PatientOption[] = [{ uhid: p.uhid, name: p.name, bedShort: p.bedShort }];
  return (
    <aside className="nr-panel" aria-label={`${p.name}'s details`}>
      {onClose && (
        <button type="button" className="nr-panel-close" onClick={onClose} aria-label="Close the panel">
          <X size={18} />
        </button>
      )}
      <div className="nr-panel-head">
        <Avatar name={p.name} size={84} radius="50%" />
        <div className="nr-panel-id">
          <StatusChip status={p.status} />
          <h2>{p.name}</h2>
          <p>UHID: {p.uhid}</p>
          <p>
            <UserRound size={13} aria-hidden="true" /> {ageSex(p.age, p.gender)}
            {p.bloodGroup ? ` · ${p.bloodGroup}` : ''}
          </p>
          <p>
            <BedDouble size={13} aria-hidden="true" /> {p.bedLabel.includes(p.wardName) ? p.bedLabel : `${p.wardName} · ${p.bedLabel}`}
          </p>
        </div>
      </div>
      {p.allergies.length > 0 && (
        <div className="nr-allergy" role="note">
          <AlertTriangle size={16} aria-hidden="true" /> Allergy alert <b>{p.allergies.join(', ')}</b>
        </div>
      )}
      <Tabs<PanelTab>
        label="Patient sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'overview', label: 'Overview' },
          { id: 'vitals', label: 'Vitals' },
          { id: 'meds', label: 'Medications', count: data?.doses.filter((d) => d.state === 'due' || d.state === 'overdue').length || undefined },
          { id: 'tasks', label: 'Tasks', count: data?.tasks.length || undefined },
          { id: 'notes', label: 'Notes' }
        ]}
      />
      <div className="nr-panel-body">
        {tab === 'overview' && <Overview p={p} d={data} />}
        {tab === 'vitals' && (
          <>
            <div className="nr-panel-row">
              <h3>Current vitals</h3>
              <span className="nr-muted">{p.latest ? `${fmtDateTime(p.latest.at)} · ${p.latest.recordedBy || 'ward'}` : ''}</span>
            </div>
            <VitalsTiles v={p.latest} previous={data && data.trend.length > 1 ? data.trend[data.trend.length - 2] : null} compact />
            {p.flags.length > 0 && <p className="nr-flags">{p.flags.join(' · ')}</p>}
            {data && (
              <TrendChart
                height={160}
                label="Vitals over the last 48 hours"
                series={[
                  { key: 'hr', label: 'HR', color: '#ff5a6e', points: data.trend.map((v) => ({ at: v.at, value: v.heartRate })) },
                  { key: 'sys', label: 'BP (sys)', color: '#3d8bff', points: data.trend.map((v) => ({ at: v.at, value: v.bpSystolic })) },
                  { key: 'spo2', label: 'SpO₂', color: '#10d6a3', points: data.trend.map((v) => ({ at: v.at, value: v.spo2 ?? null })) }
                ]}
              />
            )}
            <button type="button" className="btn-primary nr-wide" onClick={() => setDialog({ kind: 'vitals' })}>
              <Activity size={16} aria-hidden="true" /> Record vitals
            </button>
          </>
        )}
        {tab === 'meds' && <Doses doses={data?.doses ?? []} onGive={(dose) => setDialog({ kind: 'dose', dose })} />}
        {tab === 'tasks' && (
          <>
            <TaskList tasks={data?.tasks ?? []} />
            <button type="button" className="btn-secondary nr-wide" onClick={() => setDialog({ kind: 'task' })}>
              <ClipboardPlus size={16} aria-hidden="true" /> Add task
            </button>
          </>
        )}
        {tab === 'notes' &&
          (data?.notes.length ? (
            <ul className="nr-mini-list">
              {data.notes.map((n) => (
                <li key={n.id}>
                  <b>{NOTE_TYPE_LABEL[n.type] ?? n.type}</b> {n.important && <span className="nr-tag nr-tag-red">Important</span>}
                  <p>{n.text}</p>
                  <span className="nr-muted">
                    {n.by} · {fmtDateTime(n.at)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={NotebookPen} title="No nursing notes yet" />
          ))}
      </div>
      {footer && <div className="nr-panel-foot">{footer}</div>}
      {dialog?.kind === 'vitals' && <RecordVitalsDialog patients={opts} uhid={p.uhid} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'task' && <AddTaskDialog patients={opts} uhid={p.uhid} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'dose' && <AdministerDialog dose={dialog.dose} onClose={() => setDialog(null)} />}
    </aside>
  );
};

const Overview: React.FC<{ p: NursePatientCard; d: PatientDetail | null }> = ({ p, d }) => (
  <>
    <dl className="nr-facts">
      <dt>Ward / Bed</dt>
      <dd>
        {p.wardName} / {p.bedShort}
      </dd>
      <dt>Admitted</dt>
      <dd>{fmtDateTime(p.admittedAt)}</dd>
      <dt>Consultant</dt>
      <dd>
        <Stethoscope size={13} aria-hidden="true" /> {p.doctor || '—'}
      </dd>
      <dt>Reason</dt>
      <dd>{p.reason || '—'}</dd>
      {p.conditions.length > 0 && (
        <>
          <dt>Conditions</dt>
          <dd>{p.conditions.join(', ')}</dd>
        </>
      )}
    </dl>
    <div className="nr-panel-row">
      <h3>Current vitals</h3>
      {p.latest && <span className="nr-muted">{fmtTime(p.latest.at)}</span>}
    </div>
    <VitalsTiles v={p.latest} compact />
    <p className="nr-muted nr-small">
      <CalendarClock size={13} aria-hidden="true" /> Next vitals {new Date(p.vitalsDueAt).getTime() < Date.now() ? <b className="nr-text-red">overdue ({dueText(p.vitalsDueAt)})</b> : `due ${fmtTime(p.vitalsDueAt)}`}
      {p.score != null && ` · early warning score ${p.score}`}
    </p>
    {d && (
      <>
        <div className="nr-panel-row">
          <h3>Pending tasks</h3>
          <span className="nr-muted">{d.tasks.length}</span>
        </div>
        <TaskList tasks={d.tasks.slice(0, 4)} />
        <div className="nr-io-mini">
          <span>
            Intake <b>{d.io.intake} ml</b>
          </span>
          <span>
            Output <b>{d.io.output} ml</b>
          </span>
          <span className={d.io.balance < 0 ? 'nr-text-amber' : 'nr-text-green'}>
            Balance <b>{d.io.balance >= 0 ? '+' : ''}{d.io.balance} ml</b>
          </span>
        </div>
      </>
    )}
  </>
);

const TaskList: React.FC<{ tasks: WardTask[] }> = ({ tasks }) =>
  tasks.length ? (
    <ul className="nr-task-mini">
      {tasks.map((t) => (
        <li key={t.id}>
          <span className={`nr-task-ico nr-kind-${t.kind}`} aria-hidden="true" />
          <span className="nr-task-mini-text">
            {t.title}
            <small>{t.detail}</small>
          </span>
          <span className={`nr-badge nr-badge-${t.timing}`}>{t.timing === 'overdue' ? 'Overdue' : `Due in ${dueText(t.dueAt)}`}</span>
        </li>
      ))}
    </ul>
  ) : (
    <p className="nr-muted">Nothing pending.</p>
  );

const Doses: React.FC<{ doses: DoseRow[]; onGive: (d: DoseRow) => void }> = ({ doses, onGive }) =>
  doses.length ? (
    <ul className="nr-dose-list">
      {doses.map((d) => (
        <li key={d.key}>
          <Pill size={16} aria-hidden="true" />
          <span className="nr-dose-text">
            <b>{d.medicine}</b> {d.dose}
            <small>
              {d.sos ? 'SOS – when needed' : fmtTime(d.slot)} · {d.route}
              {d.recorded ? ` · ${d.recorded.by} ${fmtTime(d.recorded.at)}` : ''}
            </small>
            {d.allergyClash && <small className="nr-text-red">Allergy: {d.allergyClash}</small>}
          </span>
          <DoseStateChip state={d.state} />
          {(d.state === 'due' || d.state === 'overdue' || d.state === 'pending' || d.state === 'prn') && (
            <button type="button" className="nr-btn-sm" onClick={() => onGive(d)}>
              {d.sos ? 'Give' : 'Record'}
            </button>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <EmptyState icon={Pill} title="No medicines on the chart" text="Active prescriptions appear here." />
  );
