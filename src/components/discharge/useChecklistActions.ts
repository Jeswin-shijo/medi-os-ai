import { useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { dischargeService, revenueService } from '../../services';
import type { DischargeDetail, DischargeGatePass, DischargeOrderView, DischargePlanView } from '../../types';
import { printGatePass, printHeader } from '../../utils/dischargePrint';
import { PHARMACY_TAB_KEY } from '../../utils/pharmacy';
import { stageRevenueBill } from '../../utils/revenue';
import type { useErAction } from '../er/useErAction';

interface ChecklistActionsInput {
  /** The panel's action runner (one action at a time, its refusal kept). */
  run: ReturnType<typeof useErAction>['run'];
  /** Names the action pressed, so its refusal shows in the section that holds its button. */
  setErrorAt(name: string): void;
  /** Show a DischargeDetail the panel read, and refresh the queue and the cards. */
  apply(detail: DischargeDetail): void;
  /** Read the panel again under its load counter: `next` is null when a newer load or answer landed meanwhile. */
  reread(): Promise<{ next: DischargeDetail | null; failed: boolean }>;
  /** Load the panel again the usual way (after a re-read that failed). */
  reload(): void;
}

/**
 * The checklist panel's print and navigation glue (Task 16 review M5): Print gate pass, Open bill, Open in Pharmacy and
 * Open Follow-ups. The panel keeps its state and dialogs; these only print, or leave for another agent's page.
 */
export function useChecklistActions({ run, setErrorAt, apply, reread, reload }: ChecklistActionsInput) {
  const { setActiveScreen } = useApp();
  /** The gate pass this person printed last: the panel shows its money line as it was printed (the detail has none). */
  const [lastPass, setLastPass] = useState<DischargeGatePass | null>(null);

  /** A re-read of the panel shown: its answer, or, should the read have failed, the panel loaded again the usual way. */
  const show = (read: { next: DischargeDetail | null; failed: boolean }) => {
    if (read.next) apply(read.next);
    else if (read.failed) reload();
  };

  /**
   * Print gate pass (or a REPRINT). One press, one print: the header lookup, the print and the panel's re-read all run
   * inside the action's lock, so the button stays off until the panel shows the pass (Task 16 review M3). The route
   * answers with what it prints, not the panel, so the panel is read again under its load counter; should that fail,
   * the panel loads again the usual way. The pass is issued once the route answers, so a print that fails after it
   * still re-reads the panel (Patient left turns on) before its error shows (W-M3).
   */
  const printPass = async (order: DischargeOrderView) => {
    setErrorAt('print');
    const printed = await run('print', async () => {
      const view = await dischargeService.gatePass(order.id);
      setLastPass(view);
      let failure: unknown = null;
      try {
        printGatePass({ ...view, header: await printHeader(view.header) });
      } catch (err) {
        failure = err;
      }
      const read = await reread();
      if (failure === null) return read;
      show(read);
      throw new Error(`Gate pass ${view.number} was issued, but the print did not open. Press Reprint gate pass to try again.`);
    });
    if (printed) show(printed);
  };

  /** Open bill (admin, front desk): the stay's admission bill on Revenue's Running bills, the one still open first. */
  const openBill = async (plan: DischargePlanView) => {
    setErrorAt('bill');
    const billId = await run('bill', async () => {
      try {
        const bills = await revenueService.bills({ kind: 'admission', q: plan.patient.uhid });
        const stay = bills.filter((b) => b.admission === plan.admissionId);
        return (stay.find((b) => b.state !== 'settled') ?? stay[0])?._id ?? null;
      } catch {
        // Running bills opens with no bill chosen; the desk can search there.
        return null;
      }
    });
    if (billId === undefined) return;
    stageRevenueBill(billId);
    setActiveScreen('revenue-agent');
  };

  /** Open in Pharmacy: the To issue tab, where the take-home medicines wait. */
  const openPharmacy = () => {
    try {
      sessionStorage.setItem(PHARMACY_TAB_KEY, 'to-issue');
    } catch {
      // The Pharmacy Agent opens on its last tab instead.
    }
    setActiveScreen('pharmacy-agent');
  };

  /** Open Follow-ups: where a follow-up Scheduling no longer has booked shows, and a new one is ordered. */
  const openFollowUps = () => setActiveScreen('follow-ups');

  return { lastPass, printPass, openBill, openPharmacy, openFollowUps };
}
