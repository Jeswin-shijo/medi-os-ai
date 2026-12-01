export type ScreenId =
  | 'dashboard'
  | 'agent-swarm'
  | 'ambulance'
  | 'patients'
  | 'appointments'
  | 'queue'
  | 'call-agent'
  | 'consultation'
  | 'emr'
  | 'timeline'
  | 'lab-reports'
  | 'imaging'
  | 'prescriptions'
  | 'medications'
  | 'documents'
  | 'vitals'
  | 'billing'
  | 'follow-ups'
  | 'hospital-knowledge'
  | 'clinical-guidelines'
  | 'voice-to-notes'
  | 'tasks-alerts'
  | 'messages'
  | 'settings'
  | 'beds'
  | 'bed-agent'
  | 'coordinator'
  | 'er-agent'
  | 'lab-agent'
  | 'pharmacy-agent'
  | 'discharge-agent'
  | 'scheduling-agent'
  | 'revenue-agent'
  | 'patient-support-agent'
  | 'nurse-home'
  | 'nurse-patients'
  | 'nurse-priority'
  | 'nurse-mar'
  | 'nurse-vitals'
  | 'nurse-tasks'
  | 'nurse-requests'
  | 'nurse-lab'
  | 'nurse-io'
  | 'nurse-notes'
  | 'nurse-handover'
  | 'nurse-discharge'
  | 'nurse-supplies';

export interface Patient {
  id: string;
  uhid: string;
  name: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  phone: string;
  /** "14 Mar 1992"; optional. Checked when the patient phones the hospital's AI line. */
  dob?: string;
  avatar?: string;
  bloodGroup: string;
  visitType: 'OPD' | 'IPD';
  /** Patient left gives Discharged, Body released Deceased, and Left without discharge itself (the Discharge Agent). */
  status: 'Today' | 'Admitted' | 'Follow-up' | 'Discharged' | 'Deceased' | 'Left without discharge';
  department: string;
  lastVisit: string;
  nextAppointment?: string;
  doctor: string;
  conditions: string[];
  allergies: string[];
  insurance?: {
    provider: string;
    policyNumber: string;
    validity: string;
    coverageType: string;
    claimStatus: 'Not Claimed' | 'In Progress' | 'Approved' | 'Settled';
  };
  vitals?: Vitals;
  aiSummary?: {
    summary: string;
    keyPoints: string[];
  };
  /** The AI call agent never calls a patient with this flag (wrong number, or asked not to be called). */
  doNotCall?: boolean;
  doNotCallReason?: string;
  /** An unknown emergency patient whose details have not been filled in yet (made by the ER). */
  detailsPending?: boolean;
}

export interface Vitals {
  recordedAt: string;
  bpSystolic: number;
  bpDiastolic: number;
  heartRate: number;
  temperature: number;
  spo2: number;
  weightKg: number;
  heightCm: number;
  bmi: number;
  bmiStatus: 'Normal' | 'Overweight' | 'Underweight' | 'Obese';
}

export interface Appointment {
  id: string;
  uhid: string;
  patientName: string;
  age: number;
  gender: 'Male' | 'Female';
  avatar?: string;
  phone: string;
  time: string;
  date: string;
  type: string;
  condition: string;
  status: 'Checked In' | 'Waiting' | 'In Consultation' | 'Scheduled' | 'Completed' | 'Canceled' | 'No Show';
  consultationDuration?: string;
  checkedInTime?: string;
  notes?: string;
  tags?: string[];
  /** Whether the patient has said they will come (AI call agent or front desk). */
  confirmation?: AppointmentConfirmation;
  confirmedAt?: string;
  /** '' (front desk) or 'AI call'. */
  bookedVia?: string;
  /** The doctor the appointment is with (set when booked through Scheduling). */
  doctorId?: string;
  doctorName?: string;
  departmentCode?: string;
}

export type AppointmentConfirmation = 'Unconfirmed' | 'Confirmed' | 'Reschedule Requested' | 'Cancelled by Patient' | 'Unreachable';

/** Where an "Ask AI" box is; each gets its own instructions on the server. */
export type AssistContext = 'dashboard' | 'consultation' | 'clinical-notes' | 'lab-report' | 'prescription' | 'knowledge';

/** POST /assistant/ask. */
export interface AssistResult {
  answer: string;
  points: string[];
  cautions: string[];
  suggestedQuestions: string[];
  /** 'ai': real answer; 'sample': demo text (show SAMPLE); 'record': AI unavailable, facts from the record only. */
  source: 'ai' | 'sample' | 'record';
  reason?: string;
}

/** The languages Voice to Notes can listen in; the note always comes back in English. */
export type VoiceNoteLanguage = 'English' | 'Tamil + English' | 'Tamil' | 'Hindi' | 'Malayalam';

/** POST /voice-to-notes/structure: the transcript as a standard English clinical note. */
export interface VoiceNoteResult {
  englishTranscript: string;
  subjective: string;
  objective: string;
  assessment: string;
  /** One item per line. */
  plan: string;
  summary: string;
  actionItems: string[];
  /** 'ai': real AI; 'sample': canned demo text (show SAMPLE); 'transcript': AI off or failed, words as captured. */
  source: 'ai' | 'sample' | 'transcript';
  reason?: string;
}

/** A consultation. `id` is absent on the blank draft the API returns for a patient with no notes yet. */
export interface SoapNote {
  id?: string;
  uhid: string;
  visitDate: string;
  visitTime: string;
  visitType: string;
  doctor: string;
  department: string;
  /** Chief complaint, shown in visit lists. */
  reason?: string;
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  /** Unstructured note from the EMR's Free Text mode. */
  freeText?: string;
  icd10: {
    code: string;
    description: string;
    type: 'Chronic' | 'Acute';
  }[];
  isFinal: boolean;
}

export interface PrescriptionItem {
  id: string;
  medicine: string;
  brand?: string;
  dose: string;
  frequency: 'OD' | 'BD' | 'TDS' | 'QID' | 'HS' | 'SOS';
  duration: string;
  route: string;
  instructions?: 'After food' | 'Before food' | 'At night' | 'SOS (Fever)' | 'With warm water';
  indication?: string;
  status: 'Active' | 'Paused' | 'Stopped' | 'Completed';
  startDate?: string;
}

export interface PrescriptionRecord {
  id: string;
  uhid: string;
  date: string;
  doctor: string;
  type: string;
  items: PrescriptionItem[];
  additionalInstructions: string;
  options: {
    printAdvice: boolean;
    includeDiagnosis: boolean;
    includeVitals: boolean;
    includeNextVisit: boolean;
    includeLabSummary: boolean;
  };
}

export interface LabParameter {
  id: string;
  name: string;
  result: number | string;
  referenceRange: string;
  unit: string;
  status: 'Normal' | 'Low' | 'High' | 'Abnormal';
  relativePosition?: number; // 0 to 100 for gauge position
  /** A critical value (Lab Agent reports). */
  critical?: boolean;
  /** A text note given with a text result, such as the organism. */
  comment?: string;
}

export interface LabReportGroup {
  category: string;
  parameters: LabParameter[];
}

export interface LabTestReport {
  id: string;
  uhid: string;
  testName: string;
  category: 'Blood' | 'Urine' | 'Biochemistry' | 'Hematology' | 'Others';
  date: string;
  time: string;
  status: 'Completed' | 'Pending' | 'Abnormal';
  groups: LabReportGroup[];
  /** The report was amended after its first release; `amendedAt` is clinic time, e.g. "26 Sep 2026, 02:30 PM". */
  amended?: boolean;
  amendedAt?: string;
  /** Present only when an interpretation has been recorded for the report. */
  aiSummary?: {
    findings: string[];
    interpretation: string;
    recommendations: string[];
    /** True when the AI's canned sample wrote it: show SAMPLE. */
    sample?: boolean;
  };
  trend?: {
    parameter: string;
    history: { date: string; value: number; time?: string }[];
  };
}

/** GET /lab-reports/trends/:uhid — one parameter's results over time. */
export interface LabTrend {
  parameter: string;
  unit: string;
  targetRange: string;
  history: { date: string; value: number; time?: string }[];
}

export interface ImagingAiRead {
  status: 'done' | 'failed';
  findings: string[];
  impression: string;
  confidence: number;
  limitations: string[];
  imageQuality: string;
  sample: boolean;
  model: string;
  readAt: string;
  imagesRead: number;
  reason?: string;
}

export interface ImagingStudy {
  id: string;
  uhid: string;
  title: string;
  date: string;
  time: string;
  modality: 'X-Ray' | 'CT Scan' | 'MRI' | 'Ultrasound' | 'Mammography' | 'Others';
  bodyPart: string;
  radiologist: string;
  status: 'Completed' | 'Pending' | 'Reported';
  thumbnailUrl: string;
  slices: string[];
  findings: string[];
  impression: string;
  confidenceScore: number;
  /** The AI's preliminary read of the images; null until it has looked. */
  aiRead?: ImagingAiRead | null;
  radiologistReport: {
    findings: string;
    impression: string;
    reportedBy: string;
    reportedOn: string;
    status: 'Final Report' | 'Preliminary';
  };
}

export interface BillItem {
  id: string;
  service: string;
  subCategory?: string;
  category: 'Consultation' | 'Lab' | 'Radiology' | 'Others' | 'Administrative';
  qty: number;
  unitPrice: number;
  discount: number;
  amount: number;
}

export interface BillInvoice {
  id: string;
  billNumber: string;
  uhid: string;
  patientName: string;
  billDate: string;
  visitType: string;
  consultationId: string;
  createdBy: string;
  paymentMode: string;
  status: 'Paid' | 'Unpaid' | 'Partially Paid';
  items: BillItem[];
  subtotal: number;
  discount: number;
  tax: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  notes: string;
}

export interface FollowUpItem {
  id: string;
  uhid: string;
  patientName: string;
  age: number;
  gender: 'Male' | 'Female';
  avatar?: string;
  lastVisit: string;
  followUpDate: string;
  followUpTime: string;
  followUpType: string;
  status: 'Scheduled' | 'Completed' | 'Pending' | 'Missed' | 'Overdue';
  assignedTo: string;
  reminders: string;
}

export interface ClinicalGuideline {
  id: string;
  title: string;
  version: string;
  specialty: string;
  source: string;
  updatedDate: string;
  evidenceLevel: 'High (A)' | 'Moderate (B)' | 'Low (C)';
  recommendationStrength: 'Strong' | 'Recommendation' | 'Conditional';
  isOfficial?: boolean;
  background?: string;
  keyPoints?: string[];
  applicableTo?: string[];
  notApplicableTo?: string[];
  aiQnA?: {
    question: string;
    answer: string;
    sourceCited: string;
  };
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  type: 'Guideline' | 'Protocol' | 'Reference' | 'SOP';
  lastUpdated: string;
  summary: string;
  isBookmarked?: boolean;
}

export interface TaskAlertItem {
  id: string;
  title: string;
  subtitle: string;
  patientName: string;
  uhid: string;
  type: 'Lab Alert' | 'Follow-up' | 'Medication' | 'Imaging Alert' | 'Documentation' | 'Preventive Care' | 'Patient Communication' | 'Medication Alert' | 'System';
  priority: 'High' | 'Medium' | 'Low';
  dueDateTime: string;
  status: 'Pending' | 'Scheduled' | 'In Progress' | 'Completed';
  category: 'Critical' | 'Follow-up' | 'Lab' | 'Imaging' | 'Medication' | 'System';
  /** What the alert points at, e.g. 'bed-request:<id>'. */
  link?: string;
  /** Present when the alert is a Coordinator escalation waiting for someone to acknowledge it. */
  /** For a Lab alert: 'lab-line:<lineId>'. An escalated critical takes over that alert, so check the link first. */
  escalation?: { id: string; ladder: string; step: number; titleKey: string; titleLabel: string; holderNames: string[] };
  /** Real-clock ISO time the alert was stored. */
  createdAt?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'doctor' | 'patient' | 'system' | 'staff';
  text: string;
  time: string;
  status?: 'sent' | 'delivered' | 'read';
  attachment?: {
    type: 'image' | 'pdf';
    name: string;
    size: string;
  };
}

export interface MessageThread {
  id: string;
  contactName: string;
  uhid?: string;
  age?: number;
  gender?: string;
  category: 'Patient' | 'Lab' | 'Pharmacy' | 'Imaging' | 'Nursing' | 'Department' | 'Admin';
  preview: string;
  time: string;
  unreadCount: number;
  online?: boolean;
  messages: ChatMessage[];
  condition?: string;
}

export interface TimelineEvent {
  id: string;
  uhid: string;
  date: string;
  time: string;
  category: 'Consultation' | 'Lab' | 'Imaging' | 'Prescription' | 'Vitals' | 'Emergency' | 'Admission' | 'Outpatient' | 'Communication';
  title: string;
  subtitle: string;
  doctor: string;
  department: string;
  status: 'Completed' | 'In Progress' | 'Scheduled' | 'Reviewed';
  badgeColor?: string;
  details?: {
    diagnosis?: string;
    icd10?: string;
    vitalsSummary?: string;
    notes?: string;
    medicationsCount?: number;
    testsConducted?: string[];
  };
}

export interface ClinicalDocument {
  id: string;
  uhid: string;
  title: string;
  category:
    | 'Discharge Summary'
    | 'Consent Form'
    | 'Referral Letter'
    | 'Insurance & Claims'
    | 'Lab / Diagnostic'
    | 'Imaging Report'
    | 'Medical Certificate'
    | 'Prescription / Bill'
    | 'ID Proof';
  date: string;
  author: string;
  department: string;
  fileType: 'pdf' | 'doc' | 'image' | 'dicom';
  fileSize: string;
  status: 'Signed' | 'Pending Signature' | 'Draft' | 'Archived';
  /** Set by PATCH /documents/:id/sign. */
  signedBy?: string;
  signedOn?: string;
  description?: string;
}

/** One vitals reading. Only BP and heart rate are always present; other values only when measured. */
export interface VitalsRecord {
  id: string;
  uhid: string;
  recordedAt: string;
  recordedBy: string;
  bpSystolic: number;
  bpDiastolic: number;
  heartRate: number;
  temperature?: number;
  spo2?: number;
  respiratoryRate?: number;
  bloodSugarFasting?: number;
  bloodSugarPostPrandial?: number;
  weightKg?: number;
  heightCm?: number;
  bmi?: number;
  bmiStatus?: 'Normal' | 'Overweight' | 'Underweight' | 'Obese';
  status: 'Normal' | 'Warning' | 'Critical';
  notes?: string;
}


