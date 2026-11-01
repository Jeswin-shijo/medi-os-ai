import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { opdService } from '../../services';
import type { OpDoctorChanges } from '../../services';
import { errorMessage } from '../../services/api';
import type { Department, OpDoctor, OpSession } from '../../types';
import { useApp } from '../../context/appContextCore';
import { Field, Select, Toggle } from '../screens/SettingsScreen';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const NEW_SESSION: OpSession = { days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '13:00' };

interface Props {
  /** The doctor being edited; null adds a new one. */
  doctor: OpDoctor | null;
  departments: Department[];
  /** Department a new doctor starts in. */
  defaultDepartment: string;
  rooms: string[];
  onClose: () => void;
  onSaved: (doctor: OpDoctor) => void;
}

const sameSessions = (a: OpSession[], b: OpSession[]) => JSON.stringify(a) === JSON.stringify(b);

export const DoctorDialog: React.FC<Props> = ({ doctor, departments, defaultDepartment, rooms, onClose, onSaved }) => {
  const { setActiveScreen } = useApp();
  const [name, setName] = useState(doctor?.name ?? '');
  const [qualifications, setQualifications] = useState(doctor?.qualifications ?? '');
  const [departmentCode, setDepartmentCode] = useState(doctor?.departmentCode ?? defaultDepartment);
  const [fee, setFee] = useState(String(doctor?.fee ?? 300));
  const [room, setRoom] = useState(doctor?.room ?? rooms[0] ?? '');
  const [tokenPrefix, setTokenPrefix] = useState(doctor?.tokenPrefix ?? '');
  const [prefixTouched, setPrefixTouched] = useState(false);
  const [avg, setAvg] = useState(String(doctor?.avgConsultMinutes ?? 10));
  const [active, setActive] = useState(doctor?.active ?? true);
  const [sessions, setSessions] = useState<OpSession[]>(doctor?.sessions ?? [{ ...NEW_SESSION }]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // A new doctor gets the next free token letters of the department, until the admin types their own.
  useEffect(() => {
    if (doctor || prefixTouched || !departmentCode) return;
    let current = true;
    opdService.suggestPrefix(departmentCode).then(r => current && setTokenPrefix(r.tokenPrefix)).catch(() => undefined);
    return () => { current = false; };
  }, [doctor, departmentCode, prefixTouched]);

  const setSession = (i: number, patch: Partial<OpSession>) =>
    setSessions(list => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  const toggleDay = (i: number, day: number) =>
    setSession(i, { days: sessions[i].days.includes(day) ? sessions[i].days.filter(d => d !== day) : [...sessions[i].days, day].sort() });

  const roomOptions = [...(room && !rooms.includes(room) ? [room] : []), ...rooms];

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const feeNum = Number(fee);
    const avgNum = Number(avg);
    if (!name.trim()) return setError('Enter the doctor\'s name.');
    if (fee.trim() === '' || !Number.isInteger(feeNum) || feeNum < 0 || feeNum > 100000) return setError('Fee must be a whole number of rupees, up to 1,00,000.');
    if (avg.trim() === '' || !Number.isInteger(avgNum) || avgNum < 3 || avgNum > 60) return setError('Average consultation must be 3 to 60 minutes.');
    if (!room) return setError('Choose a room. Add rooms in Token Queue settings first.');
    if (!/^[A-Z0-9]{1,3}$/.test(tokenPrefix)) return setError('Token letters are 1 to 3 characters, A to Z or 0 to 9.');
    if (sessions.some(s => s.days.length === 0)) return setError('Pick at least one day for every session, or remove the session.');
    if (active && sessions.length === 0) return setError('Add at least one OP session, or switch the doctor off.');
    setSaving(true);
    setError(null);
    try {
      let saved: OpDoctor;
      if (!doctor) {
        saved = await opdService.createDoctor({
          name: name.trim(), qualifications: qualifications.trim(), departmentCode, fee: feeNum, room, tokenPrefix,
          sessions, avgConsultMinutes: avgNum, active
        });
      } else {
        // Only what changed: a deactivation must go through even if the room has since left the queue rooms.
        const changes: OpDoctorChanges = {};
        if (name.trim() !== doctor.name) changes.name = name.trim();
        if (qualifications.trim() !== doctor.qualifications) changes.qualifications = qualifications.trim();
        if (departmentCode !== doctor.departmentCode) changes.departmentCode = departmentCode;
        if (feeNum !== doctor.fee) changes.fee = feeNum;
        if (room !== doctor.room) changes.room = room;
        if (tokenPrefix !== doctor.tokenPrefix) changes.tokenPrefix = tokenPrefix;
        if (avgNum !== doctor.avgConsultMinutes) changes.avgConsultMinutes = avgNum;
        if (active !== doctor.active) changes.active = active;
        if (!sameSessions(sessions, doctor.sessions)) changes.sessions = sessions;
        saved = Object.keys(changes).length ? await opdService.updateDoctor(doctor.id, changes) : doctor;
      }
      onSaved(saved);
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  const id = (s: string) => `doc-${s}`;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 620 }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{doctor ? `Edit ${doctor.name}` : 'Add doctor'}</h3>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        <form onSubmit={submit} noValidate>
          <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
            <div className="cols-2" style={{ gap: 12 }}>
              <Field label="Name">
                <input id={id('name')} className="input-field" value={name} onChange={e => setName(e.target.value)} placeholder="Dr. Name" />
              </Field>
              <Field label="Qualifications">
                <input className="input-field" value={qualifications} onChange={e => setQualifications(e.target.value)} placeholder="MBBS, MD" />
              </Field>
              <Field label="Department">
                <Select value={departmentCode} onChange={setDepartmentCode} options={departments.map(d => ({ value: d.code, label: d.name }))} />
              </Field>
              <Field label="Fee (₹)">
                <input className="input-field" inputMode="numeric" value={fee} onChange={e => setFee(e.target.value.replace(/\D/g, ''))} />
              </Field>
              <Field label="Room">
                {roomOptions.length > 0 ? (
                  <Select value={room} onChange={setRoom} options={roomOptions} />
                ) : (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', minHeight: 32, display: 'flex', alignItems: 'center' }}>No rooms yet</div>
                )}
                <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
                  Rooms come from Token Queue settings. <button type="button" onClick={() => { onClose(); setActiveScreen('queue'); }} style={{ color: 'var(--blue-text)', background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit', textDecoration: 'underline' }}>Add rooms in Token Queue settings</button>
                </div>
              </Field>
              <Field label="Token letters">
                <input className="input-field" maxLength={3} value={tokenPrefix} onChange={e => { setPrefixTouched(true); setTokenPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')); }} placeholder="G2" />
              </Field>
              <Field label="Average consultation (minutes)">
                <input className="input-field" inputMode="numeric" value={avg} onChange={e => setAvg(e.target.value.replace(/\D/g, ''))} />
              </Field>
              <Field label="Active">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, height: 32 }}>
                  <Toggle checked={active} onChange={setActive} label="Active" />
                  <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{active ? 'Offered on the kiosk' : 'Hidden from the kiosk'}</span>
                </div>
              </Field>
            </div>

            <div style={{ marginTop: 6 }}>
              <div className="form-label" style={{ marginBottom: 6 }}>Sessions</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {sessions.length === 0 && <p style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No sessions: patients cannot be booked for this doctor.</p>}
                {sessions.map((s, i) => (
                  <div key={i} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, padding: 8, border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', backgroundColor: 'var(--bg-subtle)' }}>
                    <div role="group" aria-label={`Days for session ${i + 1}`} style={{ display: 'flex', gap: 4 }}>
                      {DAYS.map((d, day) => {
                        const on = s.days.includes(day);
                        return (
                          <button
                            key={d}
                            type="button"
                            aria-pressed={on}
                            onClick={() => toggleDay(i, day)}
                            style={{
                              width: 34, height: 28, fontSize: 11.5, fontWeight: 600, cursor: 'pointer',
                              borderRadius: 'var(--radius-sm)',
                              border: `1px solid ${on ? 'var(--blue-text)' : 'var(--border-color)'}`,
                              background: on ? 'var(--blue-text)' : 'var(--bg-card)',
                              color: on ? '#fff' : 'var(--text-secondary)'
                            }}
                          >{d}</button>
                        );
                      })}
                    </div>
                    <input type="time" className="input-field" aria-label={`Start of session ${i + 1}`} style={{ width: 110, height: 28 }} value={s.start} onChange={e => setSession(i, { start: e.target.value })} />
                    <span style={{ color: 'var(--text-muted)' }}>to</span>
                    <input type="time" className="input-field" aria-label={`End of session ${i + 1}`} style={{ width: 110, height: 28 }} value={s.end} onChange={e => setSession(i, { end: e.target.value })} />
                    <button type="button" className="icon-btn" aria-label={`Remove session ${i + 1}`} style={{ marginLeft: 'auto' }} onClick={() => setSessions(list => list.filter((_, k) => k !== i))}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" className="btn-secondary btn-sm" style={{ marginTop: 8 }} onClick={() => setSessions(list => [...list, { ...NEW_SESSION, start: '17:00', end: '21:00' }])}>
                <Plus size={14} /> Add session
              </button>
            </div>

            {error && <p className="login-error" role="alert" style={{ margin: '12px 0 0' }}>{error}</p>}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : doctor ? 'Save doctor' : 'Add doctor'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};
