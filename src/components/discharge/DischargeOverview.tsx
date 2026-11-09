import React, { useState } from 'react';
import { BedDouble, CalendarClock, DoorOpen, ListChecks, Sparkles, Timer } from 'lucide-react';
import { dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type { CoordinatorEvent, DischargeCard, DischargeOverview as OverviewData, DischargeQueueRow, DischargeText, StatCardData } from '../../types';
import { split } from '../../utils/layout';
import { StatCard } from '../beds/StatCard';
import { DischargeChecklist } from './DischargeChecklist';
import { DischargeQueueTable } from './DischargeQueueTable';
import { DischargeWorkflowDiagram } from './DischargeWorkflowDiagram';

interface DischargeOverviewProps {
  overview: OverviewData | null;
  error: string | null;
  lastEvent: CoordinatorEvent | null;
  /** useDischarge's eventVersion: the checklist panel reloads when it changes (not after the page's own reload). */
  version: number;
  role: string;
  onRetry(): void;
  /** After a change of this person's own (from the panel): reload the overview. */
  onChanged(): void;
  selectedPlanId: string | null;
  onSelect(planId: string): void;
  panelRef: React.RefObject<HTMLElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}

/** A card the API may give with no value yet (Order to leaving while nobody has left today) as StatCard's data. */
const cardData = (card: DischargeCard): StatCardData => ({ ...card, value: card.value ?? 0 });

/** The Overview tab: the five cards, "Today and tomorrow" with the checklist panel beside it, the workflow and the day summary. */
export const DischargeOverview: React.FC<DischargeOverviewProps> = ({ overview, error, lastEvent, version, role, onRetry, onChanged, selectedPlanId, onSelect, panelRef, headingRef }) => {
  const cards = overview?.cards;
  const selectedRow = overview?.queue.find((r) => r.planId === selectedPlanId) ?? null;
  return (
    <div className="bagent-overview dis-body">
      {error && overview && (
        <p className="bagent-banner" role="alert">
          Showing the last figures loaded. {error}
        </p>
      )}
      {cards ? (
        <div className="cols-5 bagent-grid">
          <StatCard icon={CalendarClock} tone="blue" title="Due today" data={cardData(cards.dueToday)} />
          <StatCard icon={ListChecks} tone="amber" title="Clearing" data={cardData(cards.clearing)} goodWhenUp={false} />
          <StatCard icon={DoorOpen} tone="green" title="Ready to leave" data={cardData(cards.ready)} />
          <StatCard
            icon={Timer}
            tone="purple"
            title="Order to leaving"
            data={cardData(cards.orderToLeaving)}
            goodWhenUp={false}
            display={cards.orderToLeaving.value === null ? '—' : undefined}
            unit="min"
          />
          <StatCard icon={BedDouble} tone="slate" title="Beds freeing today" data={cardData(cards.bedsFreeingToday)} />
        </div>
      ) : (
        // The first-load error shows once, in the queue below.
        !error && <div className="medios-card data-empty">Loading the discharges…</div>
      )}

      <div className="split er-split" style={split('minmax(320px, 400px)')}>
        <DischargeQueueTable
          rows={overview?.queue ?? null}
          error={error}
          onRetry={onRetry}
          selectedId={selectedPlanId}
          onSelect={(r) => onSelect(r.planId)}
          title="Today and tomorrow"
          hint="Longest waiting first"
          empty="Nobody is due to leave today or tomorrow."
        />
        <ChecklistCard planId={selectedPlanId} row={selectedRow} role={role} version={version} panelRef={panelRef} headingRef={headingRef} onChanged={onChanged} />
      </div>

      <div className="cols-2 bagent-grid er-lower">
        <section className="medios-card bagent-card er-side" aria-label="Workflow">
          <div className="card-header-row">
            <h3 className="card-title">Discharge workflow</h3>
          </div>
          <DischargeWorkflowDiagram lastEvent={lastEvent} />
        </section>
        <DaySummaryCard />
      </div>
    </div>
  );
};

interface ChecklistCardProps {
  planId: string | null;
  /** The plan's row in the list beside it, so the header shows at once. */
  row: DischargeQueueRow | null;
  role: string;
  version: number;
  panelRef: React.RefObject<HTMLElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
  onChanged(): void;
}

/** The card beside a list of plans (the Overview and the Queue tab): the chosen plan's checklist panel. */
export const ChecklistCard: React.FC<ChecklistCardProps> = ({ planId, row, role, version, panelRef, headingRef, onChanged }) => (
  <section ref={panelRef} className="medios-card er-panel" aria-label="Discharge checklist">
    {planId ? (
      <DischargeChecklist key={planId} planId={planId} row={row} role={role} version={version} headingRef={headingRef} onChanged={onChanged} />
    ) : (
      <>
        <h3 className="card-title">Checklist</h3>
        <p className="data-empty">Select a patient to see the discharge checklist.</p>
      </>
    )}
  </section>
);

/** "Summarise today": the AI writes it from counts only (due, clearing, ready, left, the average against the target). */
const DaySummaryCard: React.FC = () => {
  const [result, setResult] = useState<DischargeText | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await dischargeService.daySummary());
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="medios-card bagent-card er-side" aria-label="Day summary">
      <div className="card-header-row">
        <h3 className="card-title">Day summary</h3>
      </div>
      {result ? (
        <p className="sch-summary" aria-live="polite">
          <strong>Today.</strong> {result.text} {result.sample && <span className="status-pill sm purple">SAMPLE</span>}
        </p>
      ) : (
        <p className="data-empty">Summarise today&apos;s discharges in plain words. The AI sees counts only: no names, beds or notes.</p>
      )}
      {error && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
      <div className="sch-summary-actions">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => void run()}>
          <Sparkles size={15} aria-hidden="true" />
          {busy ? 'Working…' : 'Summarise today'}
        </button>
      </div>
    </section>
  );
};
