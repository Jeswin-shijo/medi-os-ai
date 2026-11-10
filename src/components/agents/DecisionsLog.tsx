import React, { useEffect, useMemo, useState } from 'react';
import type { AgentMessage } from '../../types';
import { agentName, messageOwner, realDayAndTime, splitEscalation, typeLabel } from '../../utils/coordinator';
import { AgentTile } from './AgentTile';
import { RowTime } from './RowTime';
import { LivePill } from '../beds/LivePill';
import { useMediaQuery } from '../../hooks/useMediaQuery';

/** Phones and narrow tablets show this many rows first; the rest open with "Show all". */
const SHORT_LIST = 8;

/** How each routed message ended. An open escalation and a missed clock say so; plain notices read Delivered. */
const ResultPill: React.FC<{ m: AgentMessage }> = ({ m }) => {
  if (m.state === 'failed') return <span className="status-pill sm red co-result">Failed</span>;
  if (m.state === 'pending') return <span className="status-pill sm orange co-result">Pending</span>;
  if (m.type === 'escalation.raised') return m.resolvedAt ? <span className="status-pill sm green co-result">Acknowledged</span> : <span className="status-pill sm red co-result">Escalated</span>;
  if (m.type === 'clock.expired') return <span className="status-pill sm orange co-result">Overdue</span>;
  if (m.resolvedAt) return <span className="status-pill sm green co-result">Completed</span>;
  if (m.opensWork) return <span className="status-pill sm blue co-result">In progress</span>;
  return <span className="status-pill sm green co-result">Delivered</span>;
};

interface DecisionsLogProps {
  /** Latest first. */
  messages: AgentMessage[];
  loaded: boolean;
  error: string | null;
  live: boolean;
  selectedCaseId: string | null;
  onOpenCase(caseId: string): void;
}

const newest = (ms: AgentMessage[]) => ms.reduce((max, m) => (m.createdAt > max ? m.createdAt : max), '');

/** The trigger (what happened) and the action (what the Coordinator did about it), in the log's two columns. */
function describe(m: AgentMessage): { trigger: string; detail: string | null; action: string } {
  if (m.type === 'escalation.raised') {
    const e = splitEscalation(m.summary);
    return { trigger: e.ref ? `${e.headline} · ${e.ref}` : e.headline, detail: e.detail, action: e.to ? `Escalated to ${e.to}` : 'Escalated' };
  }
  if (m.type === 'clock.expired') return { trigger: m.summary, detail: null, action: 'Deadline passed' };
  const others = m.to.filter((k) => k !== 'coordinator');
  return { trigger: m.summary, detail: null, action: others.length ? `Routed to ${others.map(agentName).join(', ')}` : typeLabel(m.type) };
}

/** Every message the Coordinator routed: when, what triggered it, what was done, and how it ended. */
export const DecisionsLog: React.FC<DecisionsLogProps> = ({ messages, loaded, error, live, selectedCaseId, onOpenCase }) => {
  // Only rows newer than what the first load showed slide in (240 ms); the first page just appears.
  const [baseline, setBaseline] = useState<string | null>(null);
  useEffect(() => {
    if (!loaded || baseline !== null) return;
    // Set from a frame callback, not synchronously, so the first page is never marked new.
    const frame = window.requestAnimationFrame(() => setBaseline(newest(messages)));
    return () => window.cancelAnimationFrame(frame);
  }, [loaded, baseline, messages]);
  const isNew = (m: AgentMessage) => baseline !== null && m.createdAt > baseline;
  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const narrow = useMediaQuery('(max-width: 900px)');
  const [all, setAll] = useState(false);
  const shown = narrow && !all ? messages.slice(0, SHORT_LIST) : messages;

  return (
    <section className="medios-card bagent-card co-card co-logcard" aria-label="Live decisions and routing log">
      <div className="card-header-row">
        <div className="bagent-title-group co-title-live">
          <h3 className="card-title">Live Decisions & Routing Log</h3>
          <LivePill live={live} />
        </div>
        <span className="bagent-hint">Latest 50</span>
      </div>
      {!loaded ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading the log…'}
        </p>
      ) : messages.length === 0 ? (
        <p className="data-empty">Nothing routed yet.</p>
      ) : (
        <>
          <div className="co-logrow co-loghead" aria-hidden="true">
            <span>Time</span>
            <span>Trigger</span>
            <span>Action taken</span>
            <span>Result</span>
          </div>
          <ul className="co-list co-log">
            {shown.map((m) => {
              const who = messageOwner(m, byId);
              const d = describe(m);
              const body = (
                <>
                  <RowTime iso={m.createdAt} className="co-log-time" tip={realDayAndTime(m.createdAt)} />
                  <span className="co-log-trigger" data-tip={d.detail ?? undefined}>
                    <AgentTile agent={who} size={22} />
                    <span className="co-log-text">
                      <span className="co-summary">{d.trigger}</span>
                      <span className="co-log-sub">{d.action}</span>
                    </span>
                  </span>
                  <span className="co-log-action">{d.action}</span>
                  <span className="co-log-result">
                    <ResultPill m={m} />
                  </span>
                </>
              );
              return (
                <li key={m.id} className={`co-item${isNew(m) ? ' co-row-enter' : ''}`}>
                  {m.case ? (
                    <button
                      type="button"
                      className="co-row co-logrow"
                      aria-label={`${agentName(who)}: ${d.trigger}. ${d.action}.`}
                      aria-current={m.case === selectedCaseId ? 'true' : undefined}
                      onClick={() => onOpenCase(m.case as string)}
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="co-row co-logrow is-static">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {narrow && messages.length > SHORT_LIST && (
            <div className="co-card-foot">
              <button type="button" className="text-link" aria-expanded={all} onClick={() => setAll((v) => !v)}>
                {all ? 'Show fewer' : `Show all ${messages.length}`}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
