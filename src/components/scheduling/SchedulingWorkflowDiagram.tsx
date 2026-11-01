import React from 'react';
import { ChevronRight, Hourglass, UserRoundCheck } from 'lucide-react';
import type { CoordinatorEvent } from '../../types';

const STEPS = ['Request', 'Rules book', 'Team paged', 'Procedure'];

/**
 * The Scheduling route in one line (it wraps on a narrow screen) with the consult and waitlist branches under it.
 * When the Coordinator passes a message from Scheduling, the route pulses once (280 ms); a consult message pulses
 * the consult branch, a waitlist message the waitlist one. Nothing pulses under reduced motion.
 */
export const SchedulingWorkflowDiagram: React.FC<{ lastEvent: CoordinatorEvent | null }> = ({ lastEvent }) => {
  const summary = lastEvent?.summary ?? '';
  const consult = /consult|CO-\d/i.test(summary);
  const waitlist = /waitlist|wait list/i.test(summary);
  // The key restarts the one-off CSS animation on each new event.
  const pulseKey = lastEvent?.id ?? 'none';
  return (
    <div className="er-diagram">
      <ol key={`flow-${pulseKey}`} className={`er-flow${lastEvent && !consult && !waitlist ? ' is-pulse' : ''}`} aria-label="Scheduling steps">
        {STEPS.map((s, i) => (
          <li key={s} className="er-flow-step">
            <span className="er-flow-n" aria-hidden="true">
              {i + 1}
            </span>
            {s}
            {i < STEPS.length - 1 && <ChevronRight size={14} className="er-flow-arrow" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      <ul className="er-linked" aria-label="Branches">
        <li key={`consult-${pulseKey}`} className={`er-linked-tile sch-branch${consult ? ' is-pulse' : ''}`}>
          <UserRoundCheck size={16} aria-hidden="true" />
          <span className="er-linked-name">Consult</span>
          <span className="lab-branch-note">The on-call doctor of the department is paged and has a clock to see the patient.</span>
        </li>
        <li key={`wait-${pulseKey}`} className={`er-linked-tile sch-branch${waitlist ? ' is-pulse' : ''}`}>
          <Hourglass size={16} aria-hidden="true" />
          <span className="er-linked-name">Waitlist</span>
          <span className="lab-branch-note">When a doctor, room or team is not free, the agent offers new times. A person books one.</span>
        </li>
      </ul>
    </div>
  );
};
