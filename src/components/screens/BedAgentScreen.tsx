import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { BedDouble, BedSingle, BrushCleaning, LogOut, Plus, TriangleAlert, UserRoundPlus, UsersRound } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { errorMessage } from '../../services/api';
import { useBedBoard } from '../../hooks/useBedBoard';
import { useBedOverview } from '../../hooks/useBedOverview';
import { useBedRequests, type BedRequestFilter } from '../../hooks/useBedRequests';
import { REQUEST_ROLES, announceRequest, followRequest } from '../../utils/beds';
import { split } from '../../utils/layout';
import { bedRequestService, bedService } from '../../services';
import type { BedBoard, BedOverview, BedRequest, BedRequestEvent, BoardBed, BoardWard } from '../../types';
import { AgentHeader } from '../agents/AgentHeader';
import { AgentTabs, type AgentTab } from '../agents/AgentTabs';
import { KpiTile } from '../agents/KpiTile';
import { LivePill } from '../beds/LivePill';
import { StatCard } from '../beds/StatCard';
import { AvailabilityTable } from '../beds/AvailabilityTable';
import { RequestQueue } from '../beds/RequestQueue';
import { RequestQueueCard } from '../beds/RequestQueueCard';
import { SuggestionList, type SuggestionTarget } from '../beds/SuggestionList';
import { MovementLog } from '../beds/MovementLog';
import { DischargePlan } from '../beds/DischargePlan';
import { RequestBedDialog } from '../beds/RequestBedDialog';
import { AdmitDialog } from '../beds/AdmitDialog';
import { RequestDetail } from '../beds/RequestDetail';
import { BedAgentSettings } from '../beds/BedAgentSettings';
import { FloorMapCard } from '../beds/FloorMapCard';
import { FloorPlan } from '../beds/FloorPlan';
import { BedPanel } from '../beds/BedPanel';
import { CleaningList } from '../beds/CleaningList';
import { UtilizationPanel } from '../beds/UtilizationPanel';

type Tab = 'overview' | 'availability' | 'requests' | 'discharge' | 'cleaning' | 'utilization' | 'settings';

const ALL_TABS: (AgentTab<Tab> & { adminOnly?: boolean })[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'availability', label: 'Bed Availability' },
  { id: 'requests', label: 'Allocation & Transfer' },
  { id: 'discharge', label: 'Discharge Planning' },
  { id: 'cleaning', label: 'Cleaning & Housekeeping' },
  { id: 'utilization', label: 'Utilization Analytics' },
  { id: 'settings', label: 'Rules & Settings', adminOnly: true }
];

const ALL_REQUESTS: BedRequestFilter = {};
/** The overview's queue shows the newest few. */
const QUEUE_ROWS = 8;
const PLAN_ROWS = 6;
const MOVEMENT_ROWS = 6;

/** What the request dialog opens for: a new admission or a transfer. */
type RequestTarget = Pick<React.ComponentProps<typeof RequestBedDialog>, 'transferFrom'>;

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

