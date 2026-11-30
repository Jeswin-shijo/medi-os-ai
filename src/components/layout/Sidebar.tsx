import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { ScreenId } from '../../types';
import {
  LayoutGrid,
  UsersRound,
  CalendarCheck,
  UserRoundSearch,
  FileAxis3d,
  FlaskConical,
  ImagePlay,
  FileSignature,
  CircleX,
  CalendarFold,
  BookOpenText,
  Mic,
  Bell,
  MessageSquareMore,
  Settings,
  PhoneCall,
  BedDouble,
  BedSingle,
  Bot,
  Ticket,
  Network,
  Siren,
  FlaskRound,
  Pill,
  CalendarCheck2,
  CalendarClock,
  IndianRupee,
  HeartHandshake,
  ChevronDown,
  Stethoscope,
  type LucideIcon
} from 'lucide-react';
import { NURSE_NAV, canUseNursing } from '../nursing/nurseNav';
import { NurseCopilotButton } from '../nursing/NurseCopilot';
import { useNurseBadges } from '../../hooks/useNursing';

/** Below the nurse workstation, a nurse keeps these of the main list. */
const NURSE_EXTRA: ScreenId[] = ['beds', 'tasks-alerts', 'messages', 'voice-to-notes', 'settings'];
import { Capsules } from '../common/icons';
import { BrandMark } from './BrandMark';
import { canReadLab } from '../../utils/lab';
import { canReadPharmacy } from '../../utils/pharmacy';
import { canReadScheduling } from '../../utils/scheduling';
import { canReadRevenue } from '../../utils/revenue';
import { canReadDischarge } from '../../utils/discharge';
import { canReadSupport } from '../../utils/support';
import { canUseCallAgent } from '../../utils/callAgent';

/** The bed pages, and the roles that cannot open them (as the API). */
const BED_SCREENS: ScreenId[] = ['beds'];
const NO_BED_ACCESS = ['pharmacist', 'lab'];

/**
 * The Agent Swarm OS group, in the client's order. Each agent carries its own neon hue (index.css --agent-*),
 * which colours its active row. Pharmacists see the Lab and Pharmacy Agents, lab staff only the Lab Agent (as the API).
 */
const AGENT_NAV: { id: ScreenId; label: string; icon: LucideIcon; built: boolean; accent: string }[] = [
  { id: 'coordinator', label: 'Coordinator Agent', icon: Network, built: true, accent: 'coordinator' },
  { id: 'er-agent', label: 'ER Agent', icon: Siren, built: true, accent: 'er' },
  { id: 'bed-agent', label: 'Bed Agent', icon: BedSingle, built: true, accent: 'bed' },
  { id: 'lab-agent', label: 'Lab Agent', icon: FlaskRound, built: true, accent: 'lab' },
  { id: 'pharmacy-agent', label: 'Pharmacy Agent', icon: Pill, built: true, accent: 'pharmacy' },
  { id: 'discharge-agent', label: 'Discharge Agent', icon: CalendarCheck2, built: true, accent: 'discharge' },
  { id: 'scheduling-agent', label: 'Scheduling Agent', icon: CalendarClock, built: true, accent: 'scheduling' },
  { id: 'revenue-agent', label: 'Revenue Agent', icon: IndianRupee, built: true, accent: 'revenue' },
  { id: 'patient-support-agent', label: 'Patient Support Agent', icon: HeartHandshake, built: true, accent: 'support' }
];

const GROUP_KEY = 'mediosAgentsGroupCollapsed';
const readCollapsed = () => {
  try {
    return localStorage.getItem(GROUP_KEY) === '1';
  } catch {
    return false;
  }
};

interface NavItem {
  id: ScreenId;
  label: string;
  icon: LucideIcon;
  badge?: number;
  dot?: boolean;
}

