import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, FlaskConical, Hourglass, MessageSquareShare, TestTube2, TestTubes } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseAction, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import type { LabRow } from '../../../types/nursing';
import { Avatar } from '../../common/Avatar';
import { EmptyState, LoadingRows, NurseHeader, PatientCell, SearchBox, VitalsTiles, ago, dueText, fmtTime, matches } from '../NurseUi';
import { useTaskRunner } from '../TaskRunner';

const PRIORITY: Record<LabRow['priority'], { label: string; cls: string }> = {
  stat: { label: 'Urgent', cls: 'urgent' },
  urgent: { label: 'High', cls: 'high' },
  routine: { label: 'Normal', cls: 'normal' }
};
const STAGE: Record<LabRow['stage'], string> = { pending: 'Pending', scheduled: 'Scheduled', collected: 'Collected', processing: 'Processing', completed: 'Completed' };

export const LabTrackerScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock();
  const { data, loading, reload } = useNurseData(() => nursingService.lab(ward), [ward]);
  const patients = useNurseData(() => nursingService.patients(ward), [ward], 60_000).data;
  const { busy, run } = useNurseAction();
  const runner = useTaskRunner();
  const [q, setQ] = useState('');
  const [stage, setStage] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [showReport, setShowReport] = useState(false);
  const rows = useMemo(
    () => (data?.rows ?? []).filter((r) => matches(q, r.patientName, r.uhid, r.test, r.requestNumber) && (!stage || (stage === 'delayed' ? r.delayed : r.stage === stage))),
    [data, q, stage]
  );
  const r = (data?.rows ?? []).find((x) => x.lineId === sel) ?? rows[0] ?? null;
  const p = patients?.patients.find((x) => x.uhid === r?.uhid) ?? null;
  const c = data?.counts;
  const collect = (x: LabRow) =>
    runner.open({
      id: `sample:${x.sampleNumber}`,
      source: 'sample',
      uhid: x.uhid,
      patientName: x.patientName,
      bedShort: x.bedShort,
      wardCode: '',
      age: x.age,
      gender: x.gender,
      kind: 'sample',
      title: 'Collect sample',
      detail: `${x.test} · ${x.tube ?? ''}`,
      priority: 'normal',
      dueAt: x.sampleTime,
      timing: 'due-now',
      status: 'pending',
      notes: '',
      action: 'collect-sample',
      sampleNumber: x.sampleNumber ?? undefined
    });

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={FlaskConical}
        title="Lab Tracker"
        subtitle="Track lab tests, samples and results in real time"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: 'Total tests', value: c?.total ?? '—', icon: TestTubes, tone: 'blue', onClick: () => setStage(''), active: !stage },
          { label: 'Pending', value: c?.pending ?? '—', icon: Clock, tone: 'violet' },
          { label: 'Completed', value: c?.completed ?? '—', icon: CheckCircle2, tone: 'green', onClick: () => setStage('completed'), active: stage === 'completed' },
          { label: 'Delayed', value: c?.delayed ?? '—', icon: Hourglass, tone: 'amber', onClick: () => setStage('delayed'), active: stage === 'delayed' }
        ]}
      />
      <div className="nr-layout">
        <section className="nr-card nr-main">
          <div className="nr-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Search by patient, UHID or test…" />
            <select className="nr-select" value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Status">
              <option value="">All status</option>
              <option value="pending">Pending collection</option>
              <option value="collected">Collected</option>
              <option value="processing">Processing</option>
              <option value="completed">Completed</option>
              <option value="scheduled">Scheduled</option>
              <option value="delayed">Delayed</option>
            </select>
          </div>
          {loading && !data ? (
            <LoadingRows />
          ) : rows.length === 0 ? (
            <EmptyState icon={FlaskConical} title="No lab tests" text="Tests ordered for the ward’s patients appear here, from order to result." />
          ) : (
            <div className="nr-table-wrap">
              <table className="nr-table">
                <thead>
                  <tr>
                    <th>Priority</th>
                    <th>Patient</th>
                    <th>UHID</th>
                    <th>Test name</th>
                    <th>Sample time</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x) => (
                    <tr key={x.lineId} className={`${x.delayed ? 'nr-row-overdue' : x.priority === 'urgent' && x.stage !== 'completed' ? 'nr-row-high' : ''}${r?.lineId === x.lineId ? ' is-selected' : ''}`} onClick={() => { setSel(x.lineId); setShowReport(false); }}>
                      <td><span className={`nr-prio nr-prio-${PRIORITY[x.priority].cls}`}>{x.priority !== 'routine' && <AlertTriangle size={13} />}{PRIORITY[x.priority].label}</span></td>
                      <td><PatientCell name={x.patientName} sub={`${x.age ?? '—'} / ${x.gender?.[0] ?? ''}`} size={34} /></td>
                      <td>{x.uhid}</td>
                      <td>{x.test}{x.critical && <div className="nr-text-red nr-small">Critical value</div>}</td>
                      <td>
                        <span className="nr-sched">
                          {fmtTime(x.sampleTime)}
                          <small className={x.delayed ? 'nr-text-red' : x.sampleTimeKind === 'due' ? 'nr-text-amber' : 'nr-muted'}>
                            {x.sampleTimeKind === 'due' ? (new Date(x.sampleTime).getTime() < now ? '(Overdue)' : `(Due ${dueText(x.sampleTime, now)})`) : '(Collected)'}
                          </small>
                        </span>
                      </td>
                      <td><span className={`nr-state nr-state-lab-${x.delayed ? 'delayed' : x.stage}`}>{x.delayed ? 'Delayed' : STAGE[x.stage]}</span></td>
                      <td>
                        {x.stage === 'pending' && x.sampleNumber && x.sampleStatus === 'waiting' ? (
                          <button type="button" className="btn-primary nr-btn-tight" onClick={(e) => { e.stopPropagation(); void collect(x); }}>
                            <TestTube2 size={14} /> Collect
                          </button>
                        ) : (
                          <button type="button" className="nr-btn-view" onClick={(e) => { e.stopPropagation(); setSel(x.lineId); setShowReport(x.stage === 'completed'); }}>
                            View →
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="nr-foot-note">Showing {rows.length} of {data?.rows.length ?? 0} lab requests · delayed = past the collection time or the result’s turnaround target</p>
        </section>
        {r && (
          <aside className="nr-panel">
            <div className="nr-panel-head">
              <Avatar name={r.patientName} size={72} radius="50%" />
              <div className="nr-panel-id">
                {r.delayed ? <span className="nr-urgent-pill"><AlertTriangle size={14} /> Delayed</span> : <span className={`nr-state nr-state-lab-${r.stage}`}>{STAGE[r.stage]}</span>}
                <h2>{r.patientName}</h2>
                <p>UHID: {r.uhid} · Age {r.age ?? '—'} · {r.gender}</p>
                <p>{r.wardName} · Bed {r.bedShort}</p>
              </div>
            </div>
            <div className="nr-panel-body">
              <VitalsTiles v={p?.latest ?? null} compact />
              <div className="nr-panel-row"><h3>Lab test progress</h3></div>
              <ol className="nr-steps">
                {r.steps.map((s, i) => {
                  const current = !s.done && (i === 0 || r.steps[i - 1].done);
                  return (
                    <li key={s.key} className={s.done ? 'is-done' : current ? 'is-current' : ''}>
                      <span className="nr-step-dot">{s.done ? '✓' : i + 1}</span>
                      <b>{s.label}</b>
                      <small>{s.at ? fmtTime(s.at) : current ? '(Current)' : '(Pending)'}</small>
                    </li>
                  );
                })}
              </ol>
              <div className="nr-panel-row"><h3>Test details</h3></div>
              <dl className="nr-facts">
                <dt>Test name</dt><dd>{r.test}</dd>
                <dt>Request</dt><dd>{r.requestNumber}{r.sampleNumber ? ` · ${r.sampleNumber}` : ''}</dd>
                <dt>Tube</dt><dd>{r.tube ?? '—'}</dd>
                <dt>Ordered by</dt><dd>{r.orderedBy}</dd>
                <dt>Order time</dt><dd>{fmtTime(r.orderedAt)} ({ago(r.orderedAt, now)})</dd>
                <dt>Result due</dt><dd className={r.delayed ? 'nr-text-red' : ''}>{fmtTime(r.tatDueAt)}</dd>
              </dl>
              {showReport && r.results.length > 0 ? (
                <>
                  <div className="nr-panel-row"><h3>Result</h3></div>
                  <table className="nr-table nr-table-compact">
                    <tbody>
                      {r.results.map((x) => (
                        <tr key={x.param}>
                          <td>{x.param}</td>
                          <td className={x.critical ? 'nr-text-red' : x.flag !== 'normal' ? 'nr-text-amber' : ''}><b>{x.value}</b> {x.unit}</td>
                          <td>{x.critical ? 'Critical' : x.flag !== 'normal' ? x.flag : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              ) : (
                <>
                  <div className="nr-panel-row"><h3>Recent updates</h3></div>
                  <ol className="nr-timeline">
                    {[...r.events].reverse().slice(0, 6).map((e, i) => (
                      <li key={i}><span className="nr-tl-time">{fmtTime(e.at)}</span><span>{e.text}</span></li>
                    ))}
                  </ol>
                </>
              )}
            </div>
            <div className="nr-panel-foot">
              <button type="button" className="btn-primary" disabled={r.stage !== 'completed'} onClick={() => setShowReport((s) => !s)} title={r.stage !== 'completed' ? 'The result is not released yet' : undefined}>
                <FlaskConical size={16} /> {showReport ? 'Hide report' : 'View report'}
              </button>
              <button type="button" className="btn-secondary" disabled={busy !== null || r.stage === 'completed'} onClick={() => void run('notify', () => nursingService.notifyLab(r.lineId), 'Lab notified (Lab alert raised)')}>
                <MessageSquareShare size={16} /> Notify lab
              </button>
            </div>
          </aside>
        )}
      </div>
      {runner.dialogs}
    </div>
  );
};