/** The signed-in doctor or staff member (GET /auth/me). */
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  specialty: string;
  department: string;
  doctorId: string;
  avatar: string;
  phone: string;
  role: string;
  lastLoginAt?: string | null;
  passwordChangedAt?: string | null;
}

/** Workstation settings (GET/PUT /settings). */
export interface SettingsState {
  profile: {
    name: string;
    designation: string;
    credentials: string;
    regNo: string;
    email: string;
    phone: string;
    specialization: string;
    bio: string;
  };
  hospital: {
    name: string;
    address: string;
    phone: string;
    email: string;
    timeZone: string;
    dateFormat: string;
    timeFormat: string;
  };
  ai: {
    model: string;
    useClinicalSuggestions: boolean;
    autoGenerateNotes: boolean;
    voiceToNotes: boolean;
    drugInteractionAlerts: boolean;
    followUpSuggestions: boolean;
    bedSuggestions: boolean;
    /** The Bed Agent assigns beds to requests on its own. */
    bedAutoAllocate: boolean;
    responseTone: string;
    language: string;
  };
  notifications: {
    appointmentReminders: boolean;
    followUpAlerts: boolean;
    labResultAlerts: boolean;
    criticalAlerts: boolean;
    systemNotifications: boolean;
    emailNotifications: boolean;
    smsNotifications: boolean;
    pushNotifications: boolean;
  };
  security: {
    twoFactorAuth: boolean;
    sessionTimeout: string;
    loginAlerts: boolean;
    ipRestrictions: boolean;
    auditLogAccess: boolean;
  };
  preferences: {
    defaultDashboard: string;
    itemsPerPage: number;
    defaultPatientView: string;
    autoSaveInterval: string;
    enableSoundAlerts: boolean;
    showTipsAndGuides: boolean;
    compactMode: boolean;
  };
  callAgent: CallAgentSettings;
  queue: QueueSettings;
  reception: ReceptionSettings;
}

/** A settings save: any sections, each with only the keys that change (the API merges them key by key). */
export type SettingsPatch = { [S in keyof SettingsState]?: Partial<SettingsState[S]> };

// ---------------------------------------------------------------- token queue

export interface QueueSettings {
  /** Rooms or counters tokens are called to. */
  counters: string[];
  tokenPrefix: string;
  showNamesOnDisplay: boolean;
  announce: boolean;
  upcomingOnDisplay: number;
}

/** waiting → called → completed; a called patient who does not come is skipped. */
export type TokenStatus = 'waiting' | 'called' | 'skipped' | 'completed' | 'cancelled';

export interface QueueToken {
  id: string;
  date: string;
  number: number;
  label: string;
  status: TokenStatus;
  uhid: string;
  patientName: string;
  appointmentId?: string;
  appointmentTime: string;
  priority: boolean;
  note: string;
  source: 'front-desk' | 'kiosk';
  issuedBy: string;
  counter?: string;
  calledAt?: string;
  firstCalledAt?: string;
  calledBy: string;
  recalls: number;
  completedAt?: string;
  createdAt: string;
  /** Place in line while waiting, else null. */
  position: number | null;
  /** Set on tokens issued through a doctor's line. */
  doctorId?: string;
  doctorName?: string;
  department?: string;
  room?: string;
  trackCode?: string;
}

export interface QueueBoard {
  date: string;
  settings: QueueSettings;
  tokens: QueueToken[];
  stats: { issued: number; waiting: number; called: number; skipped: number; completed: number; cancelled: number; averageWaitMinutes: number | null };
}

/** A display shows the queue; a kiosk lets patients tap a card to take a token. */
export type QueueDeviceKind = 'display' | 'kiosk';

/** A device allowed to use the queue without a sign-in (its key is shown once, when added). */
export interface QueueDisplayDevice {
  id: string;
  name: string;
  /** Missing on displays added before kiosks existed. */
  kind?: QueueDeviceKind;
  /** Kiosks: print a token slip after each tap. */
  printSlips?: boolean;
  keyHint: string;
  createdBy: string;
  lastSeenAt?: string;
  createdAt: string;
}

/** A hospital card linked to a patient: its serial number as the USB reader types it. */
export interface PatientCard {
  id: string;
  cardId: string;
  uhid: string;
  linkedBy: string;
  lastUsedAt?: string;
  createdAt: string;
  /** A patient has one active card; linking a new one replaces the older ones. */
  status: 'active' | 'replaced';
  /** When it was last linked; cards linked before this existed have none. */
  linkedAt?: string;
  /** When the counter tablet wrote the patient's details onto it. */
  writtenAt?: string;
  replacedAt?: string;
}

/** What a check-in kiosk shows after a tap: no UHID or full name. */
export interface KioskTapResult {
  label: string;
  /** "Priya S." */
  name: string;
  status: TokenStatus;
  existing: boolean;
  /** People ahead in line (0 when already called). */
  ahead: number;
  /** Set when the patient has already been called. */
  counter?: string;
  appointmentTime: string;
  issuedAt: string;
  /** Whether this kiosk prints slips now (an administrator can switch it at any time). */
  printSlips: boolean;
}

/** What the waiting-room display receives: token numbers, rooms and (if allowed) short names. */
export interface QueueDisplaySnapshot {
  hospitalName: string;
  date: string;
  announce: boolean;
  nowServing: { label: string; counter: string; calledAt: string; recalls: number; name?: string }[];
  upcoming: { label: string; priority: boolean; room?: string; name?: string }[];
  waitingCount: number;
  serverTime: string;
}

// ---------------------------------------------------------------- AI call agent

/** How the simulated provider's "patient" answers (development only). */
export type SimulatedResponse = 'random' | 'positive' | 'reschedule' | 'callback' | 'cancel' | 'no_answer' | 'escalate' | 'do_not_call';

export interface CallAgentSettings {
  autoConfirm: boolean;
  confirmHoursBefore: number;
  callingHoursStart: string;
  callingHoursEnd: string;
  maxAttempts: number;
  retryMinutes: number;
  agentName: string;
  language: string;
  clinicSessions: string;
  slotMinutes: number;
  closedDays: string[];
  simulatedResponse: SimulatedResponse;
  /** Callers to the hospital line may book, move, confirm and cancel themselves. */
  inboundChanges: boolean;
  /** The API's public https address, for building the URLs pasted into SnapServe ('' until set). */
  publicApiUrl: string;
}

/** confirmation and booking calls go out; inbound ones are patients phoning the hospital. */
export type CallPurpose = 'confirmation' | 'booking' | 'inbound' | 'checkup';
export type CallStatus = 'scheduled' | 'calling' | 'completed' | 'failed' | 'canceled';
export type CallOutcome =
  | 'confirmed'
  | 'rescheduled'
  | 'reschedule_requested'
  | 'cancelled'
  | 'booked'
  | 'slot_taken'
  | 'callback'
  | 'declined'
  | 'no_answer'
  | 'busy'
  | 'wrong_number'
  | 'do_not_call'
  | 'escalated'
  | 'enquiry'
  | 'unverified'
  | 'failed';

export interface OfferedSlot {
  date: string;
  time: string;
  label: string;
}

/** One phone call placed by the AI agent (GET /calls). The list omits transcript and variables. */
export interface AgentCall {
  id: string;
  purpose: CallPurpose;
  status: CallStatus;
  outcome?: CallOutcome;
  uhid: string;
  patientName: string;
  phone: string;
  appointmentId?: string;
  followUpId?: string;
  visitReason: string;
  appointmentType: string;
  scheduledFor: string;
  attempt: number;
  trigger: 'manual' | 'scheduler' | 'retry' | 'callback' | 'inbound';
  requestedBy: string;
  provider: string;
  offeredSlots: OfferedSlot[];
  result: { chosenSlot?: number; callbackAt?: string; notes?: string };
  summary: string;
  transcript?: { speaker: 'agent' | 'patient'; text: string }[];
  variables?: Record<string, string>;
  actionTaken: string;
  startedAt?: string;
  endedAt?: string;
  durationSec?: number;
  error: string;
  /** The provider's payload, kept when its outcome was not understood (detail only). */
  rawResult?: Record<string, unknown>;
  createdAt: string;
}

export interface CallStats {
  callsToday: number;
  inboundToday: number;
  answeredToday: number;
  contactRate: number | null;
  confirmedToday: number;
  bookedToday: number;
  cancelledToday: number;
  escalatedToday: number;
  unansweredToday: number;
  active: number;
  upcomingUnconfirmed: number;
  needsAttention: number;
}

export interface CallAgentConfig {
  provider: 'none' | 'simulated' | 'snapserve';
  live: boolean;
  settings: CallAgentSettings;
  /** What is configured on the server (never the secrets). */
  /** testNumbers: how many numbers CALL_ALLOWED_NUMBERS limits calls to (0 = any). */
  setup: { webhookSecret: boolean; signingSecret: boolean; inboundTools: boolean; inboundAgent: boolean; testNumbers: number };
}

/** A mid-call HTTP tool for the inbound agent: POST {public API}/api/calls/tools/{name}. */
export interface AgentTool {
  name: string;
  description: string;
  preToolMessage: string;
  parameters: { name: string; type: 'string' | 'number' | 'boolean'; description: string; required: boolean }[];
}

export interface AgentScript {
  purpose: CallPurpose;
  title: string;
  goal: string;
  variables: string[];
  /** Inbound agent: values for its variables (no call supplies them). */
  defaults?: Record<string, string>;
  welcome: string;
  /** The welcome line in spoken Tamil, for an agent set to Tamil. */
  welcomeTa?: string;
  instructions: string;
  outcomes: { label: string; outcome: string }[];
  dataFields: { name: string; description: string }[];
  tools?: AgentTool[];
}

/** POST /calls/provider-check: the provider's key, agents and balance, without a call. */
export interface ProviderCheck {
  provider: string;
  ok: boolean;
  agents: { role: string; agentId: string; ok: boolean; name?: string; active?: boolean; detail: string }[];
  wallet?: { ok: boolean; balanceInr?: number; detail: string };
  detail?: string;
}

/** GET /dashboard/stats — one day's numbers; the dashboard formats them. */
export interface DashboardStats {
  date: string;
  appointments: { total: number; completed: number; pending: number };
  patients: { total: number; newToday: number };
  consultations: { total: number; finalised: number };
  labReports: { total: number; pending: number };
  imaging: { total: number; pending: number };
  /** Null for doctor, nurse, pharmacist and lab: billing numbers are for admin and front desk. */
  billing: { revenue: number; invoices: number } | null;
  schedule: { id: string; uhid: string; time: string; patientName: string; type: string; condition: string; status: Appointment['status'] }[];
  patientFlow: { label: string; count: number }[];
  consultationTypes: { label: string; count: number }[];
  criticalAlerts: { id: string; title: string; subtitle: string; patientName: string; uhid: string; type: TaskAlertItem['type']; category: TaskAlertItem['category']; dueDateTime: string }[];
  recentPatients: { id: string; uhid: string; name: string; age: number; gender: string; avatar?: string; reason: string; lastVisit: string }[];
}

/** A medication on the patient's list (GET /medications). */
export interface Medication extends Omit<PrescriptionItem, 'instructions'> {
  uhid: string;
  instructions?: string;
  /** Percentage of doses taken, once measured. */
  adherenceScore?: number;
}

// ---- Beds and AI bed suggestions (mirror the backend views in src/modules/beds) ----

export type BedState = 'free' | 'held' | 'occupied' | 'cleaning' | 'blocked';
export type WardType = 'emergency' | 'icu' | 'hdu' | 'isolation' | 'general' | 'paediatric' | 'maternity' | 'twin' | 'private' | 'deluxe';
/** A class staff can admit to (isolation is a need, not a class). */
export type RoomClass = Exclude<WardType, 'isolation'>;
export type Need = 'oxygen' | 'highFallRisk' | 'isolation' | 'ventilator' | 'monitor' | 'pregnant';
export type Feature = 'oxygen' | 'monitor' | 'ventilator' | 'nearNurses' | 'singleRoom' | 'attendantBed';

export interface BoardWard {
  id: string;
  code: string;
  name: string;
  shortName: string;
  floor: number;
  type: WardType;
  gender: 'male' | 'female' | 'any';
  ratePerDay: number;
}

export interface BoardBed {
  id: string;
  wardId: string;
  label: string;
  number: number;
  room?: string;
  features: Feature[];
  state: BedState;
  /** When the bed entered its state (clinic clock), ISO. */
  since: string;
  sample: boolean;
  blockedReason?: string;
  /** Set on held beds: whether the viewer holds it. */
  heldByMe?: boolean;
  /** A sample inpatient has no patient record: `id` is ''. */
  patient?: {
    id: string;
    name: string;
    uhid: string;
    admissionId: string;
    admittedAt: string;
    sample: boolean;
    /** "Leaving soon": the stay's open discharge order. `plannedAt` is the planned leaving time (clinic clock), ISO; `ready` once every required line is done. Never on a sample. */
    leaving?: { orderId: string; plannedAt: string; ready: boolean };
  };
}

export interface BoardTotals {
  total: number;
  occupied: number;
  free: number;
  cleaning: number;
  held: number;
  blocked: number;
  percentFull: number;
}

export interface BedBoard {
  wards: BoardWard[];
  beds: BoardBed[];
  totals: BoardTotals;
  updatedAt: string;
}

export interface RankedBedView {
  bedId: string;
  label: string;
  wardName: string;
  floor: number;
  ratePerDay: number;
  features: Feature[];
  reason: string;
  aiReason?: string;
  stepUp: boolean;
}

export interface SuggestionResult {
  suggestionId: string;
  appliedRules: string[];
  blockedBy: string[];
  classNote?: string;
  top: RankedBedView[];
  eligible: RankedBedView[];
  ai: 'pending' | 'off';
  /** True when no ward type meets every ticked need (isolation with a ventilator, say). */
  conflict: boolean;
}

export interface AiRefinement {
  status: 'off' | 'ok' | 'timeout' | 'invalid' | 'provider_error';
  sample: boolean;
  top: RankedBedView[];
  extraNeeds: { need: Need; evidence: string }[];
}

/** GET /beds/:bedId/admission: the admitted patient and what their admission asked for. A transfer starts from it. */
export interface BedAdmission {
  admissionId: string;
  patient: { id: string; name: string; uhid: string; age: number; gender: 'Male' | 'Female' | 'Other' };
  roomClass: RoomClass;
  needs: Need[];
  department: string;
  doctor: string;
  notes: string;
  expectedStayDays: number;
}

