import React, { useEffect, useRef } from 'react';

export interface AgentTab<T extends string> {
  id: T;
  label: string;
  /** A live count shown beside the label, such as open requests; left out at 0. */
  count?: number;
}

interface AgentTabsProps<T extends string> {
  tabs: AgentTab<T>[];
  value: T;
  onChange(next: T): void;
  /** Names the tab list for screen readers, such as "ER Agent views". */
  label: string;
  /** Prefix for the tab and panel ids; the page renders the panel with id `${idBase}-panel`. */
  idBase: string;
}

/**
 * An agent page's full-width tab row (the mockups' bar under the head). The active tab is filled with the page's
 * `--accent` hue. Arrow keys, Home and End move between tabs, as in a WAI-ARIA tab list.
 */
export function AgentTabs<T extends string>({ tabs, value, onChange, label, idBase }: AgentTabsProps<T>) {
  const refs = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  // On a narrow screen the row scrolls sideways: keep the open tab in view (also when another part of the page opens it).
  useEffect(() => {
    refs.current[value]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);
  const onKey = (e: React.KeyboardEvent, index: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : step ? (index + step + tabs.length) % tabs.length : -1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].id);
    refs.current[tabs[to].id]?.focus();
  };
  return (
    <div className="page-tabs agent-tabs" role="tablist" aria-label={label}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[t.id] = el;
          }}
          id={`${idBase}-${t.id}`}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          aria-controls={`${idBase}-panel`}
          tabIndex={value === t.id ? 0 : -1}
          className={`page-tab-btn${value === t.id ? ' active' : ''}`}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => onKey(e, i)}
        >
          {t.label}
          {!!t.count && (
            <span className="agent-tab-count">{t.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}
