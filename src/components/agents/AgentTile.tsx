import React from 'react';
import { agentVisual } from '../../utils/agentVisuals';

/** A small rounded tile in the agent's hue with its icon, as at the start of every row in the mockups. */
export const AgentTile: React.FC<{ agent: string; size?: number; className?: string }> = ({ agent, size = 24, className }) => {
  const v = agentVisual(agent);
  const Icon = v.icon;
  return (
    <span
      className={`agent-tile${className ? ` ${className}` : ''}`}
      style={{ '--accent': v.accent, width: size, height: size } as React.CSSProperties}
      aria-hidden="true"
    >
      <Icon size={Math.round(size * 0.58)} strokeWidth={2} />
    </span>
  );
};
