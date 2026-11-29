import React, { useEffect, useRef, useState } from 'react';
import { MessageSquarePlus, Phone, Search, UserRound } from 'lucide-react';
import { supportService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SupportOwner, SupportTicketDetail, SupportTicketQuery, SupportTicketRow, SupportTicketType } from '../../types';
import { useNow } from '../../hooks/useNow';
import { timeLeft } from '../../utils/coordinator';
import { split, tableMin } from '../../utils/layout';
import { OWNER_LABEL, PRIORITY_LABEL, PRIORITY_TONE, SHOWN_TONE, TICKET_TYPES, TICKET_TYPE_LABEL } from '../../utils/support';
import { RowTime } from '../agents/RowTime';
import { NewInquiryDialog } from './NewInquiryDialog';
import { SupportTicketPanel } from './SupportTicketPanel';

/** A filter or the search settles for this long, and a burst of live events costs one request. */
const LOAD_MS = 250;
const SEARCH_MAX = 80;
const LIMIT = 200;

type Shown = NonNullable<SupportTicketQuery['shown']> | '';
const SHOWN_OPTIONS: { value: Shown; label: string }[] = [
  { value: '', label: 'Every status' },
  { value: 'open', label: 'Open' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'waiting', label: 'Waiting on caller' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'escalated', label: 'Escalated' }
];
const OWNERS = Object.keys(OWNER_LABEL) as SupportOwner[];

/** The filter an overview insight names: "escalated" is a status; "complaint" is a type. */
function fromInsight(filter: string | null | undefined): { shown: Shown; type: SupportTicketType | '' } {
  if (filter === 'escalated') return { shown: 'escalated', type: '' };
  if (filter && (TICKET_TYPES as string[]).includes(filter)) return { shown: '', type: filter as SupportTicketType };
  return { shown: '', type: '' };
}

interface SupportTicketsTabProps {
  /** useSupport's version: the list reloads when it changes. */
  version: number;
  /** useSupport's eventVersion: the open panel reloads when it changes. */
  eventVersion: number;
  /** After a change made here: reload the overview. */
  onChanged(): void;
  /** The filter an insight opened the tab with (a status or a type); null when the tab was chosen by hand. */
  filter: string | null;
  /** A ticket another screen asked this page to open ("Open ticket"). */
  staged: string | null;
}

/**
 * Inquiries & Tickets (layout A): every ticket, newest first, filtered by status, type and owner and searched by
 * number, name, phone or question on the server; Today or All. The chosen ticket's panel sits beside it.
 */
export const SupportTicketsTab: React.FC<SupportTicketsTabProps> = ({ version, eventVersion, onChanged, filter, staged }) => {
  const [initial] = useState(() => fromInsight(filter));
  const [shown, setShown] = useState<Shown>(initial.shown);
  const [type, setType] = useState<SupportTicketType | ''>(initial.type);
  const [owner, setOwner] = useState<SupportOwner | ''>('');
  const [q, setQ] = useState('');
  const [today, setToday] = useState(false);
  const [rows, setRows] = useState<SupportTicketRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(staged);
  const [focusTick, setFocusTick] = useState(() => (staged ? 1 : 0));
  const [creating, setCreating] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const seq = useRef(0);
  const loaded = useRef(false);
  const query = q.trim();
  const filtered = !!(shown || type || owner || query || today);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = window.setTimeout(
      () => {
        supportService
          .tickets({ shown: shown || undefined, ticketType: type || undefined, owner: owner || undefined, q: query || undefined, today, limit: LIMIT })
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
  }, [shown, type, owner, query, today, version, tries]);

  // A chosen ticket takes focus; on a stacked layout the panel sits below the table, so bring it into view.
  useEffect(() => {
    if (focusTick === 0) return;
    const frame = window.requestAnimationFrame(() => {
      if (window.matchMedia('(max-width: 1100px)').matches) panelRef.current?.scrollIntoView({ block: 'start' });
      headingRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusTick]);

  const select = (id: string) => {
    setSelectedId(id);
    setFocusTick((n) => n + 1);
  };
  const clear = () => {
    setShown('');
    setType('');
    setOwner('');
    setQ('');
    setToday(false);
  };
  /** The new ticket may not match the filters on screen: clear them, so it shows, then open it. */
  const created = (t: SupportTicketDetail) => {
    clear();
    select(t.id);
    setTries((n) => n + 1);
    onChanged();
  };

  return (
    <div className="bagent-overview sup-body">
      {rows && error && (
        <p className="bagent-banner" role="alert">
          Showing the list as last loaded. {error}
        </p>
      )}
      <div className="split er-split" style={split('minmax(340px, 440px)')}>
        <TicketsTable
          rows={rows}
          error={error}
          onRetry={() => setTries((n) => n + 1)}
          selectedId={selectedId}
          onSelect={select}
          empty={filtered ? 'No ticket matches these filters.' : 'No tickets yet.'}
          toolbar={
            <div className="rev-filters sup-filters">
              <label className="rev-search">
                <Search size={14} aria-hidden="true" />
                <input
                  type="search"
                  className="input-field"
                  placeholder="Number, name, phone or question"
                  aria-label="Search tickets"
                  value={q}
                  maxLength={SEARCH_MAX}
                  onChange={(e) => setQ(e.target.value)}
                />
              </label>
              <select className="rev-select" aria-label="Filter by status" value={shown} onChange={(e) => setShown(e.target.value as Shown)}>
                {SHOWN_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select className="rev-select" aria-label="Filter by type" value={type} onChange={(e) => setType(e.target.value as SupportTicketType | '')}>
                <option value="">Every type</option>
                {TICKET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TICKET_TYPE_LABEL[t]}
                  </option>
                ))}
              </select>
              <select className="rev-select" aria-label="Filter by owner" value={owner} onChange={(e) => setOwner(e.target.value as SupportOwner | '')}>
                <option value="">Every owner</option>
                {OWNERS.map((o) => (
                  <option key={o} value={o}>
                    {OWNER_LABEL[o]}
                  </option>
                ))}
              </select>
              <div className="bagent-filters" role="group" aria-label="Opened">
                <button type="button" className={`chip-btn${!today ? ' active' : ''}`} aria-pressed={!today} onClick={() => setToday(false)}>
                  All
                </button>
                <button type="button" className={`chip-btn${today ? ' active' : ''}`} aria-pressed={today} onClick={() => setToday(true)}>
                  Today
                </button>
              </div>
              {filtered && (
                <button type="button" className="btn-secondary btn-sm" onClick={clear}>
                  Clear filters
                </button>
              )}
            </div>
          }
          onNew={() => setCreating(true)}
        />
        <SupportTicketPanel
          ticketId={selectedId}
          version={eventVersion}
          onChanged={() => {
            setTries((n) => n + 1);
            onChanged();
          }}
          panelRef={panelRef}
          headingRef={headingRef}
        />
      </div>
      {creating && <NewInquiryDialog onClose={() => setCreating(false)} onDone={created} />}
    </div>
  );
};

