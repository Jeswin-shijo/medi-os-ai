import React, { useCallback, useState } from 'react';
import { AppProvider } from './context/AppContext';
import { useApp } from './context/appContextCore';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { ToastContainer } from './components/layout/ToastContainer';
import { CommandPaletteModal } from './components/layout/CommandPaletteModal';
import { TooltipLayer } from './components/common/TooltipLayer';

// 17 Hospital SaaS Modules (Pixel-perfect to screenshots)
import { DashboardScreen } from './components/screens/DashboardScreen';
import { PatientsScreen } from './components/screens/PatientsScreen';
import { AppointmentsScreen } from './components/screens/AppointmentsScreen';
import { CallAgentScreen } from './components/screens/CallAgentScreen';
import { QueueScreen } from './components/screens/QueueScreen';
import { BedsScreen } from './components/screens/BedsScreen';
import { BedAgentScreen } from './components/screens/BedAgentScreen';
import { ConsultationScreen } from './components/screens/ConsultationScreen';
import { ClinicalNotesScreen } from './components/screens/ClinicalNotesScreen';
import { LabReportsScreen } from './components/screens/LabReportsScreen';
import { ImagingScreen } from './components/screens/ImagingScreen';
import { PrescriptionsScreen } from './components/screens/PrescriptionsScreen';
import { MedicationsScreen } from './components/screens/MedicationsScreen';
import { BillingScreen } from './components/screens/BillingScreen';
import { FollowUpsScreen } from './components/screens/FollowUpsScreen';
import { TimelineScreen } from './components/screens/TimelineScreen';
import { DocumentsScreen } from './components/screens/DocumentsScreen';
import { VitalsScreen } from './components/screens/VitalsScreen';
import { HospitalKnowledgeScreen } from './components/screens/HospitalKnowledgeScreen';
import { ClinicalGuidelinesScreen } from './components/screens/ClinicalGuidelinesScreen';
import { VoiceToNotesScreen } from './components/screens/VoiceToNotesScreen';
import { TasksAlertsScreen } from './components/screens/TasksAlertsScreen';
import { MessagesScreen } from './components/screens/MessagesScreen';
import { AmbulanceScreen } from './components/screens/AmbulanceScreen';
import { DriverScreen } from './components/ambulance/DriverScreen';
import { EmergencyAlerts } from './components/ambulance/EmergencyAlerts';
import { DriverHome } from './components/ambulance/DriverHome';
import { DoctorQueueBar } from './components/queue/DoctorQueueBar';
import { SettingsScreen } from './components/screens/SettingsScreen';
import { CoordinatorScreen } from './components/screens/CoordinatorScreen';
import { AgentSwarmScreen } from './components/screens/AgentSwarmScreen';
import { ErAgentScreen } from './components/screens/ErAgentScreen';
import { LabAgentScreen } from './components/screens/LabAgentScreen';
import { PharmacyAgentScreen } from './components/screens/PharmacyAgentScreen';
import { SchedulingAgentScreen } from './components/screens/SchedulingAgentScreen';
import { RevenueAgentScreen } from './components/screens/RevenueAgentScreen';
import { DischargeAgentScreen } from './components/screens/DischargeAgentScreen';
import { PatientSupportAgentScreen } from './components/screens/PatientSupportAgentScreen';
import { LoginScreen } from './components/screens/LoginScreen';
// The nurse workstation
import { NurseDashboardScreen } from './components/nursing/screens/NurseDashboardScreen';
import { MyPatientsScreen } from './components/nursing/screens/MyPatientsScreen';
import { PriorityQueueScreen } from './components/nursing/screens/PriorityQueueScreen';
import { MarScreen } from './components/nursing/screens/MarScreen';
import { VitalsMonitoringScreen } from './components/nursing/screens/VitalsMonitoringScreen';
import { NursingTasksScreen } from './components/nursing/screens/NursingTasksScreen';
import { PatientRequestsScreen } from './components/nursing/screens/PatientRequestsScreen';
import { LabTrackerScreen } from './components/nursing/screens/LabTrackerScreen';
import { IntakeOutputScreen } from './components/nursing/screens/IntakeOutputScreen';
import { NursingNotesScreen } from './components/nursing/screens/NursingNotesScreen';
import { ShiftHandoverScreen } from './components/nursing/screens/ShiftHandoverScreen';
import { DischargePrepScreen } from './components/nursing/screens/DischargePrepScreen';
import { SuppliesScreen } from './components/nursing/screens/SuppliesScreen';
import { canUseNursing } from './components/nursing/nurseNav';
import { EyeApp } from './eye/EyeApp';