/** Body of POST /beds/suggestions. */
export interface SuggestBedsRequest {
  /** The patient id or UHID. */
  patientId: string;
  roomClass: RoomClass;
  needs: Need[];
  department: string;
  doctor: string;
  expectedStayDays: number;
  notes: string;
  /** For a transfer: the bed the patient is in now. */
  currentBedId?: string;
}

export interface AiStatus {
  provider: 'none' | 'sample' | 'claude';
  model: string;
  features: { bedSuggestions: boolean };
}

// ---- Bed Agent: bed requests and the overview (mirror bed-requests.service.ts and bed-overview.ts) ----

export type BedRequestState = 'searching' | 'assigned' | 'waiting' | 'attention' | 'cancelled';
export type BedRequestPriority = 'critical' | 'high' | 'medium' | 'low';

export interface NeedEvidence {
  need: Need;
  evidence: string;
}

/** A doctor's or admin's answer to a need found in the notes. */
export interface ResolvedNeed extends NeedEvidence {
  confirmed: boolean;
  byName: string;
  /** ISO. */
  at: string;
}

/** Why the agent (or staff) chose a bed. */
export interface BedDecision {
  suggestionId: string;
  by: 'ai' | 'rules' | 'staff';
  bedId: string;
  bedLabel: string;
  wardName: string;
  reason: string;
  appliedRules: string[];
  addedNeeds: NeedEvidence[];
  candidates: { bedId: string; label: string; score: number; reason: string }[];
  resolvedNeeds: ResolvedNeed[];
  /** True when `by` is 'ai' and the answer was canned (sample mode). */
  sample: boolean;
  ruleOverride?: boolean;
}

/** A doctor's request for a bed. Times are ISO. */
export interface BedRequest {
  id: string;
  type: 'admission' | 'transfer';
  stepDown: boolean;
  patientId: string;
  patientName: string;
  patientUhid: string;
  patientAge: number;
  patientGender: 'Male' | 'Female' | 'Other';
  fromBedId?: string;
  fromBedLabel?: string;
  fromWardType?: WardType;
  admissionId?: string;
  roomClass: RoomClass;
  needs: Need[];
  addedNeeds: NeedEvidence[];
  pendingNeeds: NeedEvidence[];
  dismissedNeeds: Need[];
  resolvedNeeds: ResolvedNeed[];
  /** Only from `get`: lists leave the clinical notes out. */
  notes?: string;
  department: string;
  doctor: string;
  expectedStayDays: number;
  priority: BedRequestPriority;
  state: BedRequestState;
  stateReason: string;
  stateSince: string;
  open: boolean;
  attempts: number;
  requestedBy: string;
  requestedByName: string;
  requestedAt: string;
  assignedBedId?: string;
  assignedBedLabel?: string;
  assignedAt?: string;
  decision?: BedDecision;
  closedByName?: string;
}

/** Body of POST /beds/requests. */
export interface CreateBedRequestBody extends Omit<SuggestBedsRequest, 'currentBedId'> {
  type: 'admission' | 'transfer';
  /** For a transfer: the bed the patient is in now. */
  fromBedId?: string;
  priority: BedRequestPriority;
}

export interface BedRequestQuery {
  state?: BedRequestState;
  type?: 'admission' | 'transfer' | 'step-down';
  limit?: number;
  /** ISO: only requests made before this time. */
  before?: string;
}

/** GET /beds/requests/:id/leaving-soon: a bed whose patient has a discharge order and that would suit the waiting request once free. */
export interface LeavingSoonBed {
  bedId: string;
  bedLabel: string;
  wardName: string;
  /** The planned leaving time (clinic clock), ISO. */
  plannedAt: string;
}

/** A live stream message: a request changed state. */
export interface BedRequestEvent {
  id: string;
  state: BedRequestState;
  type: 'admission' | 'transfer';
  patientName: string;
  bedLabel?: string;
  reason: string;
}

export type CardKey =
  | 'total'
  | 'occupied'
  | 'available'
  | 'cleaning'
  | 'blocked'
  | 'cleaningBlocked'
  | 'expectedDischarges'
  | 'expectedAdmissions';

export interface StatCardData {
  value: number;
  /** The bed total, for "x of y"; null for cards that are not a share of the beds. */
  total: number | null;
  /** Change against 24 hours ago, in percent; null without a snapshot from then. */
  trendPct: number | null;
  /** The last 24 hourly points, oldest first; null where there is no snapshot. */
  spark: (number | null)[];
  note: string;
}

export interface TypeRow {
  type: WardType;
  label: string;
  total: number;
  occupied: number;
  free: number;
  cleaning: number;
  blocked: number;
  percentFull: number;
}

export interface DischargeItem {
  admissionId: string;
  patientName: string;
  wardName: string;
  bedLabel: string;
  /** ISO, clinic clock: a real stay's planned leaving time once ordered, else its plan's target. */
  dueAt: string;
  overdue: boolean;
  sample: boolean;
  /** A discharge order is open: given, the patient not yet gone. */
  ordered: boolean;
}

export interface Movement {
  id: string;
  kind: 'admission' | 'transfer' | 'discharge';
  /** ISO. */
  at: string;
  patientName: string;
  from: string;
  to: string;
  sample: boolean;
}

export interface AgentSuggestion {
  id: string;
  tone: 'warn' | 'info' | 'ok';
  title: string;
  detail: string;
  action: { label: string; target: 'requests' | 'discharge' | 'cleaning' | 'utilization' | 'bed-map' };
}

export interface BedOverview {
  /** ISO. */
  at: string;
  totals: BoardTotals;
  cards: Record<CardKey, StatCardData>;
  byType: TypeRow[];
  dischargePlan: DischargeItem[];
  movements: Movement[];
  suggestions: AgentSuggestion[];
  openRequests: number;
  avgAdmissionsPerDay: number;
}

export type SnapshotRange = '24h' | '7d';

/** One hour of bed counts (real clock); null where no snapshot was taken. */
export interface SnapshotPoint {
  /** ISO. */
  hour: string;
  occupied: number | null;
  free: number | null;
  cleaning: number | null;
  blocked: number | null;
}


// ---- Coordinator (mirror the backend views in src/modules/coordinator) ----

export type AgentKey = 'coordinator' | 'er' | 'bed' | 'lab' | 'pharmacy' | 'discharge' | 'scheduling' | 'revenue' | 'patient-support';

export interface AgentInfo {
  key: AgentKey;
  name: string;
  job: string;
  owns: string;
  neverDoes: string;
  /** True only for the agents that exist today. */
  built: boolean;
}

/** The nine agents in the client's order (job, ownership and limits from the agent plan). */
export const AGENT_LIST: AgentInfo[] = [
  {
    key: 'coordinator',
    name: 'Coordinator',
    job: 'Opens and closes the case, routes messages between agents, runs the deadline clocks, escalates when something is stuck',
    owns: 'The case and its timeline',
    neverDoes: 'Make a clinical or money decision',
    built: true
  },
  {
    key: 'er',
    name: 'ER',
    job: 'Emergency registration, triage support, pathway timers (such as "ECG within 10 minutes"), the ER board and task list',
    owns: 'The ER visit',
    neverDoes: 'Read the ECG or diagnose',
    built: true
  },
  { key: 'bed', name: 'Bed', job: 'Assigns beds, handles transfers and cleaning', owns: 'Beds and bed requests', neverDoes: 'Move a patient nobody asked to move', built: true },
  {
    key: 'lab',
    name: 'Lab',
    job: 'Turns test orders into sample tasks, tracks turnaround, delivers results, reports critical values, times repeat tests',
    owns: 'Lab orders and results',
    neverDoes: 'Interpret a result for the doctor',
    built: true
  },
  {
    key: 'pharmacy',
    name: 'Pharmacy',
    job: 'Checks every order (allergy, interactions, dose for weight and kidneys), queues it for the pharmacist, tracks stock, prepares take-home medicines',
    owns: 'Medicine orders and stock',
    neverDoes: 'Change a dose or swap a drug',
    built: true
  },
  {
    key: 'discharge',
    name: 'Discharge',
    job: 'Plans discharge from day one, runs the discharge checklist, drafts the summary for the doctor to sign',
    owns: 'The discharge plan',
    neverDoes: "Discharge anyone without a doctor's order",
    built: true
  },
  {
    key: 'scheduling',
    name: 'Scheduling',
    job: 'Books procedures, consults, tests and follow-ups; manages cath lab and OPD slots and the duty roster; feeds the token queue',
    owns: 'Appointments, slots, roster',
    neverDoes: 'Book over a clinical priority',
    built: true
  },
  {
    key: 'revenue',
    name: 'Revenue',
    job: 'Charge capture, running bill, estimates, deposits, payments, final bill, refunds and the price list',
    owns: 'The bill, payments and refunds',
    neverDoes: 'Hold up emergency care for money',
    built: true
  },
  {
    key: 'patient-support',
    name: 'Patient Support',
    job: 'Talks to the patient and family: calls, messages, updates, reminders, check-up calls after going home',
    owns: 'Conversations with patient and family',
    neverDoes: 'Give medical advice outside scripts the doctors approved',
    built: true
  }
];

export type Priority = 'critical' | 'high' | 'medium' | 'low';

export interface AgentStatus {
  key: AgentKey;
  name: string;
  job: string;
  built: boolean;
  online: boolean;
  open: number;
  capacity: number;
  onTimePct: number | null;
}

export type CoordinatorCardKey = 'activeWorkflows' | 'agentsCoordinated' | 'tasksRouted' | 'escalations';

export interface CoordinatorCardData {
  value: number;
  total: number | null;
  /** Change against 24 hours ago, in percent; null without a snapshot from then. */
  trendPct: number | null;
  /** The last 24 hourly points, oldest first; null where there is no snapshot. */
  spark: (number | null)[];
  note: string;
}

export interface CoordinatorOverview {
  /** ISO, clinic time. */
  at: string;
  cards: Record<CoordinatorCardKey, CoordinatorCardData>;
  agents: AgentStatus[];
  openApprovals: number;
  runningClocks: number;
}

export interface CoordinatorSeriesPoint {
  /** ISO. */
  at: string;
  activeWorkflows: number | null;
  agentsOnline: number | null;
  tasksToday: number | null;
  escalations: number | null;
}

export interface CoordinatorCase {
  id: string;
  number: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  kind: string;
  priority: Priority;
  state: 'open' | 'closed';
  openedAt?: string;
  closedAt?: string;
  closedReason?: string;
  agents: AgentKey[];
  refs: { bedRequestIds: string[]; admissionId?: string };
  openedBy: string;
}

export interface AgentMessage {
  id: string;
  case: string | null;
  from: AgentKey;
  to: AgentKey[];
  type: string;
  priority: Priority;
  summary: string;
  payload: Record<string, unknown>;
  dueBy: string | null;
  needsPerson: boolean;
  opensWork: boolean;
  resolves: string | null;
  causedBy: string | null;
  hop: number;
  state: 'pending' | 'delivered' | 'failed';
  attempts: number;
  resolvedAt: string | null;
  createdAt: string;
}

export type CoordinatorClockState = 'running' | 'met' | 'expired' | (string & {});

/** A deadline clock on a case (backend ClockView). */
export interface CoordinatorClock {
  id: string;
  def: string;
  case: string | null;
  startedBy: string;
  startedAt: string;
  dueAt: string;
  state: CoordinatorClockState;
  stoppedAt: string | null;
  metMinutes: number | null;
  escalation: string | null;
}

export interface CoordinatorCaseDetail {
  case: CoordinatorCase;
  timeline: AgentMessage[];
  clocks: CoordinatorClock[];
}

export interface Approval {
  id: string;
  case: string | null;
  type: string;
  agent: string;
  summary: string;
  roles: string[];
  primary: { kind: 'approve' | 'open'; label: string };
  source: { kind: string; id: string } | null;
  state: string;
  assignedTo: { kind: 'title' | 'role'; key: string; label: string } | null;
  notes: { byName: string; at: string; text: string }[];
  decidedByName: string | null;
  decidedAt: string | null;
  createdAt: string | null;
}

export interface RuleView {
  key: string;
  agent: AgentKey;
  label: string;
  description: string;
  value: boolean;
  locked: boolean;
  /** Set for rules that arrive with an agent that is not built yet. */
  comingWith?: AgentKey;
}

export interface LadderStep {
  /** A duty title key. */
  title: string;
  waitMinutes: number;
}

export interface Ladder {
  key: string;
  label: string;
  steps: LadderStep[];
}

export interface DutyTitle {
  key: string;
  label: string;
  /** User ids of the people who hold this title. */
  holders: string[];
  /** The active holders' names, in the same order. */
  holderNames?: string[];
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: string;
}

export interface RequestType {
  key: string;
  label: string;
  agent: AgentKey;
}

export interface ChatAction {
  kind: 'open';
  screen: 'bed-request-form' | 'case' | 'bed-agent-request';
  params: Record<string, string>;
}

export interface ChatAnswer {
  answer: string;
  sample: boolean;
  action?: ChatAction;
}

/** One live event from GET /coordinator/stream. */
export interface CoordinatorEvent {
  kind: 'message' | 'case' | 'clock' | 'escalation' | 'approval' | 'agent' | 'rule';
  id: string;
  caseId?: string;
  from?: AgentKey;
  to?: AgentKey[];
  summary?: string;
}

export interface CoordinatorCaseQuery {
  state?: 'open' | 'closed';
  limit?: number;
  before?: string;
}

export interface CoordinatorMessageQuery {
  case?: string;
  type?: string;
  agent?: AgentKey;
  openWork?: boolean;
  limit?: number;
  before?: string;
  /** 'priority' (the default): emergency first, for the queue. 'recent': newest first, for the log. */
  sort?: 'priority' | 'recent';
}

// ===== ER Agent (mirrors the backend ER views) =====

export type TriageColour = 'red' | 'orange' | 'yellow' | 'green';
export type ErMode = 'walk-in' | 'ambulance' | 'referred';
export type ErStatus = 'waiting-triage' | 'waiting-doctor' | 'in-treatment' | 'waiting-bed' | 'left';
export type ErDispositionKind = 'admit' | 'home' | 'transfer' | 'left-against-advice' | 'died';
export type ErPathwayKey = 'chest-pain' | 'stroke' | 'sepsis';
export type ErBayKind = 'resus' | 'bay' | 'stretcher';

export interface ErVitals {
  spo2?: number;
  bpSystolic?: number;
  bpDiastolic?: number;
  heartRate?: number;
  respiratoryRate?: number;
  temperature?: number;
}

