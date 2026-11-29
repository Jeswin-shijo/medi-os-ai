import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/appContextCore';
import { Patient } from '../../types';
import { patientService, supportService } from '../../services';
import { errorMessage } from '../../services/api';
import { usePatientChart, labHighlightsOf } from '../../hooks/usePatientChart';
import { ageFromDobInput, displayDate, dobFromInput, isoDay } from '../../utils/clinicDate';
import { StudyThumb } from '../common/StudyThumb';
import { ConditionBadge } from '../common/ConditionBadge';
import { CONDITION_TONES, conditionStyle } from '../common/conditionStyles';
import { ScreenHeader } from '../common/ScreenHeader';
import { Avatar } from '../common/Avatar';
import { AiSparkle, AllergyIcon } from '../common/icons';
import {
  Search,
  Plus,
  Share,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Funnel,
  MoreHorizontal,
  MoreVertical,
  X,
  Phone,
  Mars,
  Venus,
  BadgeCheck,
  SquarePen,
  Cross,
  CircleCheck,
  History,
  Stethoscope,
  FlaskConical,
  FolderOpen,
  Pill,
  HeartPulse,
  ScanLine,
  FileText,
  CalendarPlus,
  UserRound,
  Printer,
  BedDouble,
  Scissors,
  CalendarClock,
  LogOut,
  MessageSquarePlus,
  type LucideIcon
} from 'lucide-react';
import { split, tableMin } from '../../utils/layout';
import { REQUEST_ROLES, followRequest } from '../../utils/beds';
import { PatientRunningBill } from '../revenue/PatientRunningBill';
import { canSeeRevenueTotal } from '../../utils/revenue';
import { LabOrderFlow } from '../lab/LabPatientTests';
import { canOrderLab } from '../../utils/lab';
import { PatientContactLine } from '../support/PatientContactLine';
import { NewInquiryDialog } from '../support/NewInquiryDialog';
import { SupportContactFields } from '../support/SupportContactFields';
import { EMPTY_CONTACT_DRAFT, canReadSupport, contactDraftInput, contactDraftProblem, contactDraftTouched, contactVia, type SupportContactDraft } from '../../utils/support';
import { MedicineOrderFlow } from '../pharmacy/PharmacyPatientMedicines';
import { canOrderPharmacy } from '../../utils/pharmacy';
import { RequestBedDialog } from '../beds/RequestBedDialog';
import { BookProcedureDialog } from '../scheduling/BookProcedureDialog';
import { OrderFollowUpDialog } from '../scheduling/OrderFollowUpDialog';
import { canClinicalScheduling, followUpToast } from '../../utils/scheduling';
import { OrderDischargeFlow } from '../discharge/OrderDischargeFlow';
import { PatientDischargeLine } from '../discharge/PatientDischargeLine';
import { canOrderDischarge } from '../../utils/discharge';

const PAGE_TABS = [
  'All Patients',
  "Today's Patients",
  'Inpatients',
  'Outpatients',
  'Follow-ups',
  'Recently Discharged',
  'My Patients'
] as const;
type PageTab = (typeof PAGE_TABS)[number];

const DRAWER_TABS = ['Overview', 'Timeline', 'Consultations', 'Lab Reports', 'Imaging'] as const;
type DrawerTab = (typeof DRAWER_TABS)[number];

// Demo-only display details for the seeded patients (by UHID) that the patient
// records don't carry yet; other patients show none of them.
const IP_NUMBERS: Record<string, string> = { MHK202500321: 'IP-1256', MHK202500322: 'IP-1257', MHK202500323: 'IP-1258', MHK202500325: 'IP-1259', MHK202500327: 'IP-1260' };
const VISIT_OVERRIDE: Record<string, string> = { MHK202500321: '26 Sep 2026 09:15 AM' };
const ABHA_LINKED = new Set(['MHK202500321', 'MHK202500322', 'MHK202500327']);

const riskOf = (p: Patient): 'High' | 'Medium' | 'Low' => {
  if (p.status === 'Admitted' || p.visitType === 'IPD') return 'High';
  if (p.conditions.length + p.allergies.length >= 2) return 'Medium';
  return 'Low';
};

const splitVisit = (value: string) => {
  const m = value.match(/^(\d{1,2} \w{3} \d{4})\s*(.*)$/);
  return m ? { date: m[1], time: m[2] } : { date: value, time: '' };
};

const statusClass = (s: Patient['status']) =>
  s === 'Today' ? 'today' : s === 'Admitted' ? 'admitted' : s === 'Follow-up' ? 'follow-up' : s === 'Deceased' ? 'deceased' : s === 'Left without discharge' ? 'left-without' : 'scheduled';

// Small popover menu used by the row "⋯", panel "⋮", Import and More buttons.
interface MenuItem {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
}
const PopMenu: React.FC<{ items: MenuItem[]; align?: 'left' | 'right'; up?: boolean; onClose: () => void }> = ({ items, align = 'right', up, onClose }) => (
  <div
    className={`pop-menu${up ? ' pop-up' : ''}${align === 'left' ? ' pop-left' : ''}`}
    onClick={(e) => e.stopPropagation()}
    style={{
      position: 'absolute',
      [align]: 0,
      ...(up ? { bottom: 'calc(100% + 6px)' } : { top: 'calc(100% + 6px)' }),
      minWidth: 190,
      background: 'var(--bg-card-raised)',
      border: '1px solid var(--border-color)',
      borderRadius: 'var(--radius-md)',
      boxShadow: 'var(--shadow-lg)',
      padding: 4,
      zIndex: 50,
      textAlign: 'left'
    }}
  >
    {items.map(({ label, icon: Icon, onClick }) => (
      <button
        key={label}
        onClick={() => {
          onClose();
          onClick();
        }}
        style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 'var(--radius-sm)', fontSize: 'var(--fs-sm)', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}
        onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = 'var(--bg-hover)')}
        onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
      >
        <Icon size={14} color="var(--text-secondary)" />
        <span>{label}</span>
      </button>
    ))}
  </div>
);

// Labelled dropdown box of the filter row ("Department / All ⌄").
const FilterBox: React.FC<{ label: string; value: string; options: string[]; onChange: (v: string) => void; width: number }> = ({ label, value, options, onChange, width }) => (
  <label
    style={{
      position: 'relative',
      width,
      height: 46,
      padding: '5px 10px 0',
      border: '1px solid var(--border-color)',
      borderRadius: 'var(--radius-sm)',
      background: 'var(--bg-input)',
      display: 'flex',
      flexDirection: 'column',
      cursor: 'pointer',
      flexShrink: 0
    }}
  >
    <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-primary)', lineHeight: '15px' }}>{label}</span>
    {/* The select covers the whole box, so a tap anywhere on it opens the list. */}
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        position: 'absolute',
        inset: 0,
        appearance: 'none',
        border: 'none',
        outline: 'none',
        background: 'transparent',
        fontSize: 11.5,
        color: 'var(--text-secondary)',
        padding: '20px 24px 0 10px',
        cursor: 'pointer'
      }}
    >
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
    <ChevronDown size={13} color="var(--text-secondary)" style={{ position: 'absolute', right: 8, bottom: 9, pointerEvents: 'none' }} />
  </label>
);

