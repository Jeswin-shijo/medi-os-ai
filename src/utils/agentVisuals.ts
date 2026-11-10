import { BedDouble, Bot, BriefcaseMedical, CalendarDays, Coins, DoorOpen, FlaskConical, Headset, Pill, type LucideIcon } from 'lucide-react';
import type { AgentKey } from '../types';

/** Each agent's icon, its neon hue (an index.css --agent-* token) and its full name, shared by every agent page. */
export const AGENT_VISUALS: Record<AgentKey, { icon: LucideIcon; accent: string; title: string }> = {
  coordinator: { icon: Bot, accent: 'var(--agent-coordinator)', title: 'Coordinator Agent' },
  er: { icon: BriefcaseMedical, accent: 'var(--agent-er)', title: 'ER Agent' },
  bed: { icon: BedDouble, accent: 'var(--agent-bed)', title: 'Bed Agent' },
  lab: { icon: FlaskConical, accent: 'var(--agent-lab)', title: 'Lab Agent' },
  pharmacy: { icon: Pill, accent: 'var(--agent-pharmacy)', title: 'Pharmacy Agent' },
  discharge: { icon: DoorOpen, accent: 'var(--agent-discharge)', title: 'Discharge Agent' },
  scheduling: { icon: CalendarDays, accent: 'var(--agent-scheduling)', title: 'Scheduling Agent' },
  revenue: { icon: Coins, accent: 'var(--agent-revenue)', title: 'Revenue Agent' },
  'patient-support': { icon: Headset, accent: 'var(--agent-support)', title: 'Patient Support Agent' }
};

const fallback = AGENT_VISUALS.coordinator;
export const agentVisual = (key: string) => AGENT_VISUALS[key as AgentKey] ?? fallback;