export interface ErVisit {
  id: string;
  number: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  patientAge: number | null;
  patientGender: string | null;
  /** True while the patient is a placeholder whose details are not filled in yet. */
  detailsPending: boolean;
  /** The visit's live ER clocks (`er-triage`, `er-doctor`, `er-step-<step>`); empty once the visit has left. */
  clocks: { key: string; label: string; state: 'running' | 'expired'; dueAt: string }[];
  /** Any clock is expired or past due. */
  overdue: boolean;
  mode: ErMode;
  complaint: string;
  complaintText: string;
  arrivedAt: string;
  /** The confirmed triage colour, or null while untriaged. */
  colour: TriageColour | null;
  triage: {
    suggested: string;
    reasons: string[];
    colour: string;
    byName: string;
    at: string;
    changeReason?: string;
    history: { colour: string; byName: string; at: string; reason?: string; kind: 'triage' | 'retriage' }[];
  } | null;
  vitalsId: string | null;
  vitals: ErVitals | null;
  painScore: number | null;
  bayId: string | null;
  bayName: string | null;
  status: ErStatus;
  pathways: { key: ErPathwayKey; startedBy: 'rules' | 'staff'; startedByName?: string; cancelled: { byName: string; reason: string; at: string } | null }[];
  steps: { key: string; doneAt: string | null; byName: string | null }[];
  doctorSeenAt: string | null;
  doctorSeenByName: string | null;
  /** When the bed request of an admit was cancelled and the visit went back to treatment; the doctor decides again. */
  admitCancelledAt: string | null;
  disposition: { kind: ErDispositionKind; byName: string; at: string; notes: string } | null;
  leftAt: string | null;
  leftReason: string | null;
  handoverNote: string | null;
  caseId: string;
  /** Real clock; deadlines are worked out from it. */
  createdAt: string;
}

export interface ErExpected {
  id: string;
  complaint: string;
  ageSex: string;
  mode: ErMode;
  etaMinutes: number;
  expectedAt: string;
  phone: string | null;
  patientId: string | null;
  state: 'waiting' | 'arrived' | 'expired';
}

export interface ErBoard {
  visits: ErVisit[];
  expected: ErExpected[];
}

export type ErCardKey = 'patientsInEr' | 'critical' | 'avgTriageMin' | 'onTimePct';

export interface ErOverview {
  at: string;
  cards: Record<ErCardKey, StatCardData>;
  colours: { colour: TriageColour; count: number; targetMin: number; avgWaitMin: number | null }[];
  performance: { avgTriageMin: number | null; onTimePct: number | null; avgStayMin: number | null; arrivalsByHour: number[] };
}

export interface ErSeriesPoint {
  at: string;
  patientsInEr: number | null;
  critical: number | null;
  avgTriageMin: number | null;
  onTimePct: number | null;
}

export interface ErBay {
  id: string;
  name: string;
  kind: ErBayKind;
  order: number;
  outOfUse: boolean;
  visitId: string | null;
  visitNumber: string | null;
}

export interface ErBayInput {
  id?: string;
  name: string;
  kind: ErBayKind;
  outOfUse: boolean;
}

export interface ErComplaintInfo {
  complaints: { key: string; label: string }[];
  pathways: { key: ErPathwayKey; label: string; steps: { key: string; label: string }[] }[];
}

export interface ErArrivalInput {
  patientId?: string;
  uhid?: string;
  cardId?: string;
  emergency?: { gender: 'Male' | 'Female' | 'Other'; approxAge: number; description: string };
  mode: ErMode;
  complaint: string;
  complaintText?: string;
  expectedId?: string;
}

export interface ErExpectedInput {
  complaint: string;
  ageSex: string;
  mode: ErMode;
  etaMinutes: number;
  phone?: string;
  patientId?: string;
}

export interface ErTriageInput {
  complaint: string;
  vitals?: ErVitals;
  painScore?: number;
  colour: TriageColour;
  reason?: string;
}

export interface ErTriageSuggestion {
  colour: TriageColour;
  reasons: string[];
  pathways: ErPathwayKey[];
  explanation: string;
  sample: boolean;
}

// ----- Lab Agent: mirrors the backend views field by field -----

export type LabPriority = 'stat' | 'urgent' | 'routine';
export type LabArea = 'ER' | 'Ward' | 'OPD';
export type LabLineStatus = 'ordered' | 'collected' | 'received' | 'awaiting-validation' | 'released' | 'cancelled';
export type LabRejectReason = 'haemolysed' | 'clotted' | 'wrong-tube' | 'unlabelled' | 'insufficient' | 'other';
export type LabCardKey = 'ordersToday' | 'samplesCollected' | 'inProcessing' | 'resultsCompleted' | 'criticalResults';

export interface LabResultRow {
  param: string;
  value: string | number;
  unit: string;
  flag: 'normal' | 'low' | 'high' | 'abnormal';
  critical: boolean;
  comment?: string;
}

export interface LabLineView {
  id: string;
  test: string;
  label: string;
  status: LabLineStatus;
  tatDueAt: string;
  results: LabResultRow[];
  version: number;
  enteredAt: string | null;
  enteredBy: { id: string; name: string } | null;
  /** Kept for older readers; same as enteredBy.name. */
  enteredByName: string | null;
  validatedBy: { id: string; name: string } | null;
  releasedAt: string | null;
  /** Real time of the first release. */
  releasedRealAt: string | null;
  /** Real time of the latest release, amendments included. */
  lastReleasedRealAt: string | null;
  cancelled: { by: string; reason: string; at: string } | null;
  critical: { active: boolean; ackBy: string | null; ackAt: string | null; ackNote: string | null } | null;
  amendment?: LabAmendment | null;
}

export interface LabAmendment {
  reason: string;
  previous: { param: string; value: string | number; unit: string; flag: string }[];
}

export interface LabSampleView {
  id: string;
  number: string;
  tube: string;
  tubeLabel: string;
  lines: string[];
  status: string;
  collectBy: string;
  collected: { by: string; at: string } | null;
  received: { by: string; at: string } | null;
  rejected: { by: string; reason: string; note: string; at: string } | null;
}

export interface LabRequestView {
  id: string;
  number: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  caseId: string;
  orderedBy: { id: string; name: string };
  priority: LabPriority;
  note: string;
  orderedAt: string;
  collectBy: string;
  repeatOf: string | null;
  scheduledFor: string | null;
  location: { area: LabArea; ward?: string };
  lines: LabLineView[];
  samples: LabSampleView[];
  done: boolean;
}

export interface LabRequestQuery {
  status?: 'open' | 'done';
  search?: string;
  area?: LabArea;
}

export interface LabSampleLabel {
  sampleNumber: string;
  tubeLabel: string;
  tests: string[];
  patientUhid: string;
  requestNumber: string;
  priority: LabPriority;
  orderedAt: string;
}

export interface LabCollectionItem {
  sampleId: string;
  sampleNumber: string;
  tube: string;
  tubeLabel: string;
  tests: string[];
  requestId: string;
  requestNumber: string;
  priority: LabPriority;
  patientName: string;
  patientUhid: string;
  location: { area: LabArea; ward?: string };
  collectBy: string;
  overdue: boolean;
  scheduledFor: string | null;
  /** A repeat is not collected before this time (ISO); null for others. */
  notBefore: string | null;
}

export interface LabWorklistSample {
  sampleId: string;
  sampleNumber: string;
  tube: string;
  tubeLabel: string;
  tests: string[];
  requestId: string;
  requestNumber: string;
  priority: LabPriority;
  patientName: string;
  patientUhid: string;
  collectedAt: string | null;
  collectedBy: string | null;
}

export interface LabWorklistLine {
  lineId: string;
  test: string;
  label: string;
  requestId: string;
  requestNumber: string;
  priority: LabPriority;
  patientName: string;
  patientUhid: string;
  tatDueAt: string;
  results: LabResultRow[];
  critical: boolean;
  enteredBy: { id: string; name: string } | null;
  enteredAt: string | null;
  validatedBy: { id: string; name: string } | null;
  releasedRealAt: string | null;
  lastReleasedRealAt: string | null;
  version: number;
  sentBack: { by: string; reason: string; at: string } | null;
  amendment: LabAmendment | null;
}

export interface LabWorklist {
  toReceive: LabWorklistSample[];
  toEnter: LabWorklistLine[];
  toValidate: LabWorklistLine[];
  sentBack: LabWorklistLine[];
}

export interface LabCatalogueTest {
  key: string;
  label: string;
  tube: string;
  tubeLabel: string;
  category: string;
  parameters: { name: string; unit: string; low: number | null; high: number | null; text: boolean; range: string; options?: string[] | null }[];
  targets: { stat: number; routine: number };
}

export interface LabCatalogue {
  tests: LabCatalogueTest[];
  priorities: { key: LabPriority; collectWithinMinutes: number }[];
  tubes: { key: string; label: string }[];
  rejectionReasons: LabRejectReason[];
}

export interface LabOrderInput {
  patientId: string;
  tests: string[];
  priority: LabPriority;
  note?: string;
  repeatAfterHours?: number;
}

export type LabTargets = Record<string, { stat: number; routine: number }>;
export type LabLimit = { low?: number; high?: number; anyAbnormalText?: true };
export interface LabLimits {
  limits: Record<string, LabLimit>;
  history: { by: string; at: string; changes: { key: string; from: unknown; to: unknown }[] }[];
}

export interface LabTatRow {
  test: string;
  label: string;
  count: number;
  avgMin: number | null;
  targetMin: number;
  onTime: boolean | null;
}

export interface LabCriticalRow {
  lineId: string;
  requestNumber: string;
  test: string;
  label: string;
  parameter: string;
  value: string;
  unit: string;
  orderedBy: string;
  releasedAt: string | null;
  ackBy: string | null;
  ackAt: string | null;
  /** From the running critical clock; null once acknowledged. */
  dueAt: string | null;
  /** The line was amended after its first release. */
  amended: boolean;
  /** The amendment waits for validation; the critical stays listed. */
  pendingAmendment: boolean;
  patientName?: string;
  patientUhid?: string;
  location?: { area: LabArea; ward?: string };
  /** Every critical value of the released version. */
  criticals: { param: string; value: number | string; unit: string; flag: string }[];
}

export interface LabOverview {
  at: string;
  cards: Record<LabCardKey, StatCardData>;
  tatByTest: LabTatRow[];
  performance: {
    avgTatMin: number | null;
    onTimePct: number | null;
    collectionOnTimePct: number | null;
    rejectionRate: number | null;
    ordersByHour: number[];
  };
  critical: LabCriticalRow[];
}

export type LabSeriesPoint = { at: string } & Record<LabCardKey, number | null>;

// ----- Lab delays: mirrors lab-delays.service.ts -----
export type LabStage = 'collection' | 'transport' | 'processing' | 'verification';
export type LabStageMinutes = Record<LabStage, number | null>;
export interface LabStageRow extends LabStageMinutes {
  test: string;
  label: string;
  count: number;
  totalMin: number | null;
}
export interface LabDelayedItem {
  kind: 'sample' | 'line';
  id: string;
  stage: LabStage;
  stageLabel: string;
  requestNumber: string;
  priority: 'stat' | 'urgent' | 'routine';
  tests: string[];
  patientName: string;
  patientUhid: string;
  location: { area: LabArea; ward?: string };
  dueAt: string;
  lateMin: number;
  reason: { key: string; label: string; note: string; by: string; at: string } | null;
}
export interface LabDelays {
  at: string;
  overall: LabStageMinutes & { count: number };
  byTest: LabStageRow[];
  bottleneck: { stage: LabStage; label: string; avgMin: number; sharePct: number } | null;
  delayed: LabDelayedItem[];
  reasons: { key: string; label: string; count: number }[];
  targets: { collection: Record<'stat' | 'urgent' | 'routine', number>; transport: Record<'stat' | 'urgent' | 'routine', number> };
  reasonOptions: { key: string; label: string }[];
}

// ----- Pharmacy Agent: mirrors the backend views (pharmacy-views.ts, pharmacy-overview.service.ts) -----

export type PharmacyPriority = 'stat' | 'urgent' | 'routine';
export type PharmacySetting = 'ER' | 'Ward' | 'OPD';
export type PharmacyStore = 'main' | 'er';
export type PharmacyLineStatus = 'to-check' | 'query' | 'approved' | 'issued' | 'stopped' | 'rejected' | 'cancelled';
/** `continues`: a take-home line for a medicine the patient already has on the ward (an `info` note, never a warning). */
export type PharmacyFlagKind = 'allergy' | 'clash' | 'double' | 'dose' | 'kidney' | 'age' | 'list' | 'continues';
export type PharmacyCardKey = 'ordersToday' | 'toCheck' | 'openQueries' | 'issuedToday' | 'lowStock';

type PharmacyBy = { id: string; name: string };

export interface PharmacyFlag {
  key: string;
  kind: PharmacyFlagKind;
  /** `info` is a note, never a warning: it never needs a confirm and never holds a line. */
  severity: 'red' | 'amber' | 'info';
  text: string;
  confirmed: { by: string; reason: string; at: string } | null;
  reviewed: { by: string; at: string } | null;
}

export interface PharmacyQuery {
  seq: number;
  kind: string;
  question: string;
  by: PharmacyBy;
  at: string;
  dueAt: string;
  suggestions: { medicine: string; label: string }[];
  answer: { outcome: string; by: PharmacyBy; reason: string; at: string } | null;
}

export interface PharmacyLineView {
  id: string;
  orderId: string;
  orderNumber: string;
  priority: PharmacyPriority;
  setting: PharmacySetting;
  defaultStore: PharmacyStore;
  source: 'order' | 'prescription';
  /** The line is on a take-home order (the Discharge Agent's); `plannedLeaveAt` (ISO, clinic clock) is set only then. */
  takeHome: boolean;
  plannedLeaveAt?: string;
  status: PharmacyLineStatus;
  medicine: string | null;
  medicineLabel: string;
  product: string | null;
  productLabel: string;
  freeName: string | null;
  dose: number | null;
  unit: string;
  route: string;
  frequency: string;
  durationDays: number | null;
  quantity: number | null;
  issueUnit: string;
  note: string;
  version: number;
  flags: PharmacyFlag[];
  query: PharmacyQuery | null;
  approved: { by: PharmacyBy; at: string; reason: string | null } | null;
  rejected: { by: PharmacyBy; reason: string; at: string } | null;
  issued: { by: PharmacyBy; at: string; store: string; quantity: number | null; batches: { batch: string; batchNo: string; expiry: string; qty: number }[] } | null;
  cancelled: { by: PharmacyBy; reason: string; at: string } | null;
  stopped: { by: PharmacyBy; reason: string; at: string } | null;
  waitingForStock: boolean;
  replaces: string | null;
  prescriptionItem: string | null;
  checkDueAt: string | null;
  issueDueAt: string | null;
  orderedBy: PharmacyBy;
  orderedAt: string;
  patient: {
    id: string;
    name: string;
    uhid: string;
    location: { area: PharmacySetting; ward?: string };
    allergies: string[];
    weightKg: number | null;
    age: number | null;
    sex: 'M' | 'F' | 'Other' | null;
    egfr: number | null;
    egfrAt: string | null;
  };
}

