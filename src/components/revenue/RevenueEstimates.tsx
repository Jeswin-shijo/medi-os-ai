import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Printer } from 'lucide-react';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RevenueBill, RevenueEstimate } from '../../types';
import { displayDateTime } from '../../utils/clinicDate';
import { formatRupees } from '../../utils/money';
import { BILL_KIND_LABEL } from '../../utils/revenue';
import { printEstimate } from '../../utils/revenuePrint';
import { EstimateEditDialog } from './EstimateEditDialog';

interface Row {
  bill: RevenueBill;
  estimate: RevenueEstimate;
}

interface Props {
  version: number;
  onChanged(): void;
}

/** The Estimates tab: a price guide for each running ER or admission bill. The desk edits days and extra lines and prints it. */
export const RevenueEstimates: React.FC<Props> = ({ version, onChanged }) => {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printError, setPrintError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Row | null>(null);
  const [mine, setMine] = useState(0);

  const load = useCallback(() => {
    // Estimates are drafted for stays and procedures, so only ER and admission bills that are not settled are asked.
    Promise.all([revenueService.bills({ state: 'open' }), revenueService.bills({ state: 'final' })])
      .then(async ([open, final]) => {
        const bills = [...open, ...final].filter((b) => b.kind === 'er' || b.kind === 'admission');
        const found = await Promise.all(bills.map(async (bill) => ({ bill, estimate: await revenueService.estimate(bill._id) })));
        setRows(found.filter((r): r is Row => r.estimate !== null).sort((a, b) => b.estimate.at.localeCompare(a.estimate.at)));
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  useEffect(() => {
    load();
  }, [load, version, mine]);

  const print = async (r: Row) => {
    setPrintError(null);
    try {
      const cfg = await revenueService.settings();
      printEstimate(r.estimate, { header: cfg.receiptHeader, billNumber: r.bill.number, patientName: r.bill.patientName, patientUhid: r.bill.patientUhid });
    } catch (err) {
      setPrintError(errorMessage(err));
    }
  };

  return (
    <div className="rev-body rev-bills">
      <section className="medios-card bagent-card" aria-label="Estimates">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Estimates</h3>
            <span className="bagent-hint">
              A price guide built from the bookings and records now. It is not a bill, and it is not a promise. The agent redraws it when bookings change; the days and extra lines you set are kept. A STAT booking is in the estimate, never in the deposit.
            </span>
          </div>
          {rows && <span className="status-pill sm blue">{rows.length} estimate{rows.length === 1 ? '' : 's'}</span>}
        </div>
        {(error || printError) && (
          <p className="data-empty" role="alert">
            {error ?? printError}{' '}
            {error && <button type="button" className="btn-secondary btn-sm" onClick={load}>Try again</button>}
          </p>
        )}
        {!rows && !error ? (
          <p className="data-empty">Loading the estimates…</p>
        ) : rows && rows.length === 0 ? (
          <p className="data-empty">No estimate yet. One is drafted when a patient is admitted or a procedure is booked.</p>
        ) : (
          rows && (
            <ul className="rev-est-list">
              {rows.map((r) => {
                const e = r.estimate;
                const all = e.lines;
                return (
                  <li key={e._id} className="rev-est">
                    <div className="rev-est-head">
                      <div className="rev-bill-id">
                        <span className="er-name">{r.bill.patientName}</span>
                        <span className="er-sub lab-block">
                          {r.bill.number} · {BILL_KIND_LABEL[r.bill.kind] ?? r.bill.kind} · {r.bill.patientUhid} · drafted {displayDateTime(new Date(e.at))}
                        </span>
                      </div>
                      <div className="rev-actions">
                        <button type="button" className="btn-secondary btn-sm" onClick={() => setEditing(r)}>
                          <Pencil size={13} aria-hidden="true" /> Edit
                        </button>
                        <button type="button" className="btn-secondary btn-sm" onClick={() => void print(r)}>
                          <Printer size={13} aria-hidden="true" /> Print
                        </button>
                      </div>
                    </div>
                    <p className="rev-est-meta">
                      {e.days > 0 ? `${e.days} day${e.days === 1 ? '' : 's'} expected` : 'No stay in this estimate'}
                      {e.daysEdited && <span className="status-pill sm gray rev-tag">Days set by the desk</span>}
                      {e.extra.length > 0 && <span className="status-pill sm gray rev-tag">{e.extra.length} extra line{e.extra.length === 1 ? '' : 's'}</span>}
                    </p>
                    <ul className="rev-lines">
                      {all.map((l, i) => (
                        <li key={`${l.name}-${i}`} className="rev-line">
                          <span className="rev-line-top">
                            <span className="rev-line-name">{l.name}</span>
                            <span className="lab-num">{formatRupees(l.amount)}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                    <dl className="rev-totals rev-est-totals">
                      <div className="rev-totals-bal">
                        <dt>Estimated total</dt>
                        <dd>{formatRupees(e.total)}</dd>
                      </div>
                      <div>
                        <dt>Likely range</dt>
                        <dd>{formatRupees(e.low)} to {formatRupees(e.high)}</dd>
                      </div>
                    </dl>
                  </li>
                );
              })}
            </ul>
          )
        )}
      </section>
      {editing && (
        <EstimateEditDialog
          estimate={editing.estimate}
          billNumber={editing.bill.number}
          onClose={() => setEditing(null)}
          onDone={() => {
            setMine((n) => n + 1);
            onChanged();
          }}
        />
      )}
    </div>
  );
};
