import React, { useMemo, useRef, useState } from 'react';
import { CalendarCheck2, CheckCircle2, ChevronRight, Clock, FileCheck2, LogOut, Stethoscope, ClipboardCheck } from 'lucide-react';
import { dischargeService } from '../../../services';
import { useNurseData, useNurseWard, useMinuteClock } from '../../../hooks/useNursing';
import { useDischargeVersion } from '../../../hooks/useDischarge';
import { useApp } from '../../../context/appContextCore';
import type { DischargeQueueRow, DischargeShownStatus } from '../../../types';
import { DischargeChecklist } from '../../discharge/DischargeChecklist';
import { EmptyState, LoadingRows, NurseHeader, PatientCell, Ring, SearchBox, fmtTime, matches } from '../NurseUi';
import { nursingService } from '../../../services/nursing';

const STATUS: Record<DischargeShownStatus, { label: string; cls: string }> = {
  planned: { label: 'Planned', cls: 'gray' },
  'due-tomorrow': { label: 'Due tomorrow', cls: 'blue' },
  'due-today': { label: 'Due today', cls: 'amber' },
  overdue: { label: 'Overdue', cls: 'red' },
  ordered: { label: 'In progress', cls: 'blue' },
  ready: { label: 'Ready', cls: 'green' },
  left: { label: 'Left', cls: 'gray' }
};

/** The four stages of the stepper, from the checklist: the doctor's clearance, the checks, the papers, then leaving. */
const stageOf = (r: DischargeQueueRow) => {
  if (r.status === 'ready') return 3;
  if (!r.orderId) return 0;
  if (r.waitingKey === 'summary' || r.waitingKey === 'teaching' || r.waitingKey === 'ama-form' || r.waitingKey === 'death-certificate') return 2;
  return 1;
};
const STEPS = [
  { label: 'Clinical clearance', icon: Stethoscope },
  { label: 'Final checks', icon: ClipboardCheck },
  { label: 'Documents', icon: FileCheck2 },
  { label: 'Discharge process', icon: LogOut }
];