export interface PharmacyOrderView {
  id: string;
  number: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  caseId: string;
  setting: PharmacySetting;
  ward: string | null;
  orderedBy: PharmacyBy;
  priority: PharmacyPriority;
  note: string;
  source: 'order' | 'prescription';
  /** A take-home order (the Discharge Agent's); `plannedLeaveAt` (ISO, clinic clock) is set only then. */
  takeHome: boolean;
  plannedLeaveAt?: string;
  prescriptionId: string | null;
  orderedAt: string;
  lines: PharmacyLineView[];
}

export interface PharmacyBatchView {
  id: string;
  batchNo: string;
  expiry: string;
  quantity: number;
  expired: boolean;
  nearExpiry: boolean;
}

/** One product in one store. `nearExpiry` and `expired` are quantities. */
/** GET /pharmacy/stock/reorder-draft. */
export interface PharmacyReorderDraft {
  to: string;
  subject: string;
  body: string;
  items: { product: string; label: string; store: string; onHand: number; reorderLevel: number; orderQty: number; unit: string }[];
  createdAt: string;
}

export interface PharmacyStockRow {
  product: string;
  label: string;
  medicine: string;
  store: PharmacyStore;
  usable: number;
  reorderLevel: number;
  low: boolean;
  batches: PharmacyBatchView[];
  nearExpiry: number;
  expired: number;
}

export interface PharmacyMovement {
  id: string;
  batch: string;
  product: string;
  label: string;
  store: PharmacyStore;
  change: number;
  kind: string;
  reason: string;
  line: string | null;
  by: PharmacyBy;
  at: string;
}

export interface PharmacyBatchAlert {
  product: string;
  label: string;
  store: string;
  batchNo: string;
  expiry: string;
  quantity: number;
}

export interface PharmacyCheckTimeRow {
  priority: PharmacyPriority;
  count: number;
  avgMin: number | null;
  targetMin: number;
  onTimePct: number | null;
}

export interface PharmacyOverview {
  at: string;
  cards: Record<PharmacyCardKey, StatCardData>;
  checkTime: PharmacyCheckTimeRow[];
  stockAlerts: { low: PharmacyStockRow[]; nearExpiry: PharmacyBatchAlert[]; expired: PharmacyBatchAlert[] };
  performance: {
    avgCheckMin: number | null;
    checkOnTimePct: number | null;
    queriesOnTimePct: number | null;
    ordersByHour: number[];
  };
}

export type PharmacySeriesPoint = { at: string } & Record<PharmacyCardKey, number | null>;

export type PharmacyTargets = Record<'check' | 'issue' | 'query', Record<PharmacyPriority, number>>;
export interface PharmacySettings {
  targets: PharmacyTargets;
  nearExpiryDays: number;
}

export interface PharmacyCatalogueProduct {
  key: string;
  label: string;
  form: string;
  strength: number;
  unit: string;
  issueUnit: string;
  routes: string[];
}
export interface PharmacyCatalogueMedicine {
  key: string;
  name: string;
  aliases: string[];
  unit: string;
  classKey: string;
  classLabel: string;
  products: PharmacyCatalogueProduct[];
}
export interface PharmacyCatalogue extends PharmacySettings {
  medicines: PharmacyCatalogueMedicine[];
  routes: { key: string; label: string }[];
  frequencies: { key: string; dosesPerDay: number; hasDuration: boolean }[];
  priorities: PharmacyPriority[];
  stores: { key: PharmacyStore; label: string }[];
  queryKinds: string[];
  adjustReasons: string[];
}

export interface PharmacyOrderQuery {
  status?: PharmacyLineStatus;
  search?: string;
  setting?: PharmacySetting;
  limit?: number;
}

export type PharmacyWorklistView = 'check' | 'issue' | 'queries';

/** One medicine line as the order form sends it. */
export interface PharmacyLineInput {
  medicine: string;
  product: string;
  dose: number;
  route: string;
  frequency: string;
  durationDays?: number;
  note?: string;
  confirm?: { reason: string };
}

export interface PharmacyCheckInput {
  patientId: string;
  lines: PharmacyLineInput[];
  /** A line of this patient that the new lines would replace (an answer's preview): it is left out of the comparison. */
  replacingLineId?: string;
}
export interface PharmacyOrderInput extends PharmacyCheckInput {
  priority: PharmacyPriority;
  note?: string;
}
export interface PharmacyCheckResult {
  patient: { age: number | null; sex: 'M' | 'F' | 'Other' | null; weightKg: number | null; allergies: string[]; egfr: number | null; egfrAt: string | null };
  lines: { flags: PharmacyFlag[]; quantity: number | null }[];
}

export interface PharmacyAnswerInput {
  querySeq: number;
  outcome: 'change' | 'keep' | 'cancel' | 'stop' | 'switch' | 'wait';
  reason?: string;
  change?: Omit<PharmacyLineInput, 'medicine' | 'note'>;
  switchTo?: PharmacyLineInput;
}

export interface PharmacyIssueOptions {
  quantity: number | null;
  defaultStore: PharmacyStore;
  stores: { store: PharmacyStore; usable: number; batches: { id: string; batchNo: string; expiry: string; quantity: number }[] }[];
}

export interface PharmacyExplain {
  text: string;
  /** True for canned text: show the SAMPLE tag. */
  sample: boolean;
  source: 'ai' | 'rules';
}

export type PharmacyItemStatus = { lineId: string; status: string; red: number; amber: number; waitingForStock: boolean } | { status: 'not-sent' };

// ---------------------------------------------------------------- reception kiosk and OPD (copied from the kiosk)

export interface Department {
  id: string;
  /** kebab-case, e.g. "general-medicine"; fixed after creation. */
  code: string;
  name: string;
  /** 1-3 characters of A-Z or 0-9. */
  tokenPrefix: string;
  /** A MaterialIcons name, shown on the kiosk. */
  icon: string;
  /** #RRGGBB */
  color: string;
  order: number;
  active: boolean;
}

/** One OP session: the weekdays it runs on (0 = Sunday ... 6 = Saturday) and its hours ('HH:mm'). */
export interface OpSession {
  days: number[];
  start: string;
  end: string;
}

export type AvailabilityState = 'now' | 'busy' | 'later' | 'done' | 'off';

export interface Availability {
  state: AvailabilityState;
  label: string;
  bookable: boolean;
  /** 'HH:mm', set when state is 'later'. */
  startsAt?: string;
}

export interface OpDoctor {
  id: string;
  name: string;
  qualifications: string;
  departmentCode: string;
  /** Whole rupees. */
  fee: number;
  room: string;
  tokenPrefix: string;
  sessions: OpSession[];
  avgConsultMinutes: number;
  active: boolean;
  userId?: string;
}

// ---------------------------------------------------------------- Scheduling Agent (mirrors the backend views)

export type SchedulingPriority = 'stat' | 'urgent' | 'routine';
export type SchedulingShift = 'morning' | 'evening' | 'night' | 'on-call';
export type SchedulingCardKey = 'appointmentsToday' | 'proceduresToday' | 'openConsults' | 'waitlist' | 'conflicts';
export type SchedulingSeriesRange = '24h' | '7d';
export type SchedulingConflictKind = 'doctor-overlap' | 'room-blocked' | 'leave' | 'running-late' | 'late-start' | 'roster-gap';
export type SchedulingProcedureStatus = 'requested' | 'booked' | 'in-progress' | 'done' | 'cancelled' | 'cant-book';
export type SchedulingConsultStatus = 'paged' | 'accepted' | 'seen' | 'cancelled';
export type SchedulingWaitStatus = 'open' | 'resolved' | 'cancelled';
export type SchedulingRoomKind = 'cath-lab' | 'ot' | 'procedure' | 'xray' | 'ct' | 'ultrasound';

export interface SchedulingScheduleRow {
  kind: 'opd' | 'procedure' | 'imaging' | 'consult';
  /** ISO time on the clinic calendar. */
  time: string;
  label: string;
  /** The patient's UHID, never a name. */
  who: string;
  status: string;
  doctorOrRoom: string;
}

export interface SchedulingCalendarColumn {
  /** A doctor id or a room key. */
  key: string;
  label: string;
  kind: 'doctor' | 'room';
}

export interface SchedulingCalendarBlock {
  column: string;
  start: string;
  end: string;
  kind: 'opd' | 'procedure' | 'block';
  label: string;
  status: string;
}

export interface SchedulingRoomUse {
  room: string;
  bookedMin: number;
  openMin: number;
}

export interface SchedulingConflict {
  kind: SchedulingConflictKind;
  ref: string;
  /** Names a doctor, room, time or PR number; never a patient. */
  text: string;
  at: string;
}

export interface SchedulingOverview {
  at: string;
  day: string;
  cards: Record<SchedulingCardKey, StatCardData>;
  schedule: SchedulingScheduleRow[];
  calendar: { columns: SchedulingCalendarColumn[]; blocks: SchedulingCalendarBlock[] };
  roomUse: SchedulingRoomUse[];
  conflicts: SchedulingConflict[];
}

export type SchedulingSeriesPoint = { at: string } & Record<SchedulingCardKey, number | null>;

export interface SchedulingSummary {
  text: string;
  /** True for canned text: show the SAMPLE tag. */
  sample: boolean;
  source: 'ai' | 'rules';
}

export interface SchedulingCatalogue {
  rooms: { key: string; name: string; kind: SchedulingRoomKind; open: string; close: string; turnover: number }[];
  procedures: { key: string; name: string; roomKind: SchedulingRoomKind; minutes: number; team: Record<string, unknown>[]; preTests: string[]; contrast: boolean }[];
  skills: { key: string; label: string }[];
  shifts: { key: SchedulingShift; start: string; end: string }[];
  priorities: SchedulingPriority[];
  departments: { code: string; name: string }[];
}

export interface SchedulingLeave {
  from: string;
  to: string;
  reason: string;
}

export interface SchedulingDoctor {
  id: string;
  name: string;
  departmentCode: string;
  room: string;
  active: boolean;
  userId: string | null;
  slotMinutes: number;
  leave: SchedulingLeave[];
}

export interface SchedulingSlot {
  date: string;
  time: string;
  label: string;
}

/** An appointment as the scheduling routes return it: the shared Appointment plus its doctor. */
export type SchedulingAppointment = Appointment;

export interface SchedulingTeamMember {
  role: string;
  roleLabel: string;
  staffId: string | null;
  name: string | null;
  unfilled: boolean;
}

export interface SchedulingProcedure {
  id: string;
  number: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  caseId: string;
  procedure: string;
  procedureName: string;
  roomKind: SchedulingRoomKind | null;
  priority: SchedulingPriority;
  status: SchedulingProcedureStatus;
  room: string | null;
  roomName: string | null;
  start: string | null;
  end: string | null;
  team: SchedulingTeamMember[];
  requestedBy: { id: string; name: string };
  note: string;
  earliest: string;
  startedAt: string | null;
  doneAt: string | null;
  cancelled: { at: string; by: string; reason: string } | null;
  history: { at: string; what: string; by: string }[];
  /** Where a bumped case was planned (the API sends it while the case waits). */
  bumpedFrom: { start: string; room: string; roomName: string } | null;
  createdAt: string | null;
}

export interface SchedulingBoard {
  day: string;
  rooms: {
    key: string;
    name: string;
    kind: SchedulingRoomKind;
    open: string;
    close: string;
    turnover: number;
    bookings: SchedulingProcedure[];
    blocks: { id: string; from: string; to: string; reason: string }[];
  }[];
  /** Requests not booked yet (requested or can't book). */
  waiting: SchedulingProcedure[];
}

export interface SchedulingConsult {
  id: string;
  number: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  caseId: string;
  departmentCode: string;
  department: string;
  priority: SchedulingPriority;
  reason: string;
  status: SchedulingConsultStatus;
  pagedTo: { id: string; name: string } | null;
  pagedIds: string[];
  requestedBy: { id: string; name: string };
  requestedAt: string;
  dueAt: string;
  acceptedAt: string | null;
  seenAt: string | null;
  cancelled: { at: string; by: string; reason: string } | null;
}

export interface SchedulingRosterEntry {
  id: string;
  date: string;
  shift: SchedulingShift;
  staffId: string;
  staffName: string;
  departmentCode?: string;
  titles: string[];
  note?: string;
}

export interface SchedulingRoster {
  from: string;
  days: string[];
  entries: SchedulingRosterEntry[];
}

export interface SchedulingStaff {
  _id: string;
  name: string;
  skills: string[];
  departmentCode: string;
  userId?: string;
  active: boolean;
}

export interface SchedulingOnDuty {
  entryId: string;
  staffId: string;
  userId?: string;
  name: string;
  skills: string[];
  departmentCode?: string;
  shift: SchedulingShift;
  window: { start: string; end: string };
  titles: string[];
}

export interface SchedulingRoomBlock {
  id: string;
  room: string;
  from: string;
  to: string;
  reason: string;
  by: string;
}

export interface SchedulingRoom {
  key: string;
  name: string;
  kind: SchedulingRoomKind;
  open: string;
  close: string;
  turnover: number;
  blocks: SchedulingRoomBlock[];
}

export interface SchedulingWaitItem {
  id: string;
  kind: 'appointment' | 'procedure';
  refId: string;
  reason: string;
  priority: SchedulingPriority;
  patientUhid: string;
  patientName: string;
  doctorId?: string;
  original: Record<string, unknown>;
  offered: Record<string, unknown>[];
  wantsEarlier: boolean;
  status: SchedulingWaitStatus;
  createdAt: string;
  resolvedAt?: string;
}

export interface SchedulingConfig {
  shifts: Record<SchedulingShift, { start: string; end: string }>;
  consultTargets: Record<SchedulingPriority, number>;
  waitTargets: { stat: number; urgent: number };
  roomHours: Record<string, { open: string; close: string; turnover: number }>;
  procedureMinutes: Record<string, number>;
}

