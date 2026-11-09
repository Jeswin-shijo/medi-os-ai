import React, { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { dischargeService } from '../../services';
import { errorMessage } from '../../services/api';
import type { DischargeQueueRow, DischargeQueueStatus } from '../../types';
import { canOrderDischarge } from '../../utils/discharge';
import { split } from '../../utils/layout';
import { ChecklistCard } from './DischargeOverview';
import { DischargeQueueTable } from './DischargeQueueTable';
import { TargetDateDialog } from './TargetDateDialog';

/** A filter or the search settles for this long, and a burst of live events costs one request. */
const LOAD_MS = 250;
/** The server takes at most this much search text. */
const SEARCH_MAX = 100;

const STATUS_OPTIONS: { value: DischargeQueueStatus | ''; label: string }[] = [
  { value: '', label: 'Every status' },
  { value: 'planned', label: 'Planned' },
  { value: 'due', label: 'Due (today, tomorrow or overdue)' },
  { value: 'overdue', label: 'Overdue' },
  { value: 'ordered', label: 'Ordered' },
  { value: 'ready', label: 'Ready to leave' }
];

/** The names seen so far, sorted: the ward and doctor choices never shrink while a filter is on. */
const merged = (known: string[], more: string[]): string[] => {
  const all = [...new Set([...known, ...more.filter(Boolean)])].sort((a, b) => a.localeCompare(b));
  return all.length === known.length && all.every((v, i) => v === known[i]) ? known : all;
};

interface DischargeQueueTabProps {
  role: string;
  /** useDischarge's version: the list reloads when it changes. */
  version: number;
  /** useDischarge's eventVersion: the checklist panel reloads when it changes. */
  eventVersion: number;
  /** After a change made here: reload the overview. */
  onChanged(): void;
  selectedPlanId: string | null;
  onSelect(planId: string): void;
  panelRef: React.RefObject<HTMLElement | null>;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}

/**
 * The Queue tab (design 7): every discharge plan in progress, later target days included, filtered by ward, doctor
 * and status and searched by patient, UHID or bed, all on the server. There is no "my patients" default: the plan's
 * doctor is the admitting doctor, who may not be the one discharging. The chosen plan's checklist shows beside it, and
 * a doctor or an admin changes a plan's target day from its row.
 */
export const DischargeQueueTab: React.FC<DischargeQueueTabProps> = ({ role, version, eventVersion, onChanged, selectedPlanId, onSelect, panelRef, headingRef }) => {
  const [ward, setWard] = useState('');
  const [doctor, setDoctor] = useState('');
  const [status, setStatus] = useState<DischargeQueueStatus | ''>('');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<DischargeQueueRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [wards, setWards] = useState<string[]>([]);
  const [doctors, setDoctors] = useState<string[]>([]);
  const [tries, setTries] = useState(0);
  const [target, setTarget] = useState<DischargeQueueRow | null>(null);
  /** Each load takes a number; one that comes back after a newer one started is dropped. */
  const seq = useRef(0);
  const loaded = useRef(false);
  const query = q.trim();
  const filtered = !!(ward || doctor || status || query);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = window.setTimeout(
      () => {
        dischargeService
          .queue({ ward: ward || undefined, doctor: doctor || undefined, status: status || undefined, q: query || undefined })
          .then((next) => {
            if (seq.current !== mine) return;
            loaded.current = true;
            setRows(next);
            setError(null);
            setWards((known) => merged(known, next.map((r) => r.wardName)));
            setDoctors((known) => merged(known, next.map((r) => r.doctor)));
          })
          .catch((err) => seq.current === mine && setError(errorMessage(err)));
      },
      loaded.current ? LOAD_MS : 0
    );
    return () => window.clearTimeout(timer);
  }, [ward, doctor, status, query, version, tries]);

  const clear = () => {
    setWard('');
    setDoctor('');
    setStatus('');
    setQ('');
  };

  const toolbar = (
    <div className="rev-filters dis-filters">
      <label className="rev-search">
        <Search size={14} aria-hidden="true" />
        <input
          type="search"
          className="input-field"
          placeholder="Patient, UHID or bed"
          aria-label="Search discharge plans"
          value={q}
          maxLength={SEARCH_MAX}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      <select className="rev-select" aria-label="Filter by ward" value={ward} onChange={(e) => setWard(e.target.value)}>
        <option value="">Every ward</option>
        {wards.map((w) => (
          <option key={w} value={w}>
            {w}
          </option>
        ))}
      </select>
      <select className="rev-select" aria-label="Filter by doctor" value={doctor} onChange={(e) => setDoctor(e.target.value)}>
        <option value="">Every doctor</option>
        {doctors.map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </select>
      <select className="rev-select" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value as DischargeQueueStatus | '')}>
        {STATUS_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {filtered && (
        <button type="button" className="btn-secondary btn-sm" onClick={clear}>
          Clear filters
        </button>
      )}
    </div>
  );

  const selectedRow = rows?.find((r) => r.planId === selectedPlanId) ?? null;
  return (
    <div className="bagent-overview dis-body">
      {rows && error && (
        <p className="bagent-banner" role="alert">
          Showing the list as last loaded. {error}
        </p>
      )}
      <div className="split er-split" style={split('minmax(320px, 400px)')}>
        <DischargeQueueTable
          rows={rows}
          error={error}
          onRetry={() => setTries((n) => n + 1)}
          selectedId={selectedPlanId}
          onSelect={(r) => onSelect(r.planId)}
          title="Every discharge plan"
          hint="Longest waiting first, later target days last"
          empty={filtered ? 'No discharge plan matches these filters.' : 'No discharge plan is in progress.'}
          toolbar={toolbar}
          showTarget
          onChangeTarget={canOrderDischarge(role) ? setTarget : undefined}
        />
        <ChecklistCard planId={selectedPlanId} row={selectedRow} role={role} version={eventVersion} panelRef={panelRef} headingRef={headingRef} onChanged={onChanged} />
      </div>
      {target && (
        <TargetDateDialog
          planId={target.planId}
          patientName={target.patient.name}
          targetDay={target.targetDay}
          onClose={() => setTarget(null)}
          onDone={() => {
            setTries((n) => n + 1);
            onChanged();
          }}
        />
      )}
    </div>
  );
};
