import React from 'react';
import { BedDouble, CalendarClock, ClipboardPlus, DoorOpen, FlaskConical, Stethoscope, TimerReset, TriangleAlert } from 'lucide-react';
import type { CoordinatorEvent, ErBoard, ErOverview } from '../../types';
import { AgentFlowDiagram, type FlowNode, type FlowPulse } from '../agents/AgentFlowDiagram';

/** Which step a live ER or Bed message touched, from its summary ("ER-0001 arrived: …", "ER-0003: decision is admit"). */
function stepOf(e: CoordinatorEvent): string | null {
  if (e.from === 'bed') return 'bed';
  const s = (e.summary ?? '').toLowerCase();
  if (/^expected in|\barrived\b/.test(s)) return 'arrive';
  if (/re-triaged/.test(s)) return 'colour';
  if (/\btriaged\b/.test(s)) return 'triage';
  if (/seen by a doctor/.test(s)) return 'doctor';
  if (/decision is admit/.test(s)) return 'bed';
  if (/pathway|recorded|\bdone\b/.test(s)) return 'clocks';
  return null;
}

const waiting = (n: number) => (n ? `${n} waiting` : 'None waiting');

interface ErFlowCardProps {
  board: ErBoard | null;
  overview: ErOverview | null;
  lastEvent: CoordinatorEvent | null;
}

/**
 * The mockup's "ER Agent Workflow": the ER Agent in the centre with its steps and the agents it hands work to around
 * it. Each step carries its live count from the board; a new ER or Bed message runs a dot along the step's link.
 */
export const ErFlowCard: React.FC<ErFlowCardProps> = ({ board, overview, lastEvent }) => {
  const visits = board?.visits ?? [];
  const count = (pred: (v: (typeof visits)[number]) => boolean) => visits.filter(pred).length;
  const expected = (board?.expected ?? []).filter((x) => x.state === 'waiting').length;
  const arrivals = (overview?.performance.arrivalsByHour ?? []).reduce((a, b) => a + b, 0);
  const red = count((v) => v.colour === 'red');
  const orange = count((v) => v.colour === 'orange');
  const late = count((v) => v.overdue);

  const nodes: FlowNode[] = [
    {
      key: 'arrive',
      icon: DoorOpen,
      title: ['Patient', 'arrives'],
      short: 'Arrival',
      note: expected ? `${expected} on the way` : `${arrivals} today`,
      tip: 'Card tap, search or emergency registration; ambulances can be expected ahead',
      accent: 'var(--flow-white)',
      spot: 'top',
      flow: 'in'
    },
    {
      key: 'triage',
      icon: ClipboardPlus,
      title: ['Triage', 'assessment'],
      short: 'Triage',
      note: waiting(count((v) => v.status === 'waiting-triage')),
      tip: 'The nurse records vitals and the complaint, within 10 minutes of arrival',
      accent: 'var(--flow-blue)',
      spot: 'top-left',
      flow: 'in'
    },
    {
      key: 'colour',
      icon: TriangleAlert,
      title: ['Severity', 'colour'],
      short: 'Colour',
      note: `${red} red · ${orange} orange`,
      tip: 'Fixed rules suggest Red, Orange, Yellow or Green; the nurse confirms, and a lower colour needs a reason',
      accent: 'var(--tri-red)',
      spot: 'top-right',
      flow: 'in'
    },
    {
      key: 'lab',
      icon: FlaskConical,
      title: ['Lab tests'],
      short: 'Lab',
      note: 'Lab Agent',
      tip: 'Tests ordered from the visit go to the Lab Agent, and results come back to the ER',
      accent: 'var(--agent-lab)',
      spot: 'left',
      flow: 'both'
    },
    {
      key: 'bed',
      icon: BedDouble,
      title: ['Bed', 'allocation'],
      short: 'Bed',
      note: waiting(count((v) => v.status === 'waiting-bed')),
      tip: 'Admit hands the patient to the Bed Agent for an ICU, HDU or ward bed',
      accent: 'var(--agent-bed)',
      spot: 'right',
      flow: 'out'
    },
    {
      key: 'doctor',
      icon: Stethoscope,
      title: ['Doctor review', '& consults'],
      short: 'Doctor',
      note: waiting(count((v) => v.status === 'waiting-doctor')),
      tip: "Seen by a doctor within the colour's target; specialists are paged through the Scheduling Agent",
      accent: 'var(--flow-amber)',
      spot: 'bottom-left',
      flow: 'out'
    },
    {
      key: 'procedures',
      icon: CalendarClock,
      title: ['Procedure', 'scheduling'],
      short: 'Procedures',
      note: 'Scheduling Agent',
      tip: 'Cath lab and theatre bookings, emergencies first, through the Scheduling Agent',
      accent: 'var(--agent-scheduling)',
      spot: 'bottom',
      flow: 'both'
    },
    {
      key: 'clocks',
      icon: TimerReset,
      title: ['Pathway clocks', '& escalation'],
      short: 'Clocks',
      note: late ? `${late} past due` : 'All on time',
      tip: 'Chest pain, stroke and sepsis steps each run a clock; the Coordinator escalates a missed one',
      accent: 'var(--flow-orange)',
      spot: 'bottom-right',
      flow: 'in'
    }
  ];
  const key = lastEvent ? stepOf(lastEvent) : null;
  const pulses: FlowPulse[] = lastEvent && key ? [{ id: lastEvent.id, key }] : [];

  return (
    <section className="medios-card bagent-card er-card er-flowcard" aria-label="ER Agent workflow">
      <div className="card-header-row">
        <h3 className="card-title">ER Agent Workflow</h3>
      </div>
      {board ? (
        <AgentFlowDiagram
          hub={{ title: 'ER Agent', lines: ['Triage · Prioritise', 'Coordinate · Fast-track'], accent: 'var(--agent-er)' }}
          nodes={nodes}
          pulses={pulses}
          label={`ER workflow: ${visits.length} in the ER, ${late} past a deadline`}
        />
      ) : (
        <p className="data-empty">Loading the workflow…</p>
      )}
    </section>
  );
};