export interface SchedulingBookInput {
  patientId: string;
  doctorId: string;
  date: string;
  time: string;
  type?: string;
  condition?: string;
}

export interface SchedulingMoveInput {
  date: string;
  time: string;
  doctorId?: string;
}

export interface SchedulingProcedureInput {
  patientId: string;
  procedure: string;
  priority: SchedulingPriority;
  /** A clinic day or a moment; default now. */
  earliest?: string;
  note?: string;
}

export interface SchedulingConsultInput {
  patientId: string;
  departmentCode: string;
  priority: SchedulingPriority;
  reason: string;
}

export interface SchedulingRosterEntryInput {
  date: string;
  shift: SchedulingShift;
  staffId: string;
  departmentCode?: string;
  titles?: string[];
  note?: string;
}

export interface SchedulingStaffInput {
  id?: string;
  name: string;
  skills?: string[];
  departmentCode?: string;
  userId?: string | null;
  active?: boolean;
}

export interface SchedulingFollowUpInput {
  patientId: string;
  doctorId?: string;
  departmentCode?: string;
  inDays: number;
  note?: string;
  /** Book into this existing follow-up row. */
  followUpId?: string;
}


// ---- Revenue Agent (mirror the backend views in src/modules/revenue; money is whole rupees) ----

export type RevenueCardKey = 'collectedToday' | 'openBills' | 'depositsDue' | 'finalWaiting' | 'refundsDue';
export type RevenueSeriesRange = '24h' | '7d';
/** A card of the Overview. Money cards carry `display` (₹ with Indian grouping) and `total: null`. */
export type RevenueCard = StatCardData & { display?: string };
export type RevenueNeed = 'deposit' | 'topup' | 'final' | 'refund';
export type RevenueBillKind = 'opd' | 'er' | 'admission' | 'walk-in';
export type RevenueBillState = 'open' | 'final' | 'settled';
export type RevenuePayMode = 'cash' | 'upi' | 'card';
export type RevenuePaymentKind = 'deposit' | 'part' | 'settlement';
export type RevenueCorrectionKind = 'change' | 'reversal' | 'discount' | 'writeoff';
export type RevenuePriceCategory = 'consultation' | 'er' | 'bed' | 'nursing' | 'lab' | 'imaging' | 'pharmacy' | 'procedure' | 'consumables' | 'other';

export interface RevenueNeedsActionRow {
  billId: string;
  number: string;
  patientName: string;
  patientUhid: string;
  kind: string;
  need: RevenueNeed;
  title: string;
  /** ISO time the task was raised. */
  since: string;
  balance: number;
  /** The refund's amount; null for the other tasks. */
  amount: number | null;
}

export interface RevenueNeedsPriceRow {
  billId: string;
  billNumber: string;
  lineId: string;
  code: string;
  name: string;
  qty: number;
  chargedAt: string;
}

export interface RevenueRecentPayment {
  receiptNumber: string;
  billId: string;
  billNumber: string;
  patientName: string;
  patientUhid: string;
  amount: number;
  mode: string;
  kind: string;
  at: string;
  cancelled: boolean;
}

export interface RevenueOverview {
  at: string;
  day: string;
  cards: Record<RevenueCardKey, RevenueCard>;
  needsAction: RevenueNeedsActionRow[];
  /** `kiosk`: taken at the reception kiosk (the method the patient used is in each payment's reference). */
  byMode: { cash: number; upi: number; card: number; kiosk: number };
  needsPrice: RevenueNeedsPriceRow[];
  recent: RevenueRecentPayment[];
}

export type RevenueSeriesPoint = { at: string } & Record<RevenueCardKey, number | null>;

export interface RevenueText {
  text: string;
  /** True for canned text: show the SAMPLE tag. */
  sample: boolean;
  source: 'ai' | 'rules';
}

export interface RevenueTotals {
  charges: number;
  discounts: number;
  payments: number;
  refunds: number;
  balance: number;
}

/**
 * A record as a Revenue write route returns it. Reads return lean data keyed `_id`; a write returns the saved document,
 * which the API serialises with `id` instead (final I1).
 */
export type Saved<T extends { _id: string }> = Omit<T, '_id'> & { id: string };

/** A bill as the list and the bill view return it (Mongo ids arrive as `_id`). */
export interface RevenueBill {
  _id: string;
  number: string;
  patient: string;
  patientUhid: string;
  patientName: string;
  kind: RevenueBillKind;
  state: RevenueBillState;
  case?: string;
  erVisit?: string;
  admission?: string;
  appointment?: string;
  day?: string;
  wardType?: string;
  payer: 'self';
  openedAt: string;
  finalAt?: string;
  settledAt?: string;
  totals: RevenueTotals;
  depositAsk?: { amount: number; announcedAt?: string };
  topupAsk?: { amount?: number; dueAt?: string; announcedAt?: string; metAt?: string; metAnnouncedAt?: string };
}

export interface RevenueActorRef {
  id: string;
  name: string;
}

export interface RevenueChargeLine {
  _id: string;
  bill: string;
  code: string;
  name: string;
  category: RevenuePriceCategory | 'discount' | 'write-off';
  qty: number;
  unitPrice: number;
  amount: number;
  source: { type: string; ref: string };
  chargedAt: string;
  by: RevenueActorRef;
  needsPrice: boolean;
  reason: string;
  reversed: boolean;
  corrections: string[];
}

export interface RevenuePayment {
  _id: string;
  receiptNumber: string;
  bill: string;
  amount: number;
  mode: string;
  reference: string;
  source?: string;
  kind: RevenuePaymentKind;
  by: RevenueActorRef;
  at: string;
  cancelled?: { at: string; by: RevenueActorRef; reason: string };
}

export interface RevenueRefund {
  _id: string;
  number: string;
  bill: string;
  amount: number;
  state: 'requested' | 'approved' | 'paid' | 'rejected' | 'void';
  requestedBy?: RevenueActorRef;
  decidedBy?: RevenueActorRef;
  paid?: { at: string; by: RevenueActorRef; amount?: number; mode: string; reference: string };
  dueAt?: string;
  voidReason?: string;
}

export interface RevenueCorrection {
  _id: string;
  bill: string;
  line?: string;
  kind: RevenueCorrectionKind;
  amount?: number;
  qty?: number;
  unitPrice?: number;
  percent?: number;
  reason: string;
  requestedBy: RevenueActorRef;
  state: 'pending' | 'approved' | 'rejected' | 'void';
  appliedAt?: string;
  decidedBy?: RevenueActorRef;
  delta?: number;
  voidReason?: string;
  suggested: boolean;
}

export interface RevenueEstimateLine {
  name: string;
  amount: number;
}

export interface RevenueEstimate {
  _id: string;
  bill: string;
  lines: RevenueEstimateLine[];
  days: number;
  total: number;
  low: number;
  high: number;
  by: RevenueActorRef;
  at: string;
  bookings: string[];
  extra: RevenueEstimateLine[];
  daysEdited: boolean;
}

/** One row of GET /revenue/estimates: the estimate of a bill not yet settled, any kind, with its bill. */
export interface RevenueEstimateRow {
  estimate: RevenueEstimate;
  bill: { id: string; number: string; kind: RevenueBillKind; state: RevenueBillState; patientName: string; patientUhid: string };
}

export interface RevenueBillView {
  bill: RevenueBill;
  lines: RevenueChargeLine[];
  payments: RevenuePayment[];
  refunds: RevenueRefund[];
  corrections: RevenueCorrection[];
  estimates: RevenueEstimate[];
}

/** A correction or refund waiting for an admin (GET /revenue/approvals). */
export interface RevenuePendingApproval {
  approvalId: string;
  type: 'correction' | 'refund';
  kind: 'change' | 'reversal' | 'discount' | 'writeoff' | 'refund';
  recordId: string;
  bill: { id: string; number: string; kind: string; patientName: string; patientUhid: string };
  line?: { id: string; name: string; amount: number };
  amount?: number;
  percent?: number;
  qty?: number;
  unitPrice?: number;
  /** Empty for a refund. */
  reason: string;
  requestedBy: string;
  requestedAt: string;
}

export interface RevenueFinalWarning {
  kind: 'pharmacy' | 'lab' | 'admission' | 'needs-price';
  text: string;
}

/** One row of a clinic day's payments. */
export interface RevenuePaymentRow {
  id: string;
  receiptNumber: string;
  billId: string;
  billNumber: string;
  billKind: string;
  /** The bill's state now: a settled bill's payment cannot be cancelled (the API refuses it). */
  billState: RevenueBillState;
  patientName: string;
  patientUhid: string;
  amount: number;
  mode: string;
  kind: string;
  reference: string;
  receivedBy: string;
  at: string;
  cancelled: boolean;
  cancelledReason: string | null;
}

export interface RevenueReceipt {
  header: string;
  receiptNumber: string;
  billNumber: string;
  patientName: string;
  patientUhid: string;
  amount: number;
  mode: string;
  reference: string;
  kind: string;
  receivedBy: string;
  at: string;
  balance: number;
  /** The bill's state now, so a reprint words the balance as the bill stands (R39). */
  billState: RevenueBillState;
  cancelled: { at: string; by: string; reason: string } | null;
}

export interface RevenuePriceItem {
  _id: string;
  code: string;
  name: string;
  category: RevenuePriceCategory;
  unit: string;
  /** Whole rupees; 0 marks an item that still needs a price. */
  price: number;
  active: boolean;
  log: { at: string; by: string; from: number | null; to: number }[];
}

export type RevenueWardGroup = 'general' | 'private' | 'critical';

export interface RevenueConfig {
  deposits: Record<RevenueWardGroup, number>;
  stay: Record<string, number>;
  allowance: Record<string, number>;
  /** Percent of payments used before a top-up is asked for. */
  topupThreshold: number;
  clocks: { final: number; topup: number; refund: number };
  receiptHeader: string;
  /** The checkout grace (0 to 24 hours): a bed period that starts this soon after the stay's bill is settled, while its discharge order is in progress, is not charged. */
  graceHours: number;
}

export interface RevenuePatientTotal {
  charges: number;
  payments: number;
  balance: number;
  billNumber: string;
}

export interface RevenueBillFilter {
  state?: RevenueBillState;
  kind?: RevenueBillKind;
  q?: string;
}

export interface RevenuePaymentInput {
  amount: number;
  mode: RevenuePayMode;
  reference?: string;
  kind: RevenuePaymentKind;
}

export interface RevenueChargeInput {
  code?: string;
  name?: string;
  category: RevenuePriceCategory;
  qty: number;
  unitPrice?: number;
  reason: string;
}

export interface RevenueCorrectionInput {
  lineId?: string;
  kind: RevenueCorrectionKind;
  amount?: number;
  qty?: number;
  unitPrice?: number;
  percent?: number;
  reason: string;
}

export interface RevenuePriceInput {
  code: string;
  name: string;
  category: RevenuePriceCategory;
  unit?: string;
  price: number;
  active?: boolean;
}

// ---------------------------------------------------------------- reception kiosk: settings, visits and tracking

export interface ReceptionSettings {
  methods: { upi: boolean; cash: boolean; card: boolean };
  /** Empty = the first active doctor. */
  defaultDoctorId: string;
  upiPayeeName: string;
  /** Public web address for tracking links in SMS, no trailing slash. Empty = none. */
  trackingBaseUrl: string;
  /** Seconds of no touching before the kiosk returns to its start screen. */
  idleSeconds: number;
  slipFooter: string;
}

export type VisitStatus = 'awaiting-payment' | 'paid' | 'cancelled' | 'expired';
export type PaymentMethod = 'UPI' | 'CASH' | 'CARD';

/** A token as the kiosk shows it. */
export interface KioskTokenView {
  label: string;
  status: string;
  ahead: number;
  room: string;
  doctorName: string;
  department: string;
  trackCode: string;
  trackUrl: string;
  issuedAt: string;
  appointmentTime?: string;
}

/** An OP visit as the staff desk sees it. */
export interface OpVisit {
  id: string;
  status: VisitStatus;
  method?: PaymentMethod;
  /** Whole rupees. */
  fee: number;
  /** Paid through the sample provider: screens must say SAMPLE. */
  sample: boolean;
  doctor: { id: string; name: string; department: string; room: string };
  patient: { name: string; uhid: string };
  /** Cash only: the four digits the patient shows at the counter. */
  paymentCode?: string;
  upiUri?: string;
  expiresAt: string;
  paidAt?: string;
  paidAtDisplay?: string;
  transactionId?: string;
  opNumber?: string;
  /** The Revenue bill (BL-…) the visit is on; OPB-… for a visit paid before the Revenue Agent billed the kiosk. */
  billNumber?: string;
  /** The Revenue receipt (RC-…) of the kiosk payment. */
  receiptNumber?: string;
  /** Paid with a token but never put on a bill, and past the days the bill is retried: add the payment by hand on the Revenue page. */
  billByHand?: boolean;
  token?: KioskTokenView;
  kioskName: string;
  via: string;
  createdAt: string;
}

export type OpVisitFilter = 'awaiting-cash' | 'paid' | 'needs-attention' | 'all';

/** What the patient's tracking page shows. Holds no identity. */
export interface TrackView {
  hospitalName: string;
  label: string;
  status: 'waiting' | 'called' | 'done' | 'cancelled';
  ahead: number;
  doctorName: string;
  department: string;
  room: string;
  calledAt?: string;
  /** The label called in this token's room right now. */
  nowServing?: string;
  /** The token is from an earlier day. */
  ended: boolean;
}

// ===== Discharge Agent (/api/discharge) =====
// The backend's views, field for field (discharge-overview.service.ts, discharge-summary.service.ts,
// discharge-leaving.service.ts). Times are ISO strings on the clinic clock unless a field says real time.

export type DischargeKind = 'home' | 'transfer' | 'against-advice' | 'died';
/** How a stay can end: an order's kind, or a patient who left without discharge (never an order kind). */
export type DischargeCompletionKind = DischargeKind | 'left-without-discharge';
export type DischargeCondition = 'improved' | 'stable' | 'unchanged' | 'deteriorated';
/** The checklist lines, in the order the panel shows them. */
export type DischargeLineKey = 'order' | 'summary' | 'lab' | 'take-home' | 'follow-up' | 'ama-form' | 'teaching' | 'death-certificate' | 'body-handover' | 'bill';
/** Who decides a line: the doctor or a nurse ticks it, or the agent whose records it is read from. */
export type DischargeLineOwner = 'doctor' | 'nurse' | 'lab' | 'pharmacy' | 'scheduling' | 'revenue';
/** R = required; O = optional (shown once filled, never blocks); S = shown, never blocks. */
export type DischargeLineRule = 'R' | 'O' | 'S';
export type DischargeLineState = 'done' | 'waiting' | 'not-needed' | 'needs-person';
/** The status the page shows: the target day against today with no order, then Ordered, Ready to leave and Left. */
export type DischargeShownStatus = 'planned' | 'due-tomorrow' | 'due-today' | 'overdue' | 'ordered' | 'ready' | 'left';
/**
 * The Queue tab's status filter: one shown status, or `due` for due today, due tomorrow and overdue together. Never
 * `left`: the queue holds stays in progress only, and the API refuses it.
 */
