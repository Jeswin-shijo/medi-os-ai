import { Baby, BedDouble, Biohazard, Crown, DoorClosed, HandHeart, HeartPulse, MonitorCheck, Siren, Users, type LucideIcon } from 'lucide-react';
import type { WardType } from '../types';

/** Each kind of unit's icon and colour, as in the bed mockups (ER red, ICU and HDU blue, isolation green, maternity violet…). */
export const WARD_VISUALS: Record<WardType, { icon: LucideIcon; tone: string }> = {
  emergency: { icon: Siren, tone: 'var(--tri-red)' },
  icu: { icon: MonitorCheck, tone: 'var(--flow-blue)' },
  hdu: { icon: HeartPulse, tone: 'var(--blue-text)' },
  isolation: { icon: Biohazard, tone: 'var(--green-emerald)' },
  general: { icon: BedDouble, tone: 'var(--orange-amber)' },
  paediatric: { icon: Baby, tone: 'var(--pink-accent)' },
  maternity: { icon: HandHeart, tone: 'var(--bed-occupied)' },
  twin: { icon: Users, tone: 'var(--flow-orange)' },
  private: { icon: DoorClosed, tone: 'var(--flow-blue)' },
  deluxe: { icon: Crown, tone: 'var(--orange-amber)' }
};
