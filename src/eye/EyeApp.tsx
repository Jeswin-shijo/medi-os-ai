import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  BellRing,
  BookOpenText,
  Boxes,
  CalendarDays,
  ClipboardList,
  Eye,
  FolderOpen,
  Glasses,
  HeartPulse,
  Home,
  ListOrdered,
  LogOut,
  Menu,
  Microscope,
  Pill,
  Receipt,
  ScanEye,
  Settings,
  Sparkles,
  Stethoscope,
  Syringe,
  Tent,
  UserPlus,
  type LucideIcon
} from 'lucide-react';
import { useApp } from '../context/appContextCore';
import { errorMessage } from '../services/api';
import { eyeApi, type CommandCenter, type EyeCatalog, type HospitalSettings, type StaffMember } from './eyeApi';
import { EyeContext, type EyeScreen } from './eyeCtx';
import { Avatar } from './eyeKit';
import { HospitalArt } from './eyeArt2';
import { EyeNursingScreen } from './screens/EyeNursingScreen';
import { EyeDashboardScreen } from './screens/EyeDashboardScreen';
import { EyeQueueScreen } from './screens/EyeQueueScreen';
import { EyeAppointmentsScreen } from './screens/EyeAppointmentsScreen';
import { EyeReceptionScreen } from './screens/EyeReceptionScreen';
import { EyeFlowScreen } from './screens/EyeFlowScreen';
import { EyeWorkupScreen } from './screens/EyeWorkupScreen';
import { EyeConsultScreen } from './screens/EyeConsultScreen';
import { EyeInvestigationsScreen } from './screens/EyeInvestigationsScreen';
import { EyeSurgeryScreen } from './screens/EyeSurgeryScreen';
import { EyeOpticalScreen } from './screens/EyeOpticalScreen';
import { EyePharmacyScreen } from './screens/EyePharmacyScreen';
import { EyeBillingScreen } from './screens/EyeBillingScreen';
import { EyeRecordsScreen } from './screens/EyeRecordsScreen';
import { EyeRecallsScreen } from './screens/EyeRecallsScreen';
import { EyeEducationScreen } from './screens/EyeEducationScreen';
import { EyeCampsScreen } from './screens/EyeCampsScreen';
import { EyeStockScreen } from './screens/EyeStockScreen';
import { EyeReportsScreen } from './screens/EyeReportsScreen';
import { EyeInsightsScreen } from './screens/EyeInsightsScreen';
import { EyeSettingsScreen } from './screens/EyeSettingsScreen';
import './eye.css';

interface NavItem {
  id: EyeScreen;
  label: string;
  hint: string;
  icon: LucideIcon;
}

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Front office',
    items: [
      { id: 'dashboard', label: 'Dashboard', hint: 'Autonomous • Intelligent • Connected', icon: Home },
      { id: 'queue', label: 'Patient Queue', hint: 'Live OP queue across every desk', icon: ListOrdered },
      { id: 'appointments', label: 'Appointments', hint: 'Bookings, check-in and the week ahead', icon: CalendarDays },
      { id: 'reception', label: 'Registration', hint: 'New patients, check-in and tokens', icon: UserPlus },
      { id: 'flow', label: 'Patient Journey', hint: 'Where every patient is right now', icon: ClipboardList }
    ]
  },
  {
    group: 'Clinical',
    items: [
      { id: 'workup', label: 'Vision Screening', hint: 'Vision • Refraction • IOP • Fast', icon: ScanEye },
      { id: 'consult', label: 'Consultation', hint: 'Examination, AI copilot, prescription', icon: Stethoscope },
      { id: 'investigations', label: 'Diagnostics', hint: 'OCT, fundus, fields — read by AI', icon: Microscope },
      { id: 'surgery', label: 'Surgery', hint: 'OT list, biometry, IOL, checklist', icon: Syringe },
      { id: 'nursing', label: 'Nursing OS', hint: 'Day-care ward: pre-op, vitals, drops, recovery, discharge', icon: HeartPulse }
    ]
  },
  {
    group: 'Counters',
    items: [
      { id: 'optical', label: 'Optical Shop', hint: 'Sales • Customers • Inventory', icon: Glasses },
      { id: 'pharmacy', label: 'Pharmacy', hint: 'Dispensing, counter sale, stock', icon: Pill },
      { id: 'billing', label: 'Billing & Revenue', hint: 'Bills, split payments, day close', icon: Receipt },
      { id: 'stock', label: 'Inventory', hint: 'IOLs, drugs, optical and OT stock', icon: Boxes }
    ]
  },
  {
    group: 'Care & insight',
    items: [
      { id: 'records', label: 'Patient Records', hint: 'The whole eye history', icon: FolderOpen },
      { id: 'recalls', label: 'Follow-ups', hint: 'Who should come back', icon: BellRing },
      { id: 'education', label: 'Patient Education', hint: 'Pictures and Tamil leaflets', icon: BookOpenText },
      { id: 'camps', label: 'Eye Camps', hint: 'Outreach screening camps', icon: Tent },
      { id: 'reports', label: 'Reports & Analytics', hint: 'Trends, revenue, departments', icon: BarChart3 },
      { id: 'insights', label: 'AI Insights', hint: "The AI's brief of the day", icon: Sparkles },
      { id: 'settings', label: 'Settings', hint: 'Hospital, staff, rooms, equipment', icon: Settings }
    ]
  }
];

