import React from 'react';
import { Boxes, Database, FileText, MessageCircleQuestion, Pill, ShieldCheck, UserCheck } from 'lucide-react';
import type { CoordinatorEvent, PharmacyLineView, PharmacyOrderView, PharmacyOverview } from '../../types';
import { matchesOrderFilter } from '../../utils/pharmacy';
import { AgentFlowDiagram, type FlowNode, type FlowPulse } from '../agents/AgentFlowDiagram';

/** Which step a live Pharmacy message touched, from its summary ("MO-0001: Paracetamol 500 mg to check (ROUTINE)"). */
function stepOf(e: CoordinatorEvent): string | null {
  const s = (e.summary ?? '').toLowerCase();
  if (/query/.test(s)) return 'clarify';
  if (/issued/.test(s)) return 'inventory';
  if (/ready to issue/.test(s)) return 'issue';
  if (/approved|rejected|stopped|checked/.test(s)) return 'pharmacist';
  if (/to check/.test(s)) return 'checks';
  if (/ordered|cancelled/.test(s)) return 'intake';
  return null;
}

const n = (v: number | null | undefined) => v ?? 0;

interface PharmacyFlowCardProps {
  overview: PharmacyOverview | null;
  orders: PharmacyOrderView[] | null;
  check: PharmacyLineView[] | null;
  issue: PharmacyLineView[] | null;
  queries: PharmacyLineView[] | null;
  lastEvent: CoordinatorEvent | null;
}

/** The mockup's "Pharmacy Agent Workflow": the agent in the centre and a medicine's route around it, each step with its live count. */
export const PharmacyFlowCard: React.FC<PharmacyFlowCardProps> = ({ overview, orders, check, issue, queries, lastEvent }) => {
  const cards = overview?.cards;
  const flagged = (orders ?? []).filter((o) => matchesOrderFilter(o, 'flagged')).length;
  const nodes: FlowNode[] = [
    {
      key: 'intake',
      icon: FileText,
      title: ['Prescription', 'intake'],
      short: 'Orders',
      note: `${n(cards?.ordersToday.value)} today`,
      noteShort: `${n(cards?.ordersToday.value)} today`,
      tip: 'Doctors order from the Pharmacy Agent, Patients or the ER; a prescription saved for an OPD patient arrives here too',
      accent: 'var(--flow-blue)',
      spot: 'top-left',
      flow: 'in'
    },
    {
      key: 'checks',
      icon: ShieldCheck,
      title: ['Safety', 'checks'],
      short: 'Checks',
      note: orders ? `${flagged} with a red flag` : undefined,
      noteShort: orders ? `${flagged} red` : undefined,
      tip: 'Allergy, clashes, the same medicine twice, dose limits, kidney function and children are checked as the order is placed',
      accent: 'var(--green-emerald)',
      spot: 'top',
      flow: 'in'
    },
    {
      key: 'stock',
      icon: Database,
      title: ['Stock', 'check'],
      short: 'Stock',
      note: `${n(cards?.lowStock.value)} low`,
      tip: 'Batches with expiry dates: the oldest expiry is issued first, and the other store is offered when one is empty',
      accent: 'var(--flow-blue)',
      spot: 'top-right',
      flow: 'both'
    },
    {
      key: 'pharmacist',
      icon: UserCheck,
      title: ['Pharmacist', 'verification'],
      short: 'Verify',
      note: check ? `${check.length} to check` : undefined,
      noteShort: check ? `${check.length} waiting` : undefined,
      tip: 'The pharmacist approves, queries the doctor or rejects; approving past a red flag needs a written reason',
      accent: 'var(--agent-lab)',
      spot: 'left',
      flow: 'out'
    },
    {
      key: 'issue',
      icon: Pill,
      title: ['Dispensing', '& issue'],
      short: 'Issue',
      note: issue ? `${issue.length} to issue` : undefined,
      noteShort: issue ? `${issue.length} waiting` : undefined,
      tip: 'Issued from the ER or Main store; a USB scanner types the batch number',
      accent: 'var(--orange-amber)',
      spot: 'right',
      flow: 'out'
    },
    {
      key: 'clarify',
      icon: MessageCircleQuestion,
      title: ['Clarification', '(doctor)'],
      short: 'Queries',
      note: queries ? `${queries.length} open` : undefined,
      tip: 'A query asks the doctor to change, keep or cancel; it closes only when answered',
      accent: 'var(--pink-accent)',
      spot: 'bottom-left',
      flow: 'both'
    },
    {
      key: 'inventory',
      icon: Boxes,
      title: ['Inventory', 'update'],
      short: 'Inventory',
      note: `${n(cards?.issuedToday.value)} issued today`,
      noteShort: `${n(cards?.issuedToday.value)} today`,
      tip: 'Every issue, receipt and adjustment is a stock movement; low stock raises an alert in Tasks & Alerts',
      accent: 'var(--blue-text)',
      spot: 'bottom',
      flow: 'out'
    }
  ];
  const key = lastEvent ? stepOf(lastEvent) : null;
  const pulses: FlowPulse[] = lastEvent && key ? [{ id: lastEvent.id, key }] : [];
  return (
    <section className="medios-card bagent-card er-card er-flowcard phov-flow" aria-label="Pharmacy Agent workflow">
      <div className="card-header-row">
        <h3 className="card-title">Pharmacy Agent Workflow</h3>
      </div>
      {overview ? (
        <AgentFlowDiagram
          hub={{ title: 'Pharmacy Agent', lines: ['Check · Verify · Issue', 'Stock · Queries'], accent: 'var(--agent-pharmacy)' }}
          nodes={nodes}
          pulses={pulses}
          label={`Pharmacy workflow: ${check?.length ?? 0} to check, ${issue?.length ?? 0} to issue, ${queries?.length ?? 0} open queries`}
        />
      ) : (
        <p className="data-empty">Loading the workflow…</p>
      )}
    </section>
  );
};
