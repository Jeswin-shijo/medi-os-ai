import React, { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DischargeSummaryRow } from '../../types';
import { dayAndTime } from '../../utils/beds';
import { canOrderDischarge } from '../../utils/discharge';
import { tableMin } from '../../utils/layout';
import { DischargeSummaryEditor } from './DischargeSummaryEditor';

/** A burst of live events costs one request. */
const LOAD_MS = 250;

interface SummariesToSignProps {
  role: string;
  /** useDischarge's version: the list reloads when it changes. */
  version: number;
  /** After a change made here: reload the overview. */
  onChanged(): void;
}

/**
 * Summaries to sign (design 7): the drafts of orders in progress waiting for a doctor, oldest first. Each opens the
 * summary editor: a doctor or an admin signs it there; nurses and the front desk read it.
 */
export const SummariesToSign: React.FC<SummariesToSignProps> = ({ role, version, onChanged }) => {
  const [rows, setRows] = useState<DischargeSummaryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  /** The row whose summary is open, and whether its order is still in progress (M2: a refusal makes the opener check). */
  const [open, setOpen] = useState<{ row: DischargeSummaryRow; orderOpen: boolean } | null>(null);
  const seq = useRef(0);
  const loaded = useRef(false);
  const canSign = canOrderDischarge(role);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = window.setTimeout(
      () => {
        dischargeService
          .toSign()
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

  /**
   * After a refusal (the order cancelled, or the patient gone), read the plan: the editor stays editable only while
   * this order is still in progress. A failed read leaves it as it is; the server refuses changes anyway.
   */
  const checkOrder = async (row: DischargeSummaryRow) => {
    try {
      const { order } = await dischargeService.detail(row.planId);
      const still = !!order && order.id === row.orderId && (order.state === 'ordered' || order.state === 'ready');
      setOpen((cur) => (cur && cur.row.summaryId === row.summaryId ? { ...cur, orderOpen: still } : cur));
    } catch {
      // Unchanged.
    }
  };

  return (
    <section className="medios-card bagent-card dis-list" aria-label="Summaries to sign">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Summaries to sign</h3>
          <span className="bagent-hint">{canSign ? 'Oldest draft first. Check each section, then sign.' : 'Oldest draft first. A doctor signs them; you can read each one.'}</span>
        </div>
        {rows && rows.length > 0 && <span className="bagent-hint">{rows.length === 1 ? '1 summary' : `${rows.length} summaries`}</span>}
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
          <p className="data-empty">Loading the summaries…</p>
        )
      ) : rows.length === 0 ? (
        <p className="data-empty">No summary is waiting to be signed.</p>
      ) : (
        <div className="table-scroll" style={tableMin(640)}>
          <table className="data-table er-table dis-table">
            <thead>
              <tr>
                <th scope="col">Patient</th>
                <th scope="col">Bed</th>
                <th scope="col">Summary</th>
                <th scope="col">Ordered by</th>
                <th scope="col">Drafted</th>
                <th scope="col">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.summaryId} className="er-row" onClick={() => setOpen({ row: r, orderOpen: true })}>
                  <td>
                    <span className="er-name">{r.patient.name}</span>
                    <span className="er-sub lab-block">{r.patient.uhid}</span>
                  </td>
                  <td>
                    <span className="dis-bed">{r.bedLabel}</span>
                    <span className="er-sub lab-block">{r.wardName}</span>
                  </td>
                  <td>
                    <span className="dis-sum-title">
                      {r.title}
                      {r.reopened && <span className="status-pill sm orange">Re-opened</span>}
                      {r.courseSource === 'ai-sample' && <span className="status-pill sm purple">SAMPLE</span>}
                    </span>
                  </td>
                  <td>
                    {r.orderedBy || '—'}
                    {r.doctor && r.doctor !== r.orderedBy && <span className="er-sub lab-block">Admitted under {r.doctor}</span>}
                  </td>
                  <td className="dis-nowrap">{dayAndTime(r.draftedAt)}</td>
                  <td className="dis-row-action">
                    <button
                      type="button"
                      className={canSign ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpen({ row: r, orderOpen: true });
                      }}
                    >
                      <FileText size={13} aria-hidden="true" /> {canSign ? 'Review and sign' : 'Read'}
                      <span className="sr-only"> for {r.patient.name}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && (
        <DischargeSummaryEditor
          orderId={open.row.orderId}
          patientName={open.row.patient.name}
          role={role}
          orderOpen={open.orderOpen}
          onClose={() => setOpen(null)}
          onChanged={() => {
            setTries((n) => n + 1);
            onChanged();
          }}
          onRefused={() => void checkOrder(open.row)}
        />
      )}
    </section>
  );
};
