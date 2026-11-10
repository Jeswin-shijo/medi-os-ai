import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Plus } from 'lucide-react';
import type { AgentKey, AgentMessage, Priority, RequestType } from '../../types';
import { ago, agentName, PRIORITY_LABELS, PRIORITY_PILLS, typeLabel } from '../../utils/coordinator';
import { RowTime } from './RowTime';
import { AgentTile } from './AgentTile';

type Filter = 'all' | Priority;
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'critical', label: 'Critical' },
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'low', label: 'Low' }
];

interface CoordinationQueueProps {
  /** Open work, in the order the API sends it (emergencies first). */
  messages: AgentMessage[];
  loaded: boolean;
  error: string | null;
  selectedCaseId: string | null;
  onOpenCase(caseId: string): void;
  /** Request types the person may raise; empty hides the button. */
  requestTypes: RequestType[];
  onNewRequest(type: RequestType): void;
}

/** "MHK202500198: admission bed requested (high)" → the patient's number in its own column and the request as words. */
function splitSummary(summary: string): { who: string | null; what: string } {
  const m = /^([A-Z]{2,5}\d{5,}):\s*(.+)$/.exec(summary);
  if (!m) return { who: null, what: summary };
  // The priority already shows as a badge, so a trailing "(high)" is dropped from the words.
  const words = m[2].replace(/\s*\((critical|high|medium|low)\)$/i, '');
  return { who: m[1], what: words.charAt(0).toUpperCase() + words.slice(1) };
}

/** Open work waiting on an agent or a person: priority, summary, which agent, how long ago. */
export const CoordinationQueue: React.FC<CoordinationQueueProps> = ({ messages, loaded, error, selectedCaseId, onOpenCase, requestTypes, onNewRequest }) => {
  const [filter, setFilter] = useState<Filter>('all');
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menu]);

  const shown = filter === 'all' ? messages : messages.filter((m) => m.priority === filter);
  const byAgent = [...messages.reduce((acc, m) => acc.set(m.from, (acc.get(m.from) ?? 0) + 1), new Map<AgentKey, number>())].sort((a, b) => b[1] - a[1]);
  const count = (f: Filter) => (f === 'all' ? messages.length : messages.filter((m) => m.priority === f).length);
  // Critical shows only while something is critical, as the mockup's chips; the others always show.
  const filters = FILTERS.filter((f) => f.id !== 'critical' || count('critical') > 0 || filter === 'critical');

  return (
    <section className="medios-card bagent-card co-card co-queue" aria-label="Coordination queue">
      <div className="card-header-row">
        <h3 className="card-title">Coordination Queue ({messages.length})</h3>
        {requestTypes.length > 0 && (
          <div className="co-newwrap" ref={menuRef}>
            <button type="button" className="btn-outline-blue btn-sm" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>
              <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
              New Request
              <ChevronDown size={13} aria-hidden="true" />
            </button>
            {menu && (
              <div className="pop-menu co-menu" role="menu">
                {requestTypes.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenu(false);
                      onNewRequest(t);
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="bagent-filters co-chips" role="group" aria-label="Filter by priority">
        {filters.map((f) => (
          <button key={f.id} type="button" className={`chip-btn${filter === f.id ? ' active' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label} ({count(f.id)})
          </button>
        ))}
      </div>
      {!loaded ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading the queue…'}
        </p>
      ) : shown.length === 0 ? (
        <p className="data-empty">{messages.length ? 'Nothing open at this priority.' : 'Nothing is waiting. Open work shows up here.'}</p>
      ) : (
        <ul className="co-list">
          {shown.map((m) => {
            const { who, what } = splitSummary(m.summary);
            const body = (
              <>
                <RowTime iso={m.createdAt} className="co-q-time" tip={ago(m.createdAt, now)} />
                <span className="co-q-tile" data-tip={`${agentName(m.from)} Agent`}>
                  <AgentTile agent={m.from} size={24} />
                </span>
                <span className="co-q-what">
                  <span className="co-summary">{what}</span>
                  <span className="co-q-type">{who ?? typeLabel(m.type)}</span>
                </span>
                <span className="co-q-agent">{agentName(m.from)}</span>
                <span className={`status-pill sm co-q-pri ${PRIORITY_PILLS[m.priority]}`}>{PRIORITY_LABELS[m.priority]}</span>
              </>
            );
            return (
              <li key={m.id} className="co-item">
                {m.case ? (
                  <button type="button" className="co-row co-qrow" aria-current={m.case === selectedCaseId ? 'true' : undefined} onClick={() => onOpenCase(m.case as string)}>
                    {body}
                  </button>
                ) : (
                  <div className="co-row co-qrow is-static">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {loaded && messages.length > 0 && (
        <div className="co-card-foot co-q-foot" aria-label="Open work by agent">
          <span className="bagent-hint">Open by agent</span>
          {byAgent.map(([agent, n]) => (
            <span key={agent} className="co-q-count">
              <AgentTile agent={agent} size={18} />
              {agentName(agent)} {n}
            </span>
          ))}
        </div>
      )}
    </section>
  );
};
