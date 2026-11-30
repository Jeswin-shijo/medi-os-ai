import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronRight, ClipboardPlus, Eye, HeartPulse, NotebookPen, Users } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import type { WardStatus } from '../../../types/nursing';
import { EmptyState, LoadingRows, NurseHeader, PatientCell, SearchBox, StatusChip, ageSex, dueText, matches } from '../NurseUi';
import { PatientPanel } from '../PatientPanel';
import { AddNoteDialog, RecordVitalsDialog } from '../NurseDialogs';

const KIND_ICON: Record<string, React.FC<{ size?: number }>> = { vitals: HeartPulse };

export const MyPatientsScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock();
  const { data, loading, reload } = useNurseData(() => nursingService.patients(ward), [ward]);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'' | WardStatus>('');
  const [sel, setSel] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | 'note' | 'vitals'>(null);
  const rows = useMemo(
    () => (data?.patients ?? []).filter((p) => (!status || p.status === status) && matches(q, p.name, p.uhid, p.bedShort, p.bedLabel)),
    [data, q, status]
  );
  const selected = data?.patients.find((p) => p.uhid === (sel ?? rows[0]?.uhid)) ?? null;
  const c = data?.counts;
  const opts = (data?.patients ?? []).map((p) => ({ uhid: p.uhid, name: p.name, bedShort: p.bedShort }));
  const toggle = (s: WardStatus | '') => setStatus((cur) => (cur === s ? '' : s));

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={Users}
        title="My Patients"
        subtitle="Your assigned patients and care status"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: 'Total patients', value: c?.total ?? '—', icon: Users, tone: 'blue', onClick: () => toggle(''), active: !status },
          { label: 'Stable', value: c?.stable ?? '—', icon: CheckCircle2, tone: 'green', onClick: () => toggle('stable'), active: status === 'stable' },
          { label: 'Watch', value: c?.watch ?? '—', icon: AlertTriangle, tone: 'amber', onClick: () => toggle('watch'), active: status === 'watch' },
          { label: 'Critical', value: c?.critical ?? '—', icon: AlertTriangle, tone: 'red', onClick: () => toggle('critical'), active: status === 'critical' }
        ]}
      />
      <div className="nr-layout">
        <section className="nr-card nr-main">
          <div className="nr-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Search patient by name, UHID or bed…" />
            <select className="nr-select" value={status} onChange={(e) => setStatus(e.target.value as WardStatus | '')} aria-label="Status">
              <option value="">All status</option>
              <option value="stable">Stable</option>
              <option value="watch">Watch</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          {loading && !data ? (
            <LoadingRows />
          ) : rows.length === 0 ? (
            <EmptyState title={data?.patients.length ? 'No patient matches' : 'No patients in this ward'} text={data?.patients.length ? 'Clear the search or the filter.' : 'Admitted patients appear here as soon as they get a bed.'} />
          ) : (
            <div className="nr-table-wrap">
              <table className="nr-table">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Ward / Bed</th>
                    <th>Age / Sex</th>
                    <th>Status</th>
                    <th>Next task</th>
                    <th>Due in</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => {
                    const Icon = KIND_ICON[p.nextTask?.source ?? ''] ?? ClipboardPlus;
                    const late = p.nextTask && new Date(p.nextTask.dueAt).getTime() < now;
                    return (
                      <tr key={p.uhid} className={selected?.uhid === p.uhid ? 'is-selected' : ''} onClick={() => setSel(p.uhid)}>
                        <td>
                          <PatientCell name={p.name} uhid={p.uhid} status={p.status} />
                        </td>
                        <td>
                          {p.wardName}
                          <div className="nr-muted">{p.bedShort}</div>
                        </td>
                        <td>{ageSex(p.age, p.gender)}</td>
                        <td>
                          <StatusChip status={p.status} label={p.statusLabel} />
                        </td>
                        <td>
                          {p.nextTask ? (
                            <span className="nr-next">
                              <Icon size={16} />
                              {p.nextTask.title}
                            </span>
                          ) : (
                            <span className="nr-muted">Nothing due</span>
                          )}
                        </td>
                        <td>{p.nextTask ? <span className={late ? 'nr-text-red' : 'nr-text-amber'}>{dueText(p.nextTask.dueAt, now)}</span> : '—'}</td>
                        <td>
                          <button type="button" className="nr-btn-view" onClick={(e) => { e.stopPropagation(); setSel(p.uhid); }} aria-label={`View ${p.name}`}>
                            <Eye size={14} /> View <ChevronRight size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="nr-foot-note">Showing {rows.length} of {data?.patients.length ?? 0} patients · status from the early-warning score of the latest vitals</p>
        </section>
        {selected && (
          <PatientPanel
            uhid={selected.uhid}
            card={selected}
            footer={
              <>
                <button type="button" className="btn-primary" onClick={() => setDialog('vitals')}>
                  <HeartPulse size={16} /> Record vitals
                </button>
                <button type="button" className="btn-secondary" onClick={() => setDialog('note')}>
                  <NotebookPen size={16} /> Add note
                </button>
              </>
            }
          />
        )}
      </div>
      {dialog === 'note' && selected && <AddNoteDialog patients={opts} uhid={selected.uhid} onClose={() => setDialog(null)} />}
      {dialog === 'vitals' && selected && <RecordVitalsDialog patients={opts} uhid={selected.uhid} onClose={() => setDialog(null)} />}
    </div>
  );
};
