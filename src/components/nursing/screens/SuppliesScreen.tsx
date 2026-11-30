import React, { useMemo, useState } from 'react';
import { AlertTriangle, BarChart3, Bell, Bot, Boxes, CheckCircle2, ClipboardList, FileText, MonitorCog, Package, PackagePlus, Printer, ShoppingCart, Wrench } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useNurseAction, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import type { EquipmentRow, SuppliesBoard, SupplyRow } from '../../../types/nursing';
import { EmptyState, LoadingRows, NurseHeader, Ring, SearchBox, Tabs, TrendChart, fmtDateTime, fmtTime, matches } from '../NurseUi';
import { LabDialogShell } from '../../lab/LabDialogShell';
import { usePatientOptions } from '../PatientPanel';
import { escapeHtml } from '../../../utils/print';
import { useApp } from '../../../context/appContextCore';

type Tab = 'inventory' | 'equipment' | 'requests' | 'maintenance' | 'alerts' | 'reports';
const STOCK_TEXT = { 'in-stock': 'In stock', low: 'Low stock', critical: 'Critical' } as const;
const EQ_TEXT = { available: 'Available', 'in-use': 'In use', maintenance: 'Maintenance', 'out-of-service': 'Out of service' } as const;

export const SuppliesScreen: React.FC = () => {
  useNurseWard();
  const { data, loading, reload } = useNurseData(() => nursingService.supplies(), []);
  const [tab, setTab] = useState<Tab>('inventory');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [stockSt, setStockSt] = useState('');
  const [dialog, setDialog] = useState<null | { kind: 'item'; item: SupplyRow } | { kind: 'equipment'; eq: EquipmentRow; report?: boolean } | { kind: 'request'; preset?: { item: string; qty: number }[] } | { kind: 'suggest' } | { kind: 'pick-eq' }>(null);
  const { busy, run } = useNurseAction();
  const items = useMemo(() => (data?.inventory ?? []).filter((i) => matches(q, i.name, i.code) && (!cat || i.category === cat) && (!stockSt || (stockSt === 'low' ? i.status !== 'in-stock' : i.status === stockSt))), [data, q, cat, stockSt]);
  const c = data?.counts;
  const eq = c?.equipment;
  const cats = [...new Set((data?.inventory ?? []).map((i) => i.category))];

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={Package}
        title="Supplies & Equipment"
        subtitle="Manage the ward store, track equipment and keep everything available"
        onRefresh={reload}
        refreshing={loading}
        kpis={[
          { label: 'Total items', value: c?.totalItems ?? '—', icon: Boxes, tone: 'blue', onClick: () => { setTab('inventory'); setStockSt(''); }, active: tab === 'inventory' && !stockSt },
          { label: 'In stock', value: c?.inStock ?? '—', icon: CheckCircle2, tone: 'green', onClick: () => { setTab('inventory'); setStockSt('in-stock'); }, active: stockSt === 'in-stock' },
          { label: 'Low stock', value: c?.lowStock ?? '—', icon: AlertTriangle, tone: 'amber', onClick: () => { setTab('inventory'); setStockSt('low'); }, active: stockSt === 'low' },
          { label: 'Out of service', value: c?.outOfService ?? '—', icon: Wrench, tone: 'violet', onClick: () => setTab('maintenance'), active: tab === 'maintenance' }
        ]}
      />
      <Tabs<Tab>
        label="Sections"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'inventory', label: 'Inventory' },
          { id: 'equipment', label: 'Equipment', count: eq?.total },
          { id: 'requests', label: 'Requests', count: data?.requests.filter((r) => r.status === 'requested').length || undefined },
          { id: 'maintenance', label: 'Maintenance', count: (eq?.maintenance ?? 0) + (eq?.outOfService ?? 0) || undefined },
          { id: 'alerts', label: 'Alerts', count: data?.alerts.length || undefined },
          { id: 'reports', label: 'Reports' }
        ]}
      />
      {!data ? (
        <LoadingRows rows={6} />
      ) : (
        <div className="nr-sup-layout">
          <div className="nr-stack nr-main">
            {tab === 'inventory' && (
              <>
                <section className="nr-card">
                  <h3 className="nr-card-title"><Package size={18} /> Inventory stock</h3>
                  <div className="nr-toolbar">
                    <SearchBox value={q} onChange={setQ} placeholder="Search supplies…" />
                    <select className="nr-select" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
                      <option value="">All categories</option>
                      {cats.map((x) => <option key={x}>{x}</option>)}
                    </select>
                    <select className="nr-select" value={stockSt} onChange={(e) => setStockSt(e.target.value)} aria-label="Stock status">
                      <option value="">Stock status</option>
                      <option value="in-stock">In stock</option>
                      <option value="low">Low or critical</option>
                      <option value="critical">Critical</option>
                    </select>
                  </div>
                  {items.length === 0 ? (
                    <EmptyState title="No item matches" />
                  ) : (
                    <div className="nr-table-wrap nr-scroll-y">
                      <table className="nr-table">
                        <thead>
                          <tr><th>Item name</th><th>Category</th><th>Current stock</th><th>Min level</th><th>Status</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                          {items.map((i) => (
                            <tr key={i.id} className={i.status === 'critical' ? 'nr-row-overdue' : ''}>
                              <td><b>{i.name}</b><div className="nr-muted nr-small">{i.code} · per {i.unit}</div></td>
                              <td><span className="nr-tag">{i.category}</span></td>
                              <td><b>{i.stock}</b></td>
                              <td>{i.minLevel}</td>
                              <td><span className={`nr-stock nr-stock-${i.status}`}>● {STOCK_TEXT[i.status]}</span></td>
                              <td><button type="button" className="nr-btn-view" onClick={() => setDialog({ kind: 'item', item: i })}>View ›</button></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                <section className="nr-card">
                  <h3 className="nr-card-title">Stock trend (last 7 days)</h3>
                  <TrendChart
                    label="Units on the ward shelves at the end of each day"
                    height={170}
                    yMin={0}
                    series={[
                      { key: 'stock', label: 'Stock (units)', color: '#3d8bff', points: data.trend.map((t) => ({ at: `${t.day}T12:00:00`, value: t.stock })) },
                      { key: 'min', label: 'Min level', color: '#ffb21e', dashed: true, points: data.trend.map((t) => ({ at: `${t.day}T12:00:00`, value: t.minLevel })) }
                    ]}
                  />
                </section>
              </>
            )}
            {tab === 'equipment' && <EquipmentTable rows={data.equipment} onOpen={(e) => setDialog({ kind: 'equipment', eq: e })} />}
            {tab === 'maintenance' && (
              <EquipmentTable
                rows={data.equipment.filter((e) => e.status === 'maintenance' || e.status === 'out-of-service' || e.serviceDue)}
                onOpen={(e) => setDialog({ kind: 'equipment', eq: e })}
                empty="No equipment under maintenance or due for service"
                serviceAction={(e) => void run(e.id, () => nursingService.equipmentServiced(e.id), `${e.name} ${e.code} serviced`)}
                busy={busy}
              />
            )}
            {tab === 'requests' && (
              <section className="nr-card">
                <div className="nr-io-head">
                  <h3 className="nr-card-title"><ClipboardList size={18} /> Supply requests</h3>
                  <button type="button" className="btn-primary" onClick={() => setDialog({ kind: 'request' })}><ShoppingCart size={16} /> New request</button>
                </div>
                {data.requests.length === 0 ? (
                  <EmptyState title="No supply requests yet" />
                ) : (
                  <div className="nr-table-wrap">
                    <table className="nr-table">
                      <thead><tr><th>Request</th><th>Items</th><th>By</th><th>Status</th><th>Action</th></tr></thead>
                      <tbody>
                        {data.requests.map((r) => (
                          <tr key={r.id}>
                            <td><b>{r.number}</b><div className="nr-muted nr-small">{fmtDateTime(r.at)}</div></td>
                            <td>{r.lines.map((l) => `${l.name} × ${l.qty}`).join(', ')}{r.note && <div className="nr-muted nr-small">{r.note}</div>}</td>
                            <td>{r.by}</td>
                            <td><span className={`nr-state nr-state-${r.status === 'received' ? 'resolved' : r.status === 'cancelled' ? 'cancelled' : 'pending'}`}>{r.status === 'requested' ? 'Requested' : r.status === 'received' ? `Received ${fmtTime(r.closedAt)}` : 'Cancelled'}</span></td>
                            <td>
                              {r.status === 'requested' && (
                                <span className="nr-btn-row">
                                  <button type="button" className="btn-primary nr-btn-tight" disabled={busy === r.id} onClick={() => void run(r.id, () => nursingService.supplyRequestAction(r.id, 'receive'), `${r.number} received – stock updated`)}>Receive</button>
                                  <button type="button" className="nr-btn-ghost" disabled={busy === r.id} onClick={() => void run(r.id, () => nursingService.supplyRequestAction(r.id, 'cancel'), `${r.number} cancelled`)}>Cancel</button>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}
            {tab === 'alerts' && <AlertsCard alerts={data.alerts} full />}
            {tab === 'reports' && (
              <section className="nr-card">
                <div className="nr-io-head">
                  <h3 className="nr-card-title"><FileText size={18} /> Stock report</h3>
                  <button type="button" className="btn-secondary" onClick={() => printStock(data)}><Printer size={16} /> Print</button>
                </div>
                <div className="nr-table-wrap">
                  <table className="nr-table nr-table-compact">
                    <thead><tr><th>Category</th><th>Items</th><th>Units</th><th>Low / critical</th></tr></thead>
                    <tbody>
                      {cats.map((x) => {
                        const list = data.inventory.filter((i) => i.category === x);
                        return (
                          <tr key={x}><td>{x}</td><td>{list.length}</td><td>{list.reduce((n, i) => n + i.stock, 0)}</td><td>{list.filter((i) => i.status !== 'in-stock').length}</td></tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <h4>Reorder suggestions</h4>
                <SuggestionList data={data} onRequest={(preset) => setDialog({ kind: 'request', preset })} />
              </section>
            )}
          </div>

          <div className="nr-stack">
            <section className="nr-card">
              <h3 className="nr-card-title"><MonitorCog size={18} /> Equipment status</h3>
              <div className="nr-summary">
                <Ring value={(eq?.available ?? 0) + (eq?.inUse ?? 0)} total={eq?.total || 1} label="Available" size={130} center={<><strong>{eq?.total ? Math.round((((eq.available ?? 0) + (eq.inUse ?? 0)) / eq.total) * 100) : 0}%</strong><small>Working</small></>} />
                <ul className="nr-legend">
                  <li><i className="nr-bg-green" /> Available <b>{eq?.available}</b></li>
                  <li><i className="nr-bg-amber" /> In use <b>{eq?.inUse}</b></li>
                  <li><i className="nr-bg-red" /> Out of service <b>{eq?.outOfService}</b></li>
                  <li><i className="nr-bg-gray" /> Under maintenance <b>{eq?.maintenance}</b></li>
                </ul>
              </div>
            </section>
            <section className="nr-card">
              <div className="nr-io-head"><h3 className="nr-card-title">Equipment list</h3><button type="button" className="nr-link" onClick={() => setTab('equipment')}>View all →</button></div>
              <ul className="nr-eq-list">
                {[...data.equipment].sort((a, b) => Number(b.status !== 'available') - Number(a.status !== 'available')).slice(0, 5).map((e) => (
                  <li key={e.id}>
                    <MonitorCog size={26} />
                    <span><b>{e.name}</b><small>({e.code}) · {e.location}</small></span>
                    <span className={`nr-eq nr-eq-${e.status}`}>● {EQ_TEXT[e.status]}</span>
                    <button type="button" className="nr-btn-sm" onClick={() => setDialog({ kind: 'equipment', eq: e })}>Details</button>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <div className="nr-stack">
            <AlertsCard alerts={data.alerts} onAll={() => setTab('alerts')} />
            <section className="nr-card">
              <h3 className="nr-card-title">Quick actions</h3>
              <div className="nr-qa-list">
                <button type="button" onClick={() => setDialog({ kind: 'request' })}><ShoppingCart size={18} /> Request supplies</button>
                <button type="button" onClick={() => setDialog({ kind: 'pick-eq' })}><Wrench size={18} /> Report equipment issue</button>
                <button type="button" onClick={() => setTab('reports')}><BarChart3 size={18} /> View inventory report</button>
                <button type="button" onClick={() => printStock(data)}><Printer size={18} /> Print stock report</button>
              </div>
            </section>
            <section className="nr-card nr-ai-card">
              <h3 className="nr-card-title"><Bot size={18} /> Stock assistant</h3>
              <p>{data.suggestions.length ? `${data.suggestions.length} item${data.suggestions.length === 1 ? '' : 's'} to reorder, worked out from this week’s use and the minimum levels.` : 'Stock is above the minimum levels; nothing to reorder.'}</p>
              <button type="button" className="btn-secondary nr-wide" onClick={() => setDialog({ kind: 'suggest' })}>View suggestions →</button>
            </section>
          </div>
        </div>
      )}
      {dialog?.kind === 'item' && <ItemDialog item={dialog.item} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'equipment' && <EquipmentDialog eq={dialog.eq} report={dialog.report} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'pick-eq' && data && <PickEquipment rows={data.equipment} onPick={(e) => setDialog({ kind: 'equipment', eq: e, report: true })} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'request' && data && <RequestDialog inventory={data.inventory} preset={dialog.preset} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'suggest' && data && (
        <LabDialogShell title="Reorder suggestions" icon={<Bot size={18} color="var(--blue-text)" />} busy={false} onClose={() => setDialog(null)} className="nr-dialog-wide">
          <div className="modal-body"><SuggestionList data={data} onRequest={(preset) => setDialog({ kind: 'request', preset })} /></div>
        </LabDialogShell>
      )}
    </div>
  );
};

const AlertsCard: React.FC<{ alerts: SuppliesBoard['alerts']; full?: boolean; onAll?: () => void }> = ({ alerts, full, onAll }) => (
  <section className={`nr-card${alerts.some((a) => a.severity === 'critical') ? ' nr-card-alert' : ''}`}>
    <div className="nr-io-head">
      <h3 className="nr-card-title"><Bell size={18} /> Alerts ({alerts.length})</h3>
      {onAll && alerts.length > 3 && <button type="button" className="nr-link" onClick={onAll}>View all →</button>}
    </div>
    {alerts.length ? (
      <ul className="nr-alert-list">
        {(full ? alerts : alerts.slice(0, 3)).map((a, i) => (
          <li key={i}>
            <span className={a.severity === 'critical' ? 'nr-dot-red' : 'nr-dot-amber'} />
            <span><b>{a.text}</b></span>
            <small>{fmtTime(a.at)}</small>
          </li>
        ))}
      </ul>
    ) : (
      <p className="nr-muted">No alerts.</p>
    )}
  </section>
);

const EquipmentTable: React.FC<{ rows: EquipmentRow[]; onOpen: (e: EquipmentRow) => void; empty?: string; serviceAction?: (e: EquipmentRow) => void; busy?: string | null }> = ({ rows, onOpen, empty, serviceAction, busy }) => (
  <section className="nr-card">
    {rows.length === 0 ? (
      <EmptyState icon={CheckCircle2} title={empty ?? 'No equipment'} />
    ) : (
      <div className="nr-table-wrap">
        <table className="nr-table">
          <thead><tr><th>Equipment</th><th>Location</th><th>Status</th><th>On patient / issue</th><th>Next service</th><th>Action</th></tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id} className={e.status === 'out-of-service' ? 'nr-row-overdue' : e.serviceDue ? 'nr-row-high' : ''}>
                <td><b>{e.name}</b><div className="nr-muted nr-small">{e.code}</div></td>
                <td>{e.location}</td>
                <td><span className={`nr-eq nr-eq-${e.status}`}>● {EQ_TEXT[e.status]}</span></td>
                <td>{e.assignedName || e.issue || '—'}</td>
                <td className={e.serviceDue ? 'nr-text-amber' : ''}>{e.nextServiceAt ? new Date(e.nextServiceAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}{e.serviceDue ? ' · due' : ''}</td>
                <td>
                  <span className="nr-btn-row">
                    <button type="button" className="nr-btn-view" onClick={() => onOpen(e)}>Details</button>
                    {serviceAction && (e.status === 'maintenance' || e.serviceDue) && (
                      <button type="button" className="btn-primary nr-btn-tight" disabled={busy === e.id} onClick={() => serviceAction(e)}>Mark serviced</button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}
  </section>
);

const SuggestionList: React.FC<{ data: SuppliesBoard; onRequest: (preset: { item: string; qty: number }[]) => void }> = ({ data, onRequest }) =>
  data.suggestions.length ? (
    <>
      <table className="nr-table nr-table-compact">
        <thead><tr><th>Item</th><th>Stock / min</th><th>Used this week</th><th>Why</th><th>Reorder</th></tr></thead>
        <tbody>
          {data.suggestions.map((s) => (
            <tr key={s.id}><td>{s.name}</td><td>{s.stock} / {s.minLevel}</td><td>{s.usedThisWeek}</td><td>{s.reason}</td><td><b>{s.reorder} {s.unit}</b></td></tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="btn-primary nr-mt" onClick={() => onRequest(data.suggestions.map((s) => ({ item: s.id, qty: s.reorder })))}>
        <ShoppingCart size={16} /> Request all of these
      </button>
      <p className="nr-muted nr-small">Worked out by rule from the ward store’s own movements (to twice the minimum level), not by AI.</p>
    </>
  ) : (
    <EmptyState icon={CheckCircle2} title="Nothing to reorder" />
  );

const ItemDialog: React.FC<{ item: SupplyRow; onClose: () => void }> = ({ item, onClose }) => {
  const { data } = useNurseData(() => nursingService.supplyItem(item.id), [item.id]);
  const { busy, run } = useNurseAction();
  const [kind, setKind] = useState<'use' | 'restock' | 'count'>('use');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const cur = data?.item.stock ?? item.stock;
  const n = Number(qty);
  const problem = qty === '' || !Number.isInteger(n) || n < 0 ? 'Enter a whole number.' : kind !== 'count' && n < 1 ? 'At least 1.' : kind === 'use' && n > cur ? `Only ${cur} on the shelf.` : kind === 'count' && n === cur ? 'The count matches the stock.' : '';
  const submit = async () => {
    const ok = await run('move', () => nursingService.moveStock(item.id, { kind, qty: n, note: note.trim() || undefined }), kind === 'use' ? `${n} ${item.unit} used` : kind === 'restock' ? `${n} ${item.unit} added` : 'Stock counted');
    if (ok) { setQty(''); setNote(''); }
  };
  return (
    <LabDialogShell title={item.name} icon={<Package size={18} color="var(--blue-text)" />} busy={busy !== null} onClose={onClose} className="nr-dialog-wide">
      <div className="modal-body">
        <p className="nr-muted">{item.code} · {item.category} · on the shelf <b className="nr-text-blue">{cur} {item.unit}</b> · minimum {item.minLevel}</p>
        <div className="nr-seg" role="radiogroup" aria-label="Change">
          {(['use', 'restock', 'count'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'is-on' : ''} onClick={() => setKind(k)}>{k === 'use' ? 'Use' : k === 'restock' ? 'Restock' : 'Stock count'}</button>
          ))}
        </div>
        <div className="nr-form-grid nr-form-2">
          <div>
            <label className="form-label" htmlFor="sup-q">{kind === 'count' ? 'Counted on the shelf' : 'Quantity'}</label>
            <input id="sup-q" className="input-field" type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} />
          </div>
          <div>
            <label className="form-label" htmlFor="sup-n">Note</label>
            <input id="sup-n" className="input-field" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'use' ? 'e.g. Bed B-1 dressing' : ''} />
          </div>
        </div>
        {qty !== '' && problem && <p className="admit-hint">{problem}</p>}
        <h4>Recent movements</h4>
        {!data ? <LoadingRows rows={3} /> : (
          <table className="nr-table nr-table-compact">
            <thead><tr><th>When</th><th>Change</th><th>Balance</th><th>By</th><th>Note</th></tr></thead>
            <tbody>
              {data.moves.map((m, i) => (
                <tr key={i}><td>{fmtDateTime(m.at)}</td><td className={m.change < 0 ? 'nr-text-amber' : 'nr-text-green'}>{m.change > 0 ? '+' : ''}{m.change}</td><td>{m.balance}</td><td>{m.by}</td><td>{m.note || m.kind}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Close</button>
        <button type="button" className="btn-primary" disabled={!!problem || busy !== null} onClick={() => void submit()}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </LabDialogShell>
  );
};

const EquipmentDialog: React.FC<{ eq: EquipmentRow; report?: boolean; onClose: () => void }> = ({ eq, report, onClose }) => {
  const { busy, run } = useNurseAction();
  const patients = usePatientOptions();
  const [status, setStatus] = useState<EquipmentRow['status']>(report ? 'maintenance' : eq.status);
  const [uhid, setUhid] = useState(eq.assignedUhid);
  const [issue, setIssue] = useState(eq.issue);
  const problem = status === 'in-use' && !uhid ? 'Choose the patient.' : (status === 'maintenance' || status === 'out-of-service') && !issue.trim() ? 'Describe the problem.' : status === eq.status && uhid === eq.assignedUhid && issue === eq.issue ? 'Nothing changed.' : '';
  const submit = async () => {
    const ok = await run('save', () => nursingService.equipmentStatus(eq.id, { status, uhid: status === 'in-use' ? uhid : undefined, issue: issue.trim() || undefined }), `${eq.name} ${eq.code}: ${EQ_TEXT[status].toLowerCase()}`);
    if (ok) onClose();
  };
  return (
    <LabDialogShell title={`${eq.name} (${eq.code})`} icon={<MonitorCog size={18} color="var(--blue-text)" />} busy={busy !== null} onClose={onClose}>
      <div className="modal-body">
        <dl className="nr-facts">
          <dt>Location</dt><dd>{eq.location}</dd>
          <dt>Status</dt><dd><span className={`nr-eq nr-eq-${eq.status}`}>● {EQ_TEXT[eq.status]}</span>{eq.statusBy ? ` · ${eq.statusBy}` : ''}</dd>
          <dt>Last service</dt><dd>{eq.lastServiceAt ? new Date(eq.lastServiceAt).toLocaleDateString('en-IN') : '—'}</dd>
          <dt>Next service</dt><dd className={eq.serviceDue ? 'nr-text-amber' : ''}>{eq.nextServiceAt ? new Date(eq.nextServiceAt).toLocaleDateString('en-IN') : '—'}</dd>
        </dl>
        <div>
          <label className="form-label" htmlFor="eq-st">Set status</label>
          <select id="eq-st" className="input-field" value={status} onChange={(e) => setStatus(e.target.value as EquipmentRow['status'])}>
            {(Object.keys(EQ_TEXT) as EquipmentRow['status'][]).map((s) => <option key={s} value={s}>{EQ_TEXT[s]}</option>)}
          </select>
        </div>
        {status === 'in-use' && (
          <div>
            <label className="form-label" htmlFor="eq-p">On patient</label>
            <select id="eq-p" className="input-field" value={uhid} onChange={(e) => setUhid(e.target.value)}>
              <option value="">Choose…</option>
              {patients.map((p) => <option key={p.uhid} value={p.uhid}>{p.name} · {p.bedShort}</option>)}
            </select>
          </div>
        )}
        {(status === 'maintenance' || status === 'out-of-service') && (
          <div>
            <label className="form-label" htmlFor="eq-i">What is wrong *</label>
            <input id="eq-i" className="input-field" maxLength={300} value={issue} onChange={(e) => setIssue(e.target.value)} placeholder="e.g. Occlusion alarm keeps sounding" />
          </div>
        )}
        {problem && problem !== 'Nothing changed.' && <p className="admit-hint">{problem}</p>}
      </div>
      <div className="modal-footer">
        {(eq.status === 'maintenance' || eq.serviceDue) && (
          <button type="button" className="btn-secondary" disabled={busy !== null} onClick={async () => { if (await run('svc', () => nursingService.equipmentServiced(eq.id), 'Service recorded')) onClose(); }}>Mark serviced</button>
        )}
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Close</button>
        <button type="button" className="btn-primary" disabled={!!problem || busy !== null} onClick={() => void submit()}>{busy ? 'Saving…' : 'Save'}</button>
      </div>
    </LabDialogShell>
  );
};

const PickEquipment: React.FC<{ rows: EquipmentRow[]; onPick: (e: EquipmentRow) => void; onClose: () => void }> = ({ rows, onPick, onClose }) => {
  const [id, setId] = useState('');
  return (
    <LabDialogShell title="Report equipment issue" icon={<Wrench size={18} color="var(--blue-text)" />} busy={false} onClose={onClose}>
      <div className="modal-body">
        <label className="form-label" htmlFor="pick-eq">Equipment</label>
        <select id="pick-eq" className="input-field" value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Choose…</option>
          {rows.map((e) => <option key={e.id} value={e.id}>{e.name} ({e.code}) · {e.location} · {EQ_TEXT[e.status]}</option>)}
        </select>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
        <button type="button" className="btn-primary" disabled={!id} onClick={() => onPick(rows.find((e) => e.id === id)!)}>Next</button>
      </div>
    </LabDialogShell>
  );
};

const RequestDialog: React.FC<{ inventory: SupplyRow[]; preset?: { item: string; qty: number }[]; onClose: () => void }> = ({ inventory, preset, onClose }) => {
  const { busy, run } = useNurseAction();
  const { showToast } = useApp();
  const [lines, setLines] = useState<{ item: string; qty: string }[]>(preset?.length ? preset.map((p) => ({ item: p.item, qty: String(p.qty) })) : [{ item: '', qty: '' }]);
  const [note, setNote] = useState('');
  const valid = lines.filter((l) => l.item && Number(l.qty) >= 1 && Number.isInteger(Number(l.qty)));
  const dup = new Set(valid.map((l) => l.item)).size !== valid.length;
  const problem = !valid.length ? 'Add at least one item with a quantity.' : dup ? 'Each item once, please.' : '';
  const submit = async () => {
    let number = '';
    const ok = await run('save', async () => { number = (await nursingService.requestSupplies({ lines: valid.map((l) => ({ item: l.item, qty: Number(l.qty) })), note: note.trim() || undefined })).number; });
    if (ok) {
      showToast(`Supply request ${number} sent`, 'success');
      onClose();
    }
  };
  return (
    <LabDialogShell title="Request supplies" icon={<PackagePlus size={18} color="var(--blue-text)" />} busy={busy !== null} onClose={onClose} className="nr-dialog-wide">
      <div className="modal-body">
        {lines.map((l, i) => (
          <div key={i} className="nr-form-grid nr-form-req">
            <select className="input-field" value={l.item} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, item: e.target.value } : x)))} aria-label="Item">
              <option value="">Choose an item…</option>
              {inventory.map((it) => <option key={it.id} value={it.id}>{it.name} (stock {it.stock}, min {it.minLevel})</option>)}
            </select>
            <input className="input-field" type="number" min={1} value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} placeholder="Qty" aria-label="Quantity" />
            <button type="button" className="nr-icon-btn" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines(lines.filter((_, j) => j !== i))}>×</button>
          </div>
        ))}
        <button type="button" className="nr-link" onClick={() => setLines([...lines, { item: '', qty: '' }])}>+ Add item</button>
        <div>
          <label className="form-label" htmlFor="sr-note">Note to the store</label>
          <input id="sr-note" className="input-field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Needed before the evening round" />
        </div>
        <p className="nr-muted nr-small">When the items arrive, press Receive on the request: the ward stock goes up by these quantities.</p>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
        <button type="button" className="btn-primary" disabled={!!problem || busy !== null} onClick={() => void submit()}>{busy ? 'Sending…' : 'Send request'}</button>
      </div>
    </LabDialogShell>
  );
};

function printStock(d: SuppliesBoard) {
  const e = escapeHtml;
  const rows = d.inventory.map((i) => `<tr><td>${e(i.name)}</td><td>${e(i.category)}</td><td>${i.stock} ${e(i.unit)}</td><td>${i.minLevel}</td><td>${e(STOCK_TEXT[i.status])}</td></tr>`).join('');
  const eqRows = d.equipment.map((x) => `<tr><td>${e(x.name)} (${e(x.code)})</td><td>${e(x.location)}</td><td>${e(EQ_TEXT[x.status])}</td><td>${e(x.issue || x.assignedName || '')}</td></tr>`).join('');
  const w = window.open('', '_blank', 'width=900,height=1000');
  if (!w) return;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Ward stock report</title><style>body{font:12px Arial;margin:24px}table{width:100%;border-collapse:collapse;margin-bottom:18px}th,td{border:1px solid #999;padding:5px;text-align:left}th{background:#eee}</style></head><body>
  <h1 style="font-size:18px">Ward stock report</h1><p>${e(new Date().toLocaleString('en-IN'))}</p>
  <h2 style="font-size:14px">Inventory</h2><table><thead><tr><th>Item</th><th>Category</th><th>Stock</th><th>Min</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
  <h2 style="font-size:14px">Equipment</h2><table><thead><tr><th>Equipment</th><th>Location</th><th>Status</th><th>Note</th></tr></thead><tbody>${eqRows}</tbody></table>
  <script>window.onload=()=>window.print()</script></body></html>`);
  w.document.close();
}
