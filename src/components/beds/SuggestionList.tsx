import React from 'react';
import { CircleCheck, Info, TriangleAlert } from 'lucide-react';
import type { AgentSuggestion } from '../../types';

export type SuggestionTarget = AgentSuggestion['action']['target'];

interface SuggestionListProps {
  suggestions: AgentSuggestion[];
  /** Each button only navigates: the screen decides where a target is. */
  onAction(target: SuggestionTarget): void;
}

const TONE = {
  warn: { icon: TriangleAlert, tone: 'var(--orange-amber)' },
  info: { icon: Info, tone: 'var(--flow-blue)' },
  ok: { icon: CircleCheck, tone: 'var(--green-emerald)' }
} as const;

/**
 * The mockups' "AI Insights & Recommendations": what the Bed Agent's fixed rules notice in the live figures, each with
 * a button to the right place. Rule-based, so the badge says "Rules", not "AI".
 */
export const SuggestionList: React.FC<SuggestionListProps> = ({ suggestions, onAction }) => (
  <section className="medios-card bagent-card er-card sugg-card">
    <div className="card-header-row">
      <h3 className="card-title">Agent Insights & Recommendations</h3>
      <span className="er-rules-tag" data-tip="Worked out by the Bed Agent's fixed rules from the live bed figures; no AI is involved">
        Rules
      </span>
    </div>
    {suggestions.length === 0 ? (
      <p className="data-empty">Nothing to suggest right now.</p>
    ) : (
      <ul className="er-ins">
        {suggestions.map((s) => {
          const { icon: Icon, tone } = TONE[s.tone];
          return (
            <li key={s.id} className="er-ins-row" style={{ '--kpi': tone } as React.CSSProperties}>
              <span className="er-ins-icon" aria-hidden="true">
                <Icon size={18} strokeWidth={2} />
              </span>
              <span className="er-ins-text">
                <span className="er-ins-title">{s.title}</span>
                <span className="er-ins-sub">{s.detail}</span>
              </span>
              <button type="button" className="btn-primary btn-sm er-ins-btn" onClick={() => onAction(s.action.target)} aria-label={`${s.action.label}: ${s.title}`}>
                {s.action.label}
              </button>
            </li>
          );
        })}
      </ul>
    )}
  </section>
);
