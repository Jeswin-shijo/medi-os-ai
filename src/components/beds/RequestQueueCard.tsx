import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { BedRequest } from '../../types';
import { requestTypeLabel } from '../../utils/beds';
import { RequestQueue } from './RequestQueue';

type Kind = 'all' | 'Admission' | 'Transfer' | 'Step-down';
const KINDS: { id: Kind; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'Admission', label: 'Admission' },
  { id: 'Transfer', label: 'Transfer' },
  { id: 'Step-down', label: 'Step-down' }
];

interface RequestQueueCardProps {
  title: string;
  /** Newest first; the latest page from the API. */
  requests: BedRequest[];
  loaded: boolean;
  error: string | null;
  /** Open requests in all, for the title. */
  openCount: number;
  rows: number;
  onOpen(r: BedRequest): void;
  onViewAll(): void;
  /** Shown to the roles that may admit. */
  onAdmit?: () => void;
}

/** The overview's request queue (mockups: "Bed Requests Queue" and "Bed Queue"), filtered by kind, newest first. */
export const RequestQueueCard: React.FC<RequestQueueCardProps> = ({ title, requests, loaded, error, openCount, rows, onOpen, onViewAll, onAdmit }) => {
  const [kind, setKind] = useState<Kind>('all');
  const shown = (kind === 'all' ? requests : requests.filter((r) => requestTypeLabel(r) === kind)).slice(0, rows);
  return (
    <section className="medios-card bagent-card rq-card" aria-label={title}>
      <div className="card-header-row">
        <h3 className="card-title">
          {title} ({openCount} open)
        </h3>
        <div className="er-card-actions">
          {onAdmit && (
            <button type="button" className="btn-outline-blue btn-sm" onClick={onAdmit}>
              <Plus size={14} aria-hidden="true" />
              Admit patient
            </button>
          )}
          <button type="button" className="text-link" onClick={onViewAll}>
            View all
          </button>
        </div>
      </div>
      <div className="bagent-filters rq-card-chips" role="group" aria-label="Filter by kind">
        {KINDS.map((k) => (
          <button key={k.id} type="button" className={`chip-btn${kind === k.id ? ' active' : ''}`} aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
            {k.label}
          </button>
        ))}
      </div>
      {!loaded ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading requests…'}
        </p>
      ) : shown.length === 0 && kind !== 'all' ? (
        <p className="data-empty">No recent {kind.toLowerCase()} requests.</p>
      ) : (
        <RequestQueue compact requests={shown} onOpen={onOpen} />
      )}
    </section>
  );
};
