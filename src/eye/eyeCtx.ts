import { createContext, useContext } from 'react';
import type { EyeCatalog, HospitalSettings, StaffMember } from './eyeApi';

export type EyeScreen =
  | 'dashboard'
  | 'queue'
  | 'appointments'
  | 'reception'
  | 'flow'
  | 'workup'
  | 'consult'
  | 'investigations'
  | 'surgery'
  | 'nursing'
  | 'optical'
  | 'pharmacy'
  | 'billing'
  | 'records'
  | 'recalls'
  | 'education'
  | 'camps'
  | 'stock'
  | 'reports'
  | 'insights'
  | 'settings';

export interface EyeCtx {
  screen: EyeScreen;
  /** Opens a screen; a visit or patient id opens that record on it. */
  go: (screen: EyeScreen, target?: { visitId?: string; patientId?: string }) => void;
  visitId: string | null;
  patientId: string | null;
  catalog: EyeCatalog | null;
  settings: HospitalSettings | null;
  /** Active staff (doctors first). */
  staff: StaffMember[];
  reloadSettings: () => void;
  toast: (message: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}

export const EyeContext = createContext<EyeCtx | null>(null);

export const useEye = () => {
  const c = useContext(EyeContext);
  if (!c) throw new Error('useEye must be used inside the Eye workstation');
  return c;
};

/** Doctors from the staff list, for pickers. */
export const doctorsOf = (staff: StaffMember[]) => staff.filter((s) => s.role === 'Doctor' && s.active);
