import React, { useMemo, useState } from 'react';
import { BarChart3, CupSoda, Droplet, Droplets, NotebookPen, Scale, Trash2, TrendingDown, TrendingUp } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useMinuteClock, useNurseAction, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import { useApp } from '../../../context/appContextCore';
import type { IoRange } from '../../../types/nursing';
import { Avatar } from '../../common/Avatar';
import { EmptyState, LoadingRows, NurseHeader, Ring, SearchBox, StatusChip, Tabs, TrendChart, VitalsTiles, fmtDateTime, fmtTime, matches } from '../NurseUi';
import { usePatientOptions } from '../PatientPanel';
import { AddNoteDialog, IoEntryDialog } from '../NurseDialogs';
import { IO_LABEL } from '../../../utils/nursing';

type Tab = 'trend' | 'log' | 'summary';

const sign = (n: number) => `${n > 0 ? '+' : ''}${n}`;

export const IntakeOutputScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const now = useMinuteClock(60_000);
  const { user } = useApp();
  const [range, setRange] = useState<IoRange>('today');
  const [sel, setSel] = useState<string | undefined>(undefined);
  const { data, loading, reload } = useNurseData(() => nursingService.io(ward, range, sel), [ward, range, sel]);
  const patients = useNurseData(() => nursingService.patients(ward), [ward], 60_000).data;
  const { busy, run } = useNurseAction();
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('trend');
  const [dialog, setDialog] = useState<null | 'intake' | 'output' | 'note'>(null);
  const opts = usePatientOptions();
  const rows = useMemo(() => (data?.rows ?? []).filter((r) => matches(q, r.name, r.uhid, r.bedShort)), [data, q]);
  const row = data?.rows.find((r) => r.uhid === (sel ?? data.chosen)) ?? null;
  const p = patients?.patients.find((x) => x.uhid === row?.uhid) ?? null;
  const rangeText = range === 'today' ? 'today' : `last ${range}`;

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={Droplet}
        title="Intake & Output"
        subtitle="Track fluids, urine output and balance in real time"
        onRefresh={reload}
        refreshing={loading}
        kpis={
          row
            ? [
                { label: 'Fluid intake', value: `${row.intake} ml`, sub: ` / ${row.intakeGoal}`, icon: CupSoda, tone: 'blue' },
                { label: 'Urine output', value: `${row.byKind.output.urine ?? 0} ml`, sub: ` / ≥${row.urineGoal}`, icon: Droplets, tone: 'cyan' },
                { label: 'Balance', value: `${sign(row.balance)} ml`, icon: Scale, tone: row.balance < -300 ? 'amber' : 'green' },
                { label: 'Trend', value: row.trend === 'balanced' ? 'Stable' : row.trend === 'positive' ? 'Positive' : 'Negative', icon: row.trend === 'negative' ? TrendingDown : TrendingUp, tone: 'violet' }
              ]
            : []
        }
        actions={
          <div className="nr-seg nr-seg-sm" role="radiogroup" aria-label="Range">
            {(['today', '24h', '48h', '7d'] as IoRange[]).map((r) => (
              <button key={r} type="button" role="radio" aria-checked={range === r} className={range === r ? 'is-on' : ''} onClick={() => setRange(r)}>
                {r === 'today' ? 'Today' : r}
              </button>
            ))}
          </div>
        }
      />
      <div className="nr-layout nr-layout-wide">
        <section className="nr-card nr-list-col">
          <SearchBox value={q} onChange={setQ} placeholder="Search patient, UHID or bed…" />
          {loading && !data ? (
            <LoadingRows rows={5} />
          ) : rows.length === 0 ? (
            <EmptyState title="No patients" />
          ) : (
            <ul className="nr-vlist">
              {rows.map((r) => (
                <li key={r.uhid}>
                  <button type="button" className={`nr-vrow nr-io-row${row?.uhid === r.uhid ? ' is-selected' : ''}`} onClick={() => setSel(r.uhid)}>
                    <Avatar name={r.name} size={40} radius="10px" />
                    <span className="nr-vrow-id">
                      <b>{r.name}</b>
                      <small>UHID: {r.uhid}</small>
                      <small>Bed: {r.bedShort}</small>
                    </span>
                    <span className={`nr-io-bal ${r.balance < -300 ? 'is-neg' : r.entries ? 'is-ok' : ''}`}>
                      {r.entries ? (r.balance < -300 ? '!' : '✓') : '·'}
                      <b>{sign(r.balance)} ml</b>
                      <small>{r.entries ? 'Balance' : 'No entries'}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        {row ? (
          <div className="nr-main nr-stack">
            <section className="nr-card">
              <Tabs<Tab> label="View" value={tab} onChange={setTab} tabs={[{ id: 'trend', label: 'I/O trend' }, { id: 'log', label: 'Input / output log', count: data?.recent.length }, { id: 'summary', label: 'Summary' }]} />
              {tab === 'trend' && data && (
                <TrendChart
                  label={`${row.name}'s cumulative intake and output, ${rangeText}`}
                  height={230}
                  yMin={0}
                  from={data.since}
                  to={new Date(now).toISOString()}
                  series={[
                    { key: 'in', label: 'Intake', color: '#3d8bff', points: data.series.map((s) => ({ at: s.at, value: s.intake })) },
                    { key: 'out', label: 'Output', color: '#10d6a3', points: data.series.map((s) => ({ at: s.at, value: s.output })) }
                  ]}
                />
              )}
              {tab === 'log' &&
                (data?.recent.length ? (
                  <div className="nr-table-wrap">
                    <table className="nr-table nr-table-compact">
                      <thead>
                        <tr><th>Time</th><th>Type</th><th>Volume</th><th>By</th><th>Note</th><th aria-label="Remove" /></tr>
                      </thead>
                      <tbody>
                        {data.recent.map((e) => {
                          const mine = e.byId === user?.id;
                          const fresh = now - new Date(e.at).getTime() < 2 * 3600_000;
                          return (
                            <tr key={e.id}>
                              <td>{fmtDateTime(e.at)}</td>
                              <td><span className={e.direction === 'intake' ? 'nr-text-blue' : 'nr-text-green'}>{e.direction === 'intake' ? 'In' : 'Out'}</span> · {IO_LABEL[e.kind] ?? e.kind}</td>
                              <td><b>{e.volumeMl} ml</b></td>
                              <td>{e.by}</td>
                              <td>{e.note || '—'}</td>
                              <td>
                                {(mine || user?.role === 'admin') && fresh && (
                                  <button type="button" className="nr-icon-btn" aria-label="Remove this entry" disabled={busy === e.id} onClick={() => void run(e.id, () => nursingService.removeIo(e.id), 'Entry removed')}>
                                    <Trash2 size={14} />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <EmptyState icon={Droplet} title={`No entries ${rangeText}`} text="Add intake and output as they happen." />
                ))}
              {tab === 'summary' && (
                <div className="nr-io-summary">
                  {(['intake', 'output'] as const).map((dir) => (
                    <div key={dir}>
                      <h4>{dir === 'intake' ? 'Intake' : 'Output'} by type</h4>
                      <ul className="nr-legend">
                        {Object.entries(row.byKind[dir]).map(([k, v]) => (
                          <li key={k}>{IO_LABEL[k] ?? k} <b>{v} ml</b></li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <div className="nr-grid-2">
              <section className="nr-card">
                <div className="nr-io-head"><h3 className="nr-card-title"><CupSoda size={18} /> Intake details</h3><b>{row.intake} ml</b></div>
                <ul className="nr-legend">
                  <li>Oral fluids <b>{row.byKind.intake.oral ?? 0} ml</b></li>
                  <li>IV fluids <b>{row.byKind.intake.iv ?? 0} ml</b></li>
                  <li>Other <b>{(row.byKind.intake['ng-feed'] ?? 0) + (row.byKind.intake.blood ?? 0) + (row.byKind.intake.other ?? 0)} ml</b></li>
                </ul>
              </section>
              <section className="nr-card">
                <div className="nr-io-head"><h3 className="nr-card-title"><Droplets size={18} /> Output details</h3><b>{row.output} ml</b></div>
                <ul className="nr-legend">
                  <li>Urine <b>{row.byKind.output.urine ?? 0} ml</b></li>
                  <li>Drain <b>{row.byKind.output.drain ?? 0} ml</b></li>
                  <li>Others <b>{(row.byKind.output.vomit ?? 0) + (row.byKind.output.stool ?? 0) + (row.byKind.output['ng-aspirate'] ?? 0) + (row.byKind.output.other ?? 0)} ml</b></li>
                </ul>
              </section>
            </div>
            <section className="nr-card">
              <div className="nr-io-head"><h3 className="nr-card-title">Recent entries</h3><button type="button" className="nr-link" onClick={() => setTab('log')}>View all →</button></div>
              <ul className="nr-legend">
                {(data?.recent ?? []).slice(0, 4).map((e) => (
                  <li key={e.id}>{fmtTime(e.at)} · {IO_LABEL[e.kind] ?? e.kind} <b className={e.direction === 'intake' ? 'nr-text-blue' : 'nr-text-green'}>{e.volumeMl} ml</b></li>
                ))}
                {!data?.recent.length && <li className="nr-muted">No entries yet.</li>}
              </ul>
            </section>
          </div>
        ) : (
          <section className="nr-card nr-main"><EmptyState title="No patient selected" /></section>
        )}
        {row && (
          <aside className="nr-panel">
            <div className="nr-panel-head">
              <Avatar name={row.name} size={76} radius="50%" />
              <div className="nr-panel-id">
                <StatusChip status={row.status} />
                <h2>{row.name}</h2>
                <p>UHID: {row.uhid} · Age {row.age ?? '—'}</p>
                <p>{p?.wardName} · Bed {row.bedShort}</p>
              </div>
            </div>
            <div className="nr-panel-body">
              <VitalsTiles v={p?.latest ?? null} compact />
              <div className="nr-panel-row"><h3>I/O summary ({rangeText})</h3></div>
              <div className="nr-summary">
                <div className="nr-legend">
                  <span>Intake <b className="nr-text-blue">{row.intake} ml</b></span>
                  <span>Output <b className="nr-text-green">{row.output} ml</b></span>
                </div>
                <Ring value={Math.min(row.intake, row.output)} total={Math.max(row.intake, row.output) || 1} label="Balance" size={110} color={row.balance < -300 ? 'var(--orange-amber)' : 'var(--green-emerald)'} center={<><strong>{sign(row.balance)}</strong><small>ml</small></>} />
              </div>
              {row.balance < -300 && <p className="nr-alert-box"><TrendingDown size={16} /> Negative balance over 300 ml: encourage fluids if allowed and tell the doctor.</p>}
            </div>
            <div className="nr-panel-foot nr-quick-grid nr-quick-2">
              <button type="button" onClick={() => setDialog('intake')}><CupSoda size={20} /> Add intake</button>
              <button type="button" onClick={() => setDialog('output')}><Droplet size={20} /> Add output</button>
              <button type="button" onClick={() => setTab('trend')}><BarChart3 size={20} /> View chart</button>
              <button type="button" onClick={() => setDialog('note')}><NotebookPen size={20} /> Add note</button>
            </div>
          </aside>
        )}
      </div>
      {(dialog === 'intake' || dialog === 'output') && row && <IoEntryDialog patients={opts} uhid={row.uhid} direction={dialog} onClose={() => setDialog(null)} />}
      {dialog === 'note' && row && <AddNoteDialog patients={opts} uhid={row.uhid} onClose={() => setDialog(null)} />}
    </div>
  );
};