/** What the autonomous Bed Agent is doing: live figures, the bed map, the request queue, movements and suggestions. */
export const BedAgentScreen: React.FC = () => {
  const { user, showToast, refreshAlertCount, focusRequestId, clearFocusRequest } = useApp();
  const role = user?.role ?? '';
  // Anyone watching hears when the Bed Agent can't place a patient, and the bell keeps up.
  const onRequest = useCallback((event: BedRequestEvent) => announceRequest(event, { showToast, refreshAlertCount }), [showToast, refreshAlertCount]);
  const { board, version, live, reload } = useBedBoard({ onRequest });
  const { overview, error } = useBedOverview(version);
  const queue = useBedRequests(ALL_REQUESTS, version);
  const [tab, setTab] = useState<Tab>('overview');
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [request, setRequest] = useState<RequestTarget | null>(null);
  const [manualBedId, setManualBedId] = useState<string | null>(null);
  const [requestFilter, setRequestFilter] = useState<FilterId>('all');
  /** The bed open on Bed Availability, and the floor shown there. */
  const [bedId, setBedId] = useState<string | null>(null);
  const [bedFloor, setBedFloor] = useState<number | null>(null);
  const tabsId = useId();

  // An alert's "Open request" lands here: show that request, whatever filter was on. Adjusted while rendering
  // (not in an effect); the effect only hands the focus back, and `seenFocus` lets the same request be opened twice.
  const [seenFocus, setSeenFocus] = useState<string | null>(null);
  if (focusRequestId !== seenFocus && (focusRequestId || seenFocus)) {
    setSeenFocus(focusRequestId);
    if (focusRequestId) {
      setSelectedRequestId(focusRequestId);
      setRequestFilter('all');
      setTab('requests');
    }
  }
  useEffect(() => {
    if (focusRequestId) clearFocusRequest();
  }, [focusRequestId, clearFocusRequest]);

  const tabs: AgentTab<Tab>[] = ALL_TABS.filter((t) => !t.adminOnly || role === 'admin').map((t) => ({ id: t.id, label: t.label, count: t.id === 'requests' ? (overview?.openRequests ?? 0) : undefined }));
  const canRequest = REQUEST_ROLES.includes(role);
  const openRequest = (r: BedRequest) => {
    setSelectedRequestId(r.id);
    setTab('requests');
  };
  /** From the live map or the cleaning list: the bed opens with its panel on Bed Availability. */
  const openBed = (id: string) => {
    const bed = board?.beds.find((b) => b.id === id);
    const ward = bed && board?.wards.find((w) => w.id === bed.wardId);
    if (ward) setBedFloor(ward.floor);
    setBedId(id);
    setTab('availability');
  };
  const onSuggestion = (target: SuggestionTarget) => {
    if (target === 'cleaning') setTab('cleaning');
    else if (target === 'bed-map') setTab('availability');
    else setTab(target);
  };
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
  const notReady = totals ? totals.cleaning + totals.blocked : 0;

  return (
    <div className="page-scroll-body bagent bed-agent-screen" style={{ '--accent': 'var(--agent-bed)', '--accent-ink': 'var(--ink-on-bright)' } as React.CSSProperties}>
      <AgentHeader
        title="Bed Agent"
        icon={BedDouble}
        accent="var(--agent-bed)"
        badge={<LivePill live={live} />}
        subtitle="Allocates beds on its own within the hospital's rules, plans transfers and discharges, and alerts the team when it can't place a patient."
        aside={
          totals && (
            <div className="kpi-row">
              <KpiTile icon={BedDouble} tone="var(--flow-blue)" value={totals.total} label="Total beds" />
              <KpiTile icon={BedSingle} tone="var(--green-emerald)" value={totals.free} label={`Available (${pct(totals.free, totals.total)}%)`} tip="Free and ready for allocation" />
              <KpiTile icon={UsersRound} tone="var(--bed-occupied)" value={totals.occupied} label={`Occupied (${pct(totals.occupied, totals.total)}%)`} />
              <KpiTile icon={TriangleAlert} tone="var(--red-rose)" value={notReady} label={`Cleaning / Blocked (${pct(notReady, totals.total)}%)`} tip="Waiting to be cleaned, or out of use" />
            </div>
          )
        }
      />

      <AgentTabs<Tab> tabs={tabs} value={tab} onChange={(t) => setTab(t)} label="Bed Agent views" idBase={tabsId} />

      <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`} className="bagent-panel">
        {error && overview && (
          <p className="bagent-banner" role="alert">
            Showing the last figures loaded. {error}
          </p>
        )}

        {tab === 'overview' &&
          (overview ? (
            <Overview
              overview={overview}
              board={board}
              live={live}
              queue={queue}
              onOpenRequest={openRequest}
              onViewRequests={() => setTab('requests')}
              onViewDischarges={() => setTab('discharge')}
              onViewAvailability={() => setTab('availability')}
              onOpenBed={openBed}
              onSuggestion={onSuggestion}
              onAdmit={canRequest ? () => setRequest({}) : undefined}
            />
          ) : (
            <div className="medios-card data-empty" role={error ? 'alert' : undefined}>
              {error ?? 'Loading the Bed Agent…'}
            </div>
          ))}

        {tab === 'availability' && (
          <AvailabilityTab
            board={board}
            overview={overview}
            error={error}
            role={role}
            bedId={bedId}
            onBed={setBedId}
            floor={bedFloor}
            onFloor={(f) => {
              setBedFloor(f);
              setBedId(null);
            }}
            onAdmit={setManualBedId}
            onTransfer={onTransfer}
            onChanged={() => void reload()}
          />
        )}
        {tab === 'requests' && (
          <RequestsTab
            version={version}
            role={role}
            wards={board?.wards}
            filterId={requestFilter}
            onFilter={setRequestFilter}
            selectedId={selectedRequestId}
            onSelect={setSelectedRequestId}
            onChanged={() => void reload()}
            onAdmit={canRequest ? () => setRequest({}) : undefined}
          />
        )}
        {tab === 'discharge' &&
          (overview ? <DischargePlan items={overview.dischargePlan} /> : <div className="medios-card data-empty">{error ?? 'Loading the discharge plan…'}</div>)}
        {tab === 'cleaning' &&
          (board ? <CleaningList board={board} role={role} onOpen={openBed} title="Housekeeping & Cleaning" /> : <div className="medios-card data-empty">Loading the beds…</div>)}
        {tab === 'utilization' && <UtilizationPanel version={version} overview={overview} error={error} />}
        {tab === 'settings' && role === 'admin' && (
          <section className="medios-card bagent-card">
            <div className="card-header-row">
              <h3 className="card-title">Bed Agent rules and settings</h3>
            </div>
            <BedAgentSettings role={role} />
          </section>
        )}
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

interface AvailabilityTabProps {
  board: BedBoard | null;
  overview: BedOverview | null;
  error: string | null;
  role: string;
  bedId: string | null;
  onBed(id: string): void;
  floor: number | null;
  onFloor(floor: number): void;
  onAdmit(bedId: string): void;
  onTransfer(bed: BoardBed): void;
  onChanged(): void;
}

/** Bed Availability: a floor's beds with the chosen bed's panel beside them (below on narrow screens), then every unit's figures. */
const AvailabilityTab: React.FC<AvailabilityTabProps> = ({ board, overview, error, role, bedId, onBed, floor, onFloor, onAdmit, onTransfer, onChanged }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (bedId && panelRef.current && window.matchMedia('(max-width: 1099px)').matches) panelRef.current.scrollIntoView({ block: 'nearest' });
  }, [bedId]);
  if (!board) return <div className="medios-card data-empty">Loading the beds…</div>;
  const floors = [...new Set(board.wards.map((w) => w.floor))].sort((a, b) => a - b);
  const shownFloor = floor !== null && floors.includes(floor) ? floor : (floors[0] ?? 0);
  const bed = board.beds.find((b) => b.id === bedId) ?? null;
  const ward = bed ? board.wards.find((w) => w.id === bed.wardId) : undefined;
  return (
    <div className="bagent-overview">
      <section className="medios-card bagent-card floorplan-slot">
        <div className="card-header-row">
          <h3 className="card-title">Live Bed Map</h3>
          <span className="bagent-hint">Select a bed to see it, admit to it or move its patient</span>
        </div>
        <div className="split" style={{ ...split('340px'), gap: 16, alignItems: 'start' }}>
          <FloorPlan board={board} floor={shownFloor} onFloor={onFloor} selectedId={bedId} onSelect={onBed} />
          <div ref={panelRef} className="bed-side">
            {bed && ward ? (
              <BedPanel key={bed.id} bed={bed} ward={ward} role={role} onAdmit={onAdmit} onTransfer={onTransfer} onChanged={onChanged} />
            ) : (
              <div className="medios-card bed-hint">Select a bed to see details</div>
            )}
          </div>
        </div>
      </section>
      {overview ? <AvailabilityTable rows={overview.byType} /> : <div className="medios-card data-empty">{error ?? 'Loading availability…'}</div>}
    </div>
  );
};

type FilterId = 'all' | 'admissions' | 'transfers' | 'step-downs' | 'waiting' | 'attention';

const FILTERS: { id: FilterId; label: string; filter: BedRequestFilter }[] = [
  { id: 'all', label: 'All', filter: {} },
  { id: 'admissions', label: 'Admissions', filter: { type: 'admission' } },
  { id: 'transfers', label: 'Transfers', filter: { type: 'transfer' } },
  { id: 'step-downs', label: 'Step-downs', filter: { type: 'step-down' } },
  { id: 'waiting', label: 'Waiting', filter: { state: 'waiting' } },
  { id: 'attention', label: 'Needs attention', filter: { state: 'attention' } }
];

interface RequestsTabProps {
  version: number;
  role: string;
  wards?: BoardWard[];
  filterId: FilterId;
  onFilter(id: FilterId): void;
  selectedId: string | null;
  onSelect(id: string): void;
  onChanged(): void;
  /** Shown to the roles that may admit. */
  onAdmit?: () => void;
}

/** Filter chips, the full request list with "Load more", and the selected request's decision beside it (below on narrow screens). */
const RequestsTab: React.FC<RequestsTabProps> = ({ version, role, wards, filterId, onFilter, selectedId, onSelect, onChanged, onAdmit }) => {
  const list = useBedRequests((FILTERS.find((f) => f.id === filterId) ?? FILTERS[0]).filter, version);
  const [detail, setDetail] = useState<BedRequest | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const row = list.requests.find((r) => r.id === selectedId);
  // The list row changes whenever the request does, so this refetches the full request (with its notes) on each change.
  const rowStamp = row ? `${row.state}|${row.stateSince}|${row.attempts}` : '';

  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    bedRequestService
      .get(selectedId)
      .then((r) => {
        if (!alive) return;
        setDetail(r);
        setDetailError(null);
      })
      .catch((err) => alive && setDetailError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [selectedId, version, rowStamp]);

  const select = (r: BedRequest) => {
    onSelect(r.id);
    // Stacked layout: the detail sits below the list, so bring it into view.
    if (window.matchMedia('(max-width: 1100px)').matches) {
      window.requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: 'nearest' }));
    }
  };
  const more = async () => {
    setLoadingMore(true);
    await list.loadMore();
    setLoadingMore(false);
  };
  const shown = detail && detail.id === selectedId ? detail : null;

  return (
    <div className="bagent-requests">
      <div className="bagent-toolbar">
        <div className="bagent-filters" role="group" aria-label="Filter requests">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={`chip-btn${filterId === f.id ? ' active' : ''}`} aria-pressed={filterId === f.id} onClick={() => onFilter(f.id)}>
              {f.label}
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
      <div className="split bagent-split" style={split('minmax(340px, 440px)')}>
        <section className="medios-card bagent-card">
          <div className="card-header-row">
            <h3 className="card-title">Bed requests</h3>
          </div>
          {list.loaded && list.error && (
            <p className="bagent-banner" role="alert">
              Showing the last list loaded. {list.error}
            </p>
          )}
          {list.loaded ? (
            <>
              {list.requests.length === 0 && filterId !== 'all' ? (
                <p className="data-empty">No requests match this filter.</p>
              ) : (
                <RequestQueue requests={list.requests} onOpen={select} selectedId={selectedId} />
              )}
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
        <div ref={detailRef} className="bagent-detail">
          {shown ? (
            <RequestDetail key={shown.id} request={shown} role={role} wards={wards} onChanged={onChanged} />
          ) : (
            <div className="medios-card data-empty" role={detailError ? 'alert' : undefined}>
              {selectedId ? (detailError ?? 'Loading the request…') : 'Select a request to see what the Bed Agent decided and why.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface OverviewProps {
  overview: BedOverview;
  board: BedBoard | null;
  live: boolean;
  queue: ReturnType<typeof useBedRequests>;
  onOpenRequest(r: BedRequest): void;
  onViewRequests(): void;
  onViewDischarges(): void;
  onViewAvailability(): void;
  onOpenBed(bedId: string): void;
  onSuggestion(target: SuggestionTarget): void;
  onAdmit?: () => void;
}

/** Mockup 03: five figures, then availability, the live bed map and the queue, then movements, the discharge plan and insights. */
const Overview: React.FC<OverviewProps> = ({ overview, board, live, queue, onOpenRequest, onViewRequests, onViewDischarges, onViewAvailability, onOpenBed, onSuggestion, onAdmit }) => {
  const { cards } = overview;
  return (
    <div className="bagent-overview">
      <div className="cols-5 bagent-grid">
        <StatCard icon={BedDouble} tone="green" title="Available beds" data={cards.available} />
        <StatCard icon={UsersRound} tone="purple" title="Occupied beds" data={cards.occupied} goodWhenUp={false} />
        <StatCard icon={BrushCleaning} tone="red" title="Cleaning / blocked" data={cards.cleaningBlocked} goodWhenUp={false} />
        <StatCard icon={LogOut} tone="amber" title="Expected discharges" data={cards.expectedDischarges} />
        <StatCard icon={UserRoundPlus} tone="blue" title="Expected admissions" data={cards.expectedAdmissions} />
      </div>

      <div className="bedag-grid">
        <AvailabilityTable
          rows={overview.byType}
          action={
            <button type="button" className="text-link bagent-link" onClick={onViewAvailability}>
              View all
            </button>
          }
        />
        {board ? <FloorMapCard board={board} title="Live Bed Map" onSelect={onOpenBed} /> : <div className="medios-card data-empty fmap-card">Loading the bed map…</div>}
        <RequestQueueCard
          title="Bed Requests Queue"
          requests={queue.requests}
          loaded={queue.loaded}
          error={queue.error}
          openCount={overview.openRequests}
          rows={QUEUE_ROWS}
          onOpen={onOpenRequest}
          onViewAll={onViewRequests}
          onAdmit={onAdmit}
        />
        <MovementLog compact title="Bed Transfer & Movement Log" live={live} movements={overview.movements} limit={MOVEMENT_ROWS} />
        <DischargePlan compact items={overview.dischargePlan} limit={PLAN_ROWS} onViewAll={onViewDischarges} />
        <SuggestionList suggestions={overview.suggestions} onAction={onSuggestion} />
      </div>
    </div>
  );
};
