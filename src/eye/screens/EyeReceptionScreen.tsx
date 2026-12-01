import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { AlertTriangle, Camera, CheckCircle2, IdCard, Printer, Search, ShieldCheck, Stethoscope, UserCheck, UserPlus, Users } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { eyeApi, PRIORITY_LABEL, STAGE_LABEL, timeOf, type EyePatient, type EyeVisit, type Priority } from '../eyeApi';
import { doctorsOf, useEye } from '../eyeCtx';
import { Avatar, KpiTile, Panel } from '../eyeKit';

const SYSTEMIC = ['Diabetes', 'Hypertension', 'Asthma', 'Heart disease', 'Thyroid', 'On blood thinners', 'Kidney disease'];
const COMPLAINTS = ['Blurred vision (distance)', 'Difficulty reading (near)', 'Redness / itching', 'Watering', 'Eye pain', 'Glasses check', 'Floaters / flashes', 'Sudden vision loss', 'Injury', 'Diabetic eye check', 'Post-op review', 'Child cannot see board', 'Squint'];
const ID_TYPES = ['Aadhaar', 'ABHA', 'Voter ID', 'PAN', 'Driving licence', 'Ration card'];
const REFERRALS = ['Self', 'Old patient', 'Camp referral', 'Doctor referral', 'Insurance', 'Relative', 'Social media', 'Newspaper'];

/** Which clinic a complaint usually goes to; the desk can change it. */
function suggestDepartment(complaint: string, age: number, systemic: string[]): string {
  const c = complaint.toLowerCase();
  if (age > 0 && age < 16) return 'Pediatric Ophthalmology';
  if (/floater|flash|sudden|diabetic|retina/.test(c)) return 'Vitreo-Retina';
  if (/injury|pain|redness|itch|watering|ulcer/.test(c)) return 'Cornea';
  if (/post-op|cataract/.test(c) || age >= 55) return 'Cataract & IOL';
  if (systemic.includes('Diabetes')) return 'Vitreo-Retina';
  if (/squint/.test(c)) return 'Pediatric Ophthalmology';
  return 'Comprehensive Ophthalmology';
}

const fileToSmallPhoto = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = 256;
      const c = document.createElement('canvas');
      c.width = s;
      c.height = s;
      const side = Math.min(img.width, img.height);
      c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, s, s);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => reject(new Error('That file is not a photo'));
    img.src = url;
  });

async function printToken(v: EyeVisit, hospital: string) {
  const qr = await QRCode.toDataURL(`${v.mrn}|${v.date}|T${v.token}`, { margin: 1, width: 120 }).catch(() => '');
  printDocument(
    `Token ${v.token}`,
    `<style>body{font-family:Arial,sans-serif;text-align:center;color:#000} h1{font-size:60px;margin:4px 0} p{margin:3px 0;font-size:13px}</style>
     <p><b>${escapeHtml(hospital)}</b></p><p>OPD TOKEN</p><h1>${v.token}</h1>
     <p><b>${escapeHtml(v.patientName)}</b> · ${escapeHtml(v.mrn)} · ${v.age}/${escapeHtml(v.sex)}</p>
     <p>${escapeHtml(v.department)}${v.doctor ? ` · ${escapeHtml(v.doctor)}` : ''}${v.room ? ` · Room ${escapeHtml(v.room)}` : ''}</p>
     <p>${escapeHtml(v.visitType)} visit · ${new Date().toLocaleString('en-IN')}</p>
     ${qr ? `<img src="${qr}" width="110" height="110" alt="">` : ''}
     <p>Please wait for the vision test. Show this slip at every desk.</p>`,
    { size: 'A5' }
  );
}

const EMPTY = { name: '', age: '', sex: 'Female', phone: '', city: '', address: '', guardianName: '', idType: 'Aadhaar', idLast4: '', insuranceScheme: '', insuranceId: '', referralSource: 'Self', allergies: '', ocularHistory: '', systemic: [] as string[], photo: '', branch: '' };

