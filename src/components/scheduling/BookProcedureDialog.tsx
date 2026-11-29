import React, { useEffect, useId, useState } from 'react';
import { Scissors } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { labAgentService, schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { LabCatalogue, SchedulingCatalogue, SchedulingPriority, SchedulingProcedure } from '../../types';
import { isoDay } from '../../utils/clinicDate';
import { canOrderLab } from '../../utils/lab';
import { PRIORITY_LABEL } from '../../utils/scheduling';
import { LabDialogShell } from '../lab/LabDialogShell';
import { useErAction } from '../er/useErAction';
import { PatientPicker, type PatientLite } from './PatientPicker';

interface BookProcedureDialogProps {
  initialPatient?: PatientLite;
  /** The patient cannot be changed (opened from a patient's own screen). */
  lockPatient?: boolean;
  onClose(): void;
  /** After the request is saved; `testsNote` says what happened to the pre-procedure tests, if they were asked for. */
  onDone(procedure: SchedulingProcedure, testsNote: string | null): void;
}

const PRIORITIES: SchedulingPriority[] = ['routine', 'urgent', 'stat'];

/** Request a procedure; the planner picks the room and team. Optionally orders the procedure's pre-tests in Lab. */
export const BookProcedureDialog: React.FC<BookProcedureDialogProps> = ({ initialPatient, lockPatient, onClose, onDone }) => {
  const { user } = useApp();
  const uid = useId();
  const { busy, error, setError, run } = useErAction();
  const [catalogue, setCatalogue] = useState<SchedulingCatalogue | null>(null);
  const [labCat, setLabCat] = useState<LabCatalogue | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [patient, setPatient] = useState<PatientLite | null>(initialPatient ?? null);
  const [procedure, setProcedure] = useState('');
  const [priority, setPriority] = useState<SchedulingPriority>('routine');
  const [earliest, setEarliest] = useState('');
  const [note, setNote] = useState('');
  const [alsoOrder, setAlsoOrder] = useState(false);
  const canLab = canOrderLab(user?.role ?? '');

  useEffect(() => {
    let alive = true;
    schedulingService
      .catalogue()
      .then((c) => {
        if (!alive) return;
        setCatalogue(c);
        setLoadError(null);
      })
      .catch((err) => alive && setLoadError(errorMessage(err)));
    if (canLab) labAgentService.catalogue().then((c) => alive && setLabCat(c)).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [tries, canLab]);

  const chosen = catalogue?.procedures.find((p) => p.key === procedure) ?? null;
  const preTests = chosen?.preTests ?? [];
  const testLabel = (key: string) => labCat?.tests.find((t) => t.key === key)?.label ?? key;
  const offerTests = canLab && preTests.length > 0;
  const ready = !!patient && !!chosen;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!patient || !chosen) return;
    const done = await run('save', async () => {
      const proc = await schedulingService.requestProcedure({
        patientId: patient.id,
        procedure: chosen.key,
        priority,
        ...(earliest ? { earliest } : {}),
        ...(note.trim() ? { note: note.trim() } : {})
      });
      let testsNote: string | null = null;
      if (alsoOrder && offerTests) {
        try {
          await labAgentService.order({ patientId: patient.id, tests: preTests, priority, note: `Pre-procedure: ${chosen.name} ${proc.number}` });
          testsNote = `Tests ordered: ${preTests.map(testLabel).join(', ')}`;
        } catch (err) {
          testsNote = `Booked ${proc.number}; the tests could not be ordered: ${errorMessage(err)}`;
        }
      }
      return { proc, testsNote };
    });
    if (done) {
      onDone(done.proc, done.testsNote);
      onClose();
    }
  };

  return (
    <LabDialogShell title="Book procedure" icon={<Scissors size={18} />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="modal-body" style={{ overflowY: 'auto' }}>
          {loadError ? (
            <div role="alert" className="data-empty">
              <p>{loadError}</p>
              <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
                Try again
              </button>
            </div>
          ) : !catalogue ? (
            <p className="data-empty" role="status">
              Loading procedures…
            </p>
          ) : (
            <>
              <PatientPicker patient={patient} onChange={setPatient} locked={lockPatient && !!initialPatient} />
              <div>
                <label className="form-label" htmlFor={`${uid}-proc`}>
                  Procedure *
                </label>
                <select
                  id={`${uid}-proc`}
                  className="form-select"
                  value={procedure}
                  onChange={(e) => {
                    setProcedure(e.target.value);
                    setAlsoOrder(false);
                    setError(null);
                  }}
                >
                  <option value="" disabled>
                    Choose a procedure
                  </option>
                  {catalogue.procedures.map((p) => (
                    <option key={p.key} value={p.key}>
                      {p.name} · {p.minutes} min
                    </option>
                  ))}
                </select>
              </div>
              <div className="cols-2" style={{ gap: 12 }}>
                <div>
                  <span className="form-label" id={`${uid}-prio`}>
                    Priority *
                  </span>
                  <div role="radiogroup" aria-labelledby={`${uid}-prio`} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {PRIORITIES.map((p) => (
                      <button key={p} type="button" role="radio" aria-checked={priority === p} className={`chip-btn${priority === p ? ' active' : ''}`} onClick={() => setPriority(p)}>
                        {PRIORITY_LABEL[p]}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="form-label" htmlFor={`${uid}-earliest`}>
                    Earliest day
                  </label>
                  <input id={`${uid}-earliest`} type="date" className="input-field" min={isoDay()} value={earliest} onChange={(e) => setEarliest(e.target.value)} />
                </div>
              </div>
              {priority === 'stat' && (
                <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)' }}>STAT starts as soon as a room is free. The team is paged, and a planned case may move to the waitlist.</p>
              )}
              <div>
                <label className="form-label" htmlFor={`${uid}-note`}>
                  Note
                </label>
                <input id={`${uid}-note`} type="text" className="input-field" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Chest pain, ST changes" />
              </div>
              {offerTests && (
                <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 'var(--fs-sm)' }}>
                  <input type="checkbox" checked={alsoOrder} onChange={(e) => setAlsoOrder(e.target.checked)} style={{ marginTop: 3 }} />
                  <span>
                    <strong>Also order the pre-procedure tests</strong>
                    <span className="er-sub lab-block">{preTests.map(testLabel).join(', ')}</span>
                  </span>
                </label>
              )}
              {error && (
                <p role="alert" style={{ fontSize: 'var(--fs-sm)', color: 'var(--red-dark)' }}>
                  {error}
                </p>
              )}
            </>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!ready || busy !== null}>
            {busy ? 'Booking…' : 'Book procedure'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
