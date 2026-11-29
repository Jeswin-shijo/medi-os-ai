import React, { useEffect, useId, useRef, useState } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { patientService, supportService } from '../../services';
import type { SupportChannel, SupportTicketDetail, SupportTicketType } from '../../types';
import { PLACEHOLDER_REFUSAL, hasPlaceholder, TEXT_MAX, TICKET_TYPES, TICKET_TYPE_LABEL } from '../../utils/support';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';
import { PatientPicker, type PatientLite } from '../scheduling/PatientPicker';
import { FaqSearch } from './FaqSearch';

const NAME_MAX = 80;
const PHONE_MAX = 20;

interface NewInquiryDialogProps {
  /** The patient the dialog opened on (the Patients screen); the picker is locked to them. */
  patientId?: string;
  onClose(): void;
  /** The new ticket as the server now holds it. */
  onDone(ticket: SupportTicketDetail): void;
}

/**
 * Take an inquiry at the desk or on the phone. The patient is optional (a caller may not be registered); when chosen,
 * the caller is the patient, or the family contact that updates go to. "Answered on the spot" files the ticket as
 * resolved, with the answer given. Hospital facts sit beside the question, so the answer can be read out or used.
 */
export const NewInquiryDialog: React.FC<NewInquiryDialogProps> = ({ patientId, onClose, onDone }) => {
  const uid = useId();
  const { patients } = useApp();
  const { busy, error, run } = useErAction();
  const [patient, setPatient] = useState<PatientLite | null>(() => {
    const p = patientId ? patients.find((x) => x.id === patientId) : undefined;
    return p ? { id: p.id, name: p.name, uhid: p.uhid } : null;
  });
  const [callerName, setCallerName] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const [contactNote, setContactNote] = useState<string | null>(null);
  const [how, setHow] = useState<SupportChannel>('desk');
  const [ticketType, setTicketType] = useState<SupportTicketType>('appointment');
  const [question, setQuestion] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [onSpot, setOnSpot] = useState(false);
  const [resolution, setResolution] = useState('');
  /** Each patient choice takes a number, so a slow contact lookup for a patient no longer chosen is dropped. */
  const pick = useRef(0);

  /** The caller starts as the patient; when updates go to a family contact, as that person (name and number). */
  const choose = (next: PatientLite | null, own?: { name: string; phone: string }) => {
    setPatient(next);
    const mine = ++pick.current;
    setContactNote(null);
    if (!next) return;
    const full = own ?? patients.find((x) => x.id === next.id);
    setCallerName(full?.name ?? next.name);
    setCallerPhone(full?.phone ?? '');
    supportService
      .contact(next.id)
      .then((c) => {
        if (pick.current !== mine) return;
        const who = c.updatesTo && c.updatesTo !== 'self' ? c.contacts.find((x) => x.id === c.updatesTo) : undefined;
        if (who) {
          setCallerName(who.name);
          setCallerPhone(who.phone);
          setContactNote(`Filled in from the family contact for updates (${who.relation}).`);
        }
      })
      .catch(() => {
        // The patient's own name and number stay.
      });
  };

  // Opened on a patient (the Patients screen): the same prefill, with the patient fetched when the list does not hold them yet.
  useEffect(() => {
    if (!patientId) return;
    const known = patients.find((x) => x.id === patientId);
    if (known) {
      choose({ id: known.id, name: known.name, uhid: known.uhid });
      return;
    }
    let alive = true;
    patientService
      .getPatientById(patientId)
      .then((p) => alive && choose({ id: p.id, name: p.name, uhid: p.uhid }, { name: p.name, phone: p.phone }))
      .catch(() => {
        // No patient: the picker stays open (not locked) and the caller types the name.
      });
    return () => {
      alive = false;
    };
    // Once, for the patient the dialog opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId]);

  const nameOk = callerName.trim().length > 0;
  const questionOk = question.trim().length > 0;
  const resolutionOk = !onSpot || resolution.trim().length > 0;
  const rawResolution = onSpot && hasPlaceholder(resolution);
  const ready = nameOk && questionOk && resolutionOk && !rawResolution;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const done = await run('open', async () => {
      const made = await supportService.openTicket({
        patientId: patient?.id,
        callerName: callerName.trim(),
        callerPhone: callerPhone.trim() || undefined,
        ticketType,
        question: question.trim(),
        urgent: urgent || undefined,
        onTheSpot: onSpot || undefined,
        resolution: onSpot ? resolution.trim() : undefined,
        channel: how
      });
      // The create answers with the row; the detail adds the notes (and, for later callers, the call).
      try {
        return await supportService.ticket(made.id);
      } catch {
        return { ...made, notes: [], transcript: [] } as SupportTicketDetail;
      }
    });
    if (!done) return;
    onDone(done);
    onClose();
  };

  return (
    <LabDialogShell title="New inquiry" icon={<MessageSquarePlus size={18} />} busy={busy !== null} onClose={onClose} className="sup-dialog">
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body sup-new-grid">
          <div className="sup-new-form">
            <PatientPicker patient={patient} onChange={choose} locked={!!patientId && !!patient} label="Patient (optional)" />
            <p className="er-hint">Leave the patient out when the caller is not registered.</p>
            <div className="cols-2">
              <div>
                <label className="form-label" htmlFor={`${uid}-name`}>
                  Caller name *
                </label>
                <input
                  id={`${uid}-name`}
                  type="text"
                  className="input-field"
                  maxLength={NAME_MAX}
                  value={callerName}
                  onChange={(e) => setCallerName(e.target.value)}
                  aria-invalid={!nameOk}
                />
              </div>
              <div>
                <label className="form-label" htmlFor={`${uid}-phone`}>
                  Caller phone
                </label>
                <input
                  id={`${uid}-phone`}
                  type="tel"
                  className="input-field"
                  maxLength={PHONE_MAX}
                  value={callerPhone}
                  onChange={(e) => setCallerPhone(e.target.value)}
                  inputMode="tel"
                />
              </div>
            </div>
            {contactNote && <p className="er-hint">{contactNote}</p>}
            <div className="cols-2">
              <div>
                <label className="form-label" htmlFor={`${uid}-how`}>
                  How
                </label>
                <select id={`${uid}-how`} className="input-field" value={how} onChange={(e) => setHow(e.target.value as SupportChannel)}>
                  <option value="desk">At the desk</option>
                  <option value="phone">By phone</option>
                </select>
              </div>
              <div>
                <label className="form-label" htmlFor={`${uid}-type`}>
                  Type
                </label>
                <select id={`${uid}-type`} className="input-field" value={ticketType} onChange={(e) => setTicketType(e.target.value as SupportTicketType)}>
                  {TICKET_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {TICKET_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-q`}>
                Question *
              </label>
              <textarea
                id={`${uid}-q`}
                className="input-field sup-text"
                rows={3}
                maxLength={TEXT_MAX}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                aria-invalid={!questionOk}
              />
              <span className="er-hint">
                {question.length} / {TEXT_MAX}
              </span>
            </div>
            <label className="sup-check">
              <input type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} /> Urgent
              <span className="er-hint"> (raises an alert at once and is due in minutes, not hours)</span>
            </label>
            <label className="sup-check">
              <input type="checkbox" checked={onSpot} onChange={(e) => setOnSpot(e.target.checked)} /> Answered on the spot
              <span className="er-hint"> (the ticket is filed as resolved)</span>
            </label>
            {onSpot && (
              <div>
                <label className="form-label" htmlFor={`${uid}-res`}>
                  Answer given *
                </label>
                <textarea
                  id={`${uid}-res`}
                  className="input-field sup-text"
                  rows={3}
                  maxLength={TEXT_MAX}
                  value={resolution}
                  onChange={(e) => setResolution(e.target.value)}
                  aria-invalid={!resolutionOk}
                />
                <span className="er-hint">
                  {resolution.length} / {TEXT_MAX}
                </span>
                {rawResolution && (
                  <p className="er-error" role="alert">
                    {PLACEHOLDER_REFUSAL}
                  </p>
                )}
              </div>
            )}
            {error && (
              <p className="er-error" role="alert">
                {error}
              </p>
            )}
          </div>
          <div className="sup-new-faq">
            <FaqSearch onUse={onSpot ? setResolution : undefined} />
            {!onSpot && <p className="er-hint">Tick &ldquo;Answered on the spot&rdquo; to use an answer as the resolution.</p>}
          </div>
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!ready || busy !== null}>
            {busy ? 'Saving…' : onSpot ? 'File as resolved' : 'Open ticket'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
