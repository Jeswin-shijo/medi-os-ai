import React, { useId, useState } from 'react';
import { Plus, Trash2, UserRoundCheck } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { supportService } from '../../services';
import type { SupportContactView, SupportLanguage } from '../../types';
import { indianMobile } from '../../utils/er';
import { CONSENT_CALLS_LABEL, CONSENT_MESSAGES_LABEL, LANGUAGE_LABEL, MAX_CONTACTS, contactPhone, contactPhoneProblem, contactVia } from '../../utils/support';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from '../lab/LabDialogShell';

interface ContactConsentDialogProps {
  patientId: string;
  /** The contact record as the server holds it now. */
  contact: SupportContactView;
  onClose(): void;
  onSaved(next: SupportContactView): void;
}

interface Person {
  /** Set for a contact the server already holds. */
  id?: string;
  /** A stable key for the row while editing. */
  key: number;
  name: string;
  relation: string;
  phone: string;
}

/** Language, family contacts, who gets updates and the two consent ticks. The server's refusal shows inline. */
export const ContactConsentDialog: React.FC<ContactConsentDialogProps> = ({ patientId, contact, onClose, onSaved }) => {
  const uid = useId();
  const { user, showToast } = useApp();
  const { busy, error, setError, run } = useErAction();
  const [language, setLanguage] = useState<SupportLanguage>(contact.preferredLanguage);
  const [people, setPeople] = useState<Person[]>(() =>
    contact.contacts.map((c, i) => ({ id: c.id, key: i, name: c.name, relation: c.relation, phone: c.phone }))
  );
  const [nextKey, setNextKey] = useState(contact.contacts.length);
  /** "self", or the `key` of a contact row. */
  const [to, setTo] = useState<string>(() => {
    const at = contact.contacts.findIndex((c) => c.id === contact.updatesTo);
    return at >= 0 ? String(at) : 'self';
  });
  const [messages, setMessages] = useState(contact.consent.messages);
  const [calls, setCalls] = useState(contact.consent.calls);

  const edit = (key: number, patch: Partial<Person>) => {
    setError(null);
    setPeople((all) => all.map((p) => (p.key === key ? { ...p, ...patch } : p)));
  };
  const add = () => {
    if (people.length >= MAX_CONTACTS) return;
    setPeople((all) => [...all, { key: nextKey, name: '', relation: '', phone: '' }]);
    setNextKey((n) => n + 1);
  };
  const remove = (key: number) => {
    setError(null);
    setPeople((all) => all.filter((p) => p.key !== key));
    setTo((cur) => (cur === String(key) ? 'self' : cur));
  };

  const complete = people.every((p) => p.name.trim() && p.relation.trim() && p.phone.trim());
  // Checked the way the server checks it, so a bad number is caught before anything is sent.
  const badPhone = complete ? people.find((p) => !indianMobile(p.phone)) : undefined;
  const stored = (p: Person) => contact.contacts.find((c) => c.id === p.id)?.phone;
  const recipient = to === 'self' ? undefined : people.find((p) => String(p.key) === to);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complete || badPhone) return;
    const saved = await run('save', () =>
      supportService.saveContact(patientId, {
        preferredLanguage: language,
        // A number left as the server holds it is sent unchanged; a new or edited one as its ten digits.
        contacts: people.map((p) => ({
          ...(p.id && { id: p.id }),
          name: p.name.trim(),
          relation: p.relation.trim(),
          phone: p.phone === stored(p) ? p.phone : contactPhone(p.phone)
        })),
        // An existing contact is named by id, a new one by its place in the list.
        ...(recipient?.id ? { updatesTo: recipient.id } : recipient ? { updatesToIndex: people.indexOf(recipient) } : { updatesTo: 'self' }),
        consent: { messages, calls },
        via: contactVia(user?.role ?? '')
      })
    );
    if (!saved) return;
    showToast('Contact and consent saved', 'success');
    onSaved(saved);
    onClose();
  };

  return (
    <LabDialogShell title="Contact and consent" icon={<UserRoundCheck size={18} />} busy={busy !== null} onClose={onClose} className="sup-contact-dialog">
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body sup-new-form">
          <div>
            <label className="form-label" htmlFor={`${uid}-lang`}>
              Language
            </label>
            <select id={`${uid}-lang`} className="form-select" value={language} onChange={(e) => setLanguage(e.target.value as SupportLanguage)}>
              {(Object.keys(LANGUAGE_LABEL) as SupportLanguage[]).map((l) => (
                <option key={l} value={l}>
                  {LANGUAGE_LABEL[l]}
                </option>
              ))}
            </select>
          </div>
          <div className="sup-people">
            <span className="form-label">
              Family contacts ({people.length} of {MAX_CONTACTS})
            </span>
            {people.length === 0 && <p className="er-hint">No family contact yet.</p>}
            {people.map((p, i) => (
              <div key={p.key} className="sup-person">
                <input
                  className="input-field"
                  aria-label={`Contact ${i + 1} name`}
                  placeholder="Name"
                  maxLength={80}
                  value={p.name}
                  onChange={(e) => edit(p.key, { name: e.target.value })}
                />
                <input
                  className="input-field"
                  aria-label={`Contact ${i + 1} relation`}
                  placeholder="Relation"
                  maxLength={40}
                  value={p.relation}
                  onChange={(e) => edit(p.key, { relation: e.target.value })}
                />
                <input
                  className="input-field"
                  type="tel"
                  inputMode="tel"
                  aria-label={`Contact ${i + 1} phone`}
                  placeholder="Phone"
                  maxLength={20}
                  value={p.phone}
                  onChange={(e) => edit(p.key, { phone: e.target.value })}
                />
                <button type="button" className="btn-secondary btn-sm" aria-label={`Remove contact ${i + 1}`} onClick={() => remove(p.key)}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            ))}
            {!complete && <p className="er-field-error">Each contact needs a name, a relation and a phone number.</p>}
            {badPhone && <p className="er-field-error">{contactPhoneProblem(badPhone.name)}</p>}
            <div>
              <button type="button" className="btn-secondary btn-sm" disabled={people.length >= MAX_CONTACTS} onClick={add}>
                <Plus size={14} aria-hidden="true" /> Add a contact
              </button>
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-to`}>
              Send updates to
            </label>
            <select id={`${uid}-to`} className="form-select" value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="self">The patient (Self)</option>
              {people.map((p) => (
                <option key={p.key} value={String(p.key)}>
                  {p.relation.trim() || 'Contact'} ({p.name.trim() || 'no name yet'})
                </option>
              ))}
            </select>
          </div>
          <label className="sup-check">
            <input type="checkbox" checked={messages} onChange={(e) => setMessages(e.target.checked)} /> {CONSENT_MESSAGES_LABEL}
          </label>
          <label className="sup-check">
            <input type="checkbox" checked={calls} onChange={(e) => setCalls(e.target.checked)} /> {CONSENT_CALLS_LABEL}
          </label>
          {error && (
            <p className="er-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={!complete || !!badPhone || busy !== null}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </LabDialogShell>
  );
};
