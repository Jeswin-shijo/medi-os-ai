import React from 'react';
import { House, LogOut } from 'lucide-react';
import { leavingAt } from '../../utils/discharge';

/** The Pharmacy tag on a take-home order or line: medicines the patient takes home at discharge. */
export const TakeHomeTag: React.FC<{ className?: string }> = ({ className }) => (
  <span className={`status-pill sm blue${className ? ` ${className}` : ''}`} data-tip="Medicines for the patient to take home at discharge">
    <House size={11} aria-hidden="true" /> Take-home
  </span>
);

/** "Leaving ~10:30 AM": the discharge order's planned leaving time (clinic clock), shown as it is and never counted down. */
export const LeavingTime: React.FC<{ at: string; className?: string }> = ({ at, className }) => (
  <span className={`ph-due${className ? ` ${className}` : ''}`}>
    <LogOut size={12} aria-hidden="true" />
    Leaving {leavingAt(at)}
  </span>
);
