import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import {
  ChevronRight,
  ChevronDown,
  ArrowLeft,
  Phone,
  Mars,
  Venus,
  ClipboardList
} from 'lucide-react';
import { canReadRevenue } from '../../utils/revenue';
import { Avatar } from '../common/Avatar';
import { AllergyIcon } from '../common/icons';
import { ConditionBadge } from '../common/ConditionBadge';
import { CLINICAL_TABS, PRIMARY_CLINICAL_TABS, type BannerTab } from './patientTabs';

export type { BannerTab };

export interface BannerMetric {
  label: string;
  value?: React.ReactNode;
  sub?: React.ReactNode;
}

interface PatientBannerProps {
  /** Right-hand metric cells. Defaults to Last Visit / Next Appointment / Department. */
  metrics?: BannerMetric[];
  /** Replaces the default "Patient Summary" button; pass null to hide it. */
  action?: React.ReactNode | null;
  /** Extra content rendered after the metric cells (e.g. a Consultation Type select). */
  extra?: React.ReactNode;
  tabs?: BannerTab[];
  activeTab?: string;
  onTabChange?: (id: string) => void;
  /** @deprecated use activeTab */
  currentSubtab?: string;
  showSubtabs?: boolean;
}

export const PatientBanner: React.FC<PatientBannerProps> = ({
  metrics,
  action,
  extra,
  tabs: allTabs = CLINICAL_TABS,
  activeTab,
  onTabChange,
  currentSubtab,
  showSubtabs = true
}) => {
  const { activePatient, activeScreen, setActiveScreen, user, patientOrigin } = useApp();
  // The Billing tab is for the desk only (the API refuses the rest).
  const tabs = canReadRevenue(user?.role ?? '') ? allTabs : allTabs.filter((t) => t.id !== 'billing');
  const tabsRef = useRef<HTMLDivElement>(null);
  const [canScrollTabs, setCanScrollTabs] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  // Show the "›" affordance (as in the Consultation design) only while tabs overflow.
  useEffect(() => {
    const bar = tabsRef.current;
    if (!bar) return;
    const update = () => setCanScrollTabs(bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 1);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    bar.addEventListener('scroll', update);
    return () => {
      observer.disconnect();
      bar.removeEventListener('scroll', update);
    };
  }, [tabs, showSubtabs, activePatient]);

  if (!activePatient) return null;

  const [nextDate, ...nextTimeParts] = (activePatient.nextAppointment ?? '').split(/\s(?=\d{1,2}:\d{2})/);
  const cells: BannerMetric[] = metrics ?? [
    { label: 'Last Visit', value: activePatient.lastVisit },
    { label: 'Next Appointment', value: nextDate || '—', sub: nextTimeParts.join(' ') || undefined },
    { label: 'Department', value: activePatient.department }
  ];

  const selectedTab = (activeTab ?? currentSubtab ?? activeScreen).toLowerCase();
  const GenderIcon = activePatient.gender === 'Female' ? Venus : Mars;
  // The clinical set shows its main tabs in the bar (plus the open one) and the rest under "More".
  const isClinical = allTabs === CLINICAL_TABS;
  const inBar = (t: BannerTab) => !isClinical || PRIMARY_CLINICAL_TABS.includes(t.id) || t.id.toLowerCase() === selectedTab;
  const barTabs = tabs.filter(inBar);
  const moreTabs = tabs.filter((t) => !inBar(t));

  const handleTabClick = (tab: BannerTab) => {
    setMoreOpen(false);
    if (tab.screen && tab.screen !== activeScreen) {
      setActiveScreen(tab.screen);
    } else {
      onTabChange?.(tab.id);
    }
  };

  // Where this trip through the patient's tabs began, so a doctor can go straight back.
  const originLabel = patientOrigin && patientOrigin !== activeScreen ? (CLINICAL_TABS.find((t) => t.screen === patientOrigin)?.label ?? null) : null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {originLabel && patientOrigin && (
        <button className="patient-back-btn" onClick={() => setActiveScreen(patientOrigin)}>
          <ArrowLeft size={16} strokeWidth={2.2} />
          <span>Back to {originLabel}</span>
          <span className="patient-back-who">· {activePatient.name}</span>
        </button>
      )}
      <div className="patient-banner-card">
        {/* Identity */}
        <div className="patient-banner-left">
          <div className="patient-avatar-box">
            <Avatar name={activePatient.name} size={84} radius="44%" />
          </div>

          <div className="patient-info-meta">
            <h3>
              <span>{activePatient.name}</span>
              <GenderIcon size={18} strokeWidth={2.25} color={activePatient.gender === 'Female' ? 'var(--pink-accent)' : 'var(--blue-text)'} />
            </h3>
            <div className="patient-meta-sub">
              <span>{activePatient.age} years</span>
              <span className="patient-meta-sep" />
              <span>{activePatient.gender}</span>
              <span className="patient-meta-sep" />
              <span>UHID: {activePatient.uhid}</span>
            </div>
            <div className="patient-meta-phone">
              <Phone size={12} fill="currentColor" strokeWidth={0} />
              <span>{activePatient.phone}</span>
            </div>

            <div className="patient-badges-row">
              {activePatient.conditions.map((c) => <ConditionBadge key={c} condition={c} />)}
              {activePatient.allergies.map((allergy) => (
                <span key={allergy} className="badge-tag allergy">
                  <AllergyIcon />
                  <span>{allergy.startsWith('Allergy') ? allergy : `Allergy: ${allergy}`}</span>
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Metrics + action */}
        <div className="patient-banner-right">
          <div className="patient-banner-metrics">
            {cells.map((cell) => (
              <div key={cell.label} className="metric-column">
                <span className="metric-label">{cell.label}</span>
                {cell.value !== undefined && <span className="metric-value">{cell.value}</span>}
                {cell.sub && <span className="metric-sub">{cell.sub}</span>}
              </div>
            ))}
            {extra}
          </div>

          {action === undefined ? (
            <button className="btn-outline-blue patient-banner-action" onClick={() => setActiveScreen('patients')}>
              <ClipboardList size={18} />
              <span>Patient Summary</span>
            </button>
          ) : (
            action
          )}
        </div>
      </div>

      {showSubtabs && tabs.length > 0 && (
        <div className="subtabs-wrap">
          <div className="secondary-subtabs-bar" ref={tabsRef}>
            {barTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  className={`subtab-pill-btn ${selectedTab === tab.id.toLowerCase() ? 'active' : ''}`}
                  onClick={() => handleTabClick(tab)}
                >
                  <Icon size={15} strokeWidth={1.9} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
          {moreTabs.length > 0 && (
            <div className="subtabs-more">
              <button
                className="subtab-pill-btn"
                aria-haspopup="menu"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((o) => !o)}
              >
                <span>More</span>
                <ChevronDown size={15} strokeWidth={2} />
              </button>
              {moreOpen && (
                <>
                  <div className="subtabs-more-scrim" onClick={() => setMoreOpen(false)} />
                  <div className="subtabs-more-menu" role="menu">
                    {moreTabs.map((tab) => {
                      const Icon = tab.icon;
                      return (
                        <button key={tab.id} role="menuitem" onClick={() => handleTabClick(tab)}>
                          <Icon size={16} strokeWidth={1.9} />
                          <span>{tab.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
          {canScrollTabs && (
            <button
              className="subtabs-scroll-btn"
              aria-label="More tabs"
              onClick={() => tabsRef.current?.scrollBy({ left: 240, behavior: 'smooth' })}
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
