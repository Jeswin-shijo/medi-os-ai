import React from 'react';
import { BedDouble, CalendarCheck, ClipboardCheck, DoorOpen, FilePenLine, GraduationCap, IndianRupee, Pill } from 'lucide-react';
import type { CoordinatorEvent, DischargeLineKey, DischargeOverview, DischargeQueueRow } from '../../types';
import { AgentFlowDiagram, type FlowNode, type FlowPulse } from '../agents/AgentFlowDiagram';

/** Which step a live Discharge message touched, from its summary ("Ward A • Bed 12: Summary signed (Home)"). */
function stepOf(e: CoordinatorEvent): string | null {
  const s = (e.summary ?? '').toLowerCase();
  if (/summary/.test(s)) return 'summary';
  if (/ready to leave/.test(s)) return 'exit';
  if (/patient left|body released|left without/.test(s)) return 'bed';
  if (/ordered|planned|window/.test(s)) return 'order';
  return null;
}

interface DischargeFlowCardProps {
  overview: DischargeOverview | null;
  /** Unsigned summaries, for the doctor's step; null while loading. */
  toSign: number | null;
  lastEvent: CoordinatorEvent | null;
}

/**
 * The mockup's "Discharge Agent Workflow": the agent in the centre and the checklist's lines around it, each owned by a
 * person or another agent, with how many of today's and tomorrow's discharges wait on it now.
 */
export const DischargeFlowCard: React.FC<DischargeFlowCardProps> = ({ overview, toSign, lastEvent }) => {
  const rows: DischargeQueueRow[] = overview?.queue ?? [];
  const waiting = (...keys: DischargeLineKey[]) => rows.filter((r) => r.waitingKey !== null && keys.includes(r.waitingKey)).length;
  const noOrder = rows.filter((r) => !r.orderId).length;
  const ready = overview?.cards.ready.value ?? 0;
  const freeing = overview?.cards.bedsFreeingToday.value ?? 0;
  const nodes: FlowNode[] = [
    {
      key: 'order',
      icon: ClipboardCheck,
      title: ['Discharge', 'order'],
      short: 'Order',
      note: `${noOrder} with no order`,
      noteShort: `${noOrder} to order`,
      tip: "The doctor's order is the only way a patient leaves: kind, time, diagnosis, take-home medicines and follow-up",
      accent: 'var(--flow-blue)',
      spot: 'top-left',
      flow: 'in'
    },
    {
      key: 'summary',
      icon: FilePenLine,
      title: ['Doctor summary', '& signature'],
      short: 'Summary',
      note: toSign === null ? undefined : `${toSign} to sign`,
      tip: 'Drafted from the record; the doctor edits and signs it, and it lands on Documents and the Timeline',
      accent: 'var(--agent-lab)',
      spot: 'top',
      flow: 'both'
    },
    {
      key: 'take-home',
      icon: Pill,
      title: ['Take-home', 'medicines'],
      short: 'Medicines',
      note: `${waiting('take-home')} waiting`,
      tip: 'Checked and issued by the Pharmacy Agent in the two hours before leaving',
      accent: 'var(--agent-pharmacy)',
      spot: 'top-right',
      flow: 'both'
    },
    {
      key: 'bill',
      icon: IndianRupee,
      title: ['Bill', 'settled'],
      short: 'Bill',
      note: `${waiting('bill')} waiting`,
      tip: 'The Revenue Agent prepares the final bill; the gate pass waits for it to be settled',
      accent: 'var(--agent-revenue)',
      spot: 'right',
      flow: 'both'
    },
    {
      key: 'teaching',
      icon: GraduationCap,
      title: ['Teaching', '& lab results'],
      short: 'Teaching',
      note: `${waiting('teaching', 'lab')} waiting`,
      tip: 'The nurse ticks the teaching; pending lab results are reviewed or marked "Follow up later"',
      accent: 'var(--green-emerald)',
      spot: 'bottom-right',
      flow: 'in'
    },
    {
      key: 'bed',
      icon: BedDouble,
      title: ['Bed', 'release'],
      short: 'Bed',
      note: `${freeing} freeing today`,
      noteShort: `${freeing} today`,
      tip: 'When the patient leaves, the bed goes to cleaning and the Bed Agent can offer it',
      accent: 'var(--agent-bed)',
      spot: 'bottom',
      flow: 'out'
    },
    {
      key: 'follow-up',
      icon: CalendarCheck,
      title: ['Follow-up', 'appointment'],
      short: 'Follow-up',
      note: `${waiting('follow-up')} waiting`,
      tip: 'Booked by the Scheduling Agent in the first free slot of the window the doctor gave',
      accent: 'var(--agent-scheduling)',
      spot: 'bottom-left',
      flow: 'both'
    },
    {
      key: 'exit',
      icon: DoorOpen,
      title: ['Gate pass', '& exit'],
      short: 'Exit',
      note: `${ready} ready to leave`,
      noteShort: `${ready} ready`,
      tip: 'The gate pass prints once every line is done; then Patient left (or Body released)',
      accent: 'var(--flow-white)',
      spot: 'left',
      flow: 'out'
    }
  ];
  const key = lastEvent ? stepOf(lastEvent) : null;
  const pulses: FlowPulse[] = lastEvent && key ? [{ id: lastEvent.id, key }] : [];
  return (
    <section className="medios-card bagent-card er-card er-flowcard disov-flow" aria-label="Discharge Agent workflow">
      <div className="card-header-row">
        <h3 className="card-title">Discharge Agent Workflow</h3>
      </div>
      {overview ? (
        <AgentFlowDiagram
          hub={{ title: 'Discharge Agent', lines: ['Plan · Clear · Sign', 'Release bed · Follow-up'], accent: 'var(--agent-discharge)' }}
          nodes={nodes}
          pulses={pulses}
          label={`Discharge workflow: ${rows.length} leaving today or tomorrow, ${ready} ready to leave`}
        />
      ) : (
        <p className="data-empty">Loading the workflow…</p>
      )}
    </section>
  );
};
