import { createContext, useContext } from 'react';
import { ScreenId, Patient, AuthUser } from '../types';

// The context object lives apart from AppProvider (which imports the data
// services) so hot-reloading a service file doesn't create a new context identity
// and crash every consumer with "useApp must be used within an AppProvider".

export interface Toast {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info' | 'warning';
}

/** `checking` while a stored token is being verified on load. */
export type AuthStatus = 'checking' | 'signed-in' | 'signed-out';

export interface AppContextType {
  authStatus: AuthStatus;
  user: AuthUser | null;
  /** Throws ApiError on bad credentials or when the API is unreachable. */
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
  /** Applies a Settings "Session Timeout" value (e.g. "30 minutes") to the inactivity sign-out. */
  setSessionTimeout: (label: string) => void;
  activeScreen: ScreenId;
  /**
   * Opens a screen. Moving between a patient's screens (Consultation → Lab Reports) remembers where the trip began,
   * so the page can offer "Back to Consultation"; `fromNav` (the sidebar) starts afresh.
   */
  setActiveScreen: (screen: ScreenId, opts?: { fromNav?: boolean }) => void;
  /** The patient screen a trip through the patient's tabs began on; null when there is none. */
  patientOrigin: ScreenId | null;
  /** All patients, most recently updated first. */
  patients: Patient[];
  /** Reloads `patients` (and the active patient's copy) from the API. */
  refreshPatients: () => Promise<Patient[]>;
  activePatient: Patient | null;
  setActivePatient: (patient: Patient | null) => void;
  isCommandPaletteOpen: boolean;
  setIsCommandPaletteOpen: (open: boolean) => void;
  toasts: Toast[];
  showToast: (message: string, type?: Toast['type']) => void;
  /** Open critical tasks/alerts (header bell). */
  openAlertCount: number;
  setOpenAlertCount: (count: number) => void;
  /** Recounts the open critical alerts from the task list (e.g. after the Bed Agent raises one). */
  refreshAlertCount: () => Promise<void>;
  unreadMessagesCount: number;
  setUnreadMessagesCount: (count: number) => void;
  /** Opens the Bed Agent screen on one request. */
  openBedRequest: (id: string) => void;
  /** The request the Bed Agent screen should open, until it is cleared. */
  focusRequestId: string | null;
  clearFocusRequest: () => void;
  navigateToPatientScreen: (screen: ScreenId, patient: Patient) => void;
}

export const AppContext = createContext<AppContextType | undefined>(undefined);

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
