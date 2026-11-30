import React, { useCallback, useEffect, useState } from 'react';
import { Hourglass, UserRound } from 'lucide-react';
import { labAgentService } from '../../services';
import { errorMessage } from '../../services/api';
import type { LabDelayedItem, LabDelays as LabDelaysData, LabStage } from '../../types';
import { minutesText } from '../../utils/lab';

const STAGES: { id: LabStage; label: string; hint: string; color: string }[] = [
  { id: 'collection', label: 'Collection', hint: 'Order to sample collected', color: 'var(--flow-blue)' },
  { id: 'transport', label: 'Transport', hint: 'Collected to reached the lab', color: 'var(--orange-amber)' },
  { id: 'processing', label: 'Processing', hint: 'Reached the lab to result entered', color: 'var(--agent-lab)' },
  { id: 'verification', label: 'Verification', hint: 'Result entered to report released', color: 'var(--green-emerald)' }
];
const STAGE_TONE: Record<LabStage, string> = { collection: 'blue', transport: 'orange', processing: 'purple', verification: 'green' };
/** Minutes counted past their due tick with the clock as well as with new data. */
const REFRESH_MS = 60_000;

interface LabDelaysProps {
  /** Who may record a reason (nurses, lab staff and admins). */
  canExplain: boolean;
  /** Refetch with it (the live Lab data). */
  refreshKey: unknown;
}