interface SidebarProps {
  /** Phones only: the sidebar is a drawer, open while this is true. */
  open: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ open, onClose }) => {
  const { activeScreen, setActiveScreen, unreadMessagesCount, user } = useApp();
  const navRef = useRef<HTMLElement>(null);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggleGroup = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(GROUP_KEY, c ? '0' : '1');
      } catch {
        // Not remembered; the group still works.
      }
      return !c;
    });
  };
  const role = user?.role ?? '';
  const isNurse = role === 'nurse';
  const nurseBadges = useNurseBadges(isNurse);
  // Each agent that has its own read rule uses it (pharmacists see Lab and Pharmacy, lab staff see Lab only); the others keep the bed-pages rule.
  const agentItems = AGENT_NAV.filter((a) =>
    a.id === 'lab-agent'
      ? canReadLab(role)
      : a.id === 'pharmacy-agent'
        ? canReadPharmacy(role)
        : a.id === 'scheduling-agent'
          ? canReadScheduling(role)
          : a.id === 'revenue-agent'
            ? canReadRevenue(role)
            : a.id === 'discharge-agent'
              ? canReadDischarge(role)
              : a.id === 'patient-support-agent'
                ? canReadSupport(role)
                : !NO_BED_ACCESS.includes(role)
  );
  const showAgents = agentItems.length > 0;
  const inSwarm = agentItems.some((a) => a.id === activeScreen);

  useEffect(() => {
    if (!open) return;
    navRef.current?.querySelector<HTMLButtonElement>('.nav-item-btn.active, .nav-item-btn')?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // The mockup's order: the overview, the agent swarm, then the patient journey through the hospital, then admin.
  const navItems: NavItem[] = (
    [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutGrid },
      { id: 'patients', label: 'Patients', icon: UsersRound },
      ...(canUseNursing(user?.role) && user?.role !== 'nurse' ? [{ id: 'nurse-home', label: 'Nursing Station', icon: Stethoscope }] : []),
      { id: 'beds', label: 'Beds & Rooms', icon: BedDouble },
      { id: 'appointments', label: 'Appointments', icon: CalendarCheck },
      { id: 'queue', label: 'Token Queue', icon: Ticket },
      { id: 'consultation', label: 'Consultation', icon: UserRoundSearch },
      { id: 'emr', label: 'EMR / Clinical Notes', icon: FileAxis3d },
      { id: 'lab-reports', label: 'Lab Reports', icon: FlaskConical },
      { id: 'imaging', label: 'Imaging (RIS)', icon: ImagePlay },
      { id: 'prescriptions', label: 'Prescriptions', icon: FileSignature },
      { id: 'medications', label: 'Medications', icon: CircleX },
      { id: 'billing', label: 'Billing', icon: CalendarFold },
      { id: 'follow-ups', label: 'Follow-ups', icon: Capsules },
      { id: 'call-agent', label: 'AI Call Agent', icon: PhoneCall },
      { id: 'tasks-alerts', label: 'Tasks & Alerts', icon: Bell },
      { id: 'messages', label: 'Messages', icon: MessageSquareMore, badge: unreadMessagesCount, dot: unreadMessagesCount > 0 },
      { id: 'hospital-knowledge', label: 'Hospital Knowledge', icon: BookOpenText },
      { id: 'clinical-guidelines', label: 'Clinical Guidelines', icon: BookOpenText },
      { id: 'voice-to-notes', label: 'Voice to Notes', icon: Mic },
      { id: 'settings', label: 'Settings', icon: Settings }
    ] as NavItem[]
  ).filter(
    (item) =>
      (!BED_SCREENS.includes(item.id) || !NO_BED_ACCESS.includes(user?.role ?? '')) &&
      (item.id !== 'call-agent' || canUseCallAgent(user?.role)) &&
      (item.id !== 'billing' || canReadRevenue(user?.role ?? ''))
  );

  const renderItem = (item: NavItem & { soon?: boolean; accent?: string }, isActive: boolean) => {
    const Icon = item.icon;
    return (
      <button
        key={item.id}
        className={`nav-item-btn ${isActive ? 'active' : ''}${item.soon ? ' is-soon' : ''}`}
        data-accent={item.accent}
        data-tip={item.soon ? 'Coming soon' : undefined}
        aria-label={item.soon ? `${item.label}, coming soon` : item.badge ? `${item.label}, ${item.badge} unread` : item.label}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => {
          setActiveScreen(item.id);
          onClose();
        }}
      >
        {isActive && <span className="nav-active-bg" aria-hidden="true" />}
        <span className="nav-item-icon">
          <Icon size={item.accent ? 18 : 20} strokeWidth={1.75} />
          {item.dot && <span className="nav-item-dot" />}
        </span>
        <span className="nav-item-label">{item.label}</span>
        {item.badge && item.badge > 0 ? <span className="nav-badge-pill">{item.badge}</span> : null}
      </button>
    );
  };

  // The hub reads the Coordinator's data: pharmacists and lab staff, who cannot, keep the row as a plain toggle.
  const canHub = !NO_BED_ACCESS.includes(role);
  const onHub = activeScreen === 'agent-swarm';
  const renderGroup = () =>
    !showAgents ? null : (
      <div className="nav-group" role="group" aria-label="Agent Swarm OS">
        <div className="nav-group-row">
          <button
            className={`nav-group-btn${inSwarm && !onHub ? ' is-current' : ''}${onHub ? ' is-hub' : ''}${canHub ? ' has-hub' : ''}`}
            aria-current={onHub ? 'page' : undefined}
            aria-expanded={canHub ? undefined : !collapsed}
            aria-controls={canHub ? undefined : 'nav-agents-list'}
            onClick={() => {
              if (!canHub) return toggleGroup();
              if (collapsed) toggleGroup();
              setActiveScreen('agent-swarm');
              onClose();
            }}
          >
            {onHub && <span className="nav-active-bg" aria-hidden="true" />}
            <span className="nav-item-icon">
              <Bot size={20} strokeWidth={1.75} />
            </span>
            <span className="nav-item-label">Agent Swarm OS</span>
            {!canHub && <ChevronDown className="nav-group-chevron" size={16} strokeWidth={2} aria-hidden="true" />}
          </button>
          {canHub && (
            <button
              type="button"
              className="nav-group-toggle"
              aria-label={collapsed ? 'Show the agents' : 'Hide the agents'}
              aria-expanded={!collapsed}
              aria-controls="nav-agents-list"
              onClick={toggleGroup}
            >
              <ChevronDown className="nav-group-chevron" size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </div>
        <div id="nav-agents-list" className={`nav-group-items${collapsed ? ' is-collapsed' : ''}`}>
          {agentItems.map((a) => renderItem({ id: a.id, label: a.label, icon: a.icon, soon: !a.built, accent: a.accent }, activeScreen === a.id))}
        </div>
      </div>
    );

  return (
    <aside className={`app-sidebar${open ? ' is-open' : ''}`} aria-label="Main navigation">
      <div className="sidebar-header">
        <BrandMark size={36} />
        <div className="brand-text-box">
          <h2>MediOS AI</h2>
          <p>AI Agent Swarm</p>
        </div>
      </div>

      <nav className="sidebar-nav" ref={navRef}>
        {isNurse && (
          <>
            {NURSE_NAV.map((n) =>
              renderItem(
                { id: n.id, label: n.label, icon: n.icon, badge: n.badge ? nurseBadges?.[n.badge] : undefined },
                activeScreen === n.id || (n.id === 'nurse-home' && activeScreen === 'dashboard')
              )
            )}
            <div className="nr-nav-sep" aria-hidden="true" />
            {renderGroup()}
            {navItems
              .filter((i) => NURSE_EXTRA.includes(i.id))
              .map((item) => renderItem(item, activeScreen === item.id))}
          </>
        )}
        {!isNurse && navItems.map((item) => {
          const isActive = activeScreen === item.id;
          // The swarm follows the overview, as in the mockup; it is the hub every other page feeds.
          const group = item.id === 'dashboard' ? renderGroup() : null;
          return (
            <React.Fragment key={item.id}>
              {renderItem(item, isActive)}
              {group}
            </React.Fragment>
          );
        })}
      </nav>
      {isNurse && (
        <div className="nr-sidebar-foot">
          <NurseCopilotButton />
        </div>
      )}
    </aside>
  );
};
