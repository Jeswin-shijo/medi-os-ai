import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Scissors, Siren, Stethoscope } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import { useCoordinatorStream } from '../../hooks/useCoordinator';
import type { CoordinatorEvent, Patient, SchedulingConsult, SchedulingProcedure } from '../../types';
import { displayTime } from '../../utils/clinicDate';
import { CONSULT_STATUS_LABEL, PRIORITY_LABEL, PRIORITY_TONE, PROCEDURE_STATUS_LABEL, canClinicalScheduling, canReadScheduling, followUpToast } from '../../utils/scheduling';
import { ActivateCathLabDialog } from './ActivateCathLabDialog';
import { BookProcedureDialog } from './BookProcedureDialog';
import { OrderFollowUpDialog } from './OrderFollowUpDialog';
import { RequestConsultDialog } from './RequestConsultDialog';

type FixedPatient = Pick<Patient, 'id' | 'name' | 'uhid'>;
type Dialog = 'consult' | 'procedure' | 'cath' | 'followup' | null;

interface Props {
  patientId: string;
  /** Only requests made at or after this time (an ER visit's arrival). */
  since?: string;
  patient?: FixedPatient;
  title?: string;
}

const consultTone = (c: SchedulingConsult) => (c.status === 'seen' ? 'green' : c.status === 'accepted' ? 'blue' : c.status === 'cancelled' ? 'gray' : 'orange');
const procTone = (p: SchedulingProcedure) => (p.status === 'done' ? 'green' : p.status === 'in-progress' || p.status === 'booked' ? 'blue' : p.status === 'cancelled' ? 'gray' : 'orange');

/** A patient's consults and procedures, with the four ordering actions. Refreshes on Scheduling events. */
export const PatientSchedule: React.FC<Props> = ({ patientId, since, patient, title = 'Consults & procedures' }) => {
  const { user, showToast } = useApp();
  const role = user?.role ?? '';
  const [consults, setConsults] = useState<SchedulingConsult[] | null>(null);
  const [procedures, setProcedures] = useState<SchedulingProcedure[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [events, setEvents] = useState(0);
  const [manual, setManual] = useState(0);

  const onEvent = useCallback((e: CoordinatorEvent) => {
    if (e.from === 'scheduling') setEvents((n) => n + 1);
  }, []);
  const { sync } = useCoordinatorStream({ onEvent });
  const version = sync + events + manual;

  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(
      () => {
        Promise.all([schedulingService.consults(), schedulingService.procedures()])
          .then(([c, p]) => {
            if (!alive) return;
            const keep = (at: string | null | undefined) => !since || !at || Date.parse(at) >= Date.parse(since);
            setConsults(c.filter((x) => x.patientId === patientId && keep(x.requestedAt)));
            setProcedures(p.filter((x) => x.patientId === patientId && keep(x.createdAt)));
            setError(null);
          })
          .catch((err) => alive && setError(errorMessage(err)));
      },
      version === 0 ? 0 : 300
    );
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [patientId, since, version]);

  const retry = () => {
    setError(null);
    setManual((n) => n + 1);
  };
  const refresh = () => setManual((n) => n + 1);
  const close = () => setDialog(null);

  if (!canReadScheduling(role)) return null;
  const canOrder = !!patient && canClinicalScheduling(role);
  const loaded = consults !== null && procedures !== null;
  const empty = loaded && consults.length === 0 && procedures.length === 0;

  return (
    <section className="er-section" aria-label={title}>
      <div className="er-section-head" style={{ flexWrap: 'wrap', gap: 6 }}>
        <h4 className="er-section-title">{title}</h4>
        {canOrder && (
          <span className="er-push" style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog('consult')}>
              <Stethoscope size={13} aria-hidden="true" /> Request consult
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog('procedure')}>
              <Scissors size={13} aria-hidden="true" /> Book procedure
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog('cath')}>
              <Siren size={13} aria-hidden="true" /> Activate cath lab
            </button>
            <button type="button" className="btn-secondary btn-sm" onClick={() => setDialog('followup')}>
              <CalendarClock size={13} aria-hidden="true" /> Order follow-up
            </button>
          </span>
        )}
      </div>
      {!loaded ? (
        <p className="er-hint" role={error ? 'alert' : undefined}>
          {error ?? 'Loading consults and procedures…'}
          {error && (
            <>
              {' '}
              <button type="button" className="btn-secondary btn-sm" onClick={retry}>
                Try again
              </button>
            </>
          )}
        </p>
      ) : empty ? (
        <p className="er-hint">No consults or procedures{since ? ' for this visit' : ''}.</p>
      ) : (
        <ul className="lpt-list">
          {consults.map((c) => (
            <li key={c.id} className="lpt-row">
              <span className="lpt-name">
                {c.department} consult
                <span className="er-hint lpt-dose"> {c.number}</span>
              </span>
              <span className="lpt-tags">
                <span className={`status-pill sm ${PRIORITY_TONE[c.priority]}`}>{PRIORITY_LABEL[c.priority]}</span>
                <span className={`status-pill sm ${consultTone(c)}`}>{CONSULT_STATUS_LABEL[c.status]}</span>
              </span>
              {c.status === 'paged' && c.pagedTo && <span className="er-hint lpt-time">Paged {c.pagedTo.name}</span>}
              {c.status === 'seen' && c.seenAt && <span className="er-hint lpt-time">Seen {displayTime(new Date(c.seenAt))}</span>}
            </li>
          ))}
          {procedures.map((p) => (
            <li key={p.id} className="lpt-row">
              <span className="lpt-name">
                {p.procedureName}
                <span className="er-hint lpt-dose"> {p.number}</span>
              </span>
              <span className="lpt-tags">
                <span className={`status-pill sm ${PRIORITY_TONE[p.priority]}`}>{PRIORITY_LABEL[p.priority]}</span>
                <span className={`status-pill sm ${procTone(p)}`}>{PROCEDURE_STATUS_LABEL[p.status]}</span>
              </span>
              {p.start && p.roomName && (
                <span className="er-hint lpt-time">
                  {p.roomName} · {displayTime(new Date(p.start))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && loaded && (
        <p className="er-error" role="alert">
          {error}
        </p>
      )}
      {dialog === 'consult' && patient && (
        <RequestConsultDialog
          initialPatient={patient}
          lockPatient
          onClose={close}
          onDone={(c) => {
            showToast(`${c.number} requested: ${c.pagedTo ? `paged ${c.pagedTo.name}` : 'paged'}`);
            refresh();
          }}
        />
      )}
      {dialog === 'procedure' && patient && (
        <BookProcedureDialog
          initialPatient={patient}
          lockPatient
          onClose={close}
          onDone={(p, testsNote) => {
            showToast(testsNote ? `${p.number} booked. ${testsNote}` : `${p.number} requested: ${p.procedureName}`);
            refresh();
          }}
        />
      )}
      {dialog === 'cath' && patient && (
        <ActivateCathLabDialog
          initialPatient={patient}
          lockPatient
          onClose={close}
          onDone={(p) => {
            showToast(`Cath lab activated: ${p.number}`);
            refresh();
          }}
        />
      )}
      {dialog === 'followup' && patient && (
        <OrderFollowUpDialog
          initialPatient={patient}
          lockPatient
          onClose={close}
          onDone={(r) => {
            showToast(followUpToast(r));
            refresh();
          }}
        />
      )}
    </section>
  );
};
