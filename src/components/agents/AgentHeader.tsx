import React, { useEffect, useState } from 'react';
import { CalendarDays, ChevronRight, type LucideIcon } from 'lucide-react';
import { clinicNow, displayTime } from '../../utils/clinicDate';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The clinic's date and time, ticking each half minute: "Sat, 26 Sep 2026" over "10:24 AM". */
export const ClinicClock: React.FC = () => {
  const [now, setNow] = useState(clinicNow);
  useEffect(() => {
    const t = window.setInterval(() => setNow(clinicNow()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <span className="agent-clock">
      <CalendarDays size={22} strokeWidth={1.75} aria-hidden="true" />
      <span className="agent-clock-text">
        <span>{`${DAYS[now.getDay()]}, ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`}</span>
        <span>{displayTime(now)}</span>
      </span>
    </span>
  );
};

interface AgentHeaderProps {
  title: string;
  subtitle: React.ReactNode;
  /** The LIVE pill (or its connecting state). */
  badge?: React.ReactNode;
  /** The agent's big gradient icon tile, when its mockup shows one. */
  icon?: LucideIcon;
  /** The agent's hue, an index.css --agent-* token. */
  accent?: string;
  /** Right-hand side: the clock and range, or the KPI tiles. */
  aside?: React.ReactNode;
  /** The breadcrumb's first step; the mockups use "Agent Swarm OS". */
  crumb?: string;
}

/** An agent page's head: "Agent Swarm OS > X Agent", the title with LIVE, one line on what it does, and its aside. */
export const AgentHeader: React.FC<AgentHeaderProps> = ({ title, subtitle, badge, icon: Icon, accent = 'var(--agent-coordinator)', aside, crumb = 'Agent Swarm OS' }) => (
  <header className="agent-head" style={{ '--accent': accent } as React.CSSProperties}>
    <div className="agent-head-main">
      <nav className="agent-crumbs" aria-label="Breadcrumb">
        <span>{crumb}</span>
        <ChevronRight size={14} strokeWidth={2} aria-hidden="true" />
        <span aria-current="page">{title}</span>
      </nav>
      <div className="agent-head-title">
        {Icon && (
          <span className="agent-head-tile" aria-hidden="true">
            <Icon size={30} strokeWidth={1.9} />
          </span>
        )}
        <div className="agent-head-text">
          <div className="screen-title-line">
            <h1>{title}</h1>
            {badge}
          </div>
          <p>{subtitle}</p>
        </div>
      </div>
    </div>
    {aside && <div className="agent-head-aside">{aside}</div>}
  </header>
);