const MainLayout: React.FC = () => {
  const { activeScreen, user } = useApp();
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const isNurse = user?.role === 'nurse';
  const nursing = canUseNursing(user?.role);

  const renderActiveScreen = () => {
    if (nursing) {
      switch (activeScreen) {
        case 'nurse-home':
          return <NurseDashboardScreen />;
        case 'nurse-patients':
          return <MyPatientsScreen />;
        case 'nurse-priority':
          return <PriorityQueueScreen />;
        case 'nurse-mar':
          return <MarScreen />;
        case 'nurse-vitals':
          return <VitalsMonitoringScreen />;
        case 'nurse-tasks':
          return <NursingTasksScreen />;
        case 'nurse-requests':
          return <PatientRequestsScreen />;
        case 'nurse-lab':
          return <LabTrackerScreen />;
        case 'nurse-io':
          return <IntakeOutputScreen />;
        case 'nurse-notes':
          return <NursingNotesScreen />;
        case 'nurse-handover':
          return <ShiftHandoverScreen />;
        case 'nurse-discharge':
          return <DischargePrepScreen />;
        case 'nurse-supplies':
          return <SuppliesScreen />;
      }
    }
    switch (activeScreen) {
      case 'dashboard':
        // Each role's home is where its day happens: a nurse's the nurse dashboard, a pharmacist's the pharmacy, lab staff's the lab.
        if (isNurse) return <NurseDashboardScreen />;
        if (user?.role === 'pharmacist') return <PharmacyAgentScreen />;
        if (user?.role === 'lab') return <LabAgentScreen />;
        return <DashboardScreen />;
      case 'patients':
        return <PatientsScreen />;
      case 'appointments':
        return <AppointmentsScreen />;
      case 'queue':
        return <QueueScreen />;
      case 'beds':
        return <BedsScreen />;
      case 'bed-agent':
        return <BedAgentScreen />;
      case 'agent-swarm':
        return <AgentSwarmScreen />;
      case 'coordinator':
        return <CoordinatorScreen />;
      case 'er-agent':
        return <ErAgentScreen />;
      case 'lab-agent':
        return <LabAgentScreen />;
      case 'pharmacy-agent':
        return <PharmacyAgentScreen />;
      case 'discharge-agent':
        return <DischargeAgentScreen />;
      case 'scheduling-agent':
        return <SchedulingAgentScreen />;
      case 'revenue-agent':
        return <RevenueAgentScreen />;
      case 'patient-support-agent':
        return <PatientSupportAgentScreen />;
      case 'call-agent':
        return <CallAgentScreen />;
      case 'consultation':
        return <ConsultationScreen />;
      case 'emr':
        return <ClinicalNotesScreen />;
      case 'timeline':
        return <TimelineScreen />;
      case 'lab-reports':
        return <LabReportsScreen />;
      case 'imaging':
        return <ImagingScreen />;
      case 'prescriptions':
        return <PrescriptionsScreen />;
      case 'medications':
        return <MedicationsScreen />;
      case 'documents':
        return <DocumentsScreen />;
      case 'vitals':
        return <VitalsScreen />;
      case 'billing':
        return <BillingScreen />;
      case 'follow-ups':
        return <FollowUpsScreen />;
      case 'hospital-knowledge':
        return <HospitalKnowledgeScreen />;
      case 'clinical-guidelines':
        return <ClinicalGuidelinesScreen />;
      case 'voice-to-notes':
        return <VoiceToNotesScreen />;
      case 'tasks-alerts':
        return <TasksAlertsScreen />;
      case 'ambulance':
        return <AmbulanceScreen />;
      case 'messages':
        return <MessagesScreen />;
      case 'settings':
        return <SettingsScreen />;
      default:
        return <DashboardScreen />;
    }
  };

  return (
    <div className="app-container">
      {/* 17-Module Sidebar Navigation (a slide-in drawer on phones) */}
      <Sidebar open={navOpen} onClose={closeNav} />
      {navOpen && <div className="sidebar-scrim" onClick={closeNav} aria-hidden="true" />}

      {/* Main Workstation Area */}
      <div className="app-main">
        {/* Top Header with ⌘K Search, Notifications & Doctor Profile */}
        <Header onOpenNav={() => setNavOpen(true)} />
        {/* The doctor's own token line, on every page */}
        <DoctorQueueBar />
        {/* Ambulance emergencies, on every page */}
        <EmergencyAlerts />

        {/* Scrollable Viewport for Active Screen */}
        <main
          id="main-content-viewport"
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            backgroundColor: 'var(--bg-body)'
          }}
        >
          {renderActiveScreen()}
        </main>
      </div>

      {/* Global Modals & Overlays */}
      <CommandPaletteModal />
      <ToastContainer />
      <TooltipLayer />
    </div>
  );
};

/** Sign-in gate: the workstation only renders for a verified session. */
const SessionGate: React.FC = () => {
  const { authStatus, user } = useApp();

  if (authStatus === 'checking') {
    return <div className="session-checking" role="status">Restoring your session…</div>;
  }
  if (authStatus === 'signed-out') {
    return (
      <>
        <LoginScreen />
        <ToastContainer />
      </>
    );
  }
  // Eye hospital staff get the Eye Care workstation only.
  if (user?.role === 'eye') {
    return (
      <>
        <EyeApp />
        <ToastContainer />
      </>
    );
  }
  // Ambulance drivers get the driver app only.
  if (user?.role === 'driver') {
    return (
      <>
        <DriverHome />
        <ToastContainer />
      </>
    );
  }
  return <MainLayout />;
};

/** An ambulance driver's link (?driver=…&t=…) opens their page without signing in. */
const driverParams = (() => {
  try {
    const q = new URLSearchParams(window.location.search);
    const id = q.get('driver');
    const t = q.get('t');
    return id && t ? { id, t } : null;
  } catch {
    return null;
  }
})();

export default function App() {
  if (driverParams) return <DriverScreen tripId={driverParams.id} token={driverParams.t} />;
  return (
    <AppProvider>
      <SessionGate />
    </AppProvider>
  );
}
