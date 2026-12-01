import React, { useEffect, useState } from 'react';
import { BellRing, Phone } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, niceDate, todayIso, type Recall } from '../eyeApi';
import { useEye } from '../eyeCtx';

/** Patients who should come back: the doctor's review dates and post-op reviews, overdue first. */
export const EyeRecallsScreen: React.FC = () => {
  const { go, toast } = useEye();
  const [list, setList] = useState<Recall[] | null>(null);
  const today = todayIso();

  useEffect(() => {
    eyeApi
      .recalls()
      .then(setList)
      .catch((e) => toast(errorMessage(e), 'error'));
  }, [toast]);

  if (!list) return <div className="eye-empty">Loading…</div>;

  const overdue = list.filter((r) => r.dueDate < today);
  const dueToday = list.filter((r) => r.dueDate === today);
  const upcoming = list.filter((r) => r.dueDate > today);

  const section = (title: string, rows: Recall[], tone: string) => (
    <div className="eye-card">
      <h3>
        {title} <span className={`eye-pill ${tone}`}>{rows.length}</span>
      </h3>
      {rows.length === 0 ? (
        <div className="eye-empty">None.</div>
      ) : (
        <div className="eye-list">
          {rows.map((r, i) => (
            <div key={`${r.patientId}-${i}`} className="eye-item">
              <span className={`eye-pill ${r.kind === 'post-op' ? 'purple' : 'blue'}`}>{r.kind}</span>
              <div className="eye-item-main">
                <b>{r.patientName}</b>
                <small>
                  {niceDate(r.dueDate)} · {r.reason}
                </small>
              </div>
              {r.phone && (
                <a className="eye-btn sm" href={`tel:${r.phone}`} aria-label={`Call ${r.patientName}`}>
                  <Phone size={12} /> {r.phone}
                </a>
              )}
              <button className="eye-btn sm" onClick={() => go('records', { patientId: r.patientId })}>
                Record
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="eye-stack">
      <p className="eye-muted">
        <BellRing size={12} style={{ verticalAlign: -2 }} /> Glaucoma, diabetic retinopathy and post-op patients who miss reviews lose vision. Call the overdue ones first; a visit checks them off automatically.
      </p>
      {section('Overdue', overdue, 'red')}
      {section('Due today', dueToday, 'orange')}
      {section('Next 14 days', upcoming, 'blue')}
    </div>
  );
};
