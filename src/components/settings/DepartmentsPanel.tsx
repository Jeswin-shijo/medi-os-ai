import React, { useState } from 'react';
import { ClipboardPlus, Pencil, Plus, UserPlus, X } from 'lucide-react';
import { opdService, settingsService } from '../../services';
import type { DepartmentChanges } from '../../services';
import { errorMessage } from '../../services/api';
import { useLoader } from '../../hooks/useLoader';
import { useApp } from '../../context/appContextCore';
import { clinicNow } from '../../utils/clinicDate';
import type { Department, OpDoctor, OpSession } from '../../types';
import { Field, SectionTitle, Toggle } from '../screens/SettingsScreen';
import { DoctorDialog } from './DoctorDialog';

const COLORS = ['#1E6BFF', '#EC4899', '#EF4444', '#8B5CF6', '#F43F5E', '#F59E0B', '#10B981', '#0EA5E9'];
const ICONS = ['medical-services', 'child-care', 'favorite', 'accessibility', 'pregnant-woman', 'healing'];
const ICON_LABEL: Record<string, string> = {
  'medical-services': 'Medical', 'child-care': 'Child', favorite: 'Heart', accessibility: 'Bones', 'pregnant-woman': 'Maternity', healing: 'Skin'
};
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

/** Today's sessions as "08:00-14:00, 16:00-22:00", or "No session today". */
const todayLine = (sessions: OpSession[]) => {
  const day = clinicNow().getDay();
  const todays = sessions.filter(s => s.days.includes(day)).sort((a, b) => a.start.localeCompare(b.start));
  return todays.length ? todays.map(s => `${s.start}-${s.end}`).join(', ') : 'No session today';
};

const daysLine = (sessions: OpSession[]) =>
  sessions.map(s => `${s.days.map(d => DAY_NAMES[d]).join(' ')} ${s.start}-${s.end}`).join(' · ');

interface DeptDialogProps {
  department: Department | null;
  nextOrder: number;
  onClose: () => void;
  onSaved: () => void;
}

