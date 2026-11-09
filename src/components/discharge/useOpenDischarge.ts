import { useCallback } from 'react';
import { useApp } from '../../context/appContextCore';
import { stageDischargePlan } from '../../utils/discharge';

/**
 * "Open discharge" from another screen (Beds & Rooms, Patients, Tasks & Alerts): the Discharge Agent opens on its
 * Overview, with this plan's checklist open when its id is known.
 */
export function useOpenDischarge(): (planId?: string | null) => void {
  const { setActiveScreen } = useApp();
  return useCallback(
    (planId?: string | null) => {
      stageDischargePlan(planId);
      setActiveScreen('discharge-agent');
    },
    [setActiveScreen]
  );
}