export const EyeReceptionScreen: React.FC = () => {
  const { go, toast, settings, staff, catalog } = useEye();
  const [form, setForm] = useState({ ...EMPTY });
  const [dupes, setDupes] = useState<EyePatient[]>([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<EyePatient[]>([]);
  const [visits, setVisits] = useState<EyeVisit[]>([]);
  const [checkIn, setCheckIn] = useState<EyePatient | null>(null);
  const [busy, setBusy] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);

  const loadVisits = useCallback(() => eyeApi.visits().then(setVisits).catch((e) => toast(errorMessage(e), 'error')), [toast]);
  useEffect(() => {
    loadVisits();
  }, [loadVisits]);
  useEffect(() => {
    if (settings?.branches?.[0] && !form.branch) setForm((f) => ({ ...f, branch: settings.branches[0] }));
  }, [settings, form.branch]);

  // Live duplicate check while typing the phone or name.
  useEffect(() => {
    const digits = form.phone.replace(/\D/g, '');
    if (digits.length < 10 && form.name.trim().length < 4) return setDupes([]);
    const t = window.setTimeout(() => eyeApi.duplicates(digits.length >= 10 ? digits : undefined, form.name.trim().length >= 4 ? form.name.trim() : undefined).then(setDupes).catch(() => setDupes([])), 350);
    return () => window.clearTimeout(t);
  }, [form.phone, form.name]);

  useEffect(() => {
    if (!q.trim()) return setResults([]);
    const t = window.setTimeout(() => eyeApi.patients(q).then((r) => setResults(r.slice(0, 8))).catch(() => setResults([])), 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const age = Number(form.age) || 0;
  const phoneOk = !form.phone || form.phone.replace(/\D/g, '').length >= 10;
  const steps = [
    { label: '1 · Patient details', ok: !!form.name.trim() && phoneOk && !!form.age },
    { label: '2 · ID & insurance', ok: !!form.idLast4 || !!form.insuranceScheme },
    { label: '3 · Medical history', ok: form.systemic.length > 0 || !!form.allergies || !!form.ocularHistory },
    { label: '4 · Photo', ok: !!form.photo }
  ];

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    if (dupes.some((d) => d.phone.replace(/\D/g, '').slice(-10) === form.phone.replace(/\D/g, '').slice(-10) && form.phone) && !window.confirm('A patient with this phone number is already registered. Register a new record anyway?')) return;
    setBusy(true);
    try {
      const p = await eyeApi.createPatient({ ...form, age } as unknown as Partial<EyePatient>);
      toast(`Registered ${p.name} · ${p.mrn}`, 'success');
      setForm({ ...EMPTY, branch: form.branch });
      setDupes([]);
      setCheckIn(p);
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const takePhoto = async (files: FileList | null) => {
    if (!files?.[0]) return;
    try {
      setForm({ ...form, photo: await fileToSmallPhoto(files[0]) });
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
    if (photoRef.current) photoRef.current.value = '';
  };

  const newToday = visits.filter((v) => v.visitType === 'new').length;

  return (
    <div className="eye-stack">
      <div className="eye-tiles">
        <KpiTile icon={Users} tone="blue" label="Checked in today" value={visits.length} sub={`${visits.filter((v) => v.stage !== 'done').length} still in clinic`} />
        <KpiTile icon={UserPlus} tone="green" label="New patients" value={newToday} sub={`${visits.length - newToday} reviews / post-op`} />
        <KpiTile icon={AlertTriangle} tone="orange" label="Urgent / emergency" value={visits.filter((v) => v.priority === 'urgent').length} sub="seen first" />
        <KpiTile icon={Stethoscope} tone="purple" label="Waiting for vision test" value={visits.filter((v) => v.stage === 'vision').length} sub="optometry queue" onClick={() => go('workup')} />
      </div>

      <div className="eye-grid" style={{ gridTemplateColumns: 'minmax(0, 1.25fr) minmax(0, 1fr)', alignItems: 'start' }}>
        <form className="eye-card eye-panel" onSubmit={register} noValidate>
          <h3>
            <UserPlus size={17} className="eye-panel-icon" /> New patient registration
          </h3>
          <div className="eye-steps">
            {steps.map((s) => (
              <span key={s.label} className={s.ok ? 'ok' : ''}>
                {s.ok ? '✓ ' : ''}
                {s.label}
              </span>
            ))}
          </div>

          <div className="eye-row" style={{ alignItems: 'flex-start', gap: 16, flexWrap: 'nowrap' }}>
            <div style={{ textAlign: 'center', flexShrink: 0 }}>
              <Avatar name={form.name || '?'} photo={form.photo} size={92} />
              <input ref={photoRef} type="file" accept="image/*" capture="user" hidden onChange={(e) => takePhoto(e.target.files)} />
              <div>
                <button type="button" className="eye-btn sm" style={{ marginTop: 8 }} onClick={() => photoRef.current?.click()}>
                  <Camera size={12} /> {form.photo ? 'Retake' : 'Photo'}
                </button>
              </div>
            </div>
            <div className="eye-form" style={{ flex: 1 }}>
              <div className="eye-field full">
                <label htmlFor="rg-name">Full name *</label>
                <input id="rg-name" className="eye-input" value={form.name} onChange={set('name')} autoComplete="off" required />
              </div>
              <div className="eye-field">
                <label htmlFor="rg-age">Age *</label>
                <input id="rg-age" className="eye-input" type="number" min={0} max={120} value={form.age} onChange={set('age')} />
              </div>
              <div className="eye-field">
                <label>Sex</label>
                <div className="eye-chips">
                  {['Female', 'Male', 'Other'].map((s) => (
                    <button type="button" key={s} className={`eye-chip${form.sex === s ? ' on' : ''}`} aria-pressed={form.sex === s} onClick={() => setForm({ ...form, sex: s })}>
                      {s}
                    </button>
                  ))}
                </div>
              </div>
              <div className="eye-field">
                <label htmlFor="rg-phone">Mobile number</label>
                <input id="rg-phone" className="eye-input" inputMode="tel" value={form.phone} onChange={set('phone')} style={phoneOk ? undefined : { borderColor: 'var(--red-rose)' }} />
                {!phoneOk && <small style={{ color: 'var(--red-dark)' }}>10 digits needed</small>}
              </div>
              <div className="eye-field">
                <label htmlFor="rg-city">Town / village</label>
                <input id="rg-city" className="eye-input" list="rg-towns" value={form.city} onChange={set('city')} />
                <datalist id="rg-towns">
                  {['Nagercoil', 'Marthandam', 'Thuckalay', 'Colachel', 'Kanyakumari', 'Kuzhithurai', 'Valliyoor', 'Eraniel', 'Suchindram', 'Boothapandi'].map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
            </div>
          </div>

          {dupes.length > 0 && (
            <div className="eye-alert" style={{ marginTop: 12 }}>
              <AlertTriangle size={14} style={{ verticalAlign: -2 }} /> <b>Already registered?</b> These records match the phone or name:
              <div className="eye-list" style={{ marginTop: 8 }}>
                {dupes.map((d) => (
                  <div key={d.id} className="eye-item" style={{ background: 'var(--bg-card)' }}>
                    <Avatar name={d.name} size={30} />
                    <div className="eye-item-main">
                      <b>{d.name}</b>
                      <small>
                        {d.mrn} · {d.age}/{d.sex?.[0]} · {d.phone} · {d.city}
                      </small>
                    </div>
                    <button type="button" className="eye-btn sm primary" onClick={() => setCheckIn(d)}>
                      Use & check in
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="eye-section-title" style={{ marginTop: 14 }}>
            <IdCard size={13} /> Address, identity & insurance
          </div>
          <div className="eye-form">
            <div className="eye-field full">
              <label htmlFor="rg-addr">Address</label>
              <input id="rg-addr" className="eye-input" value={form.address} onChange={set('address')} />
            </div>
            {age > 0 && age < 18 && (
              <div className="eye-field full">
                <label htmlFor="rg-guard">Parent / guardian *</label>
                <input id="rg-guard" className="eye-input" value={form.guardianName} onChange={set('guardianName')} placeholder="Name (relation)" />
              </div>
            )}
            <div className="eye-field">
              <label htmlFor="rg-idt">ID type</label>
              <select id="rg-idt" className="eye-select" value={form.idType} onChange={set('idType')}>
                {ID_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="eye-field">
              <label htmlFor="rg-id">Last 4 digits (only these are stored)</label>
              <input id="rg-id" className="eye-input" inputMode="numeric" maxLength={4} value={form.idLast4} onChange={(e) => setForm({ ...form, idLast4: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
            </div>
            <div className="eye-field">
              <label htmlFor="rg-ins">Insurance / scheme</label>
              <select id="rg-ins" className="eye-select" value={form.insuranceScheme} onChange={set('insuranceScheme')}>
                <option value="">Self pay</option>
                {(settings?.insuranceSchemes ?? []).map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="eye-field">
              <label htmlFor="rg-insid">Policy / card no.</label>
              <input id="rg-insid" className="eye-input" value={form.insuranceId} onChange={set('insuranceId')} disabled={!form.insuranceScheme} />
            </div>
            <div className="eye-field">
              <label htmlFor="rg-ref">How did they hear of us?</label>
              <select id="rg-ref" className="eye-select" value={form.referralSource} onChange={set('referralSource')}>
                {REFERRALS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
            <div className="eye-field">
              <label htmlFor="rg-br">Branch</label>
              <select id="rg-br" className="eye-select" value={form.branch} onChange={set('branch')}>
                {(settings?.branches ?? []).map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="eye-section-title" style={{ marginTop: 14 }}>
            <ShieldCheck size={13} /> Medical history
          </div>
          <div className="eye-chips">
            {SYSTEMIC.map((s) => (
              <button
                type="button"
                key={s}
                className={`eye-chip${form.systemic.includes(s) ? ' on' : ''}`}
                aria-pressed={form.systemic.includes(s)}
                onClick={() => setForm({ ...form, systemic: form.systemic.includes(s) ? form.systemic.filter((x) => x !== s) : [...form.systemic, s] })}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="eye-form" style={{ marginTop: 10 }}>
            <div className="eye-field">
              <label htmlFor="rg-allergy">Drug allergies</label>
              <input id="rg-allergy" className="eye-input" value={form.allergies} onChange={set('allergies')} placeholder="None known" />
            </div>
            <div className="eye-field">
              <label htmlFor="rg-hist">Eye history</label>
              <input id="rg-hist" className="eye-input" value={form.ocularHistory} onChange={set('ocularHistory')} placeholder="Glasses, past surgery…" />
            </div>
          </div>
          <div className="eye-row" style={{ marginTop: 14 }}>
            <button type="button" className="eye-btn" onClick={() => setForm({ ...EMPTY, branch: form.branch })}>
              Clear
            </button>
            <span className="eye-spacer" />
            <button className="eye-btn primary" disabled={busy || !form.name.trim() || !phoneOk || (age > 0 && age < 18 && !form.guardianName.trim())}>
              <UserPlus size={14} /> Register & check in
            </button>
          </div>
        </form>

        <div className="eye-stack">
          <Panel title="Existing patient" icon={Search}>
            <input className="eye-input" placeholder="Name, UHID or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search patients" />
            <div className="eye-list" style={{ marginTop: 8 }}>
              {q && results.length === 0 && <div className="eye-empty">No match — register them on the left.</div>}
              {results.map((p) => (
                <div key={p.id} className="eye-item">
                  <Avatar name={p.name} photo={p.photo} size={34} />
                  <div className="eye-item-main">
                    <b>{p.name}</b>
                    <small>
                      {p.mrn} · {p.age}/{p.sex?.[0]} · {p.phone || 'no phone'}
                      {p.insuranceScheme ? ` · ${p.insuranceScheme}` : ''}
                    </small>
                  </div>
                  <button className="eye-btn sm primary" onClick={() => setCheckIn(p)}>
                    <UserCheck size={12} /> Check in
                  </button>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Today's check-ins" icon={Users} action={<button className="eye-btn sm" onClick={() => go('queue')}>Queue</button>}>
            {visits.length === 0 ? (
              <div className="eye-empty">No one checked in yet today.</div>
            ) : (
              <div className="eye-table-wrap" style={{ maxHeight: 520, overflowY: 'auto' }}>
                <table className="eye-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Patient</th>
                      <th>Clinic</th>
                      <th>In at</th>
                      <th>Now</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {[...visits].reverse().map((v) => (
                      <tr key={v.id}>
                        <td>
                          <span className="eye-token">{v.token}</span>
                        </td>
                        <td>
                          <b>{v.patientName}</b>
                          <div className="eye-muted">
                            {v.mrn} · {v.visitType}
                          </div>
                        </td>
                        <td>{v.department}</td>
                        <td className="eye-num">{timeOf(v.stageLog[0]?.at)}</td>
                        <td>
                          <span className={`eye-pill ${v.stage === 'done' ? 'green' : v.stage === 'dilation' ? 'orange' : 'blue'}`}>{STAGE_LABEL[v.stage]}</span>
                        </td>
                        <td>
                          <button className="eye-icon-btn" onClick={() => printToken(v, settings?.hospitalName ?? 'Eye Hospital')} aria-label={`Print token ${v.token}`} title="Print token">
                            <Printer size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </div>
      </div>

      {checkIn && (
        <CheckInDialog
          patient={checkIn}
          onClose={() => setCheckIn(null)}
          onDone={(v) => {
            setCheckIn(null);
            loadVisits();
            printToken(v, settings?.hospitalName ?? 'Eye Hospital');
          }}
          departments={settings?.departments ?? []}
          doctors={doctorsOf(staff)}
          consultFee={(type) => catalog?.priceList.find((p) => p.label === (type === 'new' || type === 'emergency' ? 'Consultation (new)' : 'Consultation (review)'))?.amount ?? 0}
        />
      )}
    </div>
  );
};

const CheckInDialog: React.FC<{
  patient: EyePatient;
  onClose: () => void;
  onDone: (v: EyeVisit) => void;
  departments: string[];
  doctors: { id: string; name: string; department: string; room: string }[];
  consultFee: (visitType: string) => number;
}> = ({ patient, onClose, onDone, departments, doctors, consultFee }) => {
  const { toast } = useEye();
  const [visitType, setVisitType] = useState(patient.createdAt && Date.now() - new Date(patient.createdAt).getTime() > 3_600_000 ? 'review' : 'new');
  const [complaint, setComplaint] = useState('');
  const [department, setDepartment] = useState(() => suggestDepartment('', patient.age, patient.systemic));
  const [touchedDept, setTouchedDept] = useState(false);
  const [doctor, setDoctor] = useState('');
  const [priority, setPriority] = useState<Priority>('normal');
  const [collect, setCollect] = useState(true);
  const [mode, setMode] = useState('Cash');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!touchedDept) setDepartment(suggestDepartment(complaint, patient.age, patient.systemic));
    if (/sudden|injury|chemical/i.test(complaint)) setPriority('urgent');
  }, [complaint, patient, touchedDept]);
  useEffect(() => {
    if (visitType === 'emergency') setPriority('urgent');
    else if (visitType === 'post-op') setPriority((p) => (p === 'normal' ? 'high' : p));
  }, [visitType]);

  const deptDoctors = useMemo(() => doctors.filter((d) => d.department === department), [doctors, department]);
  useEffect(() => {
    setDoctor(deptDoctors[0]?.name ?? '');
  }, [deptDoctors]);
  const fee = consultFee(visitType);

  const go = async () => {
    setBusy(true);
    try {
      const doc = doctors.find((d) => d.name === doctor);
      const v = await eyeApi.checkIn({ patientId: patient.id, visitType, complaint, department, doctor, room: doc?.room, priority });
      if (collect && fee > 0) {
        await eyeApi
          .createBill({ patientId: patient.id, visitId: v.id, category: 'OPD', items: [{ label: visitType === 'new' || visitType === 'emergency' ? 'Consultation (new)' : 'Consultation (review)', category: 'Consultation', amount: fee, qty: 1, rate: fee }], payments: [{ mode, amount: fee }] })
          .then(() => toast(`Consultation fee ₹${fee} collected (${mode})`, 'success'))
          .catch((e) => toast(`Checked in, but the fee was not saved: ${errorMessage(e)}`, 'warning'));
      }
      toast(`Token ${v.token} issued to ${v.patientName}`, 'success');
      onDone(v);
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="eye-modal-scrim" role="dialog" aria-modal="true" aria-labelledby="ci-title" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="eye-modal" style={{ width: 'min(680px, 100%)' }}>
        <div className="eye-row" style={{ flexWrap: 'nowrap', gap: 12, marginBottom: 10 }}>
          <Avatar name={patient.name} photo={patient.photo} size={52} />
          <div>
            <h2 id="ci-title" style={{ margin: 0 }}>
              Check in {patient.name}
            </h2>
            <p className="eye-muted" style={{ margin: 0 }}>
              {patient.mrn} · {patient.age}/{patient.sex} · {patient.city}
              {patient.systemic.length > 0 && ` · ${patient.systemic.join(', ')}`}
              {patient.insuranceScheme ? ` · ${patient.insuranceScheme}` : ''}
            </p>
          </div>
        </div>
        <div className="eye-field">
          <label>Visit type</label>
          <div className="eye-chips">
            {['new', 'review', 'post-op', 'emergency'].map((t) => (
              <button key={t} type="button" className={`eye-chip${visitType === t ? ' on' : ''}`} aria-pressed={visitType === t} onClick={() => setVisitType(t)} style={{ textTransform: 'capitalize' }}>
                {t}
              </button>
            ))}
          </div>
        </div>
        <div className="eye-field" style={{ marginTop: 10 }}>
          <label htmlFor="ci-complaint">Chief complaint</label>
          <div className="eye-chips" style={{ marginBottom: 6 }}>
            {COMPLAINTS.map((c) => (
              <button key={c} type="button" className="eye-chip" onClick={() => setComplaint(complaint ? `${complaint}, ${c}` : c)}>
                {c}
              </button>
            ))}
          </div>
          <textarea id="ci-complaint" className="eye-textarea" value={complaint} onChange={(e) => setComplaint(e.target.value)} />
        </div>
        <div className="eye-form" style={{ marginTop: 10 }}>
          <div className="eye-field">
            <label htmlFor="ci-dept">Clinic {!touchedDept && <span className="eye-pill purple">suggested</span>}</label>
            <select
              id="ci-dept"
              className="eye-select"
              value={department}
              onChange={(e) => {
                setTouchedDept(true);
                setDepartment(e.target.value);
              }}
            >
              {departments.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </div>
          <div className="eye-field">
            <label htmlFor="ci-doc">Doctor</label>
            <select id="ci-doc" className="eye-select" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
              <option value="">Assign later</option>
              {(deptDoctors.length ? deptDoctors : doctors).map((d) => (
                <option key={d.id}>{d.name}</option>
              ))}
            </select>
          </div>
          <div className="eye-field full">
            <label>Priority</label>
            <div className="eye-chips">
              {(['urgent', 'high', 'normal', 'low'] as Priority[]).map((p) => (
                <button key={p} type="button" className={`eye-chip${priority === p ? ' on' : ''}`} aria-pressed={priority === p} onClick={() => setPriority(p)}>
                  {PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="eye-total-box" style={{ marginTop: 12 }}>
          <label className="eye-row" style={{ gap: 8, fontSize: 13.5 }}>
            <input type="checkbox" checked={collect} onChange={(e) => setCollect(e.target.checked)} />
            Collect consultation fee now: <b>₹{fee}</b>
          </label>
          {collect && (
            <div className="eye-chips" style={{ marginTop: 8 }}>
              {['Cash', 'UPI', 'Card', ...(patient.insuranceScheme ? [`Insurance (${patient.insuranceScheme})`] : [])].map((m) => (
                <button key={m} type="button" className={`eye-chip${mode === m ? ' on' : ''}`} aria-pressed={mode === m} onClick={() => setMode(m)}>
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="eye-modal-actions">
          <button className="eye-btn" onClick={onClose}>
            Cancel
          </button>
          <button className="eye-btn primary" disabled={busy} onClick={go}>
            <CheckCircle2 size={14} /> Issue token & print
          </button>
        </div>
      </div>
    </div>
  );
};
