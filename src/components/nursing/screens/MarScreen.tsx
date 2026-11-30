import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Clock, FileText, NotebookPen, Pill, SkipForward, Stethoscope, Timer } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import type { DoseRow } from '../../../types/nursing';
import { EmptyState, LoadingRows, NurseHeader, PatientCell, Ring, SearchBox, VitalsTiles, dueText, fmtTime, matches } from '../NurseUi';
import { DoseStateChip, usePatientOptions } from '../PatientPanel';
import { AddNoteDialog, AdministerDialog } from '../NurseDialogs';
import { Avatar } from '../../common/Avatar';

type StateFilter = '' | 'due' | 'overdue' | 'given' | 'not-given' | 'upcoming' | 'prn';

export const MarScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock();
  const { data, loading, reload } = useNurseData(() => nursingService.mar(ward), [ward]);
  const patients = useNurseData(() => nursingService.patients(ward), [ward], 60_000).data;
  const [q, setQ] = useState('');
  const [st, setSt] = useState<StateFilter>('');
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | { kind: 'dose'; dose: DoseRow; skip?: boolean } | { kind: 'note'; uhid: string }>(null);
  const opts = usePatientOptions();
  const doses = useMemo(
    () =>
      (data?.doses ?? []).filter(
        (d) =>
          matches(q, d.patientName, d.uhid, d.medicine, d.brand, d.bedShort) &&
          (!st ||
            (st === 'due' && (d.state === 'due' || d.state === 'pending')) ||
            (st === 'overdue' && d.state === 'overdue') ||
            (st === 'given' && d.state === 'given') ||
            (st === 'not-given' && (d.state === 'held' || d.state === 'skipped')) ||
            (st === 'upcoming' && d.state === 'upcoming') ||
            (st === 'prn' && d.state === 'prn'))
      ),
    [data, q, st]
  );
  const openDose = (data?.doses ?? []).find((d) => d.key === open) ?? doses[0] ?? null;
  const patient = patients?.patients.find((p) => p.uhid === openDose?.uhid) ?? null;
  const mine = (data?.doses ?? []).filter((d) => d.uhid === openDose?.uhid && !d.sos);
  const c = data?.counts;
  const pct = c && c.today ? Math.round((c.given / c.today) * 100) : 0;

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={Pill}
        title="Medication Management (MAR)"
        subtitle="Track and administer medications safely: five rights, allergy check, every dose recorded"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: "Today's medications", value: c?.today ?? '—', icon: Pill, tone: 'blue', onClick: () => setSt(''), active: !st },
          { label: 'Administered', value: c?.given ?? '—', sub: c ? ` (${pct}%)` : undefined, icon: CheckCircle2, tone: 'green', onClick: () => setSt('given'), active: st === 'given' },
          { label: 'Pending', value: c?.pending ?? '—', icon: Clock, tone: 'amber', onClick: () => setSt('due'), active: st === 'due' },
          { label: 'Overdue', value: c?.overdue ?? '—', icon: AlertTriangle, tone: 'red', onClick: () => setSt('overdue'), active: st === 'overdue' }
        ]}
      />
      <div className="nr-layout">
        <section className="nr-card nr-main">
          <div className="nr-toolbar">
            <SearchBox value={q} onChange={setQ} placeholder="Search patient, UHID or medicine…" />
            <select className="nr-select" value={st} onChange={(e) => setSt(e.target.value as StateFilter)} aria-label="Status">
              <option value="">All status</option>
              <option value="due">Due / pending</option>
              <option value="overdue">Overdue</option>
              <option value="upcoming">Upcoming</option>
              <option value="given">Given</option>
              <option value="not-given">Held / skipped</option>
              <option value="prn">SOS (when needed)</option>
            </select>
          </div>
          {c && c.allergyBlocks > 0 && (
            <p className="nr-alert-box" role="alert">
              <AlertTriangle size={16} /> {c.allergyBlocks} charted medicine{c.allergyBlocks > 1 ? 's clash' : ' clashes'} with a patient’s allergy. They cannot be marked given; hold and inform the doctor.
            </p>
          )}
          {loading && !data ? (
            <LoadingRows />
          ) : doses.length === 0 ? (
            <EmptyState icon={Pill} title={data?.doses.length ? 'No dose matches' : 'No medicines charted'} text={data?.doses.length ? 'Clear the search or the filter.' : 'Active prescriptions of admitted patients appear here with their dose times.'} />
          ) : (
            <div className="nr-table-wrap">
              <table className="nr-table nr-mar">
                <thead>
                  <tr>
                    <th>Patient</th>
                    <th>Medication</th>
                    <th>Dose</th>
                    <th>Schedule</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {doses.map((d) => {
                    const isOpen = openDose?.key === d.key;
                    const actionable = d.state === 'due' || d.state === 'overdue' || d.state === 'pending' || d.state === 'prn';
                    return (
                      <React.Fragment key={d.key}>
                        <tr className={`${isOpen ? 'is-selected' : ''}${d.state === 'overdue' || d.state === 'due' ? ' nr-row-due' : ''}`} onClick={() => setOpen(d.key)}>
                          <td><PatientCell name={d.patientName} uhid={d.uhid} sub={`Bed: ${d.bedShort}`} size={34} /></td>
                          <td>
                            <b>{d.medicine}</b>
                            <div className="nr-muted">{d.brand ? `${d.brand} · ` : ''}{d.route}</div>
                            {d.allergyClash && <div className="nr-text-red nr-small"><AlertTriangle size={12} /> Allergy: {d.allergyClash}</div>}
                          </td>
                          <td>{d.dose}</td>
                          <td>
                            {d.sos ? (
                              <span className="nr-muted">SOS{d.givenToday?.length ? ` · given ${d.givenToday.length}× today` : ''}</span>
                            ) : (
                              <span className="nr-sched">
                                <Timer size={14} /> {fmtTime(d.slot)}
                                <small className={d.state === 'overdue' ? 'nr-text-red' : d.state === 'due' ? 'nr-text-amber' : 'nr-muted'}>
                                  {d.recorded ? `${d.recorded.by.split(' ').slice(-1)[0]} ${fmtTime(d.recorded.at)}` : d.state === 'overdue' ? `(${dueText(d.slot!, now)})` : d.state === 'due' ? '(Due now)' : '(Today)'}
                                </small>
                              </span>
                            )}
                          </td>
                          <td><DoseStateChip state={d.state} /></td>
                          <td>
                            {actionable ? (
                              <button type="button" className="btn-primary nr-btn-tight" onClick={(e) => { e.stopPropagation(); setDialog({ kind: 'dose', dose: d }); }}>
                                {d.sos ? 'Give' : 'Administer'} <CheckCircle2 size={14} />
                              </button>
                            ) : (
                              <button type="button" className="nr-btn-view" onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : d.key); }}>
                                View <ChevronDown size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="nr-expand">
                            <td colSpan={6}>
                              <div className="nr-expand-grid">
                                <div>
                                  <span className="nr-label"><Stethoscope size={14} /> Doctor order</span>
                                  {d.medicine} {d.dose} {d.frequency} {d.indication ? `for ${d.indication.toLowerCase()}` : ''}
                                </div>
                                <div>
                                  <span className="nr-label"><Clock size={14} /> Next dose</span>
                                  {d.sos ? 'When needed' : d.nextSlot ? fmtTime(d.nextSlot) : 'Tomorrow'}
                                </div>
                                <div>
                                  <span className="nr-label"><FileText size={14} /> Notes</span>
                                  {d.recorded ? `${d.recorded.outcome === 'given' ? 'Given' : d.recorded.outcome === 'held' ? 'Held' : 'Skipped'} by ${d.recorded.by} at ${fmtTime(d.recorded.at)}${d.recorded.reason ? ` – ${d.recorded.reason}` : ''}${d.recorded.note ? ` · ${d.recorded.note}` : ''}` : d.instructions || '—'}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="nr-foot-note">Dose times: OD 9 AM · BD 9 AM, 9 PM · TDS 8 AM, 2 PM, 8 PM · QID 6 AM, 12 PM, 6 PM, 10 PM · HS 10 PM. A dose is due 30 minutes either side of its time.</p>
        </section>
        {openDose && (
          <aside className="nr-panel">
            <div className="nr-panel-head">
              <Avatar name={openDose.patientName} size={72} radius="50%" />
              <div className="nr-panel-id">
                {patient && <span className={`nr-chip nr-chip-${patient.status} nr-chip-md`}><span className="nr-chip-dot" />{patient.statusLabel}</span>}
                <h2>{openDose.patientName}</h2>
                <p>UHID: {openDose.uhid}</p>
                <p>{patient ? `${patient.age ?? '—'} years · ${patient.gender}` : ''} · Bed {openDose.bedShort}</p>
              </div>
            </div>
            {patient && patient.allergies.length > 0 && (
              <div className="nr-allergy"><AlertTriangle size={16} /> Allergy <b>{patient.allergies.join(', ')}</b></div>
            )}
            <div className="nr-panel-body">
              <div className="nr-panel-row"><h3>Vitals</h3></div>
              <VitalsTiles v={patient?.latest ?? null} compact />
              <div className="nr-panel-row"><h3>Medication summary</h3></div>
              <div className="nr-summary">
                <Ring value={mine.filter((d) => d.state === 'given').length} total={mine.length || 1} label="Given" size={104} />
                <ul className="nr-legend">
                  <li>Total today <b>{mine.length}</b></li>
                  <li>Completed <b>{mine.filter((d) => d.state === 'given').length}</b></li>
                  <li>Remaining <b>{mine.filter((d) => !d.recorded).length}</b></li>
                </ul>
              </div>
            </div>
            <div className="nr-panel-foot nr-quick-grid nr-quick-2">
              <button type="button" disabled={!['due', 'overdue', 'pending', 'prn'].includes(openDose.state)} onClick={() => setDialog({ kind: 'dose', dose: openDose })}>
                <CheckCircle2 size={20} /> Record administration
              </button>
              <button type="button" disabled={!['due', 'overdue', 'pending'].includes(openDose.state)} onClick={() => setDialog({ kind: 'dose', dose: openDose, skip: true })}>
                <SkipForward size={20} /> Skip / hold dose
              </button>
              <button type="button" onClick={() => { setQ(openDose.patientName); setSt(''); }}>
                <FileText size={20} /> View patient MAR
              </button>
              <button type="button" onClick={() => setDialog({ kind: 'note', uhid: openDose.uhid })}>
                <NotebookPen size={20} /> Add note
              </button>
            </div>
          </aside>
        )}
      </div>
      {dialog?.kind === 'dose' && <AdministerDialog dose={dialog.dose} initialOutcome={dialog.skip ? 'held' : 'given'} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'note' && <AddNoteDialog patients={opts} uhid={dialog.uhid} onClose={() => setDialog(null)} />}
    </div>
  );
};
