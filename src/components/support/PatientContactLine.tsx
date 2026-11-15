import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SupportContactView } from '../../types';
import { LANGUAGE_LABEL, canReadSupport } from '../../utils/support';
import { ContactConsentDialog } from './ContactConsentDialog';

const tick = (on: boolean): string => (on ? '✓' : '✗');

/** One line in a patient's overview: language, who gets updates, the two consent ticks, and Edit. Hidden for pharmacist and lab. */
export const PatientContactLine: React.FC<{ patientId: string; boxStyle?: React.CSSProperties }> = ({ patientId, boxStyle }) => {
  const { user } = useApp();
  const allowed = canReadSupport(user?.role ?? '');
  /** The record is kept with the patient it was read for, so a new patient shows "Loading" without a reset in the effect. */
  const [read, setRead] = useState<{ patientId: string; contact?: SupportContactView; error?: string } | null>(null);
  const current = read?.patientId === patientId ? read : null;
  const contact = current?.contact ?? null;
  const error = current?.error ?? null;
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    supportService
      .contact(patientId)
      .then((c) => alive && setRead({ patientId, contact: c }))
      .catch((err) => alive && setRead({ patientId, error: errorMessage(err) }));
    return () => {
      alive = false;
    };
  }, [patientId, allowed]);

  if (!allowed) return null;
  const who = !contact
    ? ''
    : contact.updatesTo && contact.updatesTo !== 'self'
      ? (() => {
          const c = contact.contacts.find((x) => x.id === contact.updatesTo);
          return c ? `${c.relation} (${c.name})` : 'Self';
        })()
      : 'Self';
  const none = contact && !contact.consent.messages && !contact.consent.calls;
  return (
    <div className="sup-contact-line" style={boxStyle}>
      <MessageCircle size={14} color="var(--agent-support)" aria-hidden="true" />
      {error ? (
        <span className="er-hint" role="alert">
          Contact and consent could not be loaded: {error}
        </span>
      ) : !contact ? (
        <span className="er-hint">Loading contact and consent…</span>
      ) : (
        <>
          <span className="sup-contact-text">
            {LANGUAGE_LABEL[contact.preferredLanguage]} · Updates to {who}
            {none ? (
              <> · No consent recorded</>
            ) : (
              <>
                {' '}
                · Messages {tick(contact.consent.messages)} · Check-up calls {tick(contact.consent.calls)}
              </>
            )}
          </span>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(true)}>
            Edit
          </button>
        </>
      )}
      {editing && contact && (
        <ContactConsentDialog patientId={patientId} contact={contact} onClose={() => setEditing(false)} onSaved={(c) => setRead({ patientId, contact: c })} />
      )}
    </div>
  );
};
