import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Ban, BedDouble, BedSingle, Hotel, Plus, Sparkles, UsersRound } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { useBedBoard } from '../../hooks/useBedBoard';
import { useBedOverview, useBedSeries } from '../../hooks/useBedOverview';
import { useBedRequests, type BedRequestFilter } from '../../hooks/useBedRequests';
import { bedService } from '../../services';
import { errorMessage } from '../../services/api';
import { REQUEST_ROLES, announceRequest, followRequest, groupBoard, requestTypeLabel } from '../../utils/beds';
import { split } from '../../utils/layout';
import type { BedBoard, BedOverview, BedRequest, BedRequestEvent, BoardBed, TypeRow } from '../../types';
import { AgentHeader } from '../agents/AgentHeader';
import { AgentTabs, type AgentTab } from '../agents/AgentTabs';
import { KpiTile } from '../agents/KpiTile';
import { GlowLineChart } from '../agents/GlowLineChart';
import { BedTotalsBar, type FloorFilter } from '../beds/BedTotalsBar';
import { WardTiles } from '../beds/WardTiles';
import { BedPanel } from '../beds/BedPanel';
import { AdmitDialog } from '../beds/AdmitDialog';
import { RequestBedDialog } from '../beds/RequestBedDialog';
import { LivePill } from '../beds/LivePill';
import { UnitStatusCards } from '../beds/UnitStatusCards';
import { RoomsOverview } from '../beds/RoomsOverview';
import { CleaningList } from '../beds/CleaningList';
import { MovementLog } from '../beds/MovementLog';
import { SuggestionList, type SuggestionTarget } from '../beds/SuggestionList';
import { OccupancyRing } from '../beds/charts/OccupancyRing';
import { FloorMapCard } from '../beds/FloorMapCard';
import { RequestQueueCard } from '../beds/RequestQueueCard';
import { RequestQueue } from '../beds/RequestQueue';
import { MaintenanceList } from '../beds/MaintenanceList';
import { UtilizationPanel } from '../beds/UtilizationPanel';

type Tab = 'overview' | 'map' | 'queue' | 'transfers' | 'cleaning' | 'maintenance' | 'analytics';
const TABS: AgentTab<Tab>[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'map', label: 'Bed Map' },
  { id: 'queue', label: 'Bed Queue' },
  { id: 'transfers', label: 'Transfers' },
  { id: 'cleaning', label: 'Cleaning & Housekeeping' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'analytics', label: 'Analytics & Reports' }
];
const ALL_REQUESTS: BedRequestFilter = {};
const MOVEMENT_ROWS = 6;
const QUEUE_ROWS = 8;
const SIDE_ROWS = 4;

/** What the request dialog opens for: a new admission or a transfer. */
type RequestTarget = Pick<React.ComponentProps<typeof RequestBedDialog>, 'transferFrom'>;

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

