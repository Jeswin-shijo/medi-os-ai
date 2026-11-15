import React, { useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import type { Patient } from '../../types';

export type PatientLite = Pick<Patient, 'id' | 'name' | 'uhid'>;

const MATCH_LIMIT = 6;

interface PatientPickerProps {
  patient: PatientLite | null;
  onChange(patient: PatientLite | null): void;
  /** Hides Change: the patient comes from the screen the dialog opened on. */
  locked?: boolean;
  /** The label above the box; "Patient *" (required) by default. */
  label?: string;
}

/** Search registered patients by name, UHID or phone; the chosen one shows with a Change link. */
export const PatientPicker: React.FC<PatientPickerProps> = ({ patient, onChange, locked, label = 'Patient *' }) => {
  const { patients } = useApp();
  const uid = useId();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const matches = useMemo(
    () => (q.length < 2 ? [] : patients.filter((p) => p.name.toLowerCase().includes(q) || p.uhid.toLowerCase().includes(q) || p.phone.includes(q)).slice(0, MATCH_LIMIT)),
    [patients, q]
  );
  return (
    <div>
      <label className="form-label" htmlFor={`${uid}-patient`}>
        {label}
      </label>
      {patient ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 'var(--fs-sm)' }}>
            <strong>{patient.name}</strong> · {patient.uhid}
          </span>
          {!locked && (
            <button type="button" className="text-link" onClick={() => onChange(null)}>
              Change
            </button>
          )}
        </div>
      ) : (
        <>
          <div style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: 10, top: 12, color: 'var(--text-muted)' }} aria-hidden />
            <input id={`${uid}-patient`} type="text" className="input-field" style={{ paddingLeft: 32 }} placeholder="Search by name, UHID or phone" value={query} onChange={(e) => setQuery(e.target.value)} autoComplete="off" />
          </div>
          {q.length >= 2 && (
            <ul style={{ listStyle: 'none', margin: '6px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 4 }} aria-label="Matching patients">
              {matches.length === 0 ? (
                <li style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>No registered patient matches.</li>
              ) : (
                matches.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      style={{ width: '100%', justifyContent: 'flex-start', textAlign: 'left' }}
                      onClick={() => {
                        onChange({ id: p.id, name: p.name, uhid: p.uhid });
                        setQuery('');
                      }}
                    >
                      {p.name} · {p.uhid}
                    </button>
                  </li>
                ))
              )}
            </ul>
          )}
        </>
      )}
    </div>
  );
};
