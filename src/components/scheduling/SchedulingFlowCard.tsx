import React from 'react';
import { CalendarDays, FlaskConical, ListRestart, Scissors, Stethoscope, TriangleAlert, UsersRound } from 'lucide-react';
import type { CoordinatorEvent, SchedulingOverview } from '../../types';
import { AgentFlowDiagram, type FlowNode, type FlowPulse } from '../agents/AgentFlowDiagram';

/** Which step a live Scheduling message touched, from its summary ("PR-0001: Chest X-ray booked …", "CO-0001: … consult paged"). */
function stepOf(e: CoordinatorEvent): string | null {
  const s = (e.summary ?? '').toLowerCase();
  if (/consult/.test(s)) return 'consults';
  if (/follow-up|waitlist|offered/.test(s)) return 'waitlist';
  if (/x-ray|ct |ultrasound|scan/.test(s)) return 'imaging';
  if (/can't be booked|conflict|leave/.test(s)) return 'conflicts';
  if (/^pr-|procedure|requested|booked|started|done/.test(s)) return 'procedures';
  if (/appointment/.test(s)) return 'appointments';
  return null;
}

/** The mockup's "Schedule Optimization": the Scheduling Agent in the centre and what it books around it, with today's counts. */
export const SchedulingFlowCard: React.FC<{ overview: SchedulingOverview | null; lastEvent: CoordinatorEvent | null }> = ({ overview, lastEvent }) => {
  const rows = overview?.schedule ?? [];
  const cards = overview?.cards;
  const count = (kind: string) => rows.filter((r) => r.kind === kind).length;
  const nodes: FlowNode[] = [
    {
      key: 'appointments',
      icon: CalendarDays,
      title: ['OPD', 'appointments'],
      short: 'OPD',
      note: `${count('opd')} today`,
      tip: "Free slots follow each doctor's sessions and leave; one slot can never be booked twice",
      accent: 'var(--flow-blue)',
      spot: 'top',
      flow: 'in'
    },
    {
      key: 'roster',
      icon: UsersRound,
      title: ['Doctor & staff', 'roster'],
      short: 'Roster',
      note: 'Shifts & on call',
      noteShort: 'On duty',
      tip: 'Morning, evening and night shifts plus on call; duty titles follow the roster',
      accent: 'var(--agent-lab)',
      spot: 'top-left',
      flow: 'in'
    },
    {
      key: 'procedures',
      icon: Scissors,
      title: ['OT & procedure', 'booking'],
      short: 'OT',
      note: `${count('procedure')} today`,
      tip: 'The earliest start where the room and a full team on shift are free; emergencies go first',
      accent: 'var(--green-emerald)',
      spot: 'top-right',
      flow: 'out'
    },
    {
      key: 'consults',
      icon: Stethoscope,
      title: ['Consults', '(paged)'],
      short: 'Consults',
      note: `${cards?.openConsults.value ?? 0} open`,
      tip: "Paged to the department's on-call doctor with a clock: STAT 30, urgent 120, routine 1440 minutes",
      accent: 'var(--orange-amber)',
      spot: 'left',
      flow: 'out'
    },
    {
      key: 'imaging',
      icon: FlaskConical,
      title: ['Imaging', 'slots'],
      short: 'Imaging',
      note: `${count('imaging')} today`,
      tip: 'X-ray, CT and ultrasound rooms are booked like any other room',
      accent: 'var(--agent-lab)',
      spot: 'right',
      flow: 'out'
    },
    {
      key: 'waitlist',
      icon: ListRestart,
      title: ['Waitlist &', 'reschedule'],
      short: 'Waitlist',
      note: `${cards?.waitlist.value ?? 0} waiting`,
      tip: 'Leave, bumped cases and reschedule requests each get two offered times that a person books',
      accent: 'var(--flow-orange)',
      spot: 'bottom-right',
      flow: 'both'
    },
    {
      key: 'conflicts',
      icon: TriangleAlert,
      title: ['Conflict', 'alerts'],
      short: 'Conflicts',
      note: `${cards?.conflicts.value ?? 0} open`,
      tip: 'A double-booked doctor, a blocked room, leave, running late or a roster gap each raise one alert',
      accent: 'var(--red-rose)',
      spot: 'bottom-left',
      flow: 'out'
    }
  ];
  const key = lastEvent ? stepOf(lastEvent) : null;
  const pulses: FlowPulse[] = lastEvent && key ? [{ id: lastEvent.id, key }] : [];
  return (
    <section className="medios-card bagent-card er-card er-flowcard schov-flow" aria-label="Scheduling Agent workflow">
      <div className="card-header-row">
        <h3 className="card-title">Scheduling Agent Workflow</h3>
      </div>
      {overview ? (
        <AgentFlowDiagram
          hub={{ title: 'Scheduling Agent', lines: ['Book · Roster · Page', 'Reschedule · Resolve'], accent: 'var(--agent-scheduling)' }}
          nodes={nodes}
          pulses={pulses}
          label={`Scheduling workflow: ${rows.length} on today's schedule, ${cards?.conflicts.value ?? 0} conflicts`}
        />
      ) : (
        <p className="data-empty">Loading the workflow…</p>
      )}
    </section>
  );
};