export type DischargeQueueStatus = Exclude<DischargeShownStatus, 'left'> | 'due';
export type DischargePlanState = 'planned' | 'ordered' | 'ready' | 'completed';
export type DischargeOrderState = 'ordered' | 'ready' | 'left' | 'cancelled';
export type DischargeCourseSource = 'ai' | 'ai-sample' | 'rules' | 'staff';

export interface DischargeActor {
  id: string;
  name: string;
}

export interface DischargePatientRef {
  id: string;
  name: string;
  uhid: string;
}

/** An Overview card: StatCardData, except that Order to leaving's value is null while nobody has left today. */
export type DischargeCard = Omit<StatCardData, 'value'> & { value: number | null };
export type DischargeCardKey = 'dueToday' | 'clearing' | 'ready' | 'orderToLeaving' | 'bedsFreeingToday';

/** One row of "Today and tomorrow" and of the Queue tab. `windowAt` and `plannedLeaveAt` are clinic clock; `leaveDueAt` is real time. */
export interface DischargeQueueRow {
  planId: string;
  /** The order in progress; absent while there is none. */
  orderId?: string;
  patient: DischargePatientRef;
  /** The admission's doctor, as its text. */
  doctor: string;
  bedLabel: string;
  wardName: string;
  /** The order's kind; absent with no order. */
  kind?: DischargeKind;
  status: DischargeShownStatus;
  /** Required lines done (or not needed), of how many are required: 0 and 0 with no order. */
  done: number;
  required: number;
  /** The first required line not done yet ("Discharge order" with no order); null when Ready. */
  waitingOn: string | null;
  waitingKey: DischargeLineKey | null;
  /** That line's short text, such as "₹2,340 due"; null when it has none. */
  waitingDetail: string | null;
  windowAt?: string;
  /** The window has opened: the order-to-leaving clock runs. */
  windowOpen?: boolean;
  plannedLeaveAt?: string;
  /** Real time: the window plus the order-to-leaving target. The Clock column's time left. */
  leaveDueAt?: string;
  /** YYYY-MM-DD. */
  targetDay: string;
}

export interface DischargeOverview {
  cards: Record<DischargeCardKey, DischargeCard>;
  /** Today and tomorrow, longest waiting first. */
  queue: DischargeQueueRow[];
  generatedAt: string;
  /** The order-to-leaving target, in minutes (Settings → Discharge). */
  targetMinutes: number;
}

export interface DischargeQueueFilter {
  /** The ward's name, exactly as the rows show it. */
  ward?: string;
  /** The admission's doctor text, exactly as the rows show it. */
  doctor?: string;
  status?: DischargeQueueStatus;
  /** Part of the patient's name or UHID, or of the bed label. */
  q?: string;
}

/** A checklist line as the panel shows it: required and shown lines always, an optional one once filled. */
export interface DischargeLine {
  key: DischargeLineKey;
  /** For the order's kind: "Documents handed over" for a transfer or against advice. */
  label: string;
  owner: DischargeLineOwner;
  rule: DischargeLineRule;
  /** A required line not on the record yet shows as waiting. */
  state: DischargeLineState;
  by?: DischargeActor;
  at?: string;
  note?: string;
  /** Short text for the panel, such as "₹2,340 due · 1 line needs a price". */
  detail?: string;
}

/** The order in the checklist panel. */
export interface DischargeOrderView {
  id: string;
  planId: string;
  kind: DischargeKind;
  state: DischargeOrderState;
  /** How the stay ended: the kind, or left-without-discharge. */
  endedAs?: DischargeCompletionKind;
  orderedBy: DischargeActor;
  orderedAt: string;
  plannedLeaveAt: string;
  windowAt: string;
  windowOpen: boolean;
  /** Real time the window-opened message went. */
  windowOpenedAt?: string;
  /** Real time: the window plus the order-to-leaving target. */
  leaveDueAt: string;
  /** Real time: the window plus the summary target. */
  summaryDueAt: string;
  startedNow?: { by: DischargeActor; at: string };
  diagnosis: string;
  condition?: DischargeCondition;
  timeOfDeath?: string;
  causeOfDeath?: string;
  receivingHospital?: string;
  transferReason?: string;
  note: string;
  lines: DischargeLine[];
  done: number;
  required: number;
  waitingOn: string | null;
  waitingKey: DischargeLineKey | null;
  /** Every Pharmacy take-home order, the first one first. */
  takeHomeOrderIds: string[];
  noTakeHome: boolean;
  followUp?: { followUpId: string; status: 'booked' | 'waitlisted'; appointmentId?: string; date?: string; time?: string };
  noFollowUp: boolean;
  /** The Lab request ids put off as "follow up later". */
  followUpLater: string[];
  gatePass?: { number: string; printedAt: string[]; by: DischargeActor };
  leftAt?: string;
  leftBy?: DischargeActor;
  bodyReceiver?: { name: string; relationship: string };
}

/** A section of the summary editor, in print order (the doctor's note right after the course paragraph). */
export interface DischargeSummaryLayoutItem {
  key: string;
  label: string;
}

/** The summary for the editor and the panel. `updatedAt` is the record's own (sent back as `seen`). */
export interface DischargeSummaryView {
  id: string;
  orderId: string;
  kind: DischargeKind;
  /** Discharge summary, Transfer letter, Against-advice note or Death summary. */
  title: string;
  layout: DischargeSummaryLayoutItem[];
  /** Section key to text; the doctor's note under `note`. */
  sections: Record<string, string>;
  course: { text: string; source: DischargeCourseSource };
  /** The course paragraph is the AI's canned sample: show SAMPLE. */
  sample: boolean;
  /** The sections staff changed by hand. */
  edited: string[];
  draftedAt: string;
  signedBy?: DischargeActor;
  signedAt?: string;
  /** Signed before and unlocked for Edit and re-sign. */
  reopened: boolean;
  versionCount: number;
  documentId?: string;
  /** The order was cancelled after signing: kept for history only. */
  archivedAt?: string;
  updatedAt: string;
}

/** A Lab request on the stay's case, for the Lab line's "Follow up later". */
export interface DischargeLabRequestRow {
  id: string;
  /** LR-0001. */
  number: string;
  /** Tests not released or cancelled yet. */
  waiting: number;
  /** A critical result not acknowledged yet: it can never be put off. */
  critical: boolean;
  followUpLater: boolean;
}

export interface DischargePlanView {
  id: string;
  admissionId: string;
  caseId: string | null;
  patient: DischargePatientRef;
  bedLabel: string;
  wardName: string;
  doctor: string;
  targetDay: string;
  targetAt: string;
  targetLog: { from: string; to: string; by: DischargeActor; at: string; note?: string }[];
  state: DischargePlanState;
  status: DischargeShownStatus;
  completedAt?: string;
  completedKind?: DischargeCompletionKind;
  leftWithoutDischarge?: { reason: string; lastSeenAt: string; by: DischargeActor; at: string };
}

/** The checklist panel: the plan, its order (in progress, or the one the patient left on), the summary and the stay's Lab requests. */
export interface DischargeDetail {
  plan: DischargePlanView;
  order?: DischargeOrderView;
  summary?: DischargeSummaryView;
  labRequests: DischargeLabRequestRow[];
}

/** "Discharge: 5 of 7 done" on the Patients screen; the route answers null with no plan in progress. */
export interface DischargePatientLine {
  planId: string;
  orderId?: string;
  status: DischargeShownStatus;
  done: number;
  required: number;
  kind?: DischargeKind;
  plannedLeaveAt?: string;
}

/** One row of "Left today". */
export interface DischargeLeftRow {
  planId: string;
  /** null for a Left without discharge with no order. */
  orderId: string | null;
  patient: DischargePatientRef;
  bedLabel: string;
  wardName: string;
  doctor: string;
  kind: DischargeCompletionKind;
  /** "Home", "Transfer", "Against advice", "Died (Body released)" or "Left without discharge". */
  label: string;
  /** When the patient left (or was last seen, for a Left without discharge). */
  leftAt: string;
  windowAt: string | null;
  /** Order to leaving in whole minutes; null when not timed. */
  minutes: number | null;
  overTarget: boolean;
  gatePass?: { number: string; printedAt: string[] };
  /** The order's signed summary, for a reprint. */
  summaryId?: string;
}

/** One row of "Summaries to sign". */
export interface DischargeSummaryRow {
  summaryId: string;
  orderId: string;
  planId: string;
  kind: DischargeKind;
  title: string;
  patient: DischargePatientRef;
  bedLabel: string;
  wardName: string;
  doctor: string;
  /** Who gave the discharge order. */
  orderedBy: string;
  draftedAt: string;
  reopened: boolean;
  courseSource: DischargeCourseSource;
}

/** Settings → Discharge. */
export interface DischargeConfig {
  /** The order-to-leaving target in minutes (30 to 720). */
  leaveMinutes: number;
  /** The summary-signed target from the window's start, in minutes (15 to 480). */
  summaryMinutes: number;
  /** HH:MM, 24-hour clinic time. */
  reminderTime: string;
  /** 1 to 1000 characters. */
  warningSigns: string;
  /** At most 120 characters. */
  gatePassHeader: string;
}

/** What the gate pass says about money. */
export type DischargeGatePassBillLine =
  | `Bill settled: ${string}`
  | `Nothing due: ${string}`
  | 'Balance due: billing informed'
  | 'Refund due: billing informed'
  | 'No bill: cleared by an admin';

/** The printed gate pass (A5). */
export interface DischargeGatePass {
  /** GP-0001. */
  number: string;
  /** Printed before: the pass says REPRINT. */
  reprint: boolean;
  patient: { name: string; uhid: string };
  bedLabel: string;
  admittedAt: string;
  plannedLeaveAt: string;
  billLine: DischargeGatePassBillLine;
  /** Who printed it first, and when: a reprint is a copy of that pass. */
  issuedBy: string;
  issuedAt: string;
  header: string;
}

/** The day summary (the AI sees counts only). */
export interface DischargeText {
  text: string;
  sample: boolean;
  source: 'ai' | 'rules';
}

/** "In N days with" a doctor or a department. */
export interface DischargeFollowUpChoice {
  inDays: number;
  doctorId?: string;
  departmentCode?: string;
  note?: string;
}

/** `POST /discharge/plans/:planId/order`. The server checks which fields each kind needs. */
export interface DischargeOrderInput {
  kind: DischargeKind;
  plannedLeaveAt?: string;
  diagnosis: string;
  condition?: DischargeCondition;
  timeOfDeath?: string;
  causeOfDeath?: string;
  receivingHospital?: string;
  transferReason?: string;
  note?: string;
  takeHome?: { lines: PharmacyLineInput[] } | 'none';
  followUp?: DischargeFollowUpChoice | 'none';
}

/** `PATCH /discharge/orders/:id`: only what is sent changes. */
export interface DischargeOrderPatch {
  plannedLeaveAt?: string;
  diagnosis?: string;
  condition?: DischargeCondition;
  note?: string;
  takeHome?: { lines: PharmacyLineInput[] };
  followUp?: DischargeFollowUpChoice;
}

/** `POST /discharge/orders/:id/lines/:key`: a hand line marked done, or a take-home or follow-up line marked not needed. */
export interface DischargeTickInput {
  state: 'done' | 'not-needed';
  note?: string;
  /** Body handed over only, required there. */
  receiver?: { name: string; relationship: string };
}

/** `POST /discharge/plans/:planId/left-without-discharge`. */
export interface DischargeLeftWithoutInput {
  reason: string;
  /** Clinic time, from the admission to now. */
  lastSeenAt: string;
}

/** `PUT /discharge/orders/:id/summary`: the changed sections, the course paragraph, and `seen` (the summary's `updatedAt` as loaded). */
export interface DischargeSummarySave {
  sections?: Record<string, string>;
  course?: string;
  seen: string;
}

// ===== Patient Support =====
// The Patient Support Agent (/api/support). The backend's views, field for field (support-overview.service.ts,
// support-tickets.service.ts, support-updates.service.ts, support-checkups.service.ts, support-feedback.service.ts,
// support-texts.service.ts, support-facts.service.ts, support-catalogue.ts). Ticket, update, check-up call, feedback and
// template times are real time; a check-up's `leftAt` and `dueDay` are the clinic clock.

export type SupportTicketType =
  'appointment' | 'billing' | 'reports' | 'admission' | 'discharge' | 'directions' | 'medicines' | 'clinical' | 'complaint' | 'other';
/** Who answers a ticket: the front desk or a duty title. */
export type SupportOwner = 'desk' | 'billing' | 'ward' | 'clinical' | 'relations';
export type SupportTicketState = 'open' | 'in-progress' | 'waiting' | 'resolved';
/** The status the page shows: Escalated while the current round is overdue and unanswered, else the state's label. */
export type SupportShownStatus = 'Open' | 'In progress' | 'Waiting on caller' | 'Resolved' | 'Escalated';
export type SupportPriority = 'urgent' | 'normal';
export type SupportTicketSource = 'desk' | 'call-back' | 'call-unanswered' | 'emergency-call' | 'feedback';
export type SupportChannel = 'desk' | 'phone';
export type SupportTrigger =
  | 'admitted'
  | 'transferred'
  | 'procedure-booked'
  | 'procedure-reminder'
  | 'procedure-done'
  | 'estimate-ready'
  | 'bill-final'
  | 'discharge-pack'
  | 'followup-booked'
  | 'followup-reminder';
export type SupportUpdateStatus = 'waiting' | 'held' | 'sample' | 'sent' | 'failed' | 'skipped';
export type SupportSkipReason =
  'no-consent' | 'no-phone' | 'do-not-contact' | 'deceased' | 'messaging-off' | 'trigger-off' | 'stale' | 'superseded' | 'dismissed';
