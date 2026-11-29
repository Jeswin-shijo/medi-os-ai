import React, { useEffect, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DischargeCompletionKind, DischargeLeftRow } from '../../types';
import { dayAndTime } from '../../utils/beds';
import { canLeaveDischarge } from '../../utils/discharge';
import { printGatePass, printHeader, printSummary, summaryHeader } from '../../utils/dischargePrint';
import { tableMin } from '../../utils/layout';
import { minutesToLabel } from '../../utils/scheduling';
import { useErAction } from '../er/useErAction';

/** A burst of live events costs one request. */
const LOAD_MS = 250;

/** The pill colour for how a stay ended. */
const ENDED_TONE: Record<DischargeCompletionKind, string> = {
  home: 'green',
  transfer: 'blue',
  'against-advice': 'orange',
  died: 'gray',
  'left-without-discharge': 'red'
};

interface LeftTodayProps {
  role: string;
  /** useDischarge's version: the list reloads when it changes. */
  version: number;
  /** The order-to-leaving target in minutes (Settings → Discharge), from the overview; null until it has loaded. */
  targetMinutes: number | null;
}

/**
 * Left today (design 7): the stays that ended today, newest first, with the window and leaving times (clinic clock,
 * shown as they are), the order-to-leaving minutes and the over-target mark, and reprints: the summary (A4) for any
 * reader, the gate pass (a REPRINT, A5) for nurses, the front desk and admins.
 */
export const LeftToday: React.FC<LeftTodayProps> = ({ role, version, targetMinutes }) => {
  const [rows, setRows] = useState<DischargeLeftRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  /** The row whose reprint was pressed last: its refusal shows on that row. */
  const [errorAt, setErrorAt] = useState<string | null>(null);
  const action = useErAction();
  const seq = useRef(0);
  const loaded = useRef(false);
  const canReprintPass = canLeaveDischarge(role);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = window.setTimeout(
      () => {
        dischargeService
          .leftToday()
          .then((next) => {
            if (seq.current !== mine) return;
            loaded.current = true;
            setRows(next);
            setError(null);
          })
          .catch((err) => seq.current === mine && setError(errorMessage(err)));
      },
      loaded.current ? LOAD_MS : 0
    );
    return () => window.clearTimeout(timer);
  }, [version, tries]);

  /** A REPRINT of the pass issued before (R45): the same number, issued by and at the first print. */
  const reprintPass = async (row: DischargeLeftRow) => {
    if (!row.orderId) return;
    const orderId = row.orderId;
    setErrorAt(row.planId);
    const done = await action.run(`pass:${row.planId}`, async () => {
      const view = await dischargeService.gatePass(orderId);
      printGatePass({ ...view, header: await printHeader(view.header) });
      return true;
    });
    // The reprint is counted on the pass: read the list again.
    if (done) setTries((n) => n + 1);
  };

  /** The signed summary, on A4. Reading it changes nothing once the patient has left. */
  const reprintSummary = async (row: DischargeLeftRow) => {
    if (!row.orderId) return;
    const orderId = row.orderId;
    setErrorAt(row.planId);
    await action.run(`summary:${row.planId}`, async () => printSummary(await dischargeService.summary(orderId), await summaryHeader()));
  };

  return (
    <section className="medios-card bagent-card dis-list dis-left" aria-label="Left today">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Left today</h3>
          <span className="bagent-hint">
            Newest first. Order to leaving runs from the discharge window{targetMinutes ? `; the target is ${minutesToLabel(targetMinutes)}` : ''}.
          </span>
        </div>
        {rows && <span className="bagent-hint">{rows.length === 1 ? '1 patient' : `${rows.length} patients`}</span>}
      </div>
      {rows && error && (
        <p className="bagent-banner" role="alert">
          Showing the list as last loaded. {error}
        </p>
      )}
      {!rows ? (
        error ? (
          <p className="data-empty" role="alert">
            {error}{' '}
            <button type="button" className="btn-secondary btn-sm" onClick={() => setTries((n) => n + 1)}>
              Try again
            </button>
          </p>
        ) : (
          <p className="data-empty">Loading today&apos;s discharges…</p>
        )
      ) : rows.length === 0 ? (
        <p className="data-empty">Nobody has left yet today.</p>
      ) : (
        <div className="table-scroll" style={tableMin(720)}>
          <table className="data-table er-table dis-table">
            <thead>
              <tr>
                <th scope="col">Patient</th>
                <th scope="col">Bed</th>
                <th scope="col">How it ended</th>
                <th scope="col">Times</th>
                <th scope="col">Order to leaving</th>
                <th scope="col">Reprint</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const away = r.kind === 'left-without-discharge';
                const busy = action.busy;
                const rowError = action.error && errorAt === r.planId ? action.error : null;
                return (
                  <tr key={r.planId}>
                    <td className="dis-left-patient">
                      <span className="er-name">{r.patient.name}</span>
                      <span className="er-sub lab-block">{r.doctor || r.patient.uhid}</span>
                    </td>
                    <td className="dis-left-bed">
                      <span className="dis-bed">{r.bedLabel}</span>
                      <span className="er-sub lab-block">{r.wardName}</span>
                    </td>
                    <td className="dis-left-ended">
                      <span className={`status-pill sm ${ENDED_TONE[r.kind]}`}>{r.label}</span>
                    </td>
                    <td className="dis-times dis-left-times">
                      <span>
                        {away ? 'Last seen' : 'Left'} {dayAndTime(r.leftAt)}
                      </span>
                      {r.windowAt && <span className="er-sub lab-block">Window {dayAndTime(r.windowAt)}</span>}
                    </td>
                    {/* The label shows only when the rows stack on a phone (the header row is hidden there). */}
                    <td className="dis-left-minutes" data-label="Order to leaving">
                      {r.minutes === null ? (
                        <span className="er-ok" data-tip={away ? 'A patient who left without discharge is not timed' : 'Not timed: the stay did not end as ordered'}>
                          Not timed
                        </span>
                      ) : (
                        <span className="dis-minutes">
                          <span className="lab-num">{minutesToLabel(r.minutes)}</span>
                          {r.overTarget && <span className="status-pill sm red">Over target</span>}
                        </span>
                      )}
                    </td>
                    <td className="dis-left-reprint">
                      <div className="dis-reprints">
                        {r.gatePass && (
                          <span className="dis-reprint">
                            {canReprintPass && r.orderId && !away ? (
                              <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => void reprintPass(r)}>
                                <Printer size={13} aria-hidden="true" /> {busy === `pass:${r.planId}` ? 'Printing…' : 'Gate pass'}
                                <span className="sr-only"> for {r.patient.name}</span>
                              </button>
                            ) : (
                              <span className="er-sub">Gate pass</span>
                            )}
                            <span className="er-sub">
                              <span className="lab-num">{r.gatePass.number}</span>
                              {r.gatePass.printedAt.length > 1 ? ` · printed ${r.gatePass.printedAt.length}×` : ''}
                            </span>
                          </span>
                        )}
                        {r.summaryId && r.orderId && (
                          <span className="dis-reprint">
                            <button type="button" className="btn-secondary btn-sm" disabled={busy !== null} onClick={() => void reprintSummary(r)}>
                              <Printer size={13} aria-hidden="true" /> {busy === `summary:${r.planId}` ? 'Printing…' : 'Summary'}
                              <span className="sr-only"> for {r.patient.name}</span>
                            </button>
                          </span>
                        )}
                        {!r.gatePass && !r.summaryId && <span className="er-ok">—</span>}
                        {rowError && (
                          <p className="er-error" role="alert">
                            {rowError}
                          </p>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