const thStyle: React.CSSProperties = { padding: '13px 8px' };
const tdStyle: React.CSSProperties = { padding: '5px 8px' };
const cellLine: React.CSSProperties = { fontSize: 12.5, lineHeight: '19px', color: 'var(--text-primary)', whiteSpace: 'nowrap' };

const miniCard: React.CSSProperties = {
  border: '1px solid var(--border-color)',
  borderRadius: 'var(--radius-md)',
  background: 'var(--bg-card)'
};

const sectionTitle: React.CSSProperties = { fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 };

export const PatientsScreen: React.FC = () => {
  const { activePatient, setActivePatient, setActiveScreen, showToast, user, patients, refreshPatients, refreshAlertCount } = useApp();
  const myName = user?.name ?? '';
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<PageTab>('All Patients');
  const [selectedPatientId, setSelectedPatientId] = useState<string>(activePatient?.id ?? '');
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [drawerSubtab, setDrawerSubtab] = useState<DrawerTab>('Overview');
  const [isAddPatientOpen, setIsAddPatientOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [admitPatient, setAdmitPatient] = useState<Patient | null>(null);
  const [labPatient, setLabPatient] = useState<Patient | null>(null);
  const [procPatient, setProcPatient] = useState<Patient | null>(null);
  const [followPatient, setFollowPatient] = useState<Patient | null>(null);
  const [medPatient, setMedPatient] = useState<Patient | null>(null);
  const [dischargePatient, setDischargePatient] = useState<Patient | null>(null);
  const [inquiryPatient, setInquiryPatient] = useState<Patient | null>(null);
  const [newContact, setNewContact] = useState<SupportContactDraft>(EMPTY_CONTACT_DRAFT);

  // Filters
  const [department, setDepartment] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateRange, setDateRange] = useState('Today');
  const [doctorFilter, setDoctorFilter] = useState('Me');
  const [riskFilter, setRiskFilter] = useState('All');
  const [sortByStatus, setSortByStatus] = useState(false);
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  // New Patient Form State
  const [newName, setNewName] = useState('');
  const [newAge, setNewAge] = useState('');
  /** A date input's value ("1992-03-14"); sent as "14 Mar 1992". */
  const [newDob, setNewDob] = useState('');
  const [newGender, setNewGender] = useState<'Male' | 'Female' | 'Other'>('Male');
  const [newPhone, setNewPhone] = useState('');
  const [newBloodGroup, setNewBloodGroup] = useState('');
  const [newDepartment, setNewDepartment] = useState('General Medicine');
  const [newConditions, setNewConditions] = useState('');
  const [newAllergies, setNewAllergies] = useState('');

  // Close any open popover menu on outside click.
  useEffect(() => {
    if (!openMenu) return;
    const close = () => setOpenMenu(null);
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, [openMenu]);

  const toggleMenu = (id: string) => (e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenMenu((cur) => (cur === id ? null : id));
  };

  const selectedPatient =
    patients.find((p) => p.id === selectedPatientId) || patients.find((p) => p.uhid === activePatient?.uhid) || patients[0];

  // Records for the profile panel; null while the selected patient's chart loads.
  const { chart: chartView } = usePatientChart(selectedPatient?.uhid);
  const activeMeds = chartView?.medications.filter((m) => m.status === 'Active') ?? [];
  const labHighlights = labHighlightsOf(chartView?.labs ?? []);
  const studies = chartView?.studies ?? [];

  const handleSelectPatient = (p: Patient) => {
    setSelectedPatientId(p.id);
    setActivePatient(p);
  };

  const openFor = (p: Patient, screen: Parameters<typeof setActiveScreen>[0]) => {
    setActivePatient(p);
    setActiveScreen(screen);
  };

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    const age = Number.parseInt(newAge, 10);
    if (!newName.trim() || !newPhone.trim()) return;
    if (contactDraftProblem(newContact)) {
      showToast(contactDraftProblem(newContact) ?? '', 'warning');
      return;
    }
    if (!Number.isFinite(age) || age < 0 || age > 130) {
      showToast('Enter the patient\'s age in years.', 'warning');
      return;
    }

    try {
      // The server assigns the UHID.
      const added = await patientService.addPatient({
        name: newName.trim(),
        age,
        gender: newGender,
        phone: newPhone.trim(),
        ...(newDob && { dob: dobFromInput(newDob) }),
        bloodGroup: newBloodGroup,
        visitType: 'OPD',
        status: 'Today',
        department: newDepartment,
        lastVisit: displayDate(),
        doctor: myName,
        conditions: newConditions.split(',').map((c) => c.trim()).filter(Boolean),
        allergies: newAllergies.split(',').map((a) => a.trim()).filter(Boolean)
      });
      // Contact and consent have their own route: saved after the patient. A failure keeps the patient.
      const wantsContact = canReadSupport(user?.role ?? '') && contactDraftTouched(newContact);
      let contactFailure: string | null = null;
      if (wantsContact) {
        try {
          await supportService.saveContact(added.id, contactDraftInput(newContact, contactVia(user?.role ?? '')));
        } catch (err) {
          contactFailure = errorMessage(err);
        }
      }
      await refreshPatients();
      handleSelectPatient(added);
      setIsAddPatientOpen(false);
      setNewContact(EMPTY_CONTACT_DRAFT);
      // A fresh form for the next patient: a date of birth left over would verify the wrong person by phone.
      setNewName('');
      setNewAge('');
      setNewDob('');
      setNewGender('Male');
      setNewPhone('');
      setNewBloodGroup('');
      setNewDepartment('General Medicine');
      setNewConditions('');
      setNewAllergies('');
      showToast(`Patient ${added.name} registered (UHID ${added.uhid})`);
      if (contactFailure) showToast(`Patient saved; contact and consent were not saved: ${contactFailure}`, 'warning');
    } catch (err) {
      showToast(`Could not register patient: ${errorMessage(err)}`, 'error');
    }
  };

  const resetFilters = () => {
    setSearchQuery('');
    setDepartment('All');
    setStatusFilter('All');
    setDateRange('Today');
    setDoctorFilter('Me');
    setRiskFilter('All');
    setSortByStatus(false);
    setActiveTab('All Patients');
    setPage(1);
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredPatients = patients
    .filter((p) => {
      if (q && !(p.name.toLowerCase().includes(q) || p.uhid.toLowerCase().includes(q) || p.phone.replace(/\s/g, '').includes(q.replace(/\s/g, '')) || (IP_NUMBERS[p.uhid] || '').toLowerCase().includes(q))) return false;
      if (activeTab === "Today's Patients" && p.status !== 'Today') return false;
      if (activeTab === 'Inpatients' && p.visitType !== 'IPD') return false;
      if (activeTab === 'Outpatients' && p.visitType !== 'OPD') return false;
      if (activeTab === 'Follow-ups' && p.status !== 'Follow-up') return false;
      if (activeTab === 'Recently Discharged' && p.status !== 'Discharged') return false;
      if (activeTab === 'My Patients' && p.doctor !== myName) return false;
      if (department !== 'All' && p.department !== department) return false;
      if (statusFilter !== 'All' && p.status !== statusFilter) return false;
      if (doctorFilter.startsWith('Dr.') && p.doctor !== doctorFilter) return false;
      if (riskFilter !== 'All' && riskOf(p) !== riskFilter) return false;
      return true;
    })
    .sort((a, b) => (sortByStatus ? a.status.localeCompare(b.status) : 0));

  const totalCount = filteredPatients.length;
  const pageCount = Math.max(1, Math.ceil(totalCount / rowsPerPage));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filteredPatients.slice((currentPage - 1) * rowsPerPage, currentPage * rowsPerPage);
  const firstRow = pageRows.length ? (currentPage - 1) * rowsPerPage + 1 : 0;
  const lastRow = (currentPage - 1) * rowsPerPage + pageRows.length;

  const goToPage = (n: number) => {
    if (n < 1 || n > pageCount) return;
    setPage(n);
  };

  const pageButtons: (number | '…')[] =
    pageCount <= 7
      ? Array.from({ length: pageCount }, (_, i) => i + 1)
      : currentPage <= 4
        ? [1, 2, 3, 4, 5, '…', pageCount]
        : [1, '…', currentPage - 1, currentPage, currentPage + 1, '…', pageCount];

  const allVisibleChecked = pageRows.length > 0 && pageRows.every((p) => checkedIds.has(p.id));
  const toggleChecked = (id: string) =>
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAllVisible = () =>
    setCheckedIds((prev) => {
      const next = new Set(prev);
      pageRows.forEach((p) => (allVisibleChecked ? next.delete(p.id) : next.add(p.id)));
      return next;
    });

  const departments = ['All', ...Array.from(new Set(patients.map((p) => p.department)))];

  const canAdmit = REQUEST_ROLES.includes(user?.role ?? '');
  const rowMenuItems = (p: Patient): MenuItem[] => [
    { label: 'View Profile', icon: UserRound, onClick: () => handleSelectPatient(p) },
    { label: 'Start Consultation', icon: Stethoscope, onClick: () => openFor(p, 'consultation') },
    { label: 'Open EMR', icon: FolderOpen, onClick: () => openFor(p, 'emr') },
    { label: 'Book Appointment', icon: CalendarPlus, onClick: () => openFor(p, 'appointments') },
    ...(canOrderLab(user?.role ?? '') ? [{ label: 'Order tests', icon: FlaskConical, onClick: () => setLabPatient(p) }] : []),
    ...(canOrderPharmacy(user?.role ?? '') ? [{ label: 'Order medicines', icon: Pill, onClick: () => setMedPatient(p) }] : []),
    ...(canClinicalScheduling(user?.role ?? '') ? [{ label: 'Book procedure', icon: Scissors, onClick: () => setProcPatient(p) }, { label: 'Order follow-up', icon: CalendarClock, onClick: () => setFollowPatient(p) }] : []),
    ...(canAdmit && p.status !== 'Admitted' ? [{ label: 'Admit to a bed', icon: BedDouble, onClick: () => setAdmitPatient(p) }] : []),
    ...(canOrderDischarge(user?.role ?? '') && p.status === 'Admitted' ? [{ label: 'Order discharge', icon: LogOut, onClick: () => setDischargePatient(p) }] : []),
    ...(canReadSupport(user?.role ?? '') ? [{ label: 'New inquiry', icon: MessageSquarePlus, onClick: () => setInquiryPatient(p) }] : [])
  ];

  const summaryText =
    selectedPatient?.aiSummary?.summary ||
    `${selectedPatient?.age}-year-old ${selectedPatient?.gender.toLowerCase()} under ${selectedPatient?.department}. Last visit ${selectedPatient?.lastVisit}. No recent hospital admissions.`;
  const keyPoints = selectedPatient?.aiSummary?.keyPoints?.length
    ? selectedPatient.aiSummary.keyPoints
    : [`Known: ${selectedPatient?.conditions.join(', ') || 'no chronic conditions recorded'}`];
  // Vitals from the patient record; a missing value shows as "—", never a typical reading.
  const v = selectedPatient?.vitals;
  const show = (n?: number) => (n === undefined || n === null ? '—' : String(n));
  const vitals = [
    { label: 'BP', value: v?.bpSystolic ? `${v.bpSystolic}/${v.bpDiastolic}` : '—', unit: 'mmHg', alert: (v?.bpSystolic ?? 0) >= 140 || (v?.bpDiastolic ?? 0) >= 90 },
    { label: 'HR', value: show(v?.heartRate), unit: 'bpm', alert: (v?.heartRate ?? 0) > 100 },
    { label: 'Temp', value: show(v?.temperature), unit: '°F', alert: (v?.temperature ?? 0) > 100 },
    { label: 'SpO₂', value: show(v?.spo2), unit: '%', alert: v?.spo2 !== undefined && v.spo2 < 94 }
  ];
  const vitalsDate = v?.recordedAt?.split(',')[0] ?? 'Not recorded';

  const emptyLine: React.CSSProperties = { fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', padding: '4px 2px' };
  const recordCard: React.CSSProperties = { background: 'var(--bg-subtle)', padding: '9px 10px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', fontSize: 'var(--fs-sm)' };

  return (
    <div className="page-scroll-body">
      <ScreenHeader
        title="Patients"
        subtitle="View, search and manage all your patients"
        actions={
          <>
            <button className="btn-primary" onClick={() => { setNewContact(EMPTY_CONTACT_DRAFT); setIsAddPatientOpen(true); }}>
              <Plus size={18} />
              <span>Add New Patient</span>
            </button>
            <div style={{ position: 'relative' }}>
              <button className="btn-secondary" style={{ paddingRight: 12 }} onClick={toggleMenu('import')}>
                <Share size={16} color="var(--blue-text)" />
                <span>Import</span>
                <span style={{ width: 1, height: 22, background: 'var(--border-color)', margin: '0 2px 0 8px' }} />
                <ChevronDown size={16} />
              </button>
              {openMenu === 'import' && (
                <PopMenu
                  onClose={() => setOpenMenu(null)}
                  items={[
                    { label: 'Import from CSV / Excel', icon: FileText, onClick: () => showToast('Importing records from CSV…') },
                    { label: 'Import from EMR', icon: FolderOpen, onClick: () => showToast('Importing records from EMR...') },
                    { label: 'Link ABHA records', icon: BadgeCheck, onClick: () => showToast('Fetching ABHA-linked records…') }
                  ]}
                />
              )}
            </div>
          </>
        }
      />

      {/* Page tabs */}
      <div className="page-tabs">
        {PAGE_TABS.map((tab) => (
          <button
            key={tab}
            className={`page-tab-btn ${activeTab === tab ? 'active' : ''}`}
            style={{ fontSize: 12.5, padding: '0 16px' }}
            onClick={() => {
              setActiveTab(tab);
              setPage(1);
            }}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Table column + patient panel */}
      <div className="split split-early" style={{ ...split('clamp(380px, 27vw, 480px)'), gap: 12, alignItems: 'stretch', marginTop: -10 }}>
        <div className="medios-card" style={{ padding: '14px 10px 10px', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
          {/* Filter row */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '0 0 0 2px' }}>
            <div style={{ position: 'relative', width: 222, flexShrink: 0, height: 40, display: 'flex', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-input)' }}>
              <input
                type="text"
                placeholder="Search by name, UHID, phone..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', background: 'transparent', padding: '0 0 0 12px', fontSize: 'var(--fs-sm)' }}
              />
              <span style={{ width: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', borderLeft: '1px solid var(--border-subtle)', color: 'var(--text-primary)' }}>
                <Search size={15} />
              </span>
            </div>
            <FilterBox label="Department" value={department} options={departments} width={84} onChange={(val) => { setDepartment(val); setPage(1); }} />
            <FilterBox label="Status" value={statusFilter} options={['All', 'Today', 'Admitted', 'Follow-up', 'Discharged', 'Deceased', 'Left without discharge']} width={statusFilter === 'Left without discharge' ? 152 : 66} onChange={(val) => { setStatusFilter(val); setPage(1); }} />
            <FilterBox
              label="Date Range"
              value={dateRange}
              options={['Today', 'This Week', 'This Month', 'Last 3 Months', 'All Time']}
              width={88}
              onChange={(val) => {
                setDateRange(val);
                showToast(`Visit date range set to ${val}`, 'info');
              }}
            />
            <FilterBox label="Doctor" value={doctorFilter} options={['Me', 'Dr. Ravi', 'Dr. Priya']} width={68} onChange={(val) => { setDoctorFilter(val); setPage(1); }} />
            <FilterBox label="Risk" value={riskFilter} options={['All', 'High', 'Medium', 'Low']} width={56} onChange={(val) => { setRiskFilter(val); setPage(1); }} />
            <button
              onClick={() => showToast('Advanced filters: blood group, insurance, age band — coming soon', 'info')}
              style={{ width: 80, height: 46, flexShrink: 0, border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-card-raised)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2, fontSize: 'var(--fs-xs)', color: 'var(--text-primary)' }}
            >
              <Funnel size={13} />
              <span>More Filters</span>
            </button>
            <button className="text-link" style={{ fontSize: 12.5, marginLeft: 'auto', paddingRight: 4 }} onClick={resetFilters}>
              Reset
            </button>
          </div>

          {/* Patients table */}
          <div className="table-scroll" style={tableMin(740)}>
            <table className="medios-table" style={{ tableLayout: 'fixed', marginTop: 18 }}>
              <colgroup>
                <col style={{ width: 32 }} />
                <col style={{ width: 30 }} />
                <col />
                <col style={{ width: 95 }} />
                <col style={{ width: 119 }} />
                <col style={{ width: 80 }} />
                <col style={{ width: 93 }} />
                <col style={{ width: 90 }} />
                <col style={{ width: 66 }} />
              </colgroup>
              <thead>
                <tr>
                  <th style={thStyle}>
                    <input type="checkbox" checked={allVisibleChecked} onChange={toggleAllVisible} aria-label="Select all patients on this page" />
                  </th>
                  <th style={thStyle}>#</th>
                  <th style={{ ...thStyle, paddingLeft: 12 }}>Patient</th>
                  <th style={thStyle}>Age / Gender</th>
                  <th style={thStyle}>UHID / IP No</th>
                  <th style={thStyle}>Visit Type</th>
                  <th style={thStyle}>Last Visit</th>
                  <th style={{ ...thStyle, cursor: 'pointer' }} onClick={() => setSortByStatus((s) => !s)} title="Sort by status">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                      Status
                      <ChevronsUpDown size={11} color={sortByStatus ? 'var(--blue-text)' : 'var(--border-strong)'} />
                    </span>
                  </th>
                  <th style={{ ...thStyle, textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.length === 0 && (
                  <tr>
                    <td colSpan={9} style={{ padding: '40px 12px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: 6 }}>No patients match “{activeTab}” with the current filters</div>
                      <button className="btn-secondary btn-sm" onClick={resetFilters}>
                        Reset filters
                      </button>
                    </td>
                  </tr>
                )}
                {pageRows.map((pat, index) => {
                  const isSelected = selectedPatient?.id === pat.id;
                  const visit = splitVisit(VISIT_OVERRIDE[pat.uhid] || pat.lastVisit);
                  return (
                    <tr key={pat.id} className={isSelected ? 'selected' : ''} onClick={() => handleSelectPatient(pat)} style={{ cursor: 'pointer', height: 59 }}>
                      <td style={tdStyle} onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={checkedIds.has(pat.id)} onChange={() => toggleChecked(pat.id)} aria-label={`Select ${pat.name}`} />
                      </td>
                      <td style={{ ...tdStyle, color: 'var(--text-secondary)' }}>{firstRow + index}</td>
                      <td style={{ ...tdStyle, paddingLeft: 2, paddingRight: 2 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Avatar name={pat.name} size={40} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13, fontWeight: 600, lineHeight: '16px', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{pat.name}</span>
                              {pat.detailsPending && <span className="status-pill sm gray er-pending" style={{ flexShrink: 0 }}>Details pending</span>}
                              {ABHA_LINKED.has(pat.uhid) && (
                                <span title="ABHA ID linked" style={{ display: 'inline-flex' }}>
                                  <BadgeCheck size={11} color="var(--blue-text)" />
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 'var(--fs-2xs)', color: 'var(--text-muted)', lineHeight: '13px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{pat.phone}</div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginTop: 2 }}>
                              {pat.conditions.map((c) => {
                                const { tone, icon: Icon } = conditionStyle(c);
                                return (
                                  <span
                                    key={c}
                                    title={c}
                                    style={{ display: 'inline-flex', alignItems: 'center', gap: 3, height: 17, maxWidth: '100%', padding: '0 4px', borderRadius: 'var(--radius-xs)', fontSize: 10, lineHeight: 1, background: CONDITION_TONES[tone].bg, color: CONDITION_TONES[tone].fg, whiteSpace: 'nowrap' }}
                                  >
                                    <Icon size={9} strokeWidth={2.6} style={{ flexShrink: 0 }} />
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{c}</span>
                                  </span>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={tdStyle}>
                        <div style={cellLine}>{pat.age} Yrs</div>
                        <div style={cellLine}>{pat.gender}</div>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ ...cellLine, fontSize: 'var(--fs-sm)' }}>{pat.uhid}</div>
                        {IP_NUMBERS[pat.uhid] && <div style={{ ...cellLine, fontSize: 'var(--fs-sm)', color: 'var(--text-muted)' }}>{IP_NUMBERS[pat.uhid]}</div>}
                      </td>
                      <td style={tdStyle}>
                        <span className={`status-pill ${pat.visitType === 'OPD' ? 'green' : 'red'}`} style={{ minWidth: 50, height: 26, fontSize: 'var(--fs-sm)', fontWeight: 500 }}>
                          {pat.visitType}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ ...cellLine, fontSize: 'var(--fs-sm)' }}>{visit.date}</div>
                        {visit.time && <div style={{ ...cellLine, fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)' }}>{visit.time}</div>}
                      </td>
                      <td style={tdStyle}>
                        <span className={`status-pill ${statusClass(pat.status)}`} style={{ minHeight: 24, padding: '0 11px', fontSize: 'var(--fs-sm)' }}>
                          {pat.status}
                        </span>
                      </td>
                      <td style={{ ...tdStyle, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
                        <div style={{ position: 'relative', display: 'inline-block' }}>
                          <button className="icon-btn" style={{ width: 40, height: 30 }} onClick={toggleMenu(`row-${pat.id}`)} aria-label={`Actions for ${pat.name}`}>
                            <MoreHorizontal size={16} color="var(--blue-text)" />
                          </button>
                          {openMenu === `row-${pat.id}` && <PopMenu items={rowMenuItems(pat)} onClose={() => setOpenMenu(null)} up={index >= pageRows.length - 3 && index > 2} />}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 4px 2px', marginTop: 'auto', fontSize: 'var(--fs-sm)', color: 'var(--text-primary)' }}>
            <span>
              Showing {firstRow} to {lastRow} of {totalCount} patients
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button onClick={() => goToPage(currentPage - 1)} disabled={currentPage === 1} style={{ width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }} aria-label="Previous page">
                <ChevronLeft size={15} />
              </button>
              {pageButtons.map((n, i) =>
                n === '…' ? (
                  <span key={`gap-${i}`} style={{ width: 26, textAlign: 'center', color: 'var(--text-secondary)' }}>
                    …
                  </span>
                ) : (
                  <button
                    key={n}
                    onClick={() => goToPage(n)}
                    style={{
                      minWidth: 26,
                      height: 26,
                      padding: '0 4px',
                      borderRadius: 'var(--radius-sm)',
                      fontSize: 'var(--fs-sm)',
                      border: n === currentPage ? '1px solid var(--blue-border)' : '1px solid transparent',
                      background: n === currentPage ? 'var(--blue-light)' : 'transparent',
                      color: n === currentPage ? 'var(--blue-text)' : 'var(--text-primary)'
                    }}
                  >
                    {n}
                  </button>
                )
              )}
              <button onClick={() => goToPage(currentPage + 1)} disabled={currentPage === pageCount} style={{ width: 26, height: 26, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)' }} aria-label="Next page">
                <ChevronRight size={15} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>Rows per page</span>
              <select
                className="form-select"
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
                style={{ width: 56, height: 30, padding: '0 8px', fontSize: 'var(--fs-sm)' }}
              >
                {[10, 20, 50].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Right patient profile panel */}
        {selectedPatient && (
          <div key={selectedPatient.id} className="medios-card swap-in" style={{ padding: '14px 12px 12px', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            {/* Header info */}
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14 }}>
              <Avatar name={selectedPatient.name} size={76} />
              <div style={{ flex: 1, minWidth: 0, paddingTop: 6 }}>
                <h3 style={{ fontSize: 16.5, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}>
                  {selectedPatient.name}
                  {selectedPatient.gender === 'Female' ? <Venus size={15} color="var(--blue-text)" strokeWidth={2.4} /> : <Mars size={15} color="var(--blue-text)" strokeWidth={2.4} />}
                </h3>
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '2px 9px', fontSize: 12.5, color: 'var(--text-primary)', marginTop: 5, whiteSpace: 'nowrap' }}>
                  <span>{selectedPatient.age} years</span>
                  {selectedPatient.dob && (
                    <>
                      <span className="patient-meta-sep" />
                      <span>Born {selectedPatient.dob}</span>
                    </>
                  )}
                  <span className="patient-meta-sep" />
                  <span>{selectedPatient.gender}</span>
                  <span className="patient-meta-sep" />
                  <span>UHID: {selectedPatient.uhid}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 'var(--fs-sm)', color: 'var(--text-primary)', marginTop: 3 }}>
                  <Phone size={12} fill="currentColor" strokeWidth={0} />
                  <span>{selectedPatient.phone}</span>
                </div>
              </div>
              <div style={{ position: 'relative' }}>
                <button className="icon-btn" onClick={toggleMenu('panel')} aria-label="Patient options">
                  <MoreVertical size={16} />
                </button>
                {openMenu === 'panel' && (
                  <PopMenu
                    onClose={() => setOpenMenu(null)}
                    items={[
                      { label: 'Book Appointment', icon: CalendarPlus, onClick: () => openFor(selectedPatient, 'appointments') },
                      ...(canOrderLab(user?.role ?? '') ? [{ label: 'Order tests', icon: FlaskConical, onClick: () => setLabPatient(selectedPatient) }] : []),
                      ...(canOrderPharmacy(user?.role ?? '') ? [{ label: 'Order medicines', icon: Pill, onClick: () => setMedPatient(selectedPatient) }] : []),
                      ...(canClinicalScheduling(user?.role ?? '') ? [{ label: 'Book procedure', icon: Scissors, onClick: () => setProcPatient(selectedPatient) }, { label: 'Order follow-up', icon: CalendarClock, onClick: () => setFollowPatient(selectedPatient) }] : []),
                      ...(canOrderDischarge(user?.role ?? '') && selectedPatient.status === 'Admitted' ? [{ label: 'Order discharge', icon: LogOut, onClick: () => setDischargePatient(selectedPatient) }] : []),
                      ...(canReadSupport(user?.role ?? '') ? [{ label: 'New inquiry', icon: MessageSquarePlus, onClick: () => setInquiryPatient(selectedPatient) }] : []),
                      { label: 'Patient Documents', icon: FileText, onClick: () => openFor(selectedPatient, 'documents') },
                      { label: 'Print Summary', icon: Printer, onClick: () => showToast(`Preparing summary of ${selectedPatient.name} for print…`) }
                    ]}
                  />
                )}
              </div>
            </div>

            {/* Badges */}
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', padding: '0 2px' }}>
              {selectedPatient.conditions.map((c) => <ConditionBadge key={c} condition={c} />)}
              {selectedPatient.allergies.map((allergy) => (
                <span key={allergy} className="badge-tag allergy">
                  <AllergyIcon />
                  <span>{allergy.startsWith('Allergy') ? allergy : `Allergy: ${allergy}`}</span>
                </span>
              ))}
            </div>

            {/* Drawer tabs */}
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              {DRAWER_TABS.map((t) => (
                <button
                  key={t}
                  className={`page-tab-btn ${drawerSubtab === t ? 'active' : ''}`}
                  style={{ height: 34, padding: '0 10px', fontSize: 12.5, flex: '1 1 auto', justifyContent: 'center' }}
                  onClick={() => setDrawerSubtab(t)}
                >
                  {t}
                </button>
              ))}
              <button
                onClick={() => setDrawerSubtab(DRAWER_TABS[(DRAWER_TABS.indexOf(drawerSubtab) + 1) % DRAWER_TABS.length])}
                style={{ width: 22, height: 34, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)', flexShrink: 0 }}
                aria-label="Next tab"
              >
                <ChevronRight size={16} />
              </button>
            </div>

            {drawerSubtab === 'Overview' && (
              <>
                {/* Running bill: a read-only line for admin, front desk, doctor and nurse */}
                {canSeeRevenueTotal(user?.role ?? '') && (
                  <div style={{ ...miniCard, padding: '6px 10px' }}>
                    <PatientRunningBill patientId={selectedPatient.id} variant="line" />
                  </div>
                )}
                {/* Discharge: one line while a plan is in progress (admin, doctor, nurse, front desk) */}
                <PatientDischargeLine patientId={selectedPatient.id} boxStyle={{ ...miniCard, padding: '6px 10px' }} />
                {/* Patient Support: language, who gets family updates and consent (admin, doctor, nurse, front desk) */}
                <PatientContactLine patientId={selectedPatient.id} boxStyle={{ ...miniCard, padding: '6px 10px' }} />
                {/* AI summary + vitals */}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 170px', gap: 8 }}>
                  <div style={{ ...miniCard, overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '5px 8px 5px 8px', background: 'linear-gradient(90deg, var(--purple-light), var(--blue-light))' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: 'var(--purple-dark)', fontWeight: 600, fontSize: 12.5 }}>
                        <AiSparkle size={16} />
                        <span>AI Patient Summary</span>
                      </div>
                      <button
                        className="btn-outline-blue"
                        style={{ height: 24, padding: '0 9px', fontSize: 'var(--fs-xs)', gap: 5, borderColor: 'var(--border-color)' }}
                        onClick={() => showToast(`AI Clinical insights refreshed for ${selectedPatient.name}`)}
                      >
                        <SquarePen size={12} />
                        <span>Ask AI</span>
                      </button>
                    </div>
                    <div style={{ padding: '7px 10px 8px' }}>
                      <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)', lineHeight: 1.55 }}>{summaryText}</p>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)', margin: '8px 0 3px' }}>Key Points</div>
                      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {keyPoints.map((kp) => {
                          const up = kp.endsWith('↑');
                          return (
                            <li key={kp} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 'var(--fs-sm)', color: 'var(--text-primary)', lineHeight: '18px' }}>
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--green-emerald)', flexShrink: 0 }} />
                              <span>
                                {up ? kp.slice(0, -1).trimEnd() : kp}
                                {up && <span style={{ color: 'var(--red-rose)', fontWeight: 700 }}> ↑</span>}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  </div>

                  <div style={{ ...miniCard, padding: '7px 8px 8px', display: 'flex', flexDirection: 'column', gap: 6, alignSelf: 'start' }}>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
                      <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--text-primary)' }}>
                        Vitals <span style={{ fontSize: 'var(--fs-2xs)', fontWeight: 400 }}>(Last Visit)</span>
                      </span>
                      <span style={{ fontSize: 'var(--fs-2xs)', color: 'var(--text-muted)' }}>{vitalsDate}</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                      {vitals.map((vt) => (
                        <div key={vt.label} style={{ border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)', padding: '7px 9px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
                          <span style={{ fontSize: 11.5, color: 'var(--text-primary)', lineHeight: '15px' }}>{vt.label}</span>
                          <span style={{ fontSize: 15, fontWeight: 700, color: vt.alert ? 'var(--red-rose)' : 'var(--text-primary)', lineHeight: '20px' }}>{vt.value}</span>
                          <span style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: '14px' }}>{vt.unit}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Current Medications */}
                <div style={{ ...miniCard, padding: '8px 10px 9px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                    <span style={sectionTitle}>
                      <Cross size={15} color="var(--blue-text)" fill="var(--blue-text)" />
                      Current Medications
                    </span>
                    <button className="text-link" style={{ fontSize: 12.5, fontWeight: 400 }} onClick={() => openFor(selectedPatient, 'medications')}>
                      View All
                    </button>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {activeMeds.slice(0, 3).map((m) => (
                      <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 12, height: 26, padding: '0 12px 0 8px', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
                        <CircleCheck size={15} color="var(--ink-on-bright)" fill="var(--green-emerald)" strokeWidth={2.4} />
                        <span style={{ flex: 1, fontSize: 12.5, color: 'var(--text-primary)' }}>{m.medicine}</span>
                        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--text-muted)' }}>{m.frequency}</span>
                      </div>
                    ))}
                    {!activeMeds.length && <div style={emptyLine}>{chartView ? 'No active medications on record.' : 'Loading…'}</div>}
                  </div>
                </div>

                {/* Recent Lab Summary + Recent Imaging */}
                <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.3fr) minmax(0, 1fr)', gap: 8 }}>
                  <div style={{ ...miniCard, padding: '8px 10px 4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                      <span style={sectionTitle}>
                        <Cross size={15} color="var(--blue-text)" fill="var(--blue-text)" />
                        Recent Lab Summary
                      </span>
                      <button className="text-link" style={{ fontSize: 12.5, fontWeight: 400 }} onClick={() => openFor(selectedPatient, 'lab-reports')}>
                        View All
                      </button>
                    </div>
                    {labHighlights.map((l, i) => {
                      const normal = l.status === 'Normal';
                      const tone = normal ? 'var(--green-emerald)' : l.status === 'Abnormal' ? 'var(--orange-amber)' : 'var(--red-dark)';
                      return (
                        <div key={l.name} style={{ display: 'flex', alignItems: 'center', gap: 6, height: 38, borderBottom: i < labHighlights.length - 1 ? '1px solid var(--border-subtle)' : 'none' }}>
                          {normal ? (
                            <CircleCheck size={15} color="#ffffff" fill={tone} strokeWidth={2.4} style={{ flexShrink: 0 }} />
                          ) : (
                            <CircleCheck size={15} color={tone} strokeWidth={2} style={{ flexShrink: 0 }} />
                          )}
                          <span style={{ width: 74, marginLeft: 2, fontSize: 12.5, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={l.name}>{l.name}</span>
                          <span style={{ flex: 1, fontSize: 12.5, fontWeight: 500, color: normal ? 'var(--text-primary)' : tone, whiteSpace: 'nowrap' }}>
                            {l.result} {l.unit}
                            {l.status === 'High' ? ' ↑' : l.status === 'Low' ? ' ↓' : ''}
                          </span>
                          <span style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>{l.date}</span>
                        </div>
                      );
                    })}
                    {!labHighlights.length && <div style={{ ...emptyLine, padding: '8px 0 10px' }}>{chartView ? 'No lab results on record.' : 'Loading…'}</div>}
                  </div>

                  <div style={{ ...miniCard, padding: '8px 10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                      <span style={sectionTitle}>
                        <ScanLine size={15} color="var(--blue-text)" strokeWidth={2.2} />
                        Recent Imaging
                      </span>
                      <button className="text-link" style={{ fontSize: 12.5, fontWeight: 400 }} onClick={() => openFor(selectedPatient, 'imaging')}>
                        View All
                      </button>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {studies.slice(0, 2).map((im) => (
                        <button key={im.id} onClick={() => openFor(selectedPatient, 'imaging')} style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left' }}>
                          {im.thumbnailUrl && <StudyThumb src={im.thumbnailUrl} alt={im.title} width={56} height={56} />}
                          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
                            <span style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>{im.title}</span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 'var(--fs-2xs)', color: 'var(--text-secondary)' }}>
                              <History size={11} />
                              {im.date}
                            </span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--fs-2xs)', color: 'var(--text-secondary)', minWidth: 0 }}>
                              <span style={{ width: 8, height: 8, borderRadius: '50%', background: im.status === 'Pending' ? 'var(--orange-amber)' : 'var(--blue-primary)', flexShrink: 0 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{im.impression || (im.status === 'Pending' ? 'Report pending' : im.status)}</span>
                            </span>
                          </span>
                        </button>
                      ))}
                      {!studies.length && <div style={emptyLine}>{chartView ? 'No imaging studies on record.' : 'Loading…'}</div>}
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* TAB CONTENT: Timeline */}
            {drawerSubtab === 'Timeline' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={sectionTitle}>Recent Patient Encounters</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(chartView?.events ?? []).slice(0, 4).map((evt) => (
                    <div key={evt.id} style={recordCard}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>
                        <span>{evt.date}</span>
                        <span style={{ color: 'var(--blue-text)', fontWeight: 500 }}>{evt.category}</span>
                      </div>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginTop: 2, fontSize: 12.5 }}>{evt.title}</div>
                      <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--fs-xs)' }}>{evt.doctor}</div>
                    </div>
                  ))}
                  {!chartView?.events.length && <div style={emptyLine}>{chartView ? 'No encounters recorded yet.' : 'Loading…'}</div>}
                </div>
                <button className="btn-outline-blue" style={{ width: '100%' }} onClick={() => openFor(selectedPatient, 'timeline')}>
                  Open Full Longitudinal Timeline →
                </button>
              </div>
            )}

            {/* TAB CONTENT: Consultations */}
            {drawerSubtab === 'Consultations' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={sectionTitle}>Consultation Records</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(chartView?.visits ?? []).slice(0, 3).map((visit) => (
                    <div
                      key={visit.id}
                      style={visit.isFinal ? recordCard : { ...recordCard, background: 'var(--blue-light)', borderColor: 'var(--blue-border)' }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontWeight: 600, color: visit.isFinal ? 'var(--text-primary)' : 'var(--blue-text)' }}>
                        <span>
                          {visit.visitDate} • {visit.visitTime}
                        </span>
                        <span className={`status-pill ${visit.isFinal ? 'completed' : 'waiting'}`}>{visit.isFinal ? 'Completed' : 'In Progress'}</span>
                      </div>
                      {visit.reason && <div style={{ color: 'var(--text-primary)', marginTop: 3 }}>Reason: {visit.reason}</div>}
                      <div style={{ color: 'var(--text-secondary)', fontSize: 'var(--fs-xs)' }}>{[visit.doctor, visit.department].filter(Boolean).join(' • ')}</div>
                    </div>
                  ))}
                  {!chartView?.visits.length && <div style={emptyLine}>{chartView ? 'No consultations recorded yet.' : 'Loading…'}</div>}
                </div>
                <button className="btn-primary" style={{ width: '100%' }} onClick={() => openFor(selectedPatient, 'consultation')}>
                  Open Consultation Workspace
                </button>
              </div>
            )}

            {/* TAB CONTENT: Lab Reports */}
            {drawerSubtab === 'Lab Reports' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={sectionTitle}>Recent Lab Tests</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {labHighlights.slice(0, 3).map((l) => (
                    <div key={l.name} style={recordCard}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                        <span>{l.name}</span>
                        <span style={{ color: l.status === 'Normal' ? 'var(--green-dark)' : 'var(--red-dark)', fontWeight: 700 }}>
                          {l.result} {l.unit} ({l.status})
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>
                        Ref: {l.referenceRange} • {l.date}
                      </div>
                    </div>
                  ))}
                  {!labHighlights.length && <div style={emptyLine}>{chartView ? 'No lab results on record.' : 'Loading…'}</div>}
                </div>
                <button className="btn-outline-blue" style={{ width: '100%' }} onClick={() => openFor(selectedPatient, 'lab-reports')}>
                  View Full Lab Diagnostic Workspace →
                </button>
              </div>
            )}

            {/* TAB CONTENT: Imaging */}
            {drawerSubtab === 'Imaging' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={sectionTitle}>Imaging & Radiology Studies</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {studies.slice(0, 3).map((im) => (
                    <div key={im.id} style={recordCard}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontWeight: 600 }}>
                        <span>{im.title}</span>
                        <span style={{ color: im.status === 'Pending' ? 'var(--orange-dark)' : 'var(--text-secondary)', fontWeight: 600, textAlign: 'right' }}>
                          {im.impression || (im.status === 'Pending' ? 'Report pending' : im.status)}
                        </span>
                      </div>
                      <div style={{ color: 'var(--text-muted)', fontSize: 'var(--fs-xs)' }}>{[im.date, im.radiologist].filter(Boolean).join(' • ')}</div>
                    </div>
                  ))}
                  {!studies.length && <div style={emptyLine}>{chartView ? 'No imaging studies on record.' : 'Loading…'}</div>}
                </div>
                <button className="btn-outline-blue" style={{ width: '100%' }} onClick={() => openFor(selectedPatient, 'imaging')}>
                  Open DICOM Imaging Workspace →
                </button>
              </div>
            )}

            {/* Bottom action bar */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 'auto', paddingTop: 4 }}>
              <button className="btn-primary" style={{ flex: '1.35 1 0', height: 38, fontSize: 'var(--fs-sm)', padding: '0 10px' }} onClick={() => openFor(selectedPatient, 'consultation')}>
                <Stethoscope size={16} />
                <span>Start Consultation</span>
              </button>
              <button className="btn-outline-blue" style={{ flex: '1.1 1 0', height: 38, fontSize: 'var(--fs-sm)', padding: '0 8px', borderColor: 'var(--border-color)' }} onClick={() => openFor(selectedPatient, 'emr')}>
                <FolderOpen size={15} />
                <span>View Full EMR</span>
              </button>
              <button className="btn-outline-blue" style={{ flex: '0.9 1 0', height: 38, fontSize: 'var(--fs-sm)', padding: '0 8px', borderColor: 'var(--border-color)' }} onClick={() => openFor(selectedPatient, 'prescriptions')}>
                <Pill size={15} />
                <span>Prescribe</span>
              </button>
              <div style={{ position: 'relative', flex: '0.75 1 0', display: 'flex' }}>
                <button className="btn-outline-blue" style={{ flex: 1, height: 38, fontSize: 'var(--fs-sm)', padding: '0 8px', borderColor: 'var(--border-color)' }} onClick={toggleMenu('more')}>
                  <MoreHorizontal size={15} />
                  <span>More</span>
                </button>
                {openMenu === 'more' && (
                  <PopMenu
                    up
                    onClose={() => setOpenMenu(null)}
                    items={[
                      { label: 'Patient Timeline', icon: History, onClick: () => openFor(selectedPatient, 'timeline') },
                      { label: 'Vitals', icon: HeartPulse, onClick: () => openFor(selectedPatient, 'vitals') },
                      { label: 'Documents', icon: FileText, onClick: () => openFor(selectedPatient, 'documents') },
                      { label: 'Book Follow-up', icon: CalendarPlus, onClick: () => openFor(selectedPatient, 'follow-ups') }
                    ]}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add New Patient Modal */}
      {isAddPatientOpen && (
        <div className="modal-overlay" onClick={() => setIsAddPatientOpen(false)}>
          <div className="modal-content-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Register New Patient</h3>
              <button onClick={() => setIsAddPatientOpen(false)} style={{ color: 'var(--text-muted)' }} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleCreatePatient}>
              <div className="modal-body">
                <div>
                  <label className="form-label">Full Name *</label>
                  <input type="text" required className="input-field" placeholder="e.g. Arun Kumar" value={newName} onChange={(e) => setNewName(e.target.value)} />
                </div>

                <div className="cols-2" style={{ gap: 12 }}>
                  <div>
                    <label className="form-label" htmlFor="np-dob">Date of birth</label>
                    <input
                      id="np-dob"
                      type="date"
                      className="input-field"
                      min="1900-01-01"
                      max={isoDay()}
                      value={newDob}
                      aria-describedby="np-dob-hint"
                      onChange={(e) => {
                        setNewDob(e.target.value);
                        const age = ageFromDobInput(e.target.value);
                        if (age !== null) setNewAge(String(age));
                      }}
                    />
                    <p id="np-dob-hint" style={{ marginTop: 4, fontSize: 'var(--fs-xs)', color: 'var(--text-muted)', lineHeight: 1.4 }}>
                      Optional. Lets the AI phone line verify the patient.
                    </p>
                  </div>
                  <div>
                    <label className="form-label" htmlFor="np-age">Age *</label>
                    <input id="np-age" type="number" required className="input-field" placeholder="e.g. 34" value={newAge} onChange={(e) => setNewAge(e.target.value)} />
                  </div>
                </div>

                <div className="cols-2" style={{ gap: 12 }}>
                  <div>
                    <label className="form-label">Gender *</label>
                    <select className="form-select" value={newGender} onChange={(e) => setNewGender(e.target.value as 'Male' | 'Female' | 'Other')}>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Phone Number *</label>
                    <input type="tel" required className="input-field" placeholder="+91 98765 43210" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
                  </div>
                </div>

                <div className="cols-2" style={{ gap: 12 }}>
                  <div>
                    <label className="form-label">Blood Group</label>
                    <select className="form-select" value={newBloodGroup} onChange={(e) => setNewBloodGroup(e.target.value)}>
                      <option value="">Not known</option>
                      {['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-'].map((g) => (
                        <option key={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Department</label>
                    <select className="form-select" value={newDepartment} onChange={(e) => setNewDepartment(e.target.value)}>
                      <option>General Medicine</option>
                      <option>Cardiology</option>
                      <option>Endocrinology</option>
                      <option>Surgery</option>
                      <option>Pediatrics</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="form-label">Known Conditions (comma-separated)</label>
                  <input type="text" className="input-field" placeholder="e.g. Hypertension, Type 2 Diabetes" value={newConditions} onChange={(e) => setNewConditions(e.target.value)} />
                </div>

                <div>
                  <label className="form-label">Allergies (comma-separated)</label>
                  <input type="text" className="input-field" placeholder="e.g. Sulfa drugs, Penicillin" value={newAllergies} onChange={(e) => setNewAllergies(e.target.value)} />
                </div>

                {canReadSupport(user?.role ?? '') && <SupportContactFields value={newContact} onChange={setNewContact} />}
              </div>

              <div className="modal-footer">
                <button type="button" className="btn-secondary" onClick={() => setIsAddPatientOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  Register Patient
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {labPatient && user && <LabOrderFlow patient={labPatient} role={user.role} onClose={() => setLabPatient(null)} />}
      {medPatient && <MedicineOrderFlow patient={medPatient} onClose={() => setMedPatient(null)} />}
      {dischargePatient && <OrderDischargeFlow patient={dischargePatient} onClose={() => setDischargePatient(null)} />}
      {inquiryPatient && (
        <NewInquiryDialog patientId={inquiryPatient.id} onClose={() => setInquiryPatient(null)} onDone={(t) => showToast(`Inquiry ${t.number} ${t.state === 'resolved' ? 'filed as resolved' : 'opened'}`, 'success')} />
      )}
      {procPatient && (
        <BookProcedureDialog
          initialPatient={procPatient}
          lockPatient
          onClose={() => setProcPatient(null)}
          onDone={(proc, testsNote) => showToast(testsNote ? `${proc.number} booked. ${testsNote}` : `${proc.number} requested: ${proc.procedureName}`)}
        />
      )}
      {followPatient && <OrderFollowUpDialog initialPatient={followPatient} lockPatient onClose={() => setFollowPatient(null)} onDone={(r) => showToast(followUpToast(r))} />}
      {admitPatient && (
        <RequestBedDialog
          patient={admitPatient}
          onClose={() => setAdmitPatient(null)}
          onSubmitted={(r) => followRequest(r.id, { showToast, refreshAlertCount, onAssigned: () => void refreshPatients().catch(() => undefined) }, r.patientName)}
        />
      )}
    </div>
  );
};
