import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardList, HelpCircle, History, Info, ListChecks, Moon, Pencil, Plus, Printer, RefreshCcw, Send, Sparkles, Sun, Sunrise, Users, X } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useNurseAction, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import { useApp } from '../../../context/appContextCore';
import type { HandoverBoard, HandoverItem } from '../../../types/nursing';
import { EmptyState, LoadingRows, NurseHeader, PatientCell, StatusChip, Tabs, fmtDateTime, fmtTime } from '../NurseUi';
import { LabDialogShell } from '../../lab/LabDialogShell';
import { escapeHtml } from '../../../utils/print';

type Tab = 'patients' | 'tasks' | 'alerts' | 'updates';

const SHIFT_ICON = { day: Sun, evening: Moon, night: Sunrise } as const;

export const ShiftHandoverScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const { user } = useApp();
  const { data, loading, reload, setData } = useNurseData(() => nursingService.handover(ward), [ward], 60_000);
  const { busy, run } = useNurseAction();
  const [tab, setTab] = useState<Tab>('patients');
  const [editing, setEditing] = useState(false);
  const [summary, setSummary] = useState('');
  const [actions, setActions] = useState<HandoverItem[]>([]);
  const [questions, setQuestions] = useState<HandoverItem[]>([]);
  const [newAction, setNewAction] = useState('');
  const [newQ, setNewQ] = useState('');
  const [completeOpen, setCompleteOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const loadedKey = useRef('');

  // Take the server's draft once per shift (and after a save), not on every poll while typing.
  useEffect(() => {
    if (!data) return;
    const key = `${data.shift.start}|${data.ward}|${data.draft.updatedAt ?? ''}`;
    if (key === loadedKey.current || editing) return;
    loadedKey.current = key;
    setSummary(data.draft.summary);
    setActions(data.draft.actions);
    setQuestions(data.draft.questions);
  }, [data, editing]);

  const done = data?.draft.status === 'completed';
  const save = async (patch: { summary?: string; actions?: HandoverItem[]; questions?: HandoverItem[]; reviewed?: string[] }, msg?: string) => {
    let next: HandoverBoard | null = null;
    const ok = await run('save', async () => {
      next = await nursingService.saveHandover({ ward, ...patch });
    }, msg);
    if (ok && next) {
      setData(next);
      setEditing(false);
    }
    return ok;
  };
  const toggleReviewed = (uhid: string) => {
    if (!data || done) return;
    const set = new Set(data.draft.reviewed);
    if (set.has(uhid)) set.delete(uhid);
    else set.add(uhid);
    void save({ reviewed: [...set] });
  };
  const suggest = () => {
    if (!data) return;
    const crit = data.rows.filter((r) => r.status !== 'stable');
    const text =
      `${data.counts.patients} patient${data.counts.patients === 1 ? '' : 's'} on the ward. ` +
      (crit.length ? `${crit.map((r) => `${r.name} (${r.bedShort}): ${r.points[0]}`).join('; ')}. ` : 'All patients stable. ') +
      (data.counts.pendingTasks ? `${data.counts.pendingTasks} task${data.counts.pendingTasks === 1 ? '' : 's'} pending. ` : '') +
      (data.highlights.admissions ? `${data.highlights.admissions} admission${data.highlights.admissions === 1 ? '' : 's'} this shift.` : '');
    setEditing(true);
    setSummary(text.trim());
    if (!actions.length) setActions(data.suggestedActions.slice(0, 6).map((t) => ({ text: t, done: false })));
  };
  const c = data?.counts;
  const ShiftIcon = data ? SHIFT_ICON[data.shift.key as keyof typeof SHIFT_ICON] ?? Sun : Sun;
  const NextIcon = data ? SHIFT_ICON[data.next.key as keyof typeof SHIFT_ICON] ?? Moon : Moon;

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={RefreshCcw}
        title="Shift Handover"
        subtitle="Transfer patient care with complete information"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: 'Patients', value: c?.patients ?? '—', icon: Users, tone: 'blue' },
          { label: 'Pending tasks', value: c?.pendingTasks ?? '—', icon: ClipboardList, tone: 'amber' },
          { label: 'Critical alerts', value: c?.alerts ?? '—', icon: AlertTriangle, tone: 'red' }
        ]}
        actions={
          <button type="button" className="btn-secondary" onClick={() => setHistoryOpen(true)}>
            <History size={16} /> Past handovers
          </button>
        }
      />
      {!data ? (
        <LoadingRows rows={6} />
      ) : (
        <>
          <div className="nr-shift-row">
            <div className="nr-shift nr-shift-now">
              <ShiftIcon size={34} />
              <div>
                <b>{data.shift.label}</b>
                <span>({data.shift.hours})</span>
                <small className={done ? 'nr-text-green' : 'nr-text-amber'}>● {done ? `Handed over ${fmtTime(data.draft.completedAt)}` : 'Handover in progress'}</small>
              </div>
            </div>
            <ArrowRight size={26} className="nr-shift-arrow" />
            <div className="nr-shift nr-shift-next">
              <NextIcon size={34} />
              <div>
                <b>{data.next.label}</b>
                <span>({data.next.hours})</span>
                <small className="nr-text-blue">● {done ? `Received by ${data.draft.receivedBy}` : 'Receiving handover'}</small>
              </div>
            </div>
            <div className="nr-card nr-progress">
              <div><b>Handover progress</b><span>{data.progress}%</span></div>
              <div className="nr-bar"><i style={{ width: `${data.progress}%` }} /></div>
              <small className="nr-muted">{data.draft.reviewed.length} of {data.rows.length} patients gone through with the next shift</small>
            </div>
          </div>

          <div className="nr-layout">
            <div className="nr-main nr-stack">
              <section className="nr-card">
                <Tabs<Tab>
                  label="Handover sections"
                  value={tab}
                  onChange={setTab}
                  tabs={[
                    { id: 'patients', label: 'Patient summary' },
                    { id: 'tasks', label: 'Pending tasks', count: data.pendingTasks.length },
                    { id: 'alerts', label: 'Alerts', count: data.alerts.length },
                    { id: 'updates', label: 'Key updates', count: data.updates.length }
                  ]}
                />
                {tab === 'patients' &&
                  (data.rows.length ? (
                    <div className="nr-table-wrap">
                      <table className="nr-table">
                        <thead>
                          <tr><th>Patient</th><th>Ward / Bed</th><th>Status</th><th>Key points</th><th>Handed over</th></tr>
                        </thead>
                        <tbody>
                          {data.rows.map((r) => (
                            <tr key={r.uhid} className={r.status === 'critical' ? 'nr-row-overdue' : r.status === 'watch' ? 'nr-row-high' : ''}>
                              <td><PatientCell name={r.name} sub={`${r.age ?? '—'} / ${r.gender?.[0] ?? ''}`} size={36} /></td>
                              <td>{r.bedShort}</td>
                              <td><StatusChip status={r.status} label={r.statusLabel} /></td>
                              <td>
                                <ul className={`nr-points nr-points-${r.status}`}>
                                  {r.points.map((x, i) => <li key={i}>{x}</li>)}
                                </ul>
                              </td>
                              <td>
                                <label className="nr-check nr-check-cell">
                                  <input type="checkbox" checked={data.draft.reviewed.includes(r.uhid)} disabled={done || busy !== null} onChange={() => toggleReviewed(r.uhid)} />
                                  {data.draft.reviewed.includes(r.uhid) ? 'Done' : 'Mark'}
                                </label>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <EmptyState title="No patients on this ward" />
                  ))}
                {tab === 'tasks' &&
                  (data.pendingTasks.length ? (
                    <ul className="nr-task-mini">
                      {data.pendingTasks.map((t) => (
                        <li key={t.id}>
                          <span className={`nr-task-ico nr-kind-${t.priority}`} />
                          <span className="nr-task-mini-text">{t.title} – {t.patientName} ({t.bedShort})<small>{t.detail}</small></span>
                          <span className={`nr-badge nr-badge-${t.timing}`}>{t.timing === 'overdue' ? 'Overdue' : fmtTime(t.dueAt)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState icon={CheckCircle2} title="No pending tasks" />
                  ))}
                {tab === 'alerts' &&
                  (data.alerts.length ? (
                    <ul className="nr-alert-list">
                      {data.alerts.map((a, i) => (
                        <li key={i}><span className="nr-dot-red" /><span><b>{a.name} – {a.text}</b><small>{fmtTime(a.at)}</small></span></li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState icon={CheckCircle2} title="No active alerts" />
                  ))}
                {tab === 'updates' &&
                  (data.updates.length ? (
                    <ol className="nr-timeline">
                      {data.updates.map((u, i) => <li key={i}><span className="nr-tl-time">{fmtTime(u.at)}</span><span>{u.text}</span></li>)}
                    </ol>
                  ) : (
                    <EmptyState title="No updates this shift yet" />
                  ))}
              </section>
              <div className="nr-grid-3">
                <section className="nr-card">
                  <h3 className="nr-card-title"><Info size={18} className="nr-text-amber" /> Key information</h3>
                  <ul className="nr-legend">
                    <li>Total patients <b>{data.counts.patients}</b></li>
                    <li>Critical / watch <b>{data.highlights.closeMonitoring}</b></li>
                    <li>Pending tasks <b>{data.counts.pendingTasks}</b></li>
                    <li>Active alerts <b>{data.counts.alerts}</b></li>
                  </ul>
                </section>
                <section className="nr-card">
                  <h3 className="nr-card-title"><ListChecks size={18} className="nr-text-blue" /> Shift highlights</h3>
                  <ul className="nr-legend">
                    <li><CheckCircle2 size={14} className="nr-text-green" /> {data.highlights.admissions ? `${data.highlights.admissions} new admission(s)` : 'No new admissions'}</li>
                    <li><CheckCircle2 size={14} className="nr-text-green" /> {data.highlights.dosesGiven} doses given</li>
                    <li><CheckCircle2 size={14} className="nr-text-green" /> {data.highlights.requestsResolved} patient requests resolved</li>
                    <li><Info size={14} className="nr-text-blue" /> {data.highlights.closeMonitoring} patient(s) for close monitoring</li>
                  </ul>
                </section>
                <section className="nr-card">
                  <h3 className="nr-card-title"><HelpCircle size={18} className="nr-text-blue" /> Next shift questions</h3>
                  <ItemList items={questions} disabled={done} onChange={(q) => { setQuestions(q); void save({ questions: q }); }} />
                  {!done && (
                    <div className="nr-add-row">
                      <input className="input-field" value={newQ} maxLength={200} onChange={(e) => setNewQ(e.target.value)} placeholder="Add a question…" onKeyDown={(e) => { if (e.key === 'Enter' && newQ.trim()) { const q = [...questions, { text: newQ.trim(), done: false }]; setQuestions(q); setNewQ(''); void save({ questions: q }); } }} />
                      <button type="button" className="nr-icon-btn" aria-label="Add question" disabled={!newQ.trim()} onClick={() => { const q = [...questions, { text: newQ.trim(), done: false }]; setQuestions(q); setNewQ(''); void save({ questions: q }); }}><Plus size={16} /></button>
                    </div>
                  )}
                </section>
              </div>
            </div>

            <aside className="nr-panel">
              <div className="nr-panel-row nr-panel-pad">
                <h3><ClipboardList size={18} /> Shift handover notes</h3>
                {!done && (
                  editing ? (
                    <button type="button" className="nr-btn-sm" disabled={busy !== null} onClick={() => void save({ summary, actions }, 'Handover notes saved')}>Save</button>
                  ) : (
                    <button type="button" className="nr-btn-sm" onClick={() => setEditing(true)}><Pencil size={13} /> Edit</button>
                  )
                )}
              </div>
              <div className="nr-panel-body">
                <h4>Summary</h4>
                {editing ? (
                  <>
                    <textarea className="input-field" rows={5} maxLength={2000} value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="How the shift went, who needs watching, what is outstanding…" />
                    <button type="button" className="nr-link" onClick={suggest}><Sparkles size={13} /> Draft from the board</button>
                  </>
                ) : summary ? (
                  <p className="nr-summary-text">{summary}</p>
                ) : (
                  <p className="nr-muted">
                    No summary yet. {!done && <button type="button" className="nr-link" onClick={suggest}><Sparkles size={13} /> Draft from the board</button>}
                  </p>
                )}
                <h4>Pending actions</h4>
                <ItemList items={actions} disabled={done} removable={editing} onChange={(a) => { setActions(a); if (!editing) void save({ actions: a }); }} />
                {!done && editing && (
                  <div className="nr-add-row">
                    <input className="input-field" value={newAction} maxLength={200} onChange={(e) => setNewAction(e.target.value)} placeholder="Add an action…" onKeyDown={(e) => { if (e.key === 'Enter' && newAction.trim()) { setActions([...actions, { text: newAction.trim(), done: false }]); setNewAction(''); } }} />
                    <button type="button" className="nr-icon-btn" aria-label="Add action" disabled={!newAction.trim()} onClick={() => { setActions([...actions, { text: newAction.trim(), done: false }]); setNewAction(''); }}><Plus size={16} /></button>
                  </div>
                )}
                {data.alerts.length > 0 && (
                  <>
                    <h4 className="nr-text-red">Important alerts</h4>
                    <ul className="nr-alert-list">
                      {data.alerts.map((a, i) => (
                        <li key={i}><AlertTriangle size={16} className="nr-text-red" /><span><b>{a.name} – {a.text}</b></span><small>{fmtTime(a.at)}</small></li>
                      ))}
                    </ul>
                  </>
                )}
                {done && (
                  <p className="nr-done-box"><CheckCircle2 size={16} /> Handed over by {data.draft.givenBy} to {data.draft.receivedBy} at {fmtTime(data.draft.completedAt)}.</p>
                )}
              </div>
              <div className="nr-panel-foot nr-foot-col">
                {!done && (
                  <button type="button" className="btn-primary nr-btn-green nr-btn-xl" disabled={busy !== null} onClick={() => setCompleteOpen(true)}>
                    <CheckCircle2 size={18} /> Complete handover
                  </button>
                )}
                <button type="button" className="btn-secondary" onClick={() => printHandover(data, summary, actions, questions, user?.name ?? '')}>
                  <Printer size={16} /> Print handover report
                </button>
              </div>
            </aside>
          </div>
        </>
      )}
      {completeOpen && data && <CompleteDialog board={data} ward={ward} summary={summary} editing={editing} actions={actions} onClose={() => setCompleteOpen(false)} onDone={(b) => { setData(b); setEditing(false); }} />}
      {historyOpen && <HistoryDialog ward={ward} onClose={() => setHistoryOpen(false)} />}
    </div>
  );
};

const ItemList: React.FC<{ items: HandoverItem[]; disabled?: boolean; removable?: boolean; onChange: (items: HandoverItem[]) => void }> = ({ items, disabled, removable, onChange }) =>
  items.length ? (
    <ul className="nr-checklist">
      {items.map((it, i) => (
        <li key={i}>
          <label className="nr-check">
            <input type="checkbox" checked={it.done} disabled={disabled} onChange={() => onChange(items.map((x, j) => (j === i ? { ...x, done: !x.done } : x)))} />
            <span className={it.done ? 'is-done' : ''}>{it.text}</span>
          </label>
          {removable && !disabled && (
            <button type="button" className="nr-icon-btn" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}><X size={14} /></button>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <p className="nr-muted nr-small">None yet.</p>
  );

const CompleteDialog: React.FC<{ board: HandoverBoard; ward: string; summary: string; actions: HandoverItem[]; editing: boolean; onClose: () => void; onDone: (b: HandoverBoard) => void }> = ({ board, ward, summary, actions, editing, onClose, onDone }) => {
  const { busy, run } = useNurseAction();
  const [receivedBy, setReceivedBy] = useState('');
  const pending = board.rows.filter((r) => r.status !== 'stable' && !board.draft.reviewed.includes(r.uhid));
  const submit = async () => {
    let result: HandoverBoard | null = null;
    const ok = await run('complete', async () => {
      if (editing || summary !== board.draft.summary) await nursingService.saveHandover({ ward, summary, actions });
      result = await nursingService.completeHandover(ward, receivedBy.trim());
    }, 'Handover completed');
    if (ok && result) {
      onDone(result);
      onClose();
    }
  };
  return (
    <LabDialogShell title="Complete handover" icon={<Send size={18} color="var(--blue-text)" />} busy={busy !== null} onClose={onClose}>
      <div className="modal-body">
        <p>
          {board.shift.label} → {board.next.label}. {board.rows.length} patients, {board.pendingTasks.length} pending tasks.
        </p>
        {pending.length > 0 && (
          <p className="nr-alert-box"><AlertTriangle size={16} /> Go through {pending.map((p) => p.name).join(', ')} (critical / watch) with the next nurse and tick them first.</p>
        )}
        {!summary.trim() && <p className="nr-alert-box"><AlertTriangle size={16} /> Write the handover summary first.</p>}
        <div>
          <label className="form-label" htmlFor="ho-rcv">Received by (incoming nurse) *</label>
          <input id="ho-rcv" className="input-field" maxLength={80} value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} placeholder="e.g. Nurse Anitha R" />
        </div>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
        <button type="button" className="btn-primary" disabled={busy !== null || receivedBy.trim().length < 2 || pending.length > 0 || !summary.trim()} onClick={() => void submit()}>
          {busy ? 'Saving…' : 'Complete handover'}
        </button>
      </div>
    </LabDialogShell>
  );
};

const HistoryDialog: React.FC<{ ward: string; onClose: () => void }> = ({ ward, onClose }) => {
  const { data, loading } = useNurseData(() => nursingService.handoverHistory(ward), [ward], 120_000);
  return (
    <LabDialogShell title="Past handovers" icon={<History size={18} color="var(--blue-text)" />} busy={false} onClose={onClose} className="nr-dialog-wide">
      <div className="modal-body">
        {loading && !data ? (
          <LoadingRows />
        ) : !data?.length ? (
          <EmptyState title="No completed handovers yet" />
        ) : (
          <ul className="nr-mini-list">
            {data.map((h) => (
              <li key={h.key}>
                <b>{h.shift[0].toUpperCase() + h.shift.slice(1)} shift · {fmtDateTime(h.shiftStart)}</b> <span className="nr-muted">({h.ward || 'All wards'}, {h.patients} patients)</span>
                <p>{h.summary}</p>
                <span className="nr-muted">{h.givenBy} → {h.receivedBy} at {fmtDateTime(h.completedAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="modal-footer"><button type="button" className="btn-secondary" onClick={onClose}>Close</button></div>
    </LabDialogShell>
  );
};

/** A printable A4 handover sheet in a new window. */
function printHandover(b: HandoverBoard, summary: string, actions: HandoverItem[], questions: HandoverItem[], printedBy: string) {
  const e = escapeHtml;
  const rows = b.rows
    .map((r) => `<tr><td><b>${e(r.name)}</b><br><small>${e(r.bedShort)} · ${r.age ?? '—'}/${e(r.gender?.[0] ?? '')}</small></td><td>${e(r.statusLabel)}</td><td><ul>${r.points.map((p) => `<li>${e(p)}</li>`).join('')}</ul></td><td>${r.reviewed ? '✓' : ''}</td></tr>`)
    .join('');
  const list = (items: HandoverItem[]) => (items.length ? `<ul>${items.map((i) => `<li>${i.done ? '☑' : '☐'} ${e(i.text)}</li>`).join('')}</ul>` : '<p>None</p>');
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Shift handover</title><style>
  body{font:12px/1.45 Arial,sans-serif;color:#111;margin:24px}h1{font-size:18px;margin:0}h2{font-size:14px;margin:16px 0 6px}
  table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:5px;vertical-align:top;text-align:left}th{background:#eee}
  ul{margin:0;padding-left:16px}.meta{color:#444;margin:4px 0 12px}small{color:#555}
  </style></head><body>
  <h1>Shift handover – ${e(b.shift.label)} → ${e(b.next.label)}</h1>
  <p class="meta">${e(b.ward || 'All wards')} · ${e(b.shift.hours)} · printed ${e(new Date().toLocaleString('en-IN'))} by ${e(printedBy)}${b.draft.status === 'completed' ? ` · handed over to ${e(b.draft.receivedBy)}` : ' · DRAFT'}</p>
  <h2>Summary</h2><p>${e(summary || '—')}</p>
  <h2>Patients (${b.rows.length})</h2><table><thead><tr><th>Patient</th><th>Status</th><th>Key points</th><th>Gone through</th></tr></thead><tbody>${rows}</tbody></table>
  <h2>Pending actions</h2>${list(actions)}
  <h2>Pending tasks (${b.pendingTasks.length})</h2><ul>${b.pendingTasks.map((t) => `<li>${e(t.title)} – ${e(t.patientName)} (${e(t.bedShort)}), ${e(new Date(t.dueAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }))}</li>`).join('') || '<li>None</li>'}</ul>
  <h2>Questions for the next shift</h2>${list(questions)}
  <p style="margin-top:28px">Handed over by: ____________________ &nbsp;&nbsp; Received by: ____________________</p>
  <script>window.onload=()=>{window.print()}</script></body></html>`;
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return;
  w.document.write(html);
  w.document.close();
}
