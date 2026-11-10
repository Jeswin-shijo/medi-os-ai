import React from 'react';
import { BadgePercent, BedDouble, FileText, FlaskConical, HandCoins, PiggyBank, Pill, Siren } from 'lucide-react';
import type { CoordinatorEvent, RevenueOverview } from '../../types';
import { AgentFlowDiagram, type FlowNode, type FlowPulse } from '../agents/AgentFlowDiagram';
import { formatRupees } from '../../utils/money';

/** Which step a live Revenue message touched, from its summary ("BL-0002: Payment RC-0001 received by upi (₹51,800)"). */
function stepOf(e: CoordinatorEvent): string | null {
  const s = (e.summary ?? '').toLowerCase();
  if (/refund/.test(s)) return 'refunds';
  if (/payment|receipt/.test(s)) return 'payments';
  if (/advance|deposit|top-up|estimate/.test(s)) return 'deposits';
  if (/final|settled/.test(s)) return 'final';
  if (/discount|write-off|correction|approval/.test(s)) return 'corrections';
  return null;
}

/**
 * The mockup's "Revenue Agent Workflow": charges flowing in from the other agents, and the desk's work flowing out
 * (deposits, payments, the final bill, refunds, corrections), each with today's live figure.
 */
export const RevenueFlowCard: React.FC<{ overview: RevenueOverview | null; lastEvent: CoordinatorEvent | null }> = ({ overview, lastEvent }) => {
  const cards = overview?.cards;
  const needs = overview?.needsAction ?? [];
  const count = (need: string) => needs.filter((r) => r.need === need).length;
  const nodes: FlowNode[] = [
    {
      key: 'er',
      icon: Siren,
      title: ['ER & doctor', 'charges'],
      short: 'ER',
      note: 'From the ER Agent',
      noteShort: 'ER Agent',
      tip: 'ER registration and the doctor are charged when the visit is registered and seen',
      accent: 'var(--agent-er)',
      spot: 'top-left',
      flow: 'in'
    },
    {
      key: 'lab',
      icon: FlaskConical,
      title: ['Lab & procedure', 'charges'],
      short: 'Lab',
      note: 'At collection or when done',
      noteShort: 'Lab, OT',
      tip: 'Lab tests are charged at collection; procedures when done; consults when seen',
      accent: 'var(--agent-lab)',
      spot: 'top',
      flow: 'in'
    },
    {
      key: 'pharmacy',
      icon: Pill,
      title: ['Medicine', 'charges'],
      short: 'Medicines',
      note: 'At issue',
      tip: 'Medicines are charged when the Pharmacy Agent issues them',
      accent: 'var(--agent-pharmacy)',
      spot: 'top-right',
      flow: 'in'
    },
    {
      key: 'bed',
      icon: BedDouble,
      title: ['Bed days', '& nursing'],
      short: 'Bed days',
      note: 'Per started 24 h',
      noteShort: 'Per day',
      tip: "Bed days and nursing at the ward's rate, per started 24 hours of the stay",
      accent: 'var(--agent-bed)',
      spot: 'left',
      flow: 'in'
    },
    {
      key: 'deposits',
      icon: PiggyBank,
      title: ['Deposits', '& top-ups'],
      short: 'Deposits',
      note: `${count('deposit') + count('topup')} to collect`,
      noteShort: `${count('deposit') + count('topup')} due`,
      tip: 'Reminders only: they never hold up care, and emergencies are never asked',
      accent: 'var(--flow-blue)',
      spot: 'right',
      flow: 'out'
    },
    {
      key: 'payments',
      icon: HandCoins,
      title: ['Payments', '(cash, UPI, card)'],
      short: 'Payments',
      note: `${formatRupees(cards?.collectedToday.value ?? 0)} today`,
      tip: 'Each payment gets an RC- receipt; an admin can cancel one with a reason',
      accent: 'var(--green-emerald)',
      spot: 'bottom-right',
      flow: 'out'
    },
    {
      key: 'final',
      icon: FileText,
      title: ['Final bill', '& settlement'],
      short: 'Final',
      note: `${cards?.finalWaiting.value ?? 0} waiting`,
      tip: 'Prepare shows warnings first; a bill settles at a zero balance',
      accent: 'var(--agent-revenue)',
      spot: 'bottom',
      flow: 'out'
    },
    {
      key: 'corrections',
      icon: BadgePercent,
      title: ['Corrections', '& refunds'],
      short: 'Refunds',
      note: `${cards?.refundsDue.value ?? 0} refunds due`,
      noteShort: `${cards?.refundsDue.value ?? 0} refunds`,
      tip: 'Missed charges, discounts, write-offs and refunds go to an admin through Approvals',
      accent: 'var(--red-rose)',
      spot: 'bottom-left',
      flow: 'both'
    }
  ];
  const key = lastEvent ? stepOf(lastEvent) : null;
  const pulses: FlowPulse[] = lastEvent && key ? [{ id: lastEvent.id, key: key === 'refunds' ? 'corrections' : key }] : [];
  return (
    <section className="medios-card bagent-card er-card er-flowcard revov-flow" aria-label="Revenue Agent workflow">
      <div className="card-header-row">
        <h3 className="card-title">Revenue Agent Workflow</h3>
      </div>
      {overview ? (
        <AgentFlowDiagram
          hub={{ title: 'Revenue Agent', lines: ['Charge · Collect · Bill', 'Settle · Refund'], accent: 'var(--agent-revenue)', bright: true }}
          nodes={nodes}
          pulses={pulses}
          label={`Revenue workflow: ${needs.length} bills need the desk`}
        />
      ) : (
        <p className="data-empty">Loading the workflow…</p>
      )}
    </section>
  );
};