const TITLES = Object.fromEntries(NAV.flatMap((g) => g.items).map((i) => [i.id, i])) as Record<EyeScreen, NavItem>;

const Clock: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return (
    <div className="eye-clock">
      <CalendarDays size={18} color="var(--blue-text)" />
      <div>
        <b>{now.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</b>
        <small>{now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</small>
      </div>
    </div>
  );
};

/** The Eye Hospital workstation: eye accounts sign in to this alone (the API allows them nothing else). */
export const EyeApp: React.FC = () => {
  const { user, signOut, showToast } = useApp();
  const [screen, setScreen] = useState<EyeScreen>('dashboard');
  const [visitId, setVisitId] = useState<string | null>(null);
  const [patientId, setPatientId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<EyeCatalog | null>(null);
  const [settings, setSettings] = useState<HospitalSettings | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [navOpen, setNavOpen] = useState(false);
  const [alerts, setAlerts] = useState<CommandCenter['alerts']>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  const reloadSettings = useCallback(() => {
    eyeApi.settings().then(setSettings).catch((e) => showToast(errorMessage(e), 'error'));
    eyeApi.staff().then(setStaff).catch(() => setStaff([]));
  }, [showToast]);

  useEffect(() => {
    eyeApi.catalog().then(setCatalog).catch((e) => showToast(errorMessage(e), 'error'));
    reloadSettings();
  }, [showToast, reloadSettings]);

  // The bell: the command center's alerts, every minute and on every screen change.
  useEffect(() => {
    const load = () =>
      eyeApi
        .command()
        .then((c) => setAlerts(c.alerts))
        .catch(() => undefined);
    load();
    const t = window.setInterval(load, 60_000);
    return () => window.clearInterval(t);
  }, [screen]);

  useEffect(() => {
    if (!bellOpen) return;
    const close = (e: MouseEvent) => {
      if (!bellRef.current?.contains(e.target as Node)) setBellOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [bellOpen]);

  useEffect(() => {
    if (settings?.hospitalName) document.title = `${settings.hospitalName} · Eye Hospital OS`;
  }, [settings?.hospitalName]);

  const go = useCallback((next: EyeScreen, target?: { visitId?: string; patientId?: string }) => {
    setScreen(next);
    if (target?.visitId !== undefined) setVisitId(target.visitId);
    if (target?.patientId !== undefined) setPatientId(target.patientId);
    setNavOpen(false);
    setBellOpen(false);
    window.scrollTo({ top: 0 });
  }, []);

  const sortedStaff = useMemo(() => [...staff].sort((a, b) => Number(b.role === 'Doctor') - Number(a.role === 'Doctor')), [staff]);
  const ctx = useMemo(() => ({ screen, go, visitId, patientId, catalog, settings, staff: sortedStaff, reloadSettings, toast: showToast }), [screen, go, visitId, patientId, catalog, settings, sortedStaff, reloadSettings, showToast]);

  const page = () => {
    switch (screen) {
      case 'queue':
        return <EyeQueueScreen />;
      case 'appointments':
        return <EyeAppointmentsScreen />;
      case 'reception':
        return <EyeReceptionScreen />;
      case 'flow':
        return <EyeFlowScreen />;
      case 'workup':
        return <EyeWorkupScreen />;
      case 'consult':
        return <EyeConsultScreen />;
      case 'investigations':
        return <EyeInvestigationsScreen />;
      case 'surgery':
        return <EyeSurgeryScreen />;
      case 'nursing':
        return <EyeNursingScreen />;
      case 'optical':
        return <EyeOpticalScreen />;
      case 'pharmacy':
        return <EyePharmacyScreen />;
      case 'billing':
        return <EyeBillingScreen />;
      case 'records':
        return <EyeRecordsScreen />;
      case 'recalls':
        return <EyeRecallsScreen />;
      case 'education':
        return <EyeEducationScreen />;
      case 'camps':
        return <EyeCampsScreen />;
      case 'stock':
        return <EyeStockScreen />;
      case 'reports':
        return <EyeReportsScreen />;
      case 'insights':
        return <EyeInsightsScreen />;
      case 'settings':
        return <EyeSettingsScreen />;
      default:
        return <EyeDashboardScreen />;
    }
  };

  const serious = alerts.filter((a) => a.level === 'critical' || a.level === 'warning').length;
  const product = settings?.productName || 'Eye Hospital OS';
  const [brandA, ...brandB] = product.split(' ');

  return (
    <EyeContext.Provider value={ctx}>
      <div className="eye-app">
        <aside className={`eye-side${navOpen ? ' open' : ''}`} aria-label="Eye hospital navigation">
          <div className="eye-brand">
            <div className="eye-brand-mark">
              <Eye size={24} />
            </div>
            <div>
              <b>{brandA}</b>
              <small style={{ display: 'block', color: 'var(--text-primary)', fontSize: 12.5 }}>{brandB.join(' ') || 'Eye Hospital OS'}</small>
              <small>{settings?.tagline || 'See better. Live better.'}</small>
            </div>
          </div>
          <nav className="eye-nav">
            {NAV.map((g) => (
              <React.Fragment key={g.group}>
                <div className="eye-nav-group">{g.group}</div>
                {g.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button key={item.id} className={screen === item.id ? 'active' : ''} onClick={() => go(item.id)} title={item.hint} aria-current={screen === item.id ? 'page' : undefined}>
                      <Icon size={17} />
                      {item.label}
                    </button>
                  );
                })}
              </React.Fragment>
            ))}
          </nav>
          {settings?.hospitalName && (
            <div className="eye-side-foot">
              <HospitalArt name={settings.hospitalName} />
              <b style={{ marginTop: 8 }}>{settings.hospitalName}</b>
              {settings.accreditation && <span>{settings.accreditation}</span>}
              <span className="eye-side-slogan">
                <Eye size={14} /> Advanced Eye Care. Powered by AI.
              </span>
            </div>
          )}
          <div className="eye-side-user">
            <Avatar name={user?.name ?? 'Eye'} size={32} />
            <div>
              <b>{user?.name}</b>
              <small>{user?.specialty || 'Eye Hospital'}</small>
            </div>
            <button className="eye-icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
              <LogOut size={15} />
            </button>
          </div>
        </aside>
        {navOpen && <div className="eye-scrim" onClick={() => setNavOpen(false)} aria-hidden="true" />}

        <div className="eye-main">
          <header className="eye-top">
            <button className="eye-icon-btn eye-menu-btn" onClick={() => setNavOpen(true)} aria-label="Open menu">
              <Menu size={16} />
            </button>
            <div className="eye-top-title">
              <h1>{screen === 'dashboard' ? 'Eye Hospital Command Center' : TITLES[screen].label}</h1>
              <p>{TITLES[screen].hint}</p>
            </div>
            <div className="eye-top-right">
              <Clock />
              <div className="eye-bell" ref={bellRef}>
                <button className="eye-icon-btn" style={{ width: 40, height: 40 }} onClick={() => setBellOpen(!bellOpen)} aria-label={`Alerts (${serious})`} aria-expanded={bellOpen}>
                  <Bell size={19} />
                </button>
                {serious > 0 && <span className="eye-bell-count">{serious}</span>}
                {bellOpen && (
                  <div className="eye-bell-pop" role="dialog" aria-label="Alerts">
                    <b style={{ display: 'block', marginBottom: 6 }}>Alerts & notifications</b>
                    {alerts.length === 0 && <div className="eye-empty">All clear.</div>}
                    {alerts.map((a, i) => (
                      <button key={i} className="eye-alert-row" onClick={() => go(a.screen as EyeScreen)}>
                        <span className={`eye-alert-ic ${a.level}`}>{a.level === 'critical' ? '!' : a.level === 'warning' ? '⚠' : a.level === 'good' ? '✓' : 'i'}</span>
                        <span>
                          <b>{a.title}</b>
                          <small>{a.detail}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="eye-me">
                <Avatar name={user?.name ?? 'Eye'} size={38} />
                <div>
                  <b>{user?.name}</b>
                  <small>{user?.specialty || 'Eye Hospital'}</small>
                </div>
              </div>
            </div>
          </header>
          <main className="eye-body" id="eye-viewport">
            {page()}
          </main>
        </div>
      </div>
    </EyeContext.Provider>
  );
};
