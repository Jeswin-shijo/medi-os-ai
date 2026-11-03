import React from 'react';
import { ChevronRight, PiggyBank, Undo2 } from 'lucide-react';
import type { CoordinatorEvent } from '../../types';

const STEPS = ['Estimate', 'Running bill', 'Final bill', 'Payment'];

/**
 * The Revenue route in one line (it wraps on a narrow screen) with the deposit and refund branches under it.
 * When the Coordinator passes a message from Revenue, the route pulses once (280 ms); a deposit message pulses the
 * deposit branch, a refund message the refund one. Nothing pulses under reduced motion.
 */
export const RevenueWorkflowDiagram: React.FC<{ lastEvent: CoordinatorEvent | null }> = ({ lastEvent }) => {
  const summary = lastEvent?.summary ?? '';
  const deposit = /deposit|top-?up/i.test(summary);
  const refund = /refund/i.test(summary);
  // The key restarts the one-off CSS animation on each new event.
  const pulseKey = lastEvent?.id ?? 'none';
  return (
    <div className="er-diagram">
      <ol key={`flow-${pulseKey}`} className={`er-flow${lastEvent && !deposit && !refund ? ' is-pulse' : ''}`} aria-label="Revenue steps">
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
        <li key={`deposit-${pulseKey}`} className={`er-linked-tile sch-branch${deposit ? ' is-pulse' : ''}`}>
          <PiggyBank size={16} aria-hidden="true" />
          <span className="er-linked-name">Deposit</span>
          <span className="lab-branch-note">An admission asks for an advance; when payments run low, a top-up is asked for. A person collects it.</span>
        </li>
        <li key={`refund-${pulseKey}`} className={`er-linked-tile sch-branch${refund ? ' is-pulse' : ''}`}>
          <Undo2 size={16} aria-hidden="true" />
          <span className="er-linked-name">Refund</span>
          <span className="lab-branch-note">When the final bill is below what was paid, an admin approves the refund and the desk pays it.</span>
        </li>
      </ul>
    </div>
  );
};