export type SupportHoldReason = 'missing-detail' | 'no-template' | 'auto-off';
export type SupportLanguage = 'en' | 'ta';
export type SupportCareGroup = 'general' | 'cardiac';
export type CheckupState = 'scheduled' | 'due' | 'calling' | 'completed' | 'not-reached' | 'skipped';
export type CheckupResult = 'fine' | 'needs-doctor' | 'sent-to-er';
/** The Check-up Calls tab's lists: To do is `due` and `calling`; Done is fine, or reviewed. */
export type CheckupTab = 'to-do' | 'needs-doctor' | 'sent-to-er' | 'done' | 'not-reached' | 'coming-up';
export type SupportFeedbackAspect = 'communication' | 'staff' | 'waiting' | 'facilities';
/** Good (4–5), Neutral (3), Poor (1–2). */
export type SupportRatingBand = 'Good' | 'Neutral' | 'Poor';

/** An Overview card: StatCardData, except that First response and Satisfaction are null while there is no data. */
export type SupportCard = Omit<StatCardData, 'value'> & { value: number | null };
export type SupportCardKey = 'open' | 'updatesToday' | 'firstResponse' | 'satisfaction' | 'escalated' | 'resolvedToday';

/** A rule's suggestion; `action.tab` is a tab of the page (`tickets`, `updates`, `checkups`, `texts`) and `filter` its filter there. */
export interface SupportInsight {
  key: string;
  tone: 'red' | 'amber' | 'blue' | 'violet';
  title: string;
  sub: string;
  action: { label: string; tab: string; filter?: string };
}

/** A ticket row: the Overview's lists and the tickets list. The caller's phone is shown in full, because staff call back. */
export interface SupportTicketRow {
  id: string;
  number: string;
  /** The patient's id, when the ticket is about a known patient. */
  patient: string | null;
  patientUhid: string;
  patientName: string;
  case: string | null;
  callerName: string;
  callerPhone: string;
  ticketType: SupportTicketType;
  typeLabel: string;
  owner: SupportOwner;
  ownerLabel: string;
  ladder: string;
  priority: SupportPriority;
  source: SupportTicketSource;
  channel: SupportChannel;
  question: string;
  state: SupportTicketState;
  shown: SupportShownStatus;
  round: number;
  /** When the current round must be answered (its clock's due time). */
  dueAt: string;
  escalatedAt: string | null;
  roundAnsweredAt: string | null;
  answeredAt: string | null;
  firstResponseMinutes: number | null;
  openedAt: string;
  openedByName: string;
  /** Answered at the desk on the spot: opened resolved, and left out of the first-response average. */
  onTheSpot: boolean;
  resolvedAt: string | null;
  resolvedByName: string;
  resolution: string;
  providerCallId: string;
  /** A call transcript is attached (shown in the detail). */
  hasCall: boolean;
}

export interface SupportTicketDetail extends SupportTicketRow {
  notes: { kind: string; text: string; by: string; byName: string; at: string }[];
  transcript: { speaker: 'agent' | 'patient'; text: string }[];
}

/** A family update. `to` is masked for everyone but an admin. */
export interface PatientUpdateView {
  id: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  case: string | null;
  trigger: SupportTrigger;
  triggerLabel: string;
  template: string;
  language: SupportLanguage;
  text: string;
  to: string | null;
  /** Who it goes to, such as "Son (Ravi)" or "Self". */
  toLabel: string;
  status: SupportUpdateStatus;
  /** A skip or hold reason. */
  reason: SupportSkipReason | SupportHoldReason | null;
  /** Such as "No approved instructions for Coronary angiography". */
  note: string | null;
  /** When a waiting update goes (the end of quiet hours). */
  sendAt: string | null;
  sentAt: string | null;
  /** What made it, such as "Ward A • Bed 20". */
  sourceRef: string;
  createdAt: string;
}

export interface CheckupRow {
  id: string;
  number: string;
  patientId: string;
  patientUhid: string;
  patientName: string;
  case: string | null;
  /** The discharge's kind: `home` or `against-advice`. */
  kind: string;
  group: SupportCareGroup;
  state: CheckupState;
  result: CheckupResult | null;
  skipReason: 'deceased' | 'do-not-contact' | 'no-phone' | null;
  tries: number;
  /** Clinic clock. */
  leftAt: string;
  /** YYYY-MM-DD, clinic clock. */
  dueDay: string;
  /** Clinic clock: shown, never counted down to. */
  nextTryAt: string | null;
  at: string | null;
  reviewed: boolean;
}

export interface CheckupChoiceView {
  key: string;
  en: string;
  ta: string;
  /** In the check-up's language. */
  text: string;
  level: 'ok' | 'worrying' | 'emergency';
  short: string | null;
}

export interface CheckupDetail extends CheckupRow {
  language: SupportLanguage;
  questions: { key: string; en: string; ta: string; text: string; choices: CheckupChoiceView[] }[];
  /** To read out when the patient does not know it. */
  followUp: { date: string; time: string; doctor: string } | null;
  emergencyLine: { text: string; en: string };
  /** Question key to choice key. */
  answers: Record<string, string>;
  questionText: string;
  /** The short labels of the worrying and emergency answers. */
  worrying: string[];
  emergency: string[];
  rating: number | null;
  comment: string;
  byName: string;
  agentCall: string | null;
  review: { at: string; byName: string; note: string } | null;
}

export interface SupportFeedbackView {
  id: string;
  patient: string | null;
  patientUhid: string;
  patientName: string;
  case: string | null;
  checkup: string | null;
  source: 'call' | 'desk';
  overall: number;
  band: SupportRatingBand;
  /** Desk feedback only, each 1–5. */
  aspects: Partial<Record<SupportFeedbackAspect, number>>;
  comment: string;
  complaint: boolean;
  /** The complaint ticket it opened. */
  ticketId: string | null;
  byName: string;
  at: string;
}

export interface SupportTemplateView {
  key: string;
  /** The update it feeds; null for preparation instructions, warning signs and the emergency line. */
  trigger: SupportTrigger | null;
  en: string;
  ta: string;
  approved: boolean;
  /** A Tamil speaker at St. Mary's has read the Tamil text. */
  taChecked: boolean;
  updatedByName: string;
  updatedAt: string;
}

export interface SupportFaqView {
  topic: string;
  title: string;
  keywords: string[];
  en: string;
  ta: string;
  approved: boolean;
  taChecked: boolean;
  updatedByName: string;
  updatedAt: string;
}

export interface SupportContactView {
  patientId: string;
  preferredLanguage: SupportLanguage;
  contacts: { id: string; name: string; relation: string; phone: string }[];
  /** The contact id updates go to, or "self". */
  updatesTo: string;
  consent: { messages: boolean; calls: boolean; recordedAt?: string; recordedByName?: string; via?: string };
  phone: string;
}

/** Settings → Patient Support. Times are `HH:MM`, read as the server's local time of day. */
export interface SupportConfig {
  quietStart: string;
  quietEnd: string;
  staleHours: number;
  eveningAt: string;
  visitingHours: string;
  workStart: string;
  workEnd: string;
  urgentMinutes: number;
  normalHours: number;
  checkupDay: number;
  checkupFrom: string;
  checkupTo: string;
  ownerByType: Record<SupportTicketType, SupportOwner>;
  triggers: Record<SupportTrigger, boolean>;
}

/** The day summary: written by the AI from counts only (`sample` when canned), or the rules' sentence when the AI is off. */
export interface SupportText {
  text: string;
  sample: boolean;
  source: 'ai' | 'rules';
}

export interface SupportOverview {
  kpis: { openTickets: number; avgFirstResponseMin: number | null; satisfaction7d: number | null; escalated: number };
  cards: Record<SupportCardKey, SupportCard>;
  /** Unresolved tickets, urgent first, then the longest waiting (at most 12). */
  queue: SupportTicketRow[];
  /** Tickets opened today, newest first (at most 12); `todayCounts` counts them all. */
  today: SupportTicketRow[];
  todayCounts: { all: number; open: number; inProgress: number; waiting: number; resolved: number; escalated: number };
  /** Every type, most asked first. */
  byType: { type: SupportTicketType; count: number }[];
  satisfaction: {
    /** The 7-day average and how many ratings it has. */
    average: number | null;
    today: number | null;
    count: number;
    todayCount: number;
    aspects: { key: SupportFeedbackAspect; label: string; average: number | null; count: number }[];
  };
  /** Today: questions by phone and at the desk, updates sent (or sample), check-up calls done. */
  channels: { phone: number; desk: number; updates: number; checkups: number };
  /** The workflow's live notes, today unless named otherwise (held and check-ups due are now). */
  flow: { inquiries: number; updates: number; skipped: number; held: number; emergencies: number; handOns: number; checkupsDue: number; feedback: number };
  checkups: { due: number; needsDoctor: number; sentToEr: number; comingUp: number };
  /** Fixed rules, most pressing first (at most 5). */
  insights: SupportInsight[];
  recentFeedback: SupportFeedbackView[];
}

/** `GET /support/tickets`. `shown` is `escalated` or a state; `today` keeps the tickets opened today. */
export interface SupportTicketQuery {
  shown?: SupportTicketState | 'escalated';
  state?: SupportTicketState;
  ticketType?: SupportTicketType;
  owner?: SupportOwner;
  q?: string;
  today?: boolean;
  limit?: number;
}

/** `POST /support/tickets`: a ticket taken at the desk. */
export interface SupportTicketInput {
  patientId?: string;
  callerName: string;
  callerPhone?: string;
  ticketType: SupportTicketType;
  question: string;
  urgent?: boolean;
  /** Answered on the spot: the ticket is created resolved, with `resolution` as the answer given. */
  onTheSpot?: boolean;
  resolution?: string;
  channel?: SupportChannel;
}

export interface SupportUpdateQuery {
  status?: SupportUpdateStatus;
  reason?: SupportSkipReason | SupportHoldReason;
  trigger?: SupportTrigger;
  patientId?: string;
  limit?: number;
}

/** `POST /support/checkups/:id/answers`: a check-up call made by hand. */
export interface CheckupAnswersInput {
  group: SupportCareGroup;
  answers: Record<string, string>;
  questionText?: string;
  rating?: number;
  comment?: string;
}

export interface SupportFeedbackQuery {
  days?: number;
  complaintsOnly?: boolean;
  limit?: number;
}

/** `POST /support/feedback`: a rating taken at the desk. */
export interface SupportFeedbackInput {
  patientId?: string;
  checkupId?: string;
  overall: number;
  aspects?: Partial<Record<SupportFeedbackAspect, number>>;
  comment?: string;
  complaint?: boolean;
}

export interface SupportTemplatePatch {
  en?: string;
  ta?: string;
  approved?: boolean;
  taChecked?: boolean;
}

export interface SupportFaqPatch extends SupportTemplatePatch {
  title?: string;
  keywords?: string[];
}

export interface SupportFaqInput {
  topic: string;
  title: string;
  keywords?: string[];
  en: string;
  ta?: string;
}

/** `PUT /support/patients/:patientId/contact`. `updatesTo` names a contact's id (or "self"); `updatesToIndex` a new one's place in `contacts`. */
export interface SupportContactInput {
  preferredLanguage?: SupportLanguage;
  contacts?: { id?: string; name: string; relation: string; phone: string }[];
  updatesTo?: string;
  updatesToIndex?: number;
  consent?: { messages: boolean; calls: boolean };
  via?: 'desk' | 'ward';
}

/** A colleague who can be messaged (GET /messages/staff/people). */
export interface StaffPerson {
  id: string;
  name: string;
  role: string;
  department: string;
  avatar?: string;
}

/** A staff conversation: one-to-one, or a group with a title. */
export interface StaffConversation {
  id: string;
  isGroup: boolean;
  title: string;
  members: { id: string; name: string; role: string; department: string }[];
  lastText: string;
  lastSenderName: string;
  lastAt: string | null;
  unread: number;
}

export interface StaffChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: string;
  text: string;
  /** The patient the message is about, if one was tagged. */
  uhid?: string;
  patientName?: string;
  at: string;
}

export type AmbulanceStatus = 'dispatched' | 'to-scene' | 'at-scene' | 'to-hospital' | 'arrived' | 'cancelled';
export type AmbulancePriority = 'critical' | 'urgent' | 'normal';
export interface GeoFix {
  lat: number;
  lng: number;
  accuracy?: number;
  speedKmh?: number;
  heading?: number;
  at: string;
}

/** One ambulance run, tracked by the driver's phone (GET /ambulance/trips). */
export interface AmbulanceTrip {
  id: string;
  code: string;
  vehicle: string;
  driverName: string;
  driverPhone: string;
  patientName: string;
  callerPhone: string;
  complaint: string;
  ageSex: string;
  priority: AmbulancePriority;
  pickupAddress: string;
  pickup: { lat: number; lng: number } | null;
  status: AmbulanceStatus;
  events: { status: AmbulanceStatus; at: string; by: string }[];
  last: GeoFix | null;
  distanceKm: number | null;
  etaMinutes: number | null;
  erExpectedId: string | null;
  linkExpiresAt: string;
  createdAt: string;
  createdByName: string;
  /** The alert phase: a new run, patient on the way in, 5 min out, 1 min out, arrived. Alerts fire once per phase. */
  phase: 'dispatch' | 'incoming' | 'eta5' | 'eta1' | 'arrived';
  /** The doctor who took the case (first "I'm on it"); later alerts go to them alone. */
  assignedTo: { userId: string; name: string; role: string; at: string } | null;
  /** 'dispatch' (sent by the hospital) or 'driver' (started by the driver from the driver app). */
  source: 'dispatch' | 'driver';
  /** A readable place name for the pick-up point. */
  pickupLabel: string;
  /** When the patient was picked up (the run turned for the hospital). */
  pickedUpAt: string | null;
  /** Who said they are on it, per phase. */
  acks: { userId: string; name: string; role: string; phase: string; at: string }[];
  /** WhatsApp alerts sent for this run. */
  notifications?: { to: string; phase: string; status: 'sent' | 'simulated' | 'failed' | 'off'; error?: string; at: string }[];
  track?: { lat: number; lng: number; at: string }[];
}

export interface AmbulanceBase {
  lat: number | null;
  lng: number | null;
  label: string;
  /** Mobiles that get WhatsApp emergency alerts. */
  alertNumbers?: string[];
  /** meta (real WhatsApp), simulated (development) or none. */
  whatsappProvider?: string;
}

export interface AmbulanceDispatchInput {
  vehicle: string;
  driverName: string;
  driverPhone?: string;
  patientName?: string;
  callerPhone?: string;
  complaint: string;
  ageSex?: string;
  priority: AmbulancePriority;
  pickupAddress?: string;
  pickupLat?: number;
  pickupLng?: number;
}