interface TicketsTableProps {
  rows: SupportTicketRow[] | null;
  error: string | null;
  onRetry(): void;
  selectedId: string | null;
  onSelect(id: string): void;
  empty: string;
  toolbar: React.ReactNode;
  onNew(): void;
}

const TicketsTable: React.FC<TicketsTableProps> = ({ rows, error, onRetry, selectedId, onSelect, empty, toolbar, onNew }) => {
  // The clock moves with real time, not only with data.
  const now = useNow();
  return (
    <section className="medios-card bagent-card sup-tickets" aria-label="Tickets">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Inquiries &amp; Tickets{rows ? ` (${rows.length})` : ''}</h3>
          <span className="bagent-hint">Newest first</span>
        </div>
        <button type="button" className="btn-primary btn-sm" onClick={onNew}>
          <MessageSquarePlus size={14} aria-hidden="true" /> New inquiry
        </button>
      </div>
      {toolbar}
      {!rows ? (
        error ? (
          <p className="data-empty" role="alert">
            {error}{' '}
            <button type="button" className="btn-secondary btn-sm" onClick={onRetry}>
              Try again
            </button>
          </p>
        ) : (
          <p className="data-empty">Loading the tickets…</p>
        )
      ) : rows.length === 0 ? (
        <p className="data-empty">{empty}</p>
      ) : (
        <div className="table-scroll" style={tableMin(520)}>
          <table className="data-table er-table sup-table">
            <thead>
              <tr>
                <th scope="col">Ticket</th>
                <th scope="col">Caller</th>
                <th scope="col">Type</th>
                <th scope="col">Priority</th>
                <th scope="col">Status</th>
                <th scope="col">Clock</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const selected = r.id === selectedId;
                const unanswered = r.state !== 'resolved' && !r.roundAnsweredAt;
                const left = unanswered ? timeLeft(r.dueAt, now) : null;
                return (
                  <tr key={r.id} className={`er-row${selected ? ' selected' : ''}${left?.late ? ' is-late' : ''}`} onClick={() => onSelect(r.id)}>
                    <td>
                      <button
                        type="button"
                        className="er-select"
                        aria-pressed={selected}
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect(r.id);
                        }}
                      >
                        <span className="er-name">{r.number}</span>
                        <RowTime iso={r.openedAt} className="er-sub" />
                      </button>
                    </td>
                    <td>
                      <span className="labov-who" data-tip={r.question}>
                        <UserRound size={14} strokeWidth={2} aria-hidden="true" />
                        <span>{r.callerName || r.patientName || 'Unknown caller'}</span>
                      </span>
                      {r.callerPhone && (
                        <span className="er-sub lab-block">
                          <Phone size={10} aria-hidden="true" /> {r.callerPhone}
                        </span>
                      )}
                      {r.patientName && r.patientName !== r.callerName && (
                        <span className="er-sub lab-block">
                          Patient: {r.patientName} · {r.patientUhid}
                        </span>
                      )}
                    </td>
                    <td>
                      {TICKET_TYPE_LABEL[r.ticketType] ?? r.typeLabel}
                      <span className="er-sub lab-block">{OWNER_LABEL[r.owner] ?? r.ownerLabel}</span>
                    </td>
                    <td>
                      <span className={`status-pill sm ${PRIORITY_TONE[r.priority]}`}>{PRIORITY_LABEL[r.priority]}</span>
                    </td>
                    <td>
                      <span className={`status-pill sm ${SHOWN_TONE[r.shown] ?? 'gray'}`}>{r.shown}</span>
                    </td>
                    <td>{left ? <span className={left.late ? 'er-late' : 'ph-due'}>{left.text}</span> : <span className="er-ok">—</span>}</td>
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
