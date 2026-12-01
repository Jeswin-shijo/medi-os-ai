import React, { useEffect, useState } from 'react';
import { FolderOpen, Search } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, niceDate, rupees, rxLine, type EyePatient, type PatientFile } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { iopHigh } from '../eyeUi';

/** One patient's whole eye story: vision and pressure over time, every visit, surgery, spectacles and bill. */
export const EyeRecordsScreen: React.FC = () => {
  const { patientId, go, toast } = useEye();
  const [q, setQ] = useState('');
  const [list, setList] = useState<EyePatient[]>([]);
  const [file, setFile] = useState<PatientFile | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => eyeApi.patients(q).then(setList).catch(() => setList([])), 250);
    return () => window.clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!patientId) return setFile(null);
    eyeApi
      .patient(patientId)
      .then(setFile)
      .catch((e) => toast(errorMessage(e), 'error'));
  }, [patientId, toast]);

  const p = file?.patient;
  const trend = file ? [...file.visits].filter((v) => v.workup).reverse() : [];

  return (
    <div className="eye-grid side">
      <div className="eye-card">
        <h3>
          <Search size={16} /> Patients
        </h3>
        <input className="eye-input" placeholder="Name, MRN or phone" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search patients" />
        <div className="eye-list" style={{ marginTop: 10 }}>
          {list.map((x) => (
            <button key={x.id} className={`eye-item${x.id === patientId ? ' selected' : ''}`} onClick={() => go('records', { patientId: x.id })}>
              <div className="eye-item-main">
                <b>{x.name}</b>
                <small>
                  {x.mrn} · {x.age}/{x.sex?.[0]} · {x.city}
                </small>
              </div>
            </button>
          ))}
          {list.length === 0 && <div className="eye-empty">No patient found.</div>}
        </div>
      </div>

      {!file || !p ? (
        <div className="eye-card">
          <div className="eye-empty">
            <FolderOpen size={20} />
            <p>Pick a patient to see their full eye record.</p>
          </div>
        </div>
      ) : (
        <div className="eye-stack">
          <div className="eye-patient-strip">
            <div>
              <b>{p.name}</b>
              <div className="eye-muted">
                {p.mrn} · {p.age}/{p.sex} · {p.phone} · {p.city} · registered {niceDate(p.createdAt?.slice(0, 10))}
              </div>
              {p.ocularHistory && <div className="eye-muted">Eye history: {p.ocularHistory}</div>}
            </div>
            <span className="eye-spacer" />
            {p.systemic.map((s) => (
              <span key={s} className="eye-pill orange">{s}</span>
            ))}
            {p.allergies && <span className="eye-pill red">Allergy: {p.allergies}</span>}
          </div>

          <div className="eye-card">
            <h3>Vision & pressure over time</h3>
            {trend.length === 0 ? (
              <div className="eye-empty">No work-up recorded yet.</div>
            ) : (
              <div className="eye-table-wrap">
                <table className="eye-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>RE UCVA</th>
                      <th>LE UCVA</th>
                      <th>RE BCVA</th>
                      <th>LE BCVA</th>
                      <th>RE IOP</th>
                      <th>LE IOP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {trend.map((v) => (
                      <tr key={v.id}>
                        <td>{niceDate(v.date)}</td>
                        <td className="eye-num">{v.workup?.va?.re?.unaided || '—'}</td>
                        <td className="eye-num">{v.workup?.va?.le?.unaided || '—'}</td>
                        <td className="eye-num">{v.workup?.subjective?.re?.va || v.workup?.va?.re?.pinhole || '—'}</td>
                        <td className="eye-num">{v.workup?.subjective?.le?.va || v.workup?.va?.le?.pinhole || '—'}</td>
                        <td className="eye-num" style={iopHigh(v.workup?.iop?.re) ? { color: 'var(--red-dark)', fontWeight: 700 } : undefined}>{v.workup?.iop?.re ?? '—'}</td>
                        <td className="eye-num" style={iopHigh(v.workup?.iop?.le) ? { color: 'var(--red-dark)', fontWeight: 700 } : undefined}>{v.workup?.iop?.le ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="eye-card">
            <h3>Visits <span className="eye-pill">{file.visits.length}</span></h3>
            <div className="eye-list">
              {file.visits.map((v) => (
                <div key={v.id} className="eye-item" style={{ alignItems: 'flex-start' }}>
                  <div className="eye-item-main" style={{ whiteSpace: 'normal' }}>
                    <b>
                      {niceDate(v.date)} · <span style={{ textTransform: 'capitalize' }}>{v.visitType}</span> · {v.complaint || '—'}
                    </b>
                    <div className="eye-muted" style={{ whiteSpace: 'normal' }}>
                      {v.diagnoses.length ? v.diagnoses.map((d) => `${d.name} (${d.eye})`).join(', ') : 'No diagnosis recorded'}
                    </div>
                    {v.drops.length > 0 && <div className="eye-muted" style={{ whiteSpace: 'normal' }}>Rx: {v.drops.map((d) => `${d.name} ${d.eye} ${d.frequency}`).join('; ')}</div>}
                    {v.glassesRx && (
                      <div className="eye-muted">
                        Glasses: RE {rxLine(v.glassesRx.re)} · LE {rxLine(v.glassesRx.le)}
                      </div>
                    )}
                    {v.advice && <div className="eye-muted" style={{ whiteSpace: 'normal' }}>Advice: {v.advice}</div>}
                  </div>
                  {v.followUpDate && <span className="eye-pill blue">next {niceDate(v.followUpDate)}</span>}
                </div>
              ))}
            </div>
          </div>

          <div className="eye-grid c3">
            <div className="eye-card">
              <h3>Surgeries</h3>
              {file.surgeries.length === 0 ? (
                <div className="eye-empty">None.</div>
              ) : (
                <div className="eye-list">
                  {file.surgeries.map((s) => (
                    <button key={s.id} className="eye-item" onClick={() => go('surgery')}>
                      <span className={`eye-side-tag ${s.eye.toLowerCase()}`}>{s.eye}</span>
                      <div className="eye-item-main">
                        <b>{s.procedure}</b>
                        <small>
                          {s.date ? niceDate(s.date) : 'not booked'} · {s.status}
                          {s.iol?.power ? ` · IOL ${s.iol.power} D` : ''}
                        </small>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="eye-card">
              <h3>Spectacles</h3>
              {file.opticalOrders.length === 0 ? (
                <div className="eye-empty">None.</div>
              ) : (
                <div className="eye-list">
                  {file.opticalOrders.map((o) => (
                    <div key={o.id} className="eye-item">
                      <div className="eye-item-main">
                        <b>{o.orderNo} · {o.lensType}</b>
                        <small>
                          {o.status} · {rupees(o.total)}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="eye-card">
              <h3>Bills</h3>
              {file.bills.length === 0 ? (
                <div className="eye-empty">None.</div>
              ) : (
                <div className="eye-list">
                  {file.bills.map((b) => (
                    <div key={b.id} className="eye-item">
                      <div className="eye-item-main">
                        <b>{b.billNo} · {rupees(b.total)}</b>
                        <small>
                          {niceDate(b.date)} · {b.status}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