export const DischargePrepScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock();
  const { user } = useApp();
  const version = useDischargeVersion();
  const { data, loading, reload } = useNurseData(() => dischargeService.queue({}), [version]);
  const wardPatients = useNurseData(() => nursingService.patients(ward), [ward], 60_000).data;
  const [q, setQ] = useState('');
  const [st, setSt] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const inWard = useMemo(() => new Set((wardPatients?.patients ?? []).map((p) => p.uhid)), [wardPatients]);
  const rows = useMemo(
    () =>
      (data ?? []).filter(
        (r) =>
          (!ward || inWard.has(r.patient.uhid)) &&
          matches(q, r.patient.name, r.patient.uhid, r.bedLabel) &&
          (!st || (st === 'due' ? ['due-today', 'overdue', 'due-tomorrow'].includes(r.status) : r.status === st))
      ),
    [data, q, st, ward, inWard]
  );
  const row = rows.find((r) => r.planId === sel) ?? rows[0] ?? null;
  const all = (data ?? []).filter((r) => !ward || inWard.has(r.patient.uhid));
  const today = all.filter((r) => r.status === 'due-today' || r.status === 'overdue' || r.status === 'ready' || (r.orderId && r.targetDay <= new Date(now).toISOString().slice(0, 10)));
  const ready = all.filter((r) => r.status === 'ready').length;
  const pending = all.filter((r) => r.orderId && r.status !== 'ready').length;
  const stage = row ? stageOf(row) : -1;

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={CalendarCheck2}
        title="Discharge Preparation"
        subtitle="Complete the discharge checklist and coordinate the patient’s way home"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: 'Discharges today', value: today.length, icon: CalendarCheck2, tone: 'blue' },
          { label: 'Ready for discharge', value: ready, icon: CheckCircle2, tone: 'green', onClick: () => setSt(st === 'ready' ? '' : 'ready'), active: st === 'ready' },
          { label: 'Pending clearance', value: pending, icon: Clock, tone: 'amber', onClick: () => setSt(st === 'ordered' ? '' : 'ordered'), active: st === 'ordered' }
        ]}
      />
      {row && (
        <ol className="nr-stepper" aria-label={`${row.patient.name}'s discharge stage`}>
          {STEPS.map((s, i) => (
            <li key={s.label} className={i < stage ? 'is-done' : i === stage ? 'is-current' : ''}>
              <span className="nr-step-dot">{i < stage ? '✓' : i + 1}</span>
              {s.label}
              {i < STEPS.length - 1 && <ChevronRight size={18} className="nr-step-arrow" />}
            </li>
          ))}
        </ol>
      )}
      <div className="nr-layout nr-layout-dis">
        <section className="nr-card nr-main">
          <div className="nr-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Search patient, UHID or bed…" />
            <select className="nr-select" value={st} onChange={(e) => setSt(e.target.value)} aria-label="Status">
              <option value="">All status</option>
              <option value="ready">Ready</option>
              <option value="ordered">In progress</option>
              <option value="due">Due (today / tomorrow / overdue)</option>
              <option value="planned">Planned</option>
            </select>
          </div>
          {loading && !data ? (
            <LoadingRows />
          ) : rows.length === 0 ? (
            <EmptyState icon={CalendarCheck2} title="No discharges in progress" text="Every admission gets a discharge plan; once the doctor orders the discharge, its checklist is worked here." />
          ) : (
            <div className="nr-table-wrap">
              <table className="nr-table">
                <thead>
                  <tr>
                    <th>Patient details</th>
                    <th>Status</th>
                    <th>Progress</th>
                    <th>Expected discharge</th>
                    <th>Waiting on</th>
                    <th aria-label="Action" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const s = STATUS[r.status];
                    const pct = r.required ? Math.round((r.done / r.required) * 100) : 0;
                    return (
                      <tr key={r.planId} className={row?.planId === r.planId ? 'is-selected' : ''} onClick={() => setSel(r.planId)}>
                        <td><PatientCell name={r.patient.name} uhid={r.patient.uhid} sub={`${r.bedLabel} · ${r.doctor}`} /></td>
                        <td><span className={`nr-state nr-state-${s.cls}`}>{s.label}</span></td>
                        <td>
                          <span className="nr-progress-cell">
                            <Ring value={r.done} total={r.required || 1} label="Checklist" size={44} color={r.status === 'ready' ? 'var(--green-emerald)' : pct >= 50 ? 'var(--orange-amber)' : 'var(--blue-primary)'} center={<small />} />
                            {r.orderId ? `${pct}%` : 'Not ordered'}
                          </span>
                        </td>
                        <td>
                          {new Date(r.targetDay).toDateString() === new Date(now).toDateString() ? 'Today' : new Date(r.targetDay).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          <div className="nr-muted">{r.plannedLeaveAt ? fmtTime(r.plannedLeaveAt) : r.windowAt ? fmtTime(r.windowAt) : ''}</div>
                        </td>
                        <td>{r.waitingOn ? <span>{r.waitingOn}{r.waitingDetail && <small className="nr-muted"> · {r.waitingDetail}</small>}</span> : <span className="nr-text-green">Nothing – ready</span>}</td>
                        <td>
                          <button type="button" className={r.status === 'ready' ? 'nr-btn-go nr-btn-green' : 'nr-btn-view'} onClick={(e) => { e.stopPropagation(); setSel(r.planId); headingRef.current?.focus(); }}>
                            {r.status === 'ready' ? 'Discharge' : r.orderId ? 'View' : 'Prepare'} <ChevronRight size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="nr-foot-note">Showing {rows.length} of {all.length} discharge plans. Nurses tick the teaching and documents lines; the doctor orders, signs the summary; lab, pharmacy and billing lines tick themselves.</p>
        </section>
        {row ? (
          <div className="nr-panel nr-panel-dis">
            <DischargeChecklist planId={row.planId} row={row} role={user?.role ?? 'nurse'} version={version} headingRef={headingRef} onChanged={reload} />
          </div>
        ) : null}
      </div>
    </div>
  );
};