const DepartmentDialog: React.FC<DeptDialogProps> = ({ department, nextOrder, onClose, onSaved }) => {
  const [name, setName] = useState(department?.name ?? '');
  const [letters, setLetters] = useState(department?.tokenPrefix ?? '');
  const [color, setColor] = useState(department?.color ?? COLORS[0]);
  const [icon, setIcon] = useState(department?.icon ?? ICONS[0]);
  const [active, setActive] = useState(department?.active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const code = department?.code ?? slug(name);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter the department name.');
    if (!department && !code) return setError('The name needs at least one letter or number.');
    if (!/^[A-Z0-9]{1,3}$/.test(letters)) return setError('Token letters are 1 to 3 characters, A to Z or 0 to 9.');
    setSaving(true);
    setError(null);
    try {
      if (!department) {
        await opdService.createDepartment({ code, name: name.trim(), tokenPrefix: letters, icon, color, order: nextOrder, active });
      } else {
        const changes: DepartmentChanges = {};
        if (name.trim() !== department.name) changes.name = name.trim();
        if (letters !== department.tokenPrefix) changes.tokenPrefix = letters;
        if (icon !== department.icon) changes.icon = icon;
        if (color !== department.color) changes.color = color;
        if (active !== department.active) changes.active = active;
        if (Object.keys(changes).length) await opdService.updateDepartment(department.id, changes);
      }
      onSaved();
    } catch (err) {
      setError(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h3>{department ? `Edit ${department.name}` : 'Add department'}</h3>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        <form onSubmit={submit} noValidate>
          <div className="modal-body">
            <Field label="Name">
              <input className="input-field" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. ENT" />
              <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 4 }}>
                Code: <strong style={{ fontWeight: 600 }}>{code || '-'}</strong>{department ? ' (fixed)' : ''}
              </div>
            </Field>
            <Field label="Token letters">
              <input className="input-field" maxLength={3} value={letters} onChange={e => setLetters(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} placeholder="E" style={{ width: 100 }} />
            </Field>
            <Field label="Colour">
              <div role="radiogroup" aria-label="Colour" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {COLORS.map(c => (
                  <button
                    key={c}
                    type="button"
                    role="radio"
                    aria-checked={color === c}
                    aria-label={`Colour ${c}`}
                    onClick={() => setColor(c)}
                    style={{ width: 26, height: 26, borderRadius: '50%', background: c, cursor: 'pointer', border: '2px solid var(--bg-card)', outline: color === c ? `2px solid ${c}` : '1px solid var(--border-color)', outlineOffset: 1 }}
                  />
                ))}
              </div>
            </Field>
            <Field label="Icon on the kiosk">
              <div role="radiogroup" aria-label="Icon" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {ICONS.map(i => (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={icon === i}
                    onClick={() => setIcon(i)}
                    className={icon === i ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                  >{ICON_LABEL[i] ?? i}</button>
                ))}
                {!ICONS.includes(icon) && <span className="badge-pill badge-blue">{icon}</span>}
              </div>
            </Field>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Toggle checked={active} onChange={setActive} label="Active" />
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{active ? 'Offered on the kiosk' : 'Hidden from the kiosk'}</span>
            </div>
            {error && <p className="login-error" role="alert" style={{ margin: 0 }}>{error}</p>}
          </div>
          <div className="modal-footer">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : department ? 'Save department' : 'Add department'}</button>
          </div>
        </form>
      </div>
    </div>
  );
};

type Dialog =
  | { kind: 'department'; department: Department | null }
  | { kind: 'doctor'; doctor: OpDoctor | null; departmentCode: string };

export const DepartmentsPanel: React.FC = () => {
  const { user, showToast } = useApp();
  const isAdmin = user?.role === 'admin';
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<OpDoctor[]>([]);
  const [rooms, setRooms] = useState<string[]>([]);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const { loading, reload } = useLoader(
    () => Promise.all([opdService.departments(), opdService.doctors(), settingsService.getSettings()]),
    ([d, doc, s]) => {
      setDepartments([...d].sort((a, b) => a.order - b.order));
      setDoctors(doc);
      setRooms(s.queue?.counters ?? []);
    },
    []
  );

  const done = (message: string) => {
    setDialog(null);
    showToast(message, 'success');
    reload();
  };

  return (
    <div className="medios-card" style={{ padding: '14px 18px 18px' }}>
      <SectionTitle
        icon={ClipboardPlus}
        color="var(--blue-text)"
        title="Departments & doctors"
        subtitle="The outpatient departments and doctors the reception kiosk offers"
        right={isAdmin ? <button className="btn-primary" onClick={() => setDialog({ kind: 'department', department: null })}><Plus size={15} /> Add department</button> : undefined}
      />
      <div className="divider" style={{ margin: '14px 0 16px' }} />
      {loading && departments.length === 0 ? (
        <p className="data-empty">Loading departments…</p>
      ) : departments.length === 0 ? (
        <p className="data-empty">No departments yet.{isAdmin ? ' Add the first one.' : ''}</p>
      ) : (
        <div className="cols-2" style={{ gap: 14, alignItems: 'start' }}>
          {departments.map(dept => {
            const docs = doctors.filter(d => d.departmentCode === dept.code);
            return (
              <section key={dept.id} aria-label={dept.name} style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', backgroundColor: 'var(--bg-card)', opacity: dept.active ? 1 : 0.75 }}>
                <header style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 14px', borderBottom: '1px solid var(--border-subtle)', flexWrap: 'wrap' }}>
                  <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', background: dept.color, flexShrink: 0 }} />
                  <span style={{ fontWeight: 700, fontSize: 'var(--fs-h4)', color: 'var(--text-primary)' }}>{dept.name}</span>
                  <span className="badge-pill badge-blue" title="Token letters">{dept.tokenPrefix}</span>
                  <span className={`badge-pill ${dept.active ? 'badge-green' : ''}`}>{dept.active ? 'Active' : 'Inactive'}</span>
                  <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{docs.length} {docs.length === 1 ? 'doctor' : 'doctors'}</span>
                  {isAdmin && (
                    <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                      <button className="btn-secondary btn-sm" onClick={() => setDialog({ kind: 'department', department: dept })}><Pencil size={13} /> Edit</button>
                      <button className="btn-secondary btn-sm" onClick={() => setDialog({ kind: 'doctor', doctor: null, departmentCode: dept.code })}><UserPlus size={13} /> Add doctor</button>
                    </span>
                  )}
                </header>
                {docs.length === 0 ? (
                  <p style={{ padding: '12px 14px', fontSize: 12.5, color: 'var(--text-muted)' }}>No doctors in this department.</p>
                ) : (
                  <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                    {docs.map(doc => (
                      <li key={doc.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 14px', borderTop: '1px solid var(--border-subtle)', opacity: doc.active ? 1 : 0.65 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13, color: 'var(--text-primary)' }}>{doc.name}</strong>
                            {!doc.active && <span className="badge-pill">Inactive</span>}
                          </div>
                          {doc.qualifications && <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)' }}>{doc.qualifications}</div>}
                          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)', marginTop: 3 }}>
                            ₹{doc.fee} · {doc.room} · Tokens <strong style={{ fontWeight: 600 }}>{doc.tokenPrefix}</strong>
                          </div>
                          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', marginTop: 2 }} title={daysLine(doc.sessions)}>
                            Today: {todayLine(doc.sessions)}
                          </div>
                        </div>
                        {isAdmin && (
                          <button className="icon-btn" aria-label={`Edit ${doc.name}`} onClick={() => setDialog({ kind: 'doctor', doctor: doc, departmentCode: dept.code })}>
                            <Pencil size={14} />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {dialog?.kind === 'department' && (
        <DepartmentDialog
          department={dialog.department}
          nextOrder={departments.reduce((m, d) => Math.max(m, d.order), 0) + 1}
          onClose={() => setDialog(null)}
          onSaved={() => done(dialog.department ? 'Department saved' : 'Department added')}
        />
      )}
      {dialog?.kind === 'doctor' && (
        <DoctorDialog
          doctor={dialog.doctor}
          departments={departments}
          defaultDepartment={dialog.departmentCode}
          rooms={rooms}
          onClose={() => setDialog(null)}
          onSaved={() => done(dialog.doctor ? 'Doctor saved' : 'Doctor added')}
        />
      )}
    </div>
  );
};
