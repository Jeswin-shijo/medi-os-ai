import React, { useCallback, useState } from 'react';
import { TestTube2 } from 'lucide-react';
import { nursingService } from '../../services/nursing';
import { useNurseAction } from '../../hooks/useNursing';
import { useApp } from '../../context/appContextCore';
import { errorMessage } from '../../services/api';
import type { DoseRow, WardTask } from '../../types/nursing';
import { LabDialogShell } from '../lab/LabDialogShell';
import { AdministerDialog, RecordVitalsDialog } from './NurseDialogs';

type Dialog = null | { kind: 'vitals'; task: WardTask } | { kind: 'dose'; dose: DoseRow } | { kind: 'sample'; task: WardTask };

/**
 * Runs a task from any nurse list the way its kind needs: vitals open the vitals form, a dose opens the MAR record,
 * a sample is collected (by its number), a request is attended or resolved, and a stored task is completed.
 */
export function useTaskRunner() {
  const { showToast } = useApp();
  const { busy, run } = useNurseAction();
  const [dialog, setDialog] = useState<Dialog>(null);

  const open = useCallback(
    async (t: WardTask) => {
      if (t.action === 'record-vitals') return setDialog({ kind: 'vitals', task: t });
      if (t.action === 'collect-sample') return setDialog({ kind: 'sample', task: t });
      if (t.action === 'administer') {
        try {
          const d = await nursingService.patient(t.uhid);
          const dose = d.doses.find((x) => x.key === t.doseKey);
          if (!dose) return showToast('That dose was already recorded.', 'info');
          setDialog({ kind: 'dose', dose });
        } catch (err) {
          showToast(errorMessage(err), 'error');
        }
        return;
      }
      if (t.id.startsWith('request:')) {
        const id = t.id.slice('request:'.length);
        return void run(t.id, () => nursingService.requestAction(id, { action: t.status === 'in-progress' ? 'resolve' : 'respond' }), t.status === 'in-progress' ? 'Request resolved' : 'You are attending this request');
      }
      if (t.status === 'pending') return void run(t.id, () => nursingService.taskAction(t.id, { action: 'start' }), 'Task started');
      return void run(t.id, () => nursingService.taskAction(t.id, { action: 'complete' }), 'Task completed');
    },
    [run, showToast]
  );

  const complete = useCallback((t: WardTask) => run(t.id, () => nursingService.taskAction(t.id, { action: 'complete' }), 'Task completed'), [run]);
  const snooze = useCallback((t: WardTask) => run(t.id, () => nursingService.taskAction(t.id, { action: 'snooze', minutes: 15 }), 'Snoozed for 15 min'), [run]);

  const dialogs = (
    <>
      {dialog?.kind === 'vitals' && (
        <RecordVitalsDialog patients={[{ uhid: dialog.task.uhid, name: dialog.task.patientName, bedShort: dialog.task.bedShort }]} uhid={dialog.task.uhid} onClose={() => setDialog(null)} />
      )}
      {dialog?.kind === 'dose' && <AdministerDialog dose={dialog.dose} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'sample' && <CollectSampleDialog task={dialog.task} onClose={() => setDialog(null)} />}
    </>
  );

  /** The button text for a task. */
  const verb = (t: WardTask) =>
    t.action === 'record-vitals'
      ? 'Record'
      : t.action === 'administer'
        ? 'Administer'
        : t.action === 'collect-sample'
          ? 'Collect'
          : t.id.startsWith('request:')
            ? t.status === 'in-progress'
              ? 'Resolve'
              : 'Respond'
            : t.status === 'pending'
              ? 'Start'
              : 'Complete';

  return { open, complete, snooze, busy, dialogs, verb };
}

const CollectSampleDialog: React.FC<{ task: WardTask; onClose: () => void }> = ({ task, onClose }) => {
  const { busy, run } = useNurseAction();
  const [checked, setChecked] = useState(false);
  const submit = async () => {
    const ok = await run('collect', () => nursingService.collectSample(task.sampleNumber!), `Sample ${task.sampleNumber} collected`);
    if (ok) onClose();
  };
  return (
    <LabDialogShell title="Collect sample" icon={<TestTube2 size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <div className="modal-body">
        <div className="nr-dose-head">
          <div>
            <strong>{task.sampleNumber}</strong>
            <div className="nr-muted">{task.detail}</div>
          </div>
          <div className="nr-dose-who">
            <b>{task.patientName}</b>
            <span>
              {task.bedShort} · {task.uhid}
            </span>
          </div>
        </div>
        <label className="nr-check">
          <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
          Patient identity checked against the tube label; sample labelled at the bedside
        </label>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
        <button type="button" className="btn-primary" onClick={() => void submit()} disabled={!checked || busy !== null}>{busy ? 'Saving…' : 'Mark collected'}</button>
      </div>
    </LabDialogShell>
  );
};
