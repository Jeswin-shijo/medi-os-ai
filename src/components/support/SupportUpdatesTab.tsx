import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Send, X } from 'lucide-react';
import { supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { PatientUpdateView, SupportHoldReason, SupportSkipReason, SupportTrigger, SupportUpdateStatus } from '../../types';
import { tableMin } from '../../utils/layout';
import {
  HOLD_REASON_LABEL,
  SKIP_REASON_LABEL,
  TRIGGERS,
  TRIGGER_LABEL,
  UPDATE_REASONS,
  UPDATE_REASON_LABEL,
  UPDATE_STATUS_LABEL,
  UPDATE_STATUS_TONE,
  canSendSupport
} from '../../utils/support';
import { RowTime } from '../agents/RowTime';
import { useErAction } from '../er/useErAction';

const LOAD_MS = 250;
const LIMIT = 200;
const STATUSES = Object.keys(UPDATE_STATUS_LABEL) as SupportUpdateStatus[];

type Reason = SupportSkipReason | SupportHoldReason;

/** The filter an overview insight names: "held" is a status; a reason (such as "no-consent") is a reason. */
function fromInsight(filter: string | null | undefined): { status: SupportUpdateStatus | ''; reason: Reason | '' } {
  if (filter && (STATUSES as string[]).includes(filter)) return { status: filter as SupportUpdateStatus, reason: '' };
  if (filter && (UPDATE_REASONS as string[]).includes(filter)) return { status: '', reason: filter as Reason };
  return { status: '', reason: '' };
}

/** "Waiting for 07:00", "Held", "Skipped: No consent" and so on, with the reason that explains it. */
function statusText(u: PatientUpdateView): string {
  if (u.status === 'waiting' && u.sendAt) {
    const t = new Date(u.sendAt);
    return `Waiting for ${t.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  }
  if (u.status === 'skipped' && u.reason) return `Skipped: ${SKIP_REASON_LABEL[u.reason as SupportSkipReason] ?? u.reason}`;
  return UPDATE_STATUS_LABEL[u.status] ?? u.status;
}

interface SupportUpdatesTabProps {
  role: string;
  version: number;
  /** After a change made here: reload the overview. */
  onChanged(): void;
  /** The filter an insight opened the tab with (a status or a reason); null when the tab was chosen by hand. */
  filter: string | null;
}

/**
 * Family Updates: every update the agent made, newest first, filtered by status, reason and trigger. A row opens to show the
 * text. Front desk and admins send (only when the automatic switch is what holds it) or dismiss a Held update. The number
 * the server sends is masked for everyone but admins.
 */
export const SupportUpdatesTab: React.FC<SupportUpdatesTabProps> = ({ role, version, onChanged, filter }) => {
  const [initial] = useState(() => fromInsight(filter));
  const [status, setStatus] = useState<SupportUpdateStatus | ''>(initial.status);
  const [reason, setReason] = useState<Reason | ''>(initial.reason);
  const [trigger, setTrigger] = useState<SupportTrigger | ''>('');
  const [rows, setRows] = useState<PatientUpdateView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const { busy, error: actionError, run, setError: setActionError } = useErAction();
  const seq = useRef(0);
  const loaded = useRef(false);
  const filtered = !!(status || reason || trigger);
  const canSend = canSendSupport(role);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = window.setTimeout(
      () => {
        supportService
          .updates({ status: status || undefined, reason: reason || undefined, trigger: trigger || undefined, limit: LIMIT })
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
  }, [status, reason, trigger, version, tries]);

  /** The server's answer is the update as it now stands; a refusal shows inline and the row stays. */
  const act = async (name: string, id: string, fn: () => Promise<PatientUpdateView>) => {
    setActionError(null);
    const next = await run(name, fn);
    if (!next) return;
    seq.current++;
    setRows((cur) => cur && cur.map((r) => (r.id === id ? next : r)));
    setTries((n) => n + 1);
    onChanged();
  };

  const clear = () => {
    setStatus('');
    setReason('');
    setTrigger('');
  };
  const sample = rows?.some((r) => r.status === 'sample') ?? false;

  return (
    <div className="bagent-overview sup-body">
      <section className="medios-card bagent-card sup-updates" aria-label="Family updates">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Family Updates{rows ? ` (${rows.length})` : ''}</h3>
            <span className="bagent-hint">Newest first</span>
          </div>
        </div>
        {sample && <p className="sup-sample">Sample mode: messages are not sent. Choosing a WhatsApp or SMS provider is a later step.</p>}
        <div className="rev-filters sup-filters">
          <select className="rev-select" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as SupportUpdateStatus | '')}>
            <option value="">Every status</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {UPDATE_STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <select className="rev-select" aria-label="Filter by reason" value={reason} onChange={(e) => setReason(e.target.value as Reason | '')}>
            <option value="">Every reason</option>
            {UPDATE_REASONS.map((r) => (
              <option key={r} value={r}>
                {UPDATE_REASON_LABEL[r]}
              </option>
            ))}
          </select>
          <select className="rev-select" aria-label="Filter by trigger" value={trigger} onChange={(e) => setTrigger(e.target.value as SupportTrigger | '')}>
            <option value="">Every trigger</option>
            {TRIGGERS.map((t) => (
              <option key={t} value={t}>
                {TRIGGER_LABEL[t]}
              </option>
            ))}
          </select>
          {filtered && (
            <button type="button" className="btn-secondary btn-sm" onClick={clear}>
              Clear filters
            </button>
          )}
        </div>
        {rows && error && (
          <p className="er-error" role="alert">
            Showing the list as last loaded. {error}
          </p>
        )}
        {actionError && (
          <p className="er-error" role="alert">
            {actionError}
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
            <p className="data-empty">Loading the updates…</p>
          )
        ) : rows.length === 0 ? (
          <p className="data-empty">{filtered ? 'No update matches these filters.' : 'No family updates yet.'}</p>
        ) : (
          <div className="table-scroll" style={tableMin(720)}>
            <table className="data-table er-table sup-table sup-static">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Patient</th>
                  <th scope="col">Trigger</th>
                  <th scope="col">To</th>
                  <th scope="col">Language</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.flatMap((r) => {
                  const open = r.id === openId;
                  const held = r.status === 'held';
                  const main = (
                    <tr key={r.id} className={`er-row${open ? ' selected' : ''}`}>
                      <td>
                        <button
                          type="button"
                          className="er-select sup-expander"
                          aria-expanded={open}
                          aria-label={`${open ? 'Hide' : 'Show'} the text of the ${r.triggerLabel} update`}
                          onClick={() => setOpenId(open ? null : r.id)}
                        >
                          {open ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
                          <RowTime iso={r.createdAt} className="er-name" />
                        </button>
                      </td>
                      <td>
                        <span className="er-name">{r.patientName}</span>
                        <span className="er-sub lab-block">{r.patientUhid}</span>
                      </td>
                      <td>{TRIGGER_LABEL[r.trigger] ?? r.triggerLabel}</td>
                      <td>
                        {r.toLabel}
                        {r.to && <span className="er-sub lab-block">{r.to}</span>}
                      </td>
                      <td>{r.language === 'ta' ? 'Tamil' : 'English'}</td>
                      <td>
                        <span className={`status-pill sm ${UPDATE_STATUS_TONE[r.status] ?? 'gray'}`}>{statusText(r)}</span>
                        {held && r.reason && <span className="er-sub lab-block">{HOLD_REASON_LABEL[r.reason as SupportHoldReason] ?? r.reason}</span>}
                      </td>
                      <td>
                        {held && canSend && (
                          <div className="er-actions sup-row-actions">
                            {r.reason === 'auto-off' && (
                              <button
                                type="button"
                                className="btn-primary btn-sm"
                                disabled={busy !== null}
                                onClick={() => void act(`send-${r.id}`, r.id, () => supportService.sendUpdate(r.id))}
                              >
                                <Send size={13} aria-hidden="true" /> {busy === `send-${r.id}` ? 'Sending…' : 'Send now'}
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn-secondary btn-sm"
                              disabled={busy !== null}
                              onClick={() => void act(`dismiss-${r.id}`, r.id, () => supportService.dismissUpdate(r.id))}
                            >
                              <X size={13} aria-hidden="true" /> {busy === `dismiss-${r.id}` ? 'Dismissing…' : 'Dismiss'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                  if (!open) return [main];
                  return [
                    main,
                    <tr key={`${r.id}-text`} className="sup-text-row">
                      <td colSpan={7}>
                        <p className="er-note sup-update-text">{r.text}</p>
                        <p className="er-hint">
                          {r.sourceRef ? `${r.sourceRef} · ` : ''}
                          {r.sentAt ? 'Sent' : 'Made'} <RowTime iso={r.sentAt ?? r.createdAt} className="er-hint" />
                          {r.note ? ` · ${r.note}` : ''}
                        </p>
                      </td>
                    </tr>
                  ];
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
