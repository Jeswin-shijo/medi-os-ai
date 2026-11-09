import React from 'react';
import { ArrowRightLeft, ChevronRight, DoorOpen, HeartCrack } from 'lucide-react';
import type { CoordinatorEvent } from '../../types';

const STEPS = ['Plan', "Doctor's order", 'Checklist', 'Ready to leave', 'Gate pass', 'Left'];

/**
 * The discharge route in one line (it wraps on a narrow screen) with the three exceptions under it. When the
 * Coordinator passes a message from Discharge, the route pulses once (280 ms); a transfer, a death or a Left without
 * discharge pulses its own tile instead (the summaries name the kind, as "Ward A • Bed 12: Ready to leave (Transfer)").
 * Nothing pulses under reduced motion.
 */
export const DischargeWorkflowDiagram: React.FC<{ lastEvent: CoordinatorEvent | null }> = ({ lastEvent }) => {
  const summary = lastEvent?.summary ?? '';
  const away = /left without discharge/i.test(summary);
  const died = !away && /\(died\)/i.test(summary);
  const transfer = !away && /\(transfer\)/i.test(summary);
  // The key restarts the one-off CSS animation on each new event.
  const pulseKey = lastEvent?.id ?? 'none';
  return (
    <div className="er-diagram">
      <ol key={`flow-${pulseKey}`} className={`er-flow${lastEvent && !away && !died && !transfer ? ' is-pulse' : ''}`} aria-label="Discharge steps">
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
      <ul className="er-linked" aria-label="Exceptions">
        <li key={`transfer-${pulseKey}`} className={`er-linked-tile sch-branch${transfer ? ' is-pulse' : ''}`}>
          <ArrowRightLeft size={16} aria-hidden="true" />
          <span className="er-linked-name">Transfer</span>
          <span className="lab-branch-note">The bill shows on the checklist but never holds a transfer; the balance stays with billing.</span>
        </li>
        <li key={`died-${pulseKey}`} className={`er-linked-tile sch-branch${died ? ' is-pulse' : ''}`}>
          <HeartCrack size={16} aria-hidden="true" />
          <span className="er-linked-name">Death</span>
          <span className="lab-branch-note">No gate pass: Body released frees the bed. The bill never holds a body.</span>
        </li>
        <li key={`away-${pulseKey}`} className={`er-linked-tile sch-branch${away ? ' is-pulse' : ''}`}>
          <DoorOpen size={16} aria-hidden="true" />
          <span className="er-linked-name">Left without discharge</span>
          <span className="lab-branch-note">A nurse records a patient who has already gone. The bed frees and the duty administrator is alerted.</span>
        </li>
      </ul>
    </div>
  );
};
