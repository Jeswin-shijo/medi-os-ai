import React, { useEffect, useState } from 'react';
import { Building2, Cpu, DoorOpen, Plus, Save, UserCog } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, type Equipment, type HospitalSettings, type StaffMember } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { Avatar, Panel, Tabs } from '../eyeKit';

type Tab = 'hospital' | 'staff' | 'rooms';
const ROLES = ['Doctor', 'Optometrist', 'Counsellor', 'Nurse', 'Pharmacist', 'Optician', 'Receptionist'];
const EQ_TONE: Record<Equipment['status'], string> = { available: 'green', 'in-use': 'blue', maintenance: 'orange' };

export const EyeSettingsScreen: React.FC = () => {
  const { toast, settings, staff, reloadSettings } = useEye();
  const [tab, setTab] = useState<Tab>('hospital');
  const [s, setS] = useState<HospitalSettings | null>(settings);
  const [newStaff, setNewStaff] = useState({ name: '', role: 'Doctor', qualification: '', department: '', room: '', branch: '', timings: '' });
  const [newRoom, setNewRoom] = useState({ name: '', type: 'Consultation', capacity: '1' });
  const [newEq, setNewEq] = useState({ name: '', kind: '', room: '' });
  useEffect(() => setS(settings), [settings]);
  if (!s) return <div className="eye-empty">Loading…</div>;

  const save = async (patch: Partial<HospitalSettings>, msg = 'Settings saved') => {
    try {
      const x = await eyeApi.updateSettings(patch);
      setS(x);
      reloadSettings();
      toast(msg, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const list = (v: string) => v.split('\n').map((x) => x.trim()).filter(Boolean);

  return (
    <div className="eye-stack">
      <Tabs<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { id: 'hospital', label: 'Hospital' },
          { id: 'staff', label: `Doctors & staff (${staff.length})` },
          { id: 'rooms', label: 'Rooms & equipment' }
        ]}
      />

      {tab === 'hospital' && (
        <Panel title="Hospital profile" icon={Building2}>
          <div className="eye-form">
            {(
              [
                ['hospitalName', 'Hospital name'],
                ['productName', 'Workstation name (sidebar)'],
                ['tagline', 'Tagline'],
                ['accreditation', 'Accreditation'],
                ['phone', 'Phone'],
                ['address', 'Address']
              ] as [keyof HospitalSettings, string][]
            ).map(([k, l]) => (
              <div key={k} className="eye-field">
                <label htmlFor={`st-${k}`}>{l}</label>
                <input id={`st-${k}`} className="eye-input" value={String(s[k] ?? '')} onChange={(e) => setS({ ...s, [k]: e.target.value })} />
              </div>
            ))}
            <div className="eye-field">
              <label htmlFor="st-wait">Waiting-time target (minutes)</label>
              <input id="st-wait" className="eye-input" type="number" min={5} max={240} value={s.waitTargetMinutes} onChange={(e) => setS({ ...s, waitTargetMinutes: Number(e.target.value) || 30 })} />
            </div>
            <div className="eye-field">
              <label htmlFor="st-br">Branches (one per line)</label>
              <textarea id="st-br" className="eye-textarea" value={s.branches.join('\n')} onChange={(e) => setS({ ...s, branches: list(e.target.value) })} />
            </div>
            <div className="eye-field">
              <label htmlFor="st-dep">Departments / specialty clinics (one per line)</label>
              <textarea id="st-dep" className="eye-textarea" style={{ minHeight: 200 }} value={s.departments.join('\n')} onChange={(e) => setS({ ...s, departments: list(e.target.value) })} />
            </div>
            <div className="eye-field">
              <label htmlFor="st-ins">Insurance & schemes (one per line)</label>
              <textarea id="st-ins" className="eye-textarea" style={{ minHeight: 200 }} value={s.insuranceSchemes.join('\n')} onChange={(e) => setS({ ...s, insuranceSchemes: list(e.target.value) })} />
            </div>
          </div>
          <div className="eye-row" style={{ marginTop: 12 }}>
            <span className="eye-spacer" />
            <button className="eye-btn primary" onClick={() => save({ hospitalName: s.hospitalName, productName: s.productName, tagline: s.tagline, accreditation: s.accreditation, phone: s.phone, address: s.address, waitTargetMinutes: s.waitTargetMinutes, branches: s.branches, departments: s.departments, insuranceSchemes: s.insuranceSchemes })}>
              <Save size={14} /> Save
            </button>
          </div>
        </Panel>
      )}

      {tab === 'staff' && (
        <div className="eye-grid side">
          <Panel title="Add a staff member" icon={Plus}>
            <div className="eye-form" style={{ gridTemplateColumns: '1fr' }}>
              <div className="eye-field">
                <label htmlFor="sf-n">Name</label>
                <input id="sf-n" className="eye-input" value={newStaff.name} onChange={(e) => setNewStaff({ ...newStaff, name: e.target.value })} placeholder="Dr. …" />
              </div>
              <div className="eye-field">
                <label htmlFor="sf-r">Role</label>
                <select id="sf-r" className="eye-select" value={newStaff.role} onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value })}>
                  {ROLES.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div className="eye-field">
                <label htmlFor="sf-q">Qualification</label>
                <input id="sf-q" className="eye-input" value={newStaff.qualification} onChange={(e) => setNewStaff({ ...newStaff, qualification: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="sf-d">Department</label>
                <select id="sf-d" className="eye-select" value={newStaff.department} onChange={(e) => setNewStaff({ ...newStaff, department: e.target.value })}>
                  <option value="">—</option>
                  {s.departments.map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              </div>
              <div className="eye-field">
                <label htmlFor="sf-room">Room</label>
                <select id="sf-room" className="eye-select" value={newStaff.room} onChange={(e) => setNewStaff({ ...newStaff, room: e.target.value })}>
                  <option value="">—</option>
                  {s.rooms.map((r) => (
                    <option key={r.name}>{r.name}</option>
                  ))}
                </select>
              </div>
              <div className="eye-field">
                <label htmlFor="sf-b">Branch</label>
                <select id="sf-b" className="eye-select" value={newStaff.branch} onChange={(e) => setNewStaff({ ...newStaff, branch: e.target.value })}>
                  <option value="">—</option>
                  {s.branches.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
              </div>
              <div className="eye-field">
                <label htmlFor="sf-t">OPD timings</label>
                <input id="sf-t" className="eye-input" value={newStaff.timings} onChange={(e) => setNewStaff({ ...newStaff, timings: e.target.value })} placeholder="9:00 am – 2:00 pm" />
              </div>
            </div>
            <button
              className="eye-btn primary"
              style={{ marginTop: 10 }}
              disabled={!newStaff.name.trim()}
              onClick={async () => {
                try {
                  await eyeApi.createStaff(newStaff);
                  toast(`${newStaff.name} added`, 'success');
                  setNewStaff({ name: '', role: 'Doctor', qualification: '', department: '', room: '', branch: '', timings: '' });
                  reloadSettings();
                } catch (e) {
                  toast(errorMessage(e), 'error');
                }
              }}
            >
              <Plus size={14} /> Add
            </button>
          </Panel>
          <Panel title="Doctors & staff" icon={UserCog}>
            <div className="eye-table-wrap">
              <table className="eye-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Role</th>
                    <th>Department</th>
                    <th>Room · branch</th>
                    <th>Timings</th>
                    <th>Active</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((m: StaffMember) => (
                    <tr key={m.id} style={{ opacity: m.active ? 1 : 0.5 }}>
                      <td>
                        <div className="eye-row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                          <Avatar name={m.name} size={30} />
                          <div>
                            <b>{m.name}</b>
                            <div className="eye-muted">{m.qualification}</div>
                          </div>
                        </div>
                      </td>
                      <td>{m.role}</td>
                      <td>{m.department || '—'}</td>
                      <td>
                        {m.room || '—'} · {m.branch || '—'}
                      </td>
                      <td>{m.timings || '—'}</td>
                      <td>
                        <input
                          type="checkbox"
                          checked={m.active}
                          aria-label={`${m.name} active`}
                          onChange={async (e) => {
                            try {
                              await eyeApi.updateStaff(m.id, { active: e.target.checked });
                              reloadSettings();
                            } catch (err) {
                              toast(errorMessage(err), 'error');
                            }
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
      )}

      {tab === 'rooms' && (
        <div className="eye-grid c2" style={{ alignItems: 'start' }}>
          <Panel title="Rooms" icon={DoorOpen}>
            <div className="eye-list">
              {s.rooms.map((r, i) => (
                <div key={r.name} className="eye-item">
                  <div className="eye-item-main">
                    <b>{r.name}</b>
                    <small>
                      {r.type} · capacity {r.capacity}
                    </small>
                  </div>
                  <button className="eye-btn sm" onClick={() => window.confirm(`Remove room ${r.name}?`) && save({ rooms: s.rooms.filter((_, j) => j !== i) }, 'Room removed')}>
                    Remove
                  </button>
                </div>
              ))}
            </div>
            <div className="eye-row" style={{ marginTop: 10 }}>
              <input className="eye-input" style={{ width: 110 }} placeholder="Name" value={newRoom.name} onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })} aria-label="Room name" />
              <select className="eye-select" style={{ flex: 1 }} value={newRoom.type} onChange={(e) => setNewRoom({ ...newRoom, type: e.target.value })} aria-label="Room type">
                {['Consultation', 'Refraction', 'Diagnostics', 'Counselling', 'Waiting', 'OT', 'Optical', 'Pharmacy'].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <input className="eye-input" style={{ width: 70 }} type="number" min={0} value={newRoom.capacity} onChange={(e) => setNewRoom({ ...newRoom, capacity: e.target.value })} aria-label="Capacity" />
              <button className="eye-btn sm primary" disabled={!newRoom.name.trim() || s.rooms.some((r) => r.name === newRoom.name.trim())} onClick={() => save({ rooms: [...s.rooms, { name: newRoom.name.trim(), type: newRoom.type, capacity: Number(newRoom.capacity) || 0 }] }, 'Room added').then(() => setNewRoom({ name: '', type: 'Consultation', capacity: '1' }))}>
                <Plus size={12} />
              </button>
            </div>
          </Panel>
          <Panel title="Equipment" icon={Cpu}>
            <div className="eye-list">
              {s.equipment.map((e) => (
                <div key={e.id} className="eye-item">
                  <div className="eye-item-main">
                    <b>{e.name}</b>
                    <small>
                      {e.kind} · {e.room}
                    </small>
                  </div>
                  <span className={`eye-pill ${EQ_TONE[e.status]}`}>{e.status}</span>
                  <select
                    className="eye-select"
                    style={{ width: 130 }}
                    value={e.status}
                    onChange={async (ev) => {
                      try {
                        const x = await eyeApi.setEquipment(e.id, ev.target.value);
                        setS(x);
                      } catch (err) {
                        toast(errorMessage(err), 'error');
                      }
                    }}
                    aria-label={`${e.name} status`}
                  >
                    <option value="available">Available</option>
                    <option value="in-use">In use</option>
                    <option value="maintenance">Maintenance</option>
                  </select>
                </div>
              ))}
            </div>
            <div className="eye-row" style={{ marginTop: 10 }}>
              <input className="eye-input" style={{ flex: 1 }} placeholder="Equipment" value={newEq.name} onChange={(e) => setNewEq({ ...newEq, name: e.target.value })} aria-label="Equipment name" />
              <input className="eye-input" style={{ width: 110 }} placeholder="Kind" value={newEq.kind} onChange={(e) => setNewEq({ ...newEq, kind: e.target.value })} aria-label="Equipment kind" />
              <select className="eye-select" style={{ width: 110 }} value={newEq.room} onChange={(e) => setNewEq({ ...newEq, room: e.target.value })} aria-label="Room">
                <option value="">Room…</option>
                {s.rooms.map((r) => (
                  <option key={r.name}>{r.name}</option>
                ))}
              </select>
              <button className="eye-btn sm primary" disabled={!newEq.name.trim()} onClick={() => save({ equipment: [...s.equipment, { id: '', name: newEq.name.trim(), kind: newEq.kind, room: newEq.room, status: 'available' }] }, 'Equipment added').then(() => setNewEq({ name: '', kind: '', room: '' }))}>
                <Plus size={12} />
              </button>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
};
