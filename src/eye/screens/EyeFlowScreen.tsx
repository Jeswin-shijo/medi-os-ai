import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Droplets, Glasses, Receipt, RefreshCw, ScanEye, Stethoscope } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, FLOW, minutesSince, STAGE_LABEL, type EyeStage, type EyeVisit } from '../eyeApi';
import { useEye } from '../eyeCtx';

/** Minutes in one stage before the ticket is flagged as a long wait. */
const LONG_WAIT = 30;

export const EyeFlowScreen: React.FC = () => {
  const { go, toast, catalog } = useEye();
  const [visits, setVisits] = useState<EyeVisit[]>([]);
  const [, setTick] = useState(0);
  const dilation = catalog?.dilationMinutes ?? 30;

  const load = useCallback(() => eyeApi.visits().then(setVisits).catch((e) => toast(errorMessage(e), 'error')), [toast]);
  useEffect(() => {
    load();
    const t = window.setInterval(load, 20_000);
    const c = window.setInterval(() => setTick((x) => x + 1), 30_000);
    return () => {
      window.clearInterval(t);
      window.clearInterval(c);
    };
  }, [load]);

  const move = async (v: EyeVisit, stage: EyeStage) => {
    try {
      await eyeApi.moveStage(v.id, stage);
      toast(`Token ${v.token} → ${STAGE_LABEL[stage]}`, 'success');
      load();
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const enteredStage = (v: EyeVisit) => [...v.stageLog].reverse().find((m) => m.stage === v.stage)?.at ?? v.stageLog[0]?.at;

  return (
    <div className="eye-stack">
      <div className="eye-row">
        <span className="eye-muted">
          {visits.length} visits today · {visits.filter((v) => v.stage !== 'done').length} still in clinic · updates every 20 s
        </span>
        <span className="eye-spacer" />
        <button className="eye-btn sm" onClick={load}>
          <RefreshCw size={13} /> Refresh
        </button>
      </div>
      <div className="eye-board">
        {FLOW.map((stage) => {
          const col = visits.filter((v) => v.stage === stage);
          return (
            <section key={stage} className="eye-col" aria-label={STAGE_LABEL[stage]}>
              <div className="eye-col-head">
                {STAGE_LABEL[stage]}
                <span>{col.length}</span>
              </div>
              {col.length === 0 && <div className="eye-muted" style={{ textAlign: 'center', padding: 12 }}>—</div>}
              {col.map((v) => {
                const waited = minutesSince(enteredStage(v));
                const dilatedFor = minutesSince(v.dilatedAt);
                const ready = stage === 'dilation' && dilatedFor >= dilation;
                const next = FLOW[FLOW.indexOf(stage) + 1];
                return (
                  <article key={v.id} className={`eye-ticket${ready ? ' ready' : waited > LONG_WAIT && stage !== 'done' ? ' late' : ''}`}>
                    <div className="eye-ticket-top">
                      <span className="eye-token">{v.token}</span>
                      <b title={v.patientName}>{v.patientName}</b>
                    </div>
                    <div className="eye-muted">
                      {v.age}/{v.sex?.[0]} · <span style={{ textTransform: 'capitalize' }}>{v.visitType}</span>
                      {v.complaint && <> · {v.complaint.slice(0, 40)}</>}
                    </div>
                    {stage === 'dilation' ? (
                      <span className={`eye-pill ${ready ? 'green' : 'orange'}`}>
                        <Droplets size={11} /> {ready ? `Dilated ${dilatedFor} min — ready` : `${dilation - dilatedFor} min to full dilation`}
                      </span>
                    ) : stage !== 'done' ? (
                      <span className={`eye-pill ${waited > LONG_WAIT ? 'orange' : ''}`}>Waiting {waited} min</span>
                    ) : (
                      <span className="eye-pill green">Finished</span>
                    )}
                    <div className="eye-ticket-actions">
                      {stage === 'vision' && (
                        <button className="eye-btn sm primary" onClick={() => go('workup', { visitId: v.id })}>
                          <ScanEye size={12} /> Workup
                        </button>
                      )}
                      {(stage === 'doctor' || stage === 'dilation') && (
                        <button className="eye-btn sm primary" onClick={() => go('consult', { visitId: v.id })}>
                          <Stethoscope size={12} /> Examine
                        </button>
                      )}
                      {stage === 'optical' && (
                        <button className="eye-btn sm primary" onClick={() => go('optical', { visitId: v.id })}>
                          <Glasses size={12} /> Order
                        </button>
                      )}
                      {stage === 'billing' && (
                        <button className="eye-btn sm primary" onClick={() => go('billing', { visitId: v.id })}>
                          <Receipt size={12} /> Bill
                        </button>
                      )}
                      {stage === 'vision' && (
                        <button className="eye-btn sm" onClick={() => move(v, 'dilation')} title="Dilating drops put in">
                          <Droplets size={12} /> Dilate
                        </button>
                      )}
                      {next && (
                        <button className="eye-btn sm" onClick={() => move(v, next)} aria-label={`Send token ${v.token} to ${STAGE_LABEL[next]}`}>
                          <ArrowRight size={12} /> {STAGE_LABEL[next].split(' ')[0]}
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
};
