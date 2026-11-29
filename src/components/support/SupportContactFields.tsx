import React, { useId } from 'react';
import type { SupportLanguage } from '../../types';
import { CONSENT_CALLS_LABEL, CONSENT_MESSAGES_LABEL, LANGUAGE_LABEL, contactDraftProblem, type SupportContactDraft } from '../../utils/support';

interface SupportContactFieldsProps {
  value: SupportContactDraft;
  onChange(next: SupportContactDraft): void;
}

/** Language, one family contact and the two consent ticks, for Add Patient and Fill in details. All optional. */
export const SupportContactFields: React.FC<SupportContactFieldsProps> = ({ value, onChange }) => {
  const uid = useId();
  const set = (patch: Partial<SupportContactDraft>) => onChange({ ...value, ...patch });
  const problem = contactDraftProblem(value);
  const hasContact = !!(value.name.trim() || value.relation.trim() || value.phone.trim());
  return (
    <fieldset className="sup-contact-fields">
      <legend className="form-label">Family updates and consent (optional)</legend>
      <div>
        <label className="form-label" htmlFor={`${uid}-lang`}>
          Language
        </label>
        <select id={`${uid}-lang`} className="form-select" value={value.language} onChange={(e) => set({ language: e.target.value as SupportLanguage })}>
          {(Object.keys(LANGUAGE_LABEL) as SupportLanguage[]).map((l) => (
            <option key={l} value={l}>
              {LANGUAGE_LABEL[l]}
            </option>
          ))}
        </select>
      </div>
      <div className="sup-contact-row">
        <div>
          <label className="form-label" htmlFor={`${uid}-cn`}>
            Family contact name
          </label>
          <input
            id={`${uid}-cn`}
            className="input-field"
            autoComplete="off"
            maxLength={80}
            value={value.name}
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
        <div>
          <label className="form-label" htmlFor={`${uid}-cr`}>
            Relation
          </label>
          <input
            id={`${uid}-cr`}
            className="input-field"
            autoComplete="off"
            maxLength={40}
            placeholder="Wife, son…"
            value={value.relation}
            onChange={(e) => set({ relation: e.target.value })}
          />
        </div>
        <div>
          <label className="form-label" htmlFor={`${uid}-cp`}>
            Contact phone
          </label>
          <input
            id={`${uid}-cp`}
            className="input-field"
            type="tel"
            inputMode="tel"
            autoComplete="off"
            maxLength={20}
            value={value.phone}
            onChange={(e) => set({ phone: e.target.value })}
          />
        </div>
      </div>
      {problem && (
        <p className="er-field-error" role="alert">
          {problem}
        </p>
      )}
      {hasContact && (
        <label className="sup-check">
          <input type="checkbox" checked={value.toContact} onChange={(e) => set({ toContact: e.target.checked })} /> Send updates to this contact, not the
          patient
        </label>
      )}
      <label className="sup-check">
        <input type="checkbox" checked={value.messages} onChange={(e) => set({ messages: e.target.checked })} /> {CONSENT_MESSAGES_LABEL}
      </label>
      <label className="sup-check">
        <input type="checkbox" checked={value.calls} onChange={(e) => set({ calls: e.target.checked })} /> {CONSENT_CALLS_LABEL}
      </label>
    </fieldset>
  );
};
