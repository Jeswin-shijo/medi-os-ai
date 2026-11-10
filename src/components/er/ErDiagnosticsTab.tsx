import React, { useEffect, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { labAgentService } from '../../services';
import { errorMessage } from '../../services/api';
import type { ErBoard, ErVisit, LabLineStatus, LabRequestView } from '../../types';
import { displayTime } from '../../utils/clinicDate';
import { LINE_STATUS_LABEL, PRIORITY_LABEL, PRIORITY_TONE } from '../../utils/lab';
import { dueText, minutesTo } from '../../utils/er';

/** Least advanced first: a request is as far along as its slowest test. */
const ORDER: LabLineStatus[] = ['ordered', 'collected', 'received', 'awaiting-validation', 'released'];
const STATUS_TONE: Record<LabLineStatus, string> = { ordered: 'gray', collected: 'blue', received: 'blue', 'awaiting-validation': 'purple', released: 'green', cancelled: 'gray' };

interface ErDiagnosticsTabProps {
  board: ErBoard | null;
  /** Goes up with every Lab event: the list refetches. */
  refreshKey: number;
  onOpen(visit: ErVisit): void;
}

/** Diagnostics: the open lab requests ordered in the ER, how far each has got, its turnaround deadline and any critical result. */
export const ErDiagnosticsTab: React.FC<ErDiagnosticsTabProps> = ({ board, refreshKey, onOpen }) => {
  const [requests, setRequests] = useState<LabRequestView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    let alive = true;
    const timer = window.setTimeout(() => {
      labAgentService
        .requests({ status: 'open', area: 'ER' })
        .then((r) => {
          if (!alive) return;
          setRequests(r);
          setError(null);
        })
        .catch((err) => alive && setError(errorMessage(err)));
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [refreshKey]);

  const visitOf = (r: LabRequestView) => board?.visits.find((v) => v.patientId === r.patientId) ?? null;

  return (
    <div className="bagent-overview er-body">
      <section className="medios-card bagent-card er-card" aria-label="Open ER lab requests">
        <div className="card-header-row">
          <h3 className="card-title">Open lab requests from the ER{requests ? ` (${requests.length})` : ''}</h3>
          <span className="bagent-hint">From the Lab Agent; tests are ordered on the visit</span>
        </div>
        {error && <p className="data-empty" role="alert">{requests ? `Showing the last list loaded. ${error}` : error}</p>}
        {!requests ? (
          !error && <p className="data-empty">Loading the ER&apos;s tests…</p>
        ) : requests.length === 0 ? (
          <p className="data-empty">No open lab requests from the ER.</p>
        ) : (
          <div className="table-scroll er-dx-scroll">
            <table className="data-table er-dx-table">
              <thead>
                <tr>
                  <th scope="col">Ordered</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Tests</th>
                  <th scope="col">Priority</th>
                  <th scope="col">Progress</th>
                  <th scope="col">Turnaround</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const lines = r.lines.filter((l) => l.status !== 'cancelled');
                  const released = lines.filter((l) => l.status === 'released').length;
                  const slowest = ORDER.find((s) => lines.some((l) => l.status === s)) ?? 'released';
                  const pending = lines.filter((l) => l.status !== 'released');
                  const due = pending.length ? Math.min(...pending.map((l) => new Date(l.tatDueAt).getTime())) : null;
                  const left = due === null ? null : minutesTo(new Date(due).toISOString(), now);
                  const critical = lines.some((l) => l.critical?.active && !l.critical.ackAt);
                  const visit = visitOf(r);
                  return (
                    <tr key={r.id} className={critical ? 'is-critical' : undefined}>
                      <td className="er-time">
                        {displayTime(new Date(r.orderedAt))}
                        <span className="er-sub er-block">{r.number}</span>
                      </td>
                      <td>
                        {visit ? (
                          <button type="button" className="er-select" onClick={() => onOpen(visit)}>
                            <span className="er-name">{r.patientName}</span>
                            <span className="er-sub">{visit.number}</span>
                          </button>
                        ) : (
                          <>
                            <span className="er-name">{r.patientName}</span>
                            <span className="er-sub er-block">Left the ER</span>
                          </>
                        )}
                      </td>
                      <td className="er-dx-tests">{lines.map((l) => l.label).join(', ')}</td>
                      <td>
                        <span className={`status-pill sm ${PRIORITY_TONE[r.priority]}`}>{PRIORITY_LABEL[r.priority]}</span>
                      </td>
                      <td>
                        <span className="er-dx-progress">
                          <span className={`status-pill sm ${STATUS_TONE[slowest]}`}>{LINE_STATUS_LABEL[slowest]}</span>
                          <span className="er-sub">
                            {released} of {lines.length} released
                          </span>
                          {critical && (
                            <span className="status-pill sm red is-solid">
                              <TriangleAlert size={11} aria-hidden="true" /> Critical
                            </span>
                          )}
                        </span>
                      </td>
                      <td>{left === null ? <span className="er-ok">—</span> : <span className={left < 0 ? 'er-late' : 'er-left'}>{dueText(left)}</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
