import { useCallback } from 'react';
import { useApp } from '../../context/appContextCore';
import { stageDischargePlan } from '../../utils/discharge';

/**
 * "Open discharge" from another screen (Beds & Rooms, Patients, Tasks & Alerts): the Discharge Agent opens on its
 * Overview, with this plan's checklist open when its id is known, else the checklist of the row holding this order.
 */
export function useOpenDischarge(): (planId?: string | null, orderId?: string | null) => void {
  const { setActiveScreen } = useApp();
  return useCallback(
    (planId?: string | null, orderId?: string | null) => {
      stageDischargePlan(planId, orderId);
      setActiveScreen('discharge-agent');
    },
    [setActiveScreen]
  );
}
