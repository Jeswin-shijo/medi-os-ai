import {
  Activity,
  BellRing,
  CalendarCheck2,
  ClipboardCheck,
  Droplet,
  FlaskConical,
  HeartPulse,
  Home,
  NotebookPen,
  Package,
  Pill,
  RefreshCcw,
  UserRound,
  type LucideIcon
} from 'lucide-react';
import type { ScreenId } from '../../types';

export interface NurseNavItem {
  id: ScreenId;
  label: string;
  hint: string;
  icon: LucideIcon;
  /** Which dashboard count shows as the red badge. */
  badge?: 'immediate' | 'overdue' | 'openRequests';
}

/** The nurse workstation, in the order of a shift. */
export const NURSE_NAV: NurseNavItem[] = [
  { id: 'nurse-home', label: 'Nurse Dashboard', hint: 'Your ward at a glance', icon: Home },
  { id: 'nurse-patients', label: 'My Patients', hint: 'Assigned patients and care status', icon: UserRound },
  { id: 'nurse-priority', label: 'Priority Queue', hint: 'What to do next, ranked', icon: HeartPulse, badge: 'immediate' },
  { id: 'nurse-mar', label: 'Medication (MAR)', hint: 'Give and record doses', icon: Pill },
  { id: 'nurse-vitals', label: 'Vitals Monitoring', hint: 'Live vitals and early warning', icon: Activity },
  { id: 'nurse-tasks', label: 'Nursing Tasks', hint: 'Care tasks and reminders', icon: ClipboardCheck, badge: 'overdue' },
  { id: 'nurse-requests', label: 'Patient Requests', hint: 'Call bells and needs', icon: BellRing, badge: 'openRequests' },
  { id: 'nurse-lab', label: 'Lab Tracker', hint: 'Samples and results', icon: FlaskConical },
  { id: 'nurse-io', label: 'Intake & Output', hint: 'Fluid balance chart', icon: Droplet },
  { id: 'nurse-notes', label: 'Nursing Notes', hint: 'Document care', icon: NotebookPen },
  { id: 'nurse-handover', label: 'Shift Handover', hint: 'Hand over to the next shift', icon: RefreshCcw },
  { id: 'nurse-discharge', label: 'Discharge Prep', hint: 'Discharge checklists', icon: CalendarCheck2 },
  { id: 'nurse-supplies', label: 'Supplies & Equipment', hint: 'Ward store and equipment', icon: Package }
];

export const NURSE_SCREENS = new Set<ScreenId>(NURSE_NAV.map((n) => n.id));

/** Who may open the nurse workstation (as the API). */
export const canUseNursing = (role?: string) => role === 'nurse' || role === 'admin' || role === 'doctor';
