import React, { useMemo, useState } from 'react';
import { AlertTriangle, Bath, BedDouble, Bell, BellRing, CheckCircle2, Clock, Droplet, Hand, HeartHandshake, NotebookPen, Phone, Pill, Plus, Utensils } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseAction, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import type { PatientRequestRow } from '../../../types/nursing';
import { Avatar } from '../../common/Avatar';
import { EmptyState, LoadingRows, NurseHeader, PatientCell, PriorityChip, SearchBox, Tabs, ago, fmtTime, matches } from '../NurseUi';
import { usePatientOptions } from '../PatientPanel';
import { RaiseRequestDialog } from '../NurseDialogs';
import { LabDialogShell } from '../../lab/LabDialogShell';

const TYPE_ICON: Record<string, React.FC<{ size?: number }>> = {
  bathroom: Bath,
  water: Droplet,
  food: Utensils,
  pain: Hand,
  'bed-adjustment': BedDouble,
  medication: Pill,
  'call-bell': Bell,
  other: HeartHandshake
};

const STATUS_TEXT = { pending: 'Pending', 'in-progress': 'In progress', resolved: 'Resolved' } as const;
type Filter = 'open' | 'urgent' | 'resolved' | 'all';

export const PatientRequestsScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock(15_000);
  const { data, loading, reload } = useNurseData(() => nursingService.requests(ward), [ward], 15_000);
  const { busy, run } = useNurseAction();
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [filter, setFilter] = useState<Filter>('open');
  const [sel, setSel] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'new' | { kind: 'note' | 'escalate' | 'resolve'; r: PatientRequestRow }>(null);
  const opts = usePatientOptions();
  const rows = useMemo(
    () =>
      (data?.requests ?? []).filter(
        (r) =>
          matches(q, r.patientName, r.uhid, r.bedShort, r.typeLabel) &&
          (!type || r.type === type) &&
          (filter === 'all' || (filter === 'open' && r.status !== 'resolved') || (filter === 'urgent' && r.status !== 'resolved' && r.priority === 'urgent') || (filter === 'resolved' && r.status === 'resolved'))
      ),
    [data, q, type, filter]
  );
  const r = (data?.requests ?? []).find((x) => x.id === sel) ?? rows[0] ?? null;
  const c = data?.counts;

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={BellRing}
        title="Patient Requests"
        subtitle="Call bells and patient needs, answered in order of urgency and waiting time"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: 'Open requests', value: c?.open ?? '—', icon: Bell, tone: 'blue', onClick: () => setFilter('open'), active: filter === 'open' },
          { label: 'Urgent', value: c?.urgent ?? '—', icon: AlertTriangle, tone: 'red', onClick: () => setFilter('urgent'), active: filter === 'urgent' },
          { label: 'In progress', value: c?.inProgress ?? '—', icon: Clock, tone: 'amber' },
          { label: 'Resolved today', value: c?.resolvedToday ?? '—', sub: c?.avgResponseMin != null ? ` · ${c.avgResponseMin} min avg` : undefined, icon: CheckCircle2, tone: 'green', onClick: () => setFilter('resolved'), active: filter === 'resolved' }
        ]}
        actions={
          <button type="button" className="btn-primary" onClick={() => setDialog('new')}>
            <Plus size={16} /> Log request
          </button>
        }
      />
      <div className="nr-layout">
        <section className="nr-card nr-main">
          <div className="nr-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Search patient, room or request…" />
            <select className="nr-select" value={type} onChange={(e) => setType(e.target.value)} aria-label="Type">
              <option value="">All types</option>
              {Object.keys(TYPE_ICON).map((t) => (
                <option key={t} value={t}>{t.replace('-', ' ').replace(/^\w/, (m) => m.toUpperCase())}</option>
              ))}
            </select>
            <Tabs<Filter> label="Status" value={filter} onChange={setFilter} tabs={[{ id: 'open', label: 'Open' }, { id: 'urgent', label: 'Urgent' }, { id: 'resolved', label: 'Resolved' }, { id: 'all', label: 'All' }]} />
          </div>
          {loading && !data ? (
            <LoadingRows />
          ) : rows.length === 0 ? (
            <EmptyState icon={CheckCircle2} title={filter === 'resolved' ? 'Nothing resolved yet today' : 'No open requests'} text="When a patient presses the call bell or asks for help, log it here." />
          ) : (
            <div className="nr-table-wrap">
              <table className="nr-table">
                <thead>
                  <tr>
                    <th>Priority</th>
                    <th>Patient</th>
                    <th>Request type</th>
                    <th>Bed</th>
                    <th>Time</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((x) => {
                    const Icon = TYPE_ICON[x.type] ?? Bell;
                    const waited = (now - new Date(x.raisedAt).getTime()) / 60_000;
                    return (
                      <tr key={x.id} className={`${x.status !== 'resolved' && x.priority === 'urgent' ? 'nr-row-overdue' : x.status !== 'resolved' && x.priority === 'high' ? 'nr-row-high' : ''}${r?.id === x.id ? ' is-selected' : ''}`} onClick={() => setSel(x.id)}>
                        <td><PriorityChip priority={x.priority} /></td>
                        <td><PatientCell name={x.patientName} uhid={x.uhid} size={34} /></td>
                        <td><span className="nr-task-cell"><Icon size={18} /><span>{x.typeLabel}{x.note && <small>{x.note}</small>}</span></span></td>
                        <td>{x.bedShort}</td>
                        <td>
                          <span className={`nr-sched${x.status !== 'resolved' && waited > 10 ? ' nr-text-red' : ''}`}>
                            <Clock size={14} /> {fmtTime(x.raisedAt)}
                            <small>({ago(x.raisedAt, now)})</small>
                          </span>
                        </td>
                        <td><span className={`nr-state nr-state-${x.status}`}>{STATUS_TEXT[x.status]}{x.assignedTo && x.status === 'in-progress' ? ` · ${x.assignedTo.split(' ').slice(-1)[0]}` : ''}</span></td>
                        <td>
                          {x.status === 'pending' && (
                            <button type="button" className={x.priority === 'urgent' ? 'nr-btn-go' : 'nr-btn-view'} disabled={busy === x.id} onClick={(e) => { e.stopPropagation(); void run(x.id, () => nursingService.requestAction(x.id, { action: 'respond' }), 'You are attending this request'); }}>
                              <Phone size={14} /> Respond
                            </button>
                          )}
                          {x.status === 'in-progress' && (
                            <button type="button" className="nr-btn-view" onClick={(e) => { e.stopPropagation(); setDialog({ kind: 'resolve', r: x }); }}>
                              <CheckCircle2 size={14} /> Resolve
                            </button>
                          )}
                          {x.status === 'resolved' && <span className="nr-muted nr-small">{x.resolvedAt ? fmtTime(x.resolvedAt) : ''}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="nr-foot-note">Showing {rows.length} of {data?.requests.length ?? 0} requests · refreshes every 15 seconds</p>
        </section>
        {r && (
          <aside className="nr-panel">
            <div className="nr-panel-head">
              <Avatar name={r.patientName} size={76} radius="50%" />
              <div className="nr-panel-id">
                {r.status !== 'resolved' && r.priority === 'urgent' && <span className="nr-urgent-pill"><AlertTriangle size={14} /> Urgent request</span>}
                <h2>{r.patientName}</h2>
                <p>UHID: {r.uhid} · {r.age ?? '—'} years</p>
                <p>{r.wardName} · Bed {r.bedShort}</p>
              </div>
            </div>
            <div className="nr-panel-body">
              <div className="nr-req-card">
                {React.createElement(TYPE_ICON[r.type] ?? Bell, { size: 30 })}
                <div>
                  <b>{r.typeLabel}</b>
                  <p>{r.note || 'No details given'}</p>
                </div>
              </div>
              <dl className="nr-facts">
                <dt>Request time</dt>
                <dd className={r.status !== 'resolved' ? 'nr-text-red' : ''}>{fmtTime(r.raisedAt)} ({ago(r.raisedAt, now)})</dd>
                <dt>Priority</dt>
                <dd><PriorityChip priority={r.priority} /></dd>
                <dt>Status</dt>
                <dd>{STATUS_TEXT[r.status]}{r.assignedTo ? ` · ${r.assignedTo}` : ''}</dd>
                <dt>Raised via</dt>
                <dd>{r.via === 'call-bell' ? 'Call bell' : r.via === 'family' ? 'Family' : 'Staff'}</dd>
                {r.respondedAt && (
                  <>
                    <dt>Response</dt>
                    <dd>{Math.max(0, Math.round((new Date(r.respondedAt).getTime() - new Date(r.raisedAt).getTime()) / 60_000))} min</dd>
                  </>
                )}
              </dl>
              <div className="nr-panel-row"><h3>Request timeline</h3></div>
              <ol className="nr-timeline">
                {r.timeline.map((e, i) => (
                  <li key={i}>
                    <span className="nr-tl-time">{fmtTime(e.at)}</span>
                    <span>{e.text}{e.by && !e.text.includes(e.by) ? <small> – {e.by}</small> : null}</span>
                  </li>
                ))}
                {r.status !== 'resolved' && (
                  <li className="is-waiting">
                    <span className="nr-tl-time">--:--</span>
                    <span>{r.status === 'pending' ? 'Awaiting response' : 'Awaiting resolution'}</span>
                  </li>
                )}
              </ol>
            </div>
            <div className="nr-panel-foot">
              {r.status === 'pending' && (
                <button type="button" className="btn-primary nr-btn-green" disabled={busy === r.id} onClick={() => void run(r.id, () => nursingService.requestAction(r.id, { action: 'respond' }), 'You are attending this request')}>
                  <CheckCircle2 size={16} /> Assist now
                </button>
              )}
              {r.status === 'in-progress' && (
                <button type="button" className="btn-primary nr-btn-green" onClick={() => setDialog({ kind: 'resolve', r })}>
                  <CheckCircle2 size={16} /> Mark resolved
                </button>
              )}
              <button type="button" className="btn-secondary" onClick={() => setDialog({ kind: 'note', r })}>
                <NotebookPen size={16} /> Add note
              </button>
              {r.status !== 'resolved' && (
                <button type="button" className="btn-secondary" onClick={() => setDialog({ kind: 'escalate', r })}>
                  <Phone size={16} /> Notify care team
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
      {dialog === 'new' && <RaiseRequestDialog patients={opts} onClose={() => setDialog(null)} />}
      {dialog && dialog !== 'new' && <RequestNoteDialog kind={dialog.kind} r={dialog.r} onClose={() => setDialog(null)} />}
    </div>
  );
};

const RequestNoteDialog: React.FC<{ kind: 'note' | 'escalate' | 'resolve'; r: PatientRequestRow; onClose: () => void }> = ({ kind, r, onClose }) => {
  const { busy, run } = useNurseAction();
  const [note, setNote] = useState('');
  const title = kind === 'resolve' ? 'Resolve request' : kind === 'escalate' ? 'Notify care team' : 'Add a note';
  const needsNote = kind === 'note';
  const submit = async () => {
    const ok = await run(
      'save',
      () => nursingService.requestAction(r.id, { action: kind, note: note.trim() || undefined }),
      kind === 'resolve' ? 'Request resolved' : kind === 'escalate' ? 'Care team notified (alert raised)' : 'Note added'
    );
    if (ok) onClose();
  };
  return (
    <LabDialogShell title={title} icon={<BellRing size={18} color="var(--blue-text)" />} busy={busy !== null} onClose={onClose}>
      <div className="modal-body">
        <p className="nr-muted">
          {r.typeLabel} · <b>{r.patientName}</b> ({r.bedShort})
          {kind === 'escalate' && ' — raises an urgent alert on Tasks & Alerts for the care team and marks this request urgent.'}
        </p>
        <label className="form-label" htmlFor="req-note">{kind === 'resolve' ? 'What was done (optional)' : kind === 'escalate' ? 'Message (optional)' : 'Note *'}</label>
        <textarea id="req-note" className="input-field" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'resolve' ? 'e.g. Assisted to washroom, back in bed' : kind === 'escalate' ? 'e.g. Patient in severe pain, needs review' : ''} />
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
        <button type="button" className="btn-primary" disabled={busy !== null || (needsNote && !note.trim())} onClick={() => void submit()}>{busy ? 'Saving…' : title}</button>
      </div>
    </LabDialogShell>
  );
};
