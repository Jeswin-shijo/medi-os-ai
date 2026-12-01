import React, { useEffect, useState } from 'react';
import { errorMessage } from '../../services/api';
import { eyeApi, minutesSince, STAGE_LABEL, type EyeStage, type EyeVisit } from '../eyeApi';
import { useEye, type EyeScreen } from '../eyeCtx';

/** Today's visits at the given stages, to open one on a screen. Others today are listed below, collapsed. */
export const VisitPicker: React.FC<{ stages: EyeStage[]; title: string; target: EyeScreen }> = ({ stages, title, target }) => {
  const { visitId, go, toast } = useEye();
  const [visits, setVisits] = useState<EyeVisit[]>([]);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const load = () => eyeApi.visits().then(setVisits).catch((e) => toast(errorMessage(e), 'error'));
    load();
    const t = window.setInterval(load, 20_000);
    return () => window.clearInterval(t);
  }, [toast, visitId]);

  const waiting = visits.filter((v) => stages.includes(v.stage));
  const rest = visits.filter((v) => !stages.includes(v.stage));

  const row = (v: EyeVisit) => (
    <button key={v.id} className={`eye-item${v.id === visitId ? ' selected' : ''}`} onClick={() => go(target, { visitId: v.id })} aria-current={v.id === visitId}>
      <span className="eye-token">{v.token}</span>
      <div className="eye-item-main">
        <b>{v.patientName}</b>
        <small>
          {v.age}/{v.sex?.[0]} · {v.visitType} · {STAGE_LABEL[v.stage]}
          {v.stage === 'dilation' && v.dilatedAt ? ` ${minutesSince(v.dilatedAt)} min` : ''}
        </small>
      </div>
    </button>
  );

  return (
    <div className="eye-card">
      <h3>
        {title} <span className="eye-pill blue">{waiting.length}</span>
      </h3>
      <div className="eye-list">
        {waiting.length === 0 && <div className="eye-empty">No one waiting.</div>}
        {waiting.map(row)}
      </div>
      {rest.length > 0 && (
        <>
          <button className="eye-btn sm" style={{ marginTop: 10 }} onClick={() => setShowAll(!showAll)} aria-expanded={showAll}>
            {showAll ? 'Hide' : 'Show'} other visits today ({rest.length})
          </button>
          {showAll && <div className="eye-list" style={{ marginTop: 8 }}>{rest.map(row)}</div>}
        </>
      )}
    </div>
  );
};
