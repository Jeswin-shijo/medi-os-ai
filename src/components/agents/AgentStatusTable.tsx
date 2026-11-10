import React from 'react';
import { AGENT_LIST, type AgentStatus } from '../../types';
import { agentVisual } from '../../utils/agentVisuals';
import { AgentTile } from './AgentTile';

/** All nine agents in the client's order: online or not, how much work each holds, and how often it is on time. */
export const AgentStatusTable: React.FC<{ agents: AgentStatus[] | null; error: string | null }> = ({ agents, error }) => {
  const byKey = new Map((agents ?? []).map((a) => [a.key, a]));
  const built = AGENT_LIST.filter((info) => byKey.get(info.key)?.built ?? info.built);
  const allOnline = !!agents && built.every((info) => byKey.get(info.key)?.online);
  return (
    <section className="medios-card bagent-card co-card co-status" aria-label="Agent status">
      <div className="card-header-row">
        <h3 className="card-title">Agent Status</h3>
        {agents && (
          <span className={`co-allonline${allOnline ? ' is-on' : ''}`}>
            <span className="co-dot" aria-hidden="true" />
            {allOnline ? 'All agents online' : `${built.filter((i) => byKey.get(i.key)?.online).length} of ${built.length} online`}
          </span>
        )}
      </div>
      {!agents ? (
        <p className="data-empty" role={error ? 'alert' : undefined}>
          {error ?? 'Loading agents…'}
        </p>
      ) : (
        <table className="co-status-table">
          <thead>
            <tr>
              <th scope="col">Agent</th>
              <th scope="col">
                <span className="co-th-status">Status</span>
              </th>
              <th scope="col">Current load</th>
              <th scope="col" data-tip="Share of work finished on time">
                SLA
              </th>
            </tr>
          </thead>
          <tbody>
            {AGENT_LIST.map((info) => {
              const a = byKey.get(info.key);
              const isBuilt = a?.built ?? info.built;
              const online = !!a?.online;
              const title = agentVisual(info.key).title;
              const pct = a && a.capacity > 0 ? Math.min(100, Math.round((a.open / a.capacity) * 100)) : 0;
              return (
                <tr key={info.key} className={isBuilt ? undefined : 'is-dim'} style={{ '--accent': agentVisual(info.key).accent } as React.CSSProperties}>
                  <th scope="row">
                    <span className="co-status-agent">
                      <AgentTile agent={info.key} size={22} />
                      <span className="co-agent-label">{title}</span>
                    </span>
                  </th>
                  {isBuilt && a ? (
                    <>
                      <td>
                        <span className={`co-online${online ? ' is-on' : ''}`}>
                          <span className="co-dot" aria-hidden="true" data-tip={online ? 'Online' : 'Offline'} />
                          <span className="co-online-text">{online ? 'Online' : 'Offline'}</span>
                        </span>
                      </td>
                      <td>
                        {a.capacity > 0 ? (
                          <span className="co-load">
                            <span
                              className={`co-load-bar${pct >= 90 ? ' is-full' : ''}`}
                              role="meter"
                              aria-valuemin={0}
                              aria-valuemax={a.capacity}
                              aria-valuenow={Math.min(a.open, a.capacity)}
                              aria-label={`${title}: ${a.open} open of ${a.capacity}`}
                            >
                              <span style={{ width: `${pct}%` }} />
                            </span>
                            <span className="co-load-count">
                              {a.open}/{a.capacity}
                            </span>
                          </span>
                        ) : (
                          <span className="co-load-count" data-tip="No capacity set for this agent">
                            {a.open} open
                          </span>
                        )}
                      </td>
                      <td className="co-sla" data-tip={a.onTimePct === null && info.key === 'coordinator' ? 'The Coordinator routes work; it has no queue of its own.' : undefined}>
                        {a.onTimePct === null ? '–' : `${a.onTimePct}%`}
                      </td>
                    </>
                  ) : (
                    <td colSpan={3} className="co-agent-soon">
                      Not built yet
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
};