/** Every bed and room at a glance (mockup 02): the units, the live floor map, the queue, movements, cleaning and maintenance. */
export const BedsScreen: React.FC = () => {
  const { user, showToast, refreshAlertCount, openBedRequest, setActiveScreen } = useApp();
  const role = user?.role ?? '';
  // Anyone watching hears when the Bed Agent can't place a patient, and the bell keeps up.
  const onRequest = useCallback((event: BedRequestEvent) => announceRequest(event, { showToast, refreshAlertCount }), [showToast, refreshAlertCount]);
  const { board, error, reload, version, live } = useBedBoard({ onRequest });
  const { overview, error: overviewError } = useBedOverview(version);
  const queue = useBedRequests(ALL_REQUESTS, version);
  const [tab, setTab] = useState<Tab>('overview');
  const tabsId = useId();
  const [floor, setFloor] = useState<FloorFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** Admit here: the manual flow for a picked free bed. */
  const [manualBedId, setManualBedId] = useState<string | null>(null);
  const [request, setRequest] = useState<RequestTarget | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const groups = useMemo(() => (board ? groupBoard(board, floor) : []), [board, floor]);
  const selected = board?.beds.find((b) => b.id === selectedId) ?? null;
  const selectedWard = selected ? board?.wards.find((w) => w.id === selected.wardId) : undefined;
  const canRequest = REQUEST_ROLES.includes(role);

  useEffect(() => {
    if (selectedId && panelRef.current && window.matchMedia('(max-width: 1099px)').matches) {
      panelRef.current.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }, [selectedId, tab]);

  const openMap = (opts: { floor?: FloorFilter; bedId?: string }) => {
    setFloor(opts.floor ?? 'all');
    setSelectedId(opts.bedId ?? null);
    setTab('map');
  };
  const onUnit = (row: TypeRow) => {
    const ward = board?.wards.find((w) => w.type === row.type);
    openMap({ floor: ward ? ward.floor : 'all' });
  };
  /** From the floor map, cleaning or maintenance: the bed opens with its panel on the Bed Map. */
  const openBed = (bedId: string) => {
    const bed = board?.beds.find((b) => b.id === bedId);
    const ward = bed && board?.wards.find((w) => w.id === bed.wardId);
    openMap({ floor: ward ? ward.floor : 'all', bedId });
  };
  const onSuggestion = (target: SuggestionTarget) => {
    if (target === 'bed-map') setTab('map');
    else if (target === 'cleaning') setTab('cleaning');
    else if (target === 'utilization') setTab('analytics');
    else if (target === 'requests') setTab('queue');
    // The discharge plan lives on the Bed Agent.
    else setActiveScreen('bed-agent');
  };

  const onAdmit = (bedId: string) => setManualBedId(bedId);
  const onTransfer = async (bed: BoardBed) => {
    if (!bed.patient) return;
    try {
      // The admission's class, needs and notes (the board leaves them out): the transfer reruns the rules with them.
      const admission = await bedService.admission(bed.id);
      setRequest({ transferFrom: { bedId: bed.id, admission } });
    } catch (err) {
      showToast(errorMessage(err), 'error');
    }
  };
  const totals = board?.totals ?? overview?.totals;
  const openOne = (r: BedRequest) => openBedRequest(r.id);

  return (
    <div className="page-scroll-body bagent beds-screen" style={{ '--accent': 'var(--blue-primary)' } as React.CSSProperties}>
      <AgentHeader
        title="Beds & Rooms"
        icon={BedDouble}
        accent="var(--blue-primary)"
        badge={<LivePill live={live} />}
        subtitle="Real-time bed and room availability, transfers, cleaning and maintenance, with the Bed Agent allocating."
        aside={
          totals && (
            <div className="kpi-row">
              <KpiTile icon={Hotel} tone="var(--flow-blue)" value={totals.total} label="Total beds" />
              <KpiTile icon={UsersRound} tone="var(--bed-occupied)" value={totals.occupied} label={`Occupied (${pct(totals.occupied, totals.total)}%)`} />
              <KpiTile icon={BedSingle} tone="var(--green-emerald)" value={totals.free} label={`Available (${pct(totals.free, totals.total)}%)`} />
              <KpiTile icon={Sparkles} tone="var(--orange-amber)" value={totals.cleaning} label={`Cleaning (${pct(totals.cleaning, totals.total)}%)`} />
              <KpiTile icon={Ban} tone="var(--red-rose)" value={totals.blocked} label={`Blocked (${pct(totals.blocked, totals.total)}%)`} />
            </div>
          )
        }
      />
      <AgentTabs<Tab> tabs={TABS} value={tab} onChange={(t) => setTab(t)} label="Beds & Rooms views" idBase={tabsId} />
      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {!board && (
          <div className="medios-card data-empty" role={error ? 'alert' : undefined}>
            {error ?? 'Loading beds…'}
          </div>
        )}
        {board && tab === 'overview' && (
          <>
            {overviewError && overview && (
              <p className="bagent-banner" role="alert">
                Showing the last figures loaded. {overviewError}
              </p>
            )}
            {overview ? (
              <Overview
                board={board}
                overview={overview}
                role={role}
                version={version}
                live={live}
                queue={queue}
                onUnit={onUnit}
                onOpenBed={openBed}
                onOpenRequest={openOne}
                onTab={setTab}
                onSuggestion={onSuggestion}
                onAdmitRequest={canRequest ? () => setRequest({}) : undefined}
              />
            ) : (
              <div className="medios-card data-empty" role={overviewError ? 'alert' : undefined}>
                {overviewError ?? 'Loading the overview…'}
              </div>
            )}
          </>
        )}
        {board && tab === 'map' && (
          <>
            {error && <p className="bagent-banner" role="alert">Showing the last loaded board. {error}</p>}
            <div className="bagent-toolbar">
              <BedTotalsBar totals={board.totals} floor={floor} onFloor={setFloor} />
              {canRequest && (
                <button type="button" className="btn-primary btn-sm" onClick={() => setRequest({})}>
                  <Plus size={14} aria-hidden="true" />
                  Admit patient
                </button>
              )}
            </div>
            <div className="split" style={{ ...split('340px'), gap: 16, alignItems: 'start' }}>
              <div className="ward-list">
                {groups.map((g) => (
                  <WardTiles key={g.ward.id} ward={g.ward} beds={g.beds} free={g.free} selectedId={selectedId} onSelect={setSelectedId} />
                ))}
                {groups.length === 0 && <p className="data-empty">No beds on this floor.</p>}
              </div>
              <div ref={panelRef} className="bed-side">
                {selected && selectedWard ? (
                  <BedPanel key={selected.id} bed={selected} ward={selectedWard} role={role} onAdmit={onAdmit} onTransfer={onTransfer} onChanged={reload} />
                ) : (
                  <div className="medios-card bed-hint">Select a bed to see details</div>
                )}
              </div>
            </div>
          </>
        )}
        {board && tab === 'queue' && <QueueTab version={version} onOpen={openOne} onAdmit={canRequest ? () => setRequest({}) : undefined} />}
        {board && tab === 'transfers' &&
          (overview ? (
            <MovementLog title="Transfers & Bed Movements" live={live} movements={overview.movements} />
          ) : (
            <div className="medios-card data-empty">{overviewError ?? 'Loading movements…'}</div>
          ))}
        {board && tab === 'cleaning' && <CleaningList board={board} role={role} onOpen={openBed} title="Housekeeping & Cleaning" />}
        {board && tab === 'maintenance' && <MaintenanceList board={board} onOpen={openBed} />}
        {board && tab === 'analytics' && <UtilizationPanel version={version} overview={overview} error={overviewError} />}
      </div>
      {manualBedId && <AdmitDialog preselectBedId={manualBedId} onClose={() => setManualBedId(null)} onDone={reload} />}
      {request && (
        <RequestBedDialog
          {...request}
          onClose={() => setRequest(null)}
          onSubmitted={(r) => {
            followRequest(r.id, { showToast, refreshAlertCount }, r.patientName);
            void reload();
          }}
        />
      )}
    </div>
  );
};

type Kind = 'all' | 'Admission' | 'Transfer' | 'Step-down';
const KINDS: { id: Kind; filter: BedRequestFilter; label: string }[] = [
  { id: 'all', filter: {}, label: 'All' },
  { id: 'Admission', filter: { type: 'admission' }, label: 'Admission' },
  { id: 'Transfer', filter: { type: 'transfer' }, label: 'Transfer' },
  { id: 'Step-down', filter: { type: 'step-down' }, label: 'Step-down' }
];

/** Bed Queue: every bed request, newest first, by kind. A request opens on the Bed Agent, where its decision is explained. */
const QueueTab: React.FC<{ version: number; onOpen(r: BedRequest): void; onAdmit?: () => void }> = ({ version, onOpen, onAdmit }) => {
  const [kind, setKind] = useState<Kind>('all');
  const list = useBedRequests((KINDS.find((k) => k.id === kind) ?? KINDS[0]).filter, version);
  const [loadingMore, setLoadingMore] = useState(false);
  const more = async () => {
    setLoadingMore(true);
    await list.loadMore();
    setLoadingMore(false);
  };
  const shown = kind === 'all' ? list.requests : list.requests.filter((r) => requestTypeLabel(r) === kind);
  return (
    <div className="bagent-overview">
      <div className="bagent-toolbar">
        <div className="bagent-filters" role="group" aria-label="Filter by kind">
          {KINDS.map((k) => (
            <button key={k.id} type="button" className={`chip-btn${kind === k.id ? ' active' : ''}`} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
              {k.label}
            </button>
          ))}
        </div>
        {onAdmit && (
          <button type="button" className="btn-primary btn-sm" onClick={onAdmit}>
            <Plus size={14} aria-hidden="true" />
            Admit patient
          </button>
        )}
      </div>
      <section className="medios-card bagent-card">
        <div className="card-header-row">
          <h3 className="card-title">Bed Queue</h3>
          <span className="bagent-hint">Select a request to see the Bed Agent&apos;s decision</span>
        </div>
        {list.loaded && list.error && (
          <p className="bagent-banner" role="alert">
            Showing the last list loaded. {list.error}
          </p>
        )}
        {list.loaded ? (
          <>
            {shown.length === 0 && kind !== 'all' ? <p className="data-empty">No requests of this kind.</p> : <RequestQueue requests={shown} onOpen={onOpen} />}
            {list.hasMore && (
              <button type="button" className="btn-secondary bagent-more" disabled={loadingMore} onClick={() => void more()}>
                {loadingMore ? 'Loading…' : 'Load more'}
              </button>
            )}
          </>
        ) : (
          <p className="data-empty" role={list.error ? 'alert' : undefined}>
            {list.error ?? 'Loading requests…'}
          </p>
        )}
      </section>
    </div>
  );
};

interface OverviewProps {
  board: BedBoard;
  overview: BedOverview;
  role: string;
  version: number;
  live: boolean;
  queue: ReturnType<typeof useBedRequests>;
  onUnit(row: TypeRow): void;
  onOpenBed(bedId: string): void;
  onOpenRequest(r: BedRequest): void;
  onTab(tab: Tab): void;
  onSuggestion(target: SuggestionTarget): void;
  onAdmitRequest?: () => void;
}

/** Mockup 02 in one grid: occupancy and units, the floor map and queue, then rooms, movements and cleaning, then the trend, insights and maintenance. */
const Overview: React.FC<OverviewProps> = ({ board, overview, role, version, live, queue, onUnit, onOpenBed, onOpenRequest, onTab, onSuggestion, onAdmitRequest }) => {
  const { totals } = overview;
  const { points } = useBedSeries('24h', version);
  const segments = [
    { label: 'Occupied', value: totals.occupied, color: 'var(--bed-occupied)' },
    { label: 'Available', value: totals.free, color: 'var(--green-emerald)' },
    { label: 'Cleaning', value: totals.cleaning, color: 'var(--orange-amber)' },
    { label: 'Blocked', value: totals.blocked, color: 'var(--bed-blocked)' },
    ...(totals.held > 0 ? [{ label: 'Held', value: totals.held, color: 'var(--blue-primary)' }] : [])
  ];
  return (
    <div className="bedrm-grid">
      <section className="medios-card bagent-card ring-card">
        <div className="card-header-row">
          <h3 className="card-title">Bed Occupancy Overview</h3>
        </div>
        <OccupancyRing segments={segments} centerValue={`${totals.percentFull}%`} centerLabel="occupied" />
      </section>
      <UnitStatusCards rows={overview.byType} onOpen={onUnit} />
      <FloorMapCard board={board} title="Floor Map – Real-Time Bed Status" onSelect={onOpenBed} />
      <RequestQueueCard
        title="Bed Queue"
        requests={queue.requests}
        loaded={queue.loaded}
        error={queue.error}
        openCount={overview.openRequests}
        rows={QUEUE_ROWS}
        onOpen={onOpenRequest}
        onViewAll={() => onTab('queue')}
        onAdmit={onAdmitRequest}
      />
      <RoomsOverview rows={overview.byType} />
      <MovementLog compact title="Recent Bed Movements" live={live} movements={overview.movements} limit={MOVEMENT_ROWS} action={<button type="button" className="text-link bagent-link" onClick={() => onTab('transfers')}>View all</button>} />
      <CleaningList board={board} role={role} onOpen={onOpenBed} title="Housekeeping & Cleaning" limit={SIDE_ROWS} onViewAll={() => onTab('cleaning')} />
      <section className="medios-card bagent-card trend-card">
        <div className="card-header-row">
          <h3 className="card-title">Bed Utilization Trend</h3>
          <button type="button" className="text-link bagent-link" onClick={() => onTab('analytics')}>
            Last 24 hours · more
          </button>
        </div>
        <GlowLineChart
          times={points.map((p) => p.hour)}
          height={180}
          series={[
            { key: 'occupied', label: 'Occupied', color: 'var(--bed-occupied)', values: points.map((p) => p.occupied) },
            { key: 'free', label: 'Available', color: 'var(--green-emerald)', values: points.map((p) => p.free) }
          ]}
          label="Occupied and available beds, hourly over the last 24 hours"
        />
      </section>
      <SuggestionList suggestions={overview.suggestions} onAction={onSuggestion} />
      <MaintenanceList board={board} onOpen={onOpenBed} limit={SIDE_ROWS} onViewAll={() => onTab('maintenance')} />
    </div>
  );
};