/** Where each order spends its time today, what is late right now, and why. */
export const LabDelays: React.FC<LabDelaysProps> = ({ canExplain, refreshKey }) => {
  const [data, setData] = useState<LabDelaysData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<LabStage | 'all'>('all');
  const [tick, setTick] = useState(0);

  const load = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    const t = window.setInterval(load, REFRESH_MS);
    return () => window.clearInterval(t);
  }, [load]);
  useEffect(() => {
    let alive = true;
    labAgentService
      .delays()
      .then((d) => {
        if (!alive) return;
        setData(d);
        setError(null);
      })
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [refreshKey, tick]);

  if (!data) {
    return (
      <div className="bagent-overview lab-body">
        <div className="medios-card data-empty" role={error ? 'alert' : undefined}>
          {error ? (
            <>
              {error}{' '}
              <button type="button" className="btn-secondary btn-sm" onClick={load}>
                Try again
              </button>
            </>
          ) : (
            'Loading lab delays…'
          )}
        </div>
      </div>
    );
  }

  const countOf = (s: LabStage | 'all') => (s === 'all' ? data.delayed.length : data.delayed.filter((d) => d.stage === s).length);
  const shown = filter === 'all' ? data.delayed : data.delayed.filter((d) => d.stage === filter);

  return (
    <div className="bagent-overview lab-body">
      {error && (
        <p className="bagent-banner" role="alert">
          Showing the last figures loaded. {error}
        </p>
      )}
      <div className="cols-2 bagent-grid er-reports">
        <BottleneckCard data={data} />
        <ReasonsCard reasons={data.reasons} />
      </div>

      <section className="medios-card bagent-card lab-card" aria-label="Delayed now">
        <div className="card-header-row">
          <h3 className="card-title">Delayed now ({data.delayed.length})</h3>
          <span className="bagent-hint">
            Transport target: {data.targets.transport.stat} min STAT, {data.targets.transport.urgent} min urgent, {data.targets.transport.routine} min routine
          </span>
        </div>
        <div className="bagent-filters" role="group" aria-label="Filter by step">
          {(['all', ...STAGES.map((s) => s.id)] as const).map((s) => (
            <button key={s} type="button" className={`chip-btn${filter === s ? ' active' : ''}`} aria-pressed={filter === s} onClick={() => setFilter(s)}>
              {s === 'all' ? 'All' : STAGES.find((x) => x.id === s)!.label} ({countOf(s)})
            </button>
          ))}
        </div>
        {shown.length === 0 ? (
          <p className="data-empty">{data.delayed.length ? 'Nothing late at this step.' : 'Nothing is late right now.'}</p>
        ) : (
          <div className="labov-scroll">
            <table className="labov-table">
              <thead>
                <tr>
                  <th scope="col">Step</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Test</th>
                  <th scope="col" className="labov-area">
                    Location
                  </th>
                  <th scope="col">Late by</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((d) => (
                  <DelayedRow key={`${d.kind}:${d.id}`} item={d} options={data.reasonOptions} canExplain={canExplain} onSaved={load} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <StepsByTest data={data} />
    </div>
  );
};

const BottleneckCard: React.FC<{ data: LabDelaysData }> = ({ data }) => {
  const { overall, bottleneck } = data;
  const total = STAGES.reduce((a, s) => a + (overall[s.id] ?? 0), 0);
  return (
    <section className="medios-card bagent-card lab-card" aria-label="Where the time goes today">
      <div className="card-header-row">
        <h3 className="card-title">Where the time goes (today)</h3>
        <span className="bagent-hint">{overall.count} result{overall.count === 1 ? '' : 's'} released</span>
      </div>
      {!bottleneck ? (
        <p className="data-empty">No results released yet today.</p>
      ) : (
        <>
          <p className="lab-delay-headline">
            <Hourglass size={16} aria-hidden="true" /> Most time today is in <strong>{bottleneck.label}</strong>: {bottleneck.avgMin} min on average ({bottleneck.sharePct}% of the
            measured time).
          </p>
          <div className="lab-delay-bar" role="img" aria-label={STAGES.map((s) => `${s.label} ${minutesText(overall[s.id])}`).join(', ')}>
            {total > 0 &&
              STAGES.map((s) =>
                overall[s.id] ? (
                  <span key={s.id} style={{ flexGrow: overall[s.id]!, background: s.color }} data-tip={`${s.label}: ${overall[s.id]} min`} />
                ) : null
              )}
          </div>
          <ul className="lab-delay-legend">
            {STAGES.map((s) => (
              <li key={s.id} data-tip={s.hint}>
                <span style={{ background: s.color }} aria-hidden="true" />
                {s.label} <strong>{minutesText(overall[s.id])}</strong>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

const ReasonsCard: React.FC<{ reasons: LabDelaysData['reasons'] }> = ({ reasons }) => {
  const max = Math.max(1, ...reasons.map((r) => r.count));
  return (
    <section className="medios-card bagent-card lab-card" aria-label="Delay reasons today">
      <div className="card-header-row">
        <h3 className="card-title">Delay reasons (today)</h3>
      </div>
      {reasons.length === 0 ? (
        <p className="data-empty">No reasons recorded today. Add one from the Delayed now list.</p>
      ) : (
        <ul className="lab-delay-reasons">
          {reasons.map((r) => (
            <li key={r.key}>
              <span className="lab-delay-reason-name">{r.label}</span>
              <span className="lab-delay-reason-bar" aria-hidden="true">
                <span style={{ width: `${(r.count / max) * 100}%` }} />
              </span>
              <span className="lab-delay-reason-count">{r.count}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

const DelayedRow: React.FC<{ item: LabDelayedItem; options: LabDelaysData['reasonOptions']; canExplain: boolean; onSaved(): void }> = ({ item: d, options, canExplain, onSaved }) => {
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState(d.reason?.key ?? '');
  const [note, setNote] = useState(d.reason?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    if (!reason) return setErr('Pick a reason.');
    if (reason === 'other' && !note.trim()) return setErr('Add a note for "Other".');
    setBusy(true);
    setErr(null);
    try {
      await labAgentService.setDelayReason(d.kind, d.id, reason, note.trim() || undefined);
      setEditing(false);
      onSaved();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <tr className="is-late">
      <td>
        <span className={`status-pill sm ${STAGE_TONE[d.stage]}`}>{d.stageLabel}</span>
      </td>
      <td>
        <span className="labov-who" data-tip={`${d.patientName} · ${d.patientUhid} · ${d.requestNumber}`}>
          <UserRound size={14} strokeWidth={2} aria-hidden="true" />
          <span>{d.patientName || d.patientUhid}</span>
        </span>
      </td>
      <td>
        <span className="labov-clip" data-tip={`${d.requestNumber} · ${d.tests.join(', ')} · ${d.priority.toUpperCase()}`}>
          {d.tests.join(', ')}
          {d.priority !== 'routine' && <span className="lab-delay-prio"> {d.priority.toUpperCase()}</span>}
        </span>
      </td>
      <td className="labov-area">{d.location.ward ?? d.location.area}</td>
      <td className="labov-time labov-bad">{d.lateMin} min</td>
      <td>
        {editing ? (
          <span className="lab-delay-form">
            <select aria-label="Delay reason" value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy}>
              <option value="">Pick a reason…</option>
              {options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
            <input aria-label="Note" placeholder={reason === 'other' ? 'Note (required)' : 'Note (optional)'} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} disabled={busy} />
            <button type="button" className="btn-primary btn-sm" onClick={save} disabled={busy}>
              {busy ? 'Saving…' : 'Save'}
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(false)} disabled={busy}>
              Cancel
            </button>
            {err && (
              <span className="lab-delay-err" role="alert">
                {err}
              </span>
            )}
          </span>
        ) : d.reason ? (
          <span className="lab-delay-reason" data-tip={`${d.reason.by}${d.reason.note ? ` · ${d.reason.note}` : ''}`}>
            {d.reason.label}
            {canExplain && (
              <button type="button" className="text-link" onClick={() => setEditing(true)}>
                Change
              </button>
            )}
          </span>
        ) : canExplain ? (
          <button type="button" className="btn-outline-blue btn-sm" onClick={() => setEditing(true)}>
            Add reason
          </button>
        ) : (
          <span className="er-ok">—</span>
        )}
      </td>
    </tr>
  );
};

const StepsByTest: React.FC<{ data: LabDelaysData }> = ({ data }) => (
  <section className="medios-card bagent-card lab-card" aria-label="Time per step by test">
    <div className="card-header-row">
      <h3 className="card-title">Time per step by test</h3>
      <span className="bagent-hint">Average minutes, results released today</span>
    </div>
    {data.byTest.length === 0 ? (
      <p className="data-empty">No results released yet today.</p>
    ) : (
      <div className="labov-scroll">
        <table className="labov-table">
          <thead>
            <tr>
              <th scope="col">Test</th>
              <th scope="col">Done</th>
              {STAGES.map((s) => (
                <th key={s.id} scope="col" data-tip={s.hint}>
                  {s.label}
                </th>
              ))}
              <th scope="col">Total</th>
            </tr>
          </thead>
          <tbody>
            {data.byTest.map((r) => {
              const worst = STAGES.reduce<LabStage | null>((w, s) => (r[s.id] !== null && (w === null || r[s.id]! > (r[w] ?? -1)) ? s.id : w), null);
              return (
                <tr key={r.test}>
                  <td>{r.label}</td>
                  <td className="labov-time">{r.count}</td>
                  {STAGES.map((s) => (
                    <td key={s.id} className={`labov-time${s.id === worst ? ' labov-bad' : ''}`}>
                      {minutesText(r[s.id])}
                    </td>
                  ))}
                  <td className="labov-time">{minutesText(r.totalMin)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    )}
    <p className="bagent-hint lab-delay-foot">The slowest step for each test is in red. Results released before this update may show — for transport or processing.</p>
  </section>
);
