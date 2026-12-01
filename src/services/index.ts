import {
  AssistContext,
  StaffPerson,
  AmbulanceTrip,
  AmbulanceBase,
  AmbulanceDispatchInput,
  StaffConversation,
  StaffChatMessage,
  AssistResult,
  VoiceNoteLanguage,
  VoiceNoteResult,
  Patient,
  Appointment,
  SoapNote,
  PrescriptionRecord,
  LabTestReport,
  ImagingStudy,
  BillInvoice,
  FollowUpItem,
  TaskAlertItem,
  MessageThread,
  TimelineEvent,
  ClinicalDocument,
  VitalsRecord,
  AuthUser,
  SettingsState,
  SettingsPatch,
  DashboardStats,
  Medication,
  LabTrend,
  AgentCall,
  CallAgentSettings,
  CallStats,
  CallAgentConfig,
  AgentScript,
  OfferedSlot,
  CallPurpose,
  CallStatus,
  CallOutcome,
  ProviderCheck,
  PharmacyCatalogue,
  PharmacyOverview,
  PharmacySeriesPoint,
  PharmacyOrderView,
  PharmacyOrderQuery,
  PharmacyLineView,
  PharmacyWorklistView,
  PharmacyCheckInput,
  PharmacyCheckResult,
  PharmacyOrderInput,
  PharmacyAnswerInput,
  PharmacyIssueOptions,
  PharmacyExplain,
  PharmacyItemStatus,
  PharmacyStockRow,
  PharmacyReorderDraft,
  PharmacyMovement,
  PharmacyStore,
  PharmacySettings,
  PharmacyTargets,
  QueueBoard,
  QueueToken,
  QueueSettings,
  QueueDisplayDevice,
  QueueDeviceKind,
  PatientCard,
  BedBoard,
  BedAdmission,
  SuggestBedsRequest,
  BedRequest,
  BedRequestQuery,
  LeavingSoonBed,
  CreateBedRequestBody,
  BedOverview,
  SnapshotRange,
  SnapshotPoint,
  Need,
  SuggestionResult,
  AiRefinement,
  AiStatus,
  AgentStatus,
  Approval,
  ChatAnswer,
  CoordinatorCase,
  CoordinatorCaseDetail,
  CoordinatorCaseQuery,
  CoordinatorMessageQuery,
  CoordinatorOverview,
  ErBoard,
  LabCatalogue,
  LabCollectionItem,
  LabCriticalRow,
  LabDelays,
  LabLimits,
  LabOrderInput,
  LabOverview,
  LabRequestQuery,
  LabRequestView,
  LabSampleLabel,
  LabSeriesPoint,
  LabTargets,
  LabWorklist,
  LabArea,
  LabRejectReason,
  ErOverview,
  ErSeriesPoint,
  ErBay,
  ErBayInput,
  ErComplaintInfo,
  ErArrivalInput,
  ErExpectedInput,
  ErTriageInput,
  ErTriageSuggestion,
  ErVisit,
  ErExpected,
  ErVitals,
  TriageColour,
  ErPathwayKey,
  ErDispositionKind,
  CoordinatorSeriesPoint,
  AgentMessage,
  DutyTitle,
  Ladder,
  RequestType,
  RuleView,
  StaffUser,
  Department,
  OpDoctor,
  OpSession,
  SchedulingAppointment,
  SchedulingBoard,
  SchedulingBookInput,
  SchedulingCatalogue,
  SchedulingConfig,
  SchedulingConsult,
  SchedulingConsultInput,
  SchedulingConsultStatus,
  SchedulingDoctor,
  SchedulingFollowUpInput,
  SchedulingLeave,
  SchedulingMoveInput,
  SchedulingOnDuty,
  SchedulingOverview,
  SchedulingProcedure,
  SchedulingProcedureInput,
  SchedulingProcedureStatus,
  SchedulingRoom,
  SchedulingRoomBlock,
  SchedulingRoster,
  SchedulingRosterEntry,
  SchedulingRosterEntryInput,
  SchedulingSeriesPoint,
  SchedulingSeriesRange,
  SchedulingSlot,
  SchedulingStaff,
  SchedulingStaffInput,
  SchedulingSummary,
  SchedulingWaitItem,
  SchedulingWaitStatus,
  RevenueBill,
  RevenueBillFilter,
  RevenueBillView,
  RevenueChargeInput,
  RevenueChargeLine,
  RevenueConfig,
  RevenueCorrection,
  RevenueCorrectionInput,
  RevenueEstimate,
  RevenueEstimateRow,
  RevenueFinalWarning,
  RevenueOverview,
  RevenuePendingApproval,
  RevenuePatientTotal,
  RevenuePayMode,
  RevenuePayment,
  RevenuePaymentInput,
  RevenuePaymentRow,
  RevenuePriceCategory,
  RevenuePriceInput,
  RevenuePriceItem,
  RevenueReceipt,
  RevenueRefund,
  RevenueSeriesPoint,
  RevenueSeriesRange,
  RevenueText,
  Saved,
  ReceptionSettings,
  OpVisit,
  OpVisitFilter,
  DischargeConfig,
  DischargeDetail,
  DischargeGatePass,
  DischargeLeftRow,
  DischargeLeftWithoutInput,
  DischargeLineKey,
  DischargeOrderInput,
  DischargeOrderPatch,
  DischargeOverview,
  DischargePatientLine,
  DischargeQueueFilter,
  DischargeQueueRow,
  DischargeSummaryRow,
  DischargeSummarySave,
  DischargeSummaryView,
  DischargeText,
  DischargeTickInput,
  PharmacyLineInput,
  CheckupAnswersInput,
  CheckupDetail,
  CheckupRow,
  CheckupTab,
  PatientUpdateView,
  SupportConfig,
  SupportContactInput,
  SupportContactView,
  SupportFaqInput,
  SupportFaqPatch,
  SupportFaqView,
  SupportFeedbackInput,
  SupportFeedbackQuery,
  SupportFeedbackView,
  SupportOverview,
  SupportTemplatePatch,
  SupportTemplateView,
  SupportText,
  SupportTicketDetail,
  SupportTicketInput,
  SupportTicketQuery,
  SupportTicketRow,
  SupportTicketState,
  SupportTicketType,
  SupportUpdateQuery
} from '../types';
import { api, refreshSession, session, SessionPayload } from './api';
import { displayDate, displayTime } from '../utils/clinicDate';

// One service per backend module. Patient-scoped records are always fetched by
// UHID, so a patient with no records gets an empty list, never someone else's.

const enc = encodeURIComponent;

/** A signed-in device, from GET /auth/sessions. */
export interface UserSession {
  id: string;
  lastActiveAt: string;
  expiresAt: string;
  userAgent: string;
  ip: string;
  current: boolean;
}

// Auth Service
export const authService = {
  /** The API also sets the httpOnly refresh cookie. */
  async login(email: string, password: string): Promise<AuthUser> {
    const { accessToken, user } = await api<SessionPayload<AuthUser>>('/auth/login', { method: 'POST', body: { email, password } });
    session.setAccessToken(accessToken);
    return user;
  },
  /** Resumes a session from the refresh cookie (page load); null when signed out. */
  async restore(): Promise<AuthUser | null> {
    const restored = await refreshSession<AuthUser>();
    return restored?.user ?? null;
  },
  me: () => api<AuthUser>('/auth/me'),
  /** Ends this device's session; local state is cleared even if the API is unreachable. */
  async logout(): Promise<void> {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    session.clear();
  },
  /** Ends every session, on all devices. */
  async logoutAll(): Promise<void> {
    await api('/auth/logout-all', { method: 'POST' });
    session.clear();
  },
  /** Other devices are signed out; this one continues with a new session. */
  async changePassword(currentPassword: string, newPassword: string): Promise<AuthUser> {
    const { accessToken, user } = await api<SessionPayload<AuthUser>>('/auth/change-password', {
      method: 'POST',
      body: { currentPassword, newPassword }
    });
    session.setAccessToken(accessToken);
    return user;
  },
  getSessions: () => api<UserSession[]>('/auth/sessions'),
  revokeSession: (id: string) => api<void>(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
};

// Patient Service
export const patientService = {
  async getPatients(): Promise<Patient[]> {
    const { patients } = await api<{ patients: Patient[]; total: number }>('/patients', { query: { limit: 500 } });
    return patients;
  },
  getPatientById: (idOrUhid: string) => api<Patient>(`/patients/${enc(idOrUhid)}`),
  /** The server assigns the UHID when it is omitted. */
  addPatient: (patient: Omit<Patient, 'id' | 'uhid'> & { uhid?: string }) =>
    api<Patient>('/patients', { method: 'POST', body: patient }),
  updatePatient: (idOrUhid: string, updates: Partial<Patient>) =>
    api<Patient>(`/patients/${enc(idOrUhid)}`, { method: 'PUT', body: updates })
};

// Appointment Service
export const appointmentService = {
  async getAppointments(query: { date?: string; uhid?: string } = {}): Promise<Appointment[]> {
    const { appointments } = await api<{ appointments: Appointment[]; total: number }>('/appointments', {
      query: { ...query, limit: 500 }
    });
    return appointments;
  },
  addAppointment: (apt: Omit<Appointment, 'id'>) => api<Appointment>('/appointments', { method: 'POST', body: apt }),
  updateStatus: (id: string, status: Appointment['status']) =>
    api<Appointment>(`/appointments/${id}/status`, { method: 'PATCH', body: { status } }),
  update: (id: string, updates: Partial<Appointment>) =>
    api<Appointment>(`/appointments/${id}`, { method: 'PUT', body: updates })
};

// Consultation / EMR Service
export const consultationService = {
  /** Latest note, or an unsaved blank draft (no `id`) when the patient has none. */
  async getSoapNote(uhid: string): Promise<SoapNote> {
    const note = await api<SoapNote>(`/consultations/soap/${enc(uhid)}`);
    // A draft is dated by the server's clock; use the clinic's today (see utils/clinicDate).
    return note.id ? note : { ...note, visitDate: displayDate(), visitTime: displayTime() };
  },
  /** Creates the note when it has no `id`, otherwise updates it. Returns the stored note. */
  saveSoapNote: (note: SoapNote) => api<SoapNote>('/consultations/soap', { method: 'POST', body: note }),
  /** Every consultation for the patient, newest first. */
  getVisits: (uhid: string) => api<SoapNote[]>('/consultations', { query: { uhid } })
};

// Prescription Service
export const prescriptionService = {
  /** All of the patient's prescriptions, newest first. */
  getPrescriptions: (uhid: string) => api<PrescriptionRecord[]>('/prescriptions', { query: { uhid } }),
  /** The patient's latest prescription, or null when none has been written. */
  async getPrescription(uhid: string): Promise<PrescriptionRecord | null> {
    const list = await prescriptionService.getPrescriptions(uhid);
    return list[0] ?? null;
  },
  /** Rule-based check: drug pairs from the built-in table, plus the patient's recorded allergies when uhid is given. */
  checkInteractions: (medicines: string[], uhid?: string) =>
    api<{ hasInteractions: boolean; warnings: string[]; checkedMedicinesCount: number; allergiesChecked?: boolean }>('/prescriptions/check-interactions', {
      method: 'POST',
      body: { medicines, uhid }
    }),
  savePrescription: (rx: Omit<PrescriptionRecord, 'id'> & { id?: string }) =>
    rx.id
      ? api<PrescriptionRecord>(`/prescriptions/${rx.id}`, { method: 'PUT', body: rx })
      : api<PrescriptionRecord>('/prescriptions', { method: 'POST', body: rx })
};

// Medication Service
export const medicationService = {
  getMedications: (uhid: string) => api<Medication[]>('/medications', { query: { uhid } }),
  create: (med: Partial<Medication> & { uhid: string }) => api<Medication>('/medications', { method: 'POST', body: med }),
  updateStatus: (id: string, status: Medication['status']) =>
    api<Medication>(`/medications/${id}/status`, { method: 'PATCH', body: { status } })
};

// Lab Service
export const labService = {
  getReports: (uhid: string) => api<LabTestReport[]>('/lab-reports', { query: { uhid } }),
  /** An older or outside report, entered with its own date. */
  create: (report: Record<string, unknown> & { uhid: string }) => api<LabTestReport>('/lab-reports', { method: 'POST', body: report }),
  /** Per-parameter series computed by the backend from this patient's reports. */
  async getTrends(uhid: string): Promise<LabTrend[]> {
    const { trends } = await api<{ trends: LabTrend[] }>(`/lab-reports/trends/${enc(uhid)}`);
    return trends;
  }
};

// Imaging Service
export const imagingService = {
  getStudies: (uhid: string) => api<ImagingStudy[]>('/imaging', { query: { uhid } }),
  create: (study: Partial<ImagingStudy> & { uhid: string }) => api<ImagingStudy>('/imaging', { method: 'POST', body: study }),
  /** The AI looks at the study images and returns the study with its preliminary read. */
  aiRead: (id: string) => api<ImagingStudy>(`/imaging/${id}/ai-read`, { method: 'POST' })
};

// Billing Service
export const billingService = {
  getInvoices: (uhid?: string) => api<BillInvoice[]>('/billing/invoices', { query: { uhid } }),
  createInvoice: (invoice: Omit<BillInvoice, 'id'>) =>
    api<BillInvoice>('/billing/invoices', { method: 'POST', body: invoice }),
  recordPayment: (id: string, amount: number, paymentMode?: string) =>
    api<BillInvoice>(`/billing/invoices/${id}/pay`, { method: 'PATCH', body: { amount, paymentMode } }),
  updateNotes: (id: string, notes: string) => api<BillInvoice>(`/billing/invoices/${id}/notes`, { method: 'PATCH', body: { notes } })
};

// Follow-up Service
export const followUpService = {
  /** Every follow-up, or one patient's by UHID. */
  getFollowUps: (q: { uhid?: string } = {}) => api<FollowUpItem[]>('/follow-ups', { query: { uhid: q.uhid } }),
  updateStatus: (id: string, status: FollowUpItem['status']) =>
    api<FollowUpItem>(`/follow-ups/${id}/status`, { method: 'PATCH', body: { status } }),
  addFollowUp: (item: Omit<FollowUpItem, 'id'>) => api<FollowUpItem>('/follow-ups', { method: 'POST', body: item }),
  /** The backend reports `sent: false` until an SMS/WhatsApp provider is configured. */
  sendReminder: (id: string) =>
    api<{ sent: boolean; message: string }>(`/follow-ups/${id}/send-reminder`, { method: 'POST' })
};

// Tasks & Alerts Service
export const taskService = {
  getTasks: (query: { category?: TaskAlertItem['category']; status?: TaskAlertItem['status'] } = {}) => api<TaskAlertItem[]>('/tasks-alerts', { query }),
  /** Flips Pending <-> Completed and returns the updated task. */
  toggleTaskStatus: (id: string) => api<TaskAlertItem>(`/tasks-alerts/${id}/toggle`, { method: 'PATCH' }),
  updateStatus: (id: string, status: TaskAlertItem['status']) =>
    api<TaskAlertItem>(`/tasks-alerts/${id}/status`, { method: 'PATCH', body: { status } }),
  addTask: (task: Omit<TaskAlertItem, 'id'>) => api<TaskAlertItem>('/tasks-alerts', { method: 'POST', body: task })
};

// Messages Service
export const messageService = {
  getThreads: () => api<MessageThread[]>('/messages/threads'),
  /** Appends a doctor message and returns the updated thread. */
  sendMessage: (threadId: string, text: string) =>
    api<MessageThread>(`/messages/threads/${threadId}/send`, { method: 'POST', body: { text } }),
  markAsRead: (threadId: string) => api<MessageThread>(`/messages/threads/${threadId}/read`, { method: 'PATCH' }),
  async getUnreadCount(): Promise<number> {
    const { unreadCount } = await api<{ unreadCount: number }>('/messages/unread-count');
    return unreadCount;
  }
};

/** Ambulance dispatch and live tracking (the driver's phone reports through its link, not through here). */
export const ambulanceService = {
  base: () => api<AmbulanceBase>('/ambulance/base'),
  setBase: (body: { lat: number; lng: number; label?: string }) => api<AmbulanceBase>('/ambulance/base', { method: 'PUT', body }),
  trips: (active = true) => api<AmbulanceTrip[]>('/ambulance/trips', { query: { active: active ? 'true' : undefined } }),
  trip: (id: string) => api<AmbulanceTrip>(`/ambulance/trips/${enc(id)}`),
  dispatch: (body: AmbulanceDispatchInput) => api<{ trip: AmbulanceTrip; driverToken: string }>('/ambulance/trips', { method: 'POST', body }),
  newLink: (id: string) => api<{ driverToken: string }>(`/ambulance/trips/${enc(id)}/link`, { method: 'POST' }),
  setAlertNumbers: (numbers: string[]) => api<AmbulanceBase>('/ambulance/alert-numbers', { method: 'PUT', body: { numbers } }),
  testAlert: () => api<{ to: string; status: string; error?: string }[]>('/ambulance/alert-numbers/test', { method: 'POST' }),
  alerts: () => api<AmbulanceTrip[]>('/ambulance/alerts'),
  driverStart: (body: { vehicle: string; mode: 'to-hospital' | 'to-scene'; lat: number; lng: number; accuracy?: number; complaint?: string; ageSex?: string; landmark?: string; priority?: string }) =>
    api<{ trip: AmbulanceTrip; driverToken: string }>('/ambulance/driver-app/start', { method: 'POST', body }),
  driverResume: () => api<{ trip: AmbulanceTrip; driverToken: string } | null>('/ambulance/driver-app/resume', { method: 'POST' }),
  ack: (id: string) => api<AmbulanceTrip>(`/ambulance/trips/${enc(id)}/ack`, { method: 'POST' }),
  setStatus: (id: string, status: AmbulanceTrip['status']) => api<AmbulanceTrip>(`/ambulance/trips/${enc(id)}/status`, { method: 'POST', body: { status } })
};

/** Staff messaging: one-to-one and group chats between doctors, nurses and the rest of the team. */
export const staffChatService = {
  people: () => api<StaffPerson[]>('/messages/staff/people'),
  conversations: () => api<StaffConversation[]>('/messages/staff/conversations'),
  open: (memberIds: string[], title?: string) => api<StaffConversation>('/messages/staff/conversations', { method: 'POST', body: { memberIds, title } }),
  messages: (id: string, since?: string) => api<StaffChatMessage[]>(`/messages/staff/conversations/${enc(id)}/messages`, { query: { since } }),
  send: (id: string, text: string, uhid?: string) => api<StaffChatMessage>(`/messages/staff/conversations/${enc(id)}/messages`, { method: 'POST', body: { text, uhid } }),
  read: (id: string) => api<{ ok: boolean }>(`/messages/staff/conversations/${enc(id)}/read`, { method: 'POST' })
};

// Timeline Service
export const timelineService = {
  getEvents: (uhid: string) => api<TimelineEvent[]>(`/timeline/${enc(uhid)}`),
  addEvent: (event: Omit<TimelineEvent, 'id'>) => api<TimelineEvent>('/timeline', { method: 'POST', body: event })
};

// Clinical Documents Service
export const documentService = {
  getDocuments: (uhid: string) => api<ClinicalDocument[]>('/documents', { query: { uhid } }),
  addDocument: (doc: Omit<ClinicalDocument, 'id'>) => api<ClinicalDocument>('/documents', { method: 'POST', body: doc }),
  /** Signs as the signed-in user. */
  sign: (id: string) => api<ClinicalDocument>(`/documents/${id}/sign`, { method: 'PATCH' })
};

// Vitals Service
export const vitalsService = {
  /** Newest first. */
  getVitals: (uhid: string) => api<VitalsRecord[]>(`/vitals/${enc(uhid)}`),
  /** BMI, BMI status and the overall status are computed by the backend. */
  addVitals: (record: Omit<VitalsRecord, 'id' | 'bmi' | 'bmiStatus' | 'status'>) =>
    api<VitalsRecord>('/vitals', { method: 'POST', body: record })
};

// Dashboard Service
export const dashboardService = {
  getStats: (date: string) => api<DashboardStats>('/dashboard/stats', { query: { date } })
};

// Settings Service
export const settingsService = {
  getSettings: () => api<SettingsState>('/settings'),
  /** The API merges each section sent over the stored one, key by key, so a section may carry only the keys that change. */
  saveSettings: (settings: SettingsPatch) => api<SettingsState>('/settings', { method: 'PUT', body: settings }),
  saveCallAgent: (callAgent: Partial<CallAgentSettings>) => api<SettingsState>('/settings', { method: 'PUT', body: { callAgent } }),
  saveQueue: (queue: Partial<QueueSettings>) => api<SettingsState>('/settings', { method: 'PUT', body: { queue } }),
  saveReception: (reception: Partial<ReceptionSettings>) => api<SettingsState>('/settings', { method: 'PUT', body: { reception } })
};

// AI Call Agent: the backend places calls through a voice provider and applies each
// outcome (confirm, move, cancel, book) itself; the web app starts calls and reads results.
export interface BookingCallRequest {
  uhid: string;
  visitReason?: string;
  appointmentType?: string;
  fromDate?: string;
  followUpId?: string;
}

export const callAgentService = {
  getCalls: (query: { purpose?: CallPurpose; status?: CallStatus; outcome?: CallOutcome; uhid?: string; appointmentId?: string; limit?: number } = {}) =>
    api<AgentCall[]>('/calls', { query }),
  getCall: (id: string) => api<AgentCall>(`/calls/${enc(id)}`),
  getStats: () => api<CallStats>('/calls/stats'),
  getConfig: () => api<CallAgentConfig>('/calls/config'),
  getScripts: () => api<AgentScript[]>('/calls/scripts'),
  getFreeSlots: (from?: string) => api<OfferedSlot[]>('/calls/slots', { query: { from } }),
  confirmAppointment: (appointmentId: string) => api<AgentCall>('/calls/confirmation', { method: 'POST', body: { appointmentId } }),
  bookAppointment: (request: BookingCallRequest) => api<AgentCall>('/calls/booking', { method: 'POST', body: request }),
  cancelCall: (id: string) => api<AgentCall>(`/calls/${enc(id)}/cancel`, { method: 'POST' }),
  runDue: () => api<{ expired: number; queued: number; placed: number; withinCallingHours: boolean }>('/calls/run-due', { method: 'POST' }),
  allowCalls: (uhid: string) => api<{ uhid: string; doNotCall: boolean }>(`/calls/do-not-call/${enc(uhid)}`, { method: 'DELETE' }),
  /** Reads the provider's agents and wallet with the server's key; places no call. */
  checkProvider: () => api<ProviderCheck>('/calls/provider-check', { method: 'POST' })
};

// Token queue: the front desk issues tokens, rooms call them, and display screens
// show them. The backend keeps one live token per patient per day.
export interface IssueTokenRequest {
  uhid?: string;
  appointmentId?: string;
  priority?: boolean;
  note?: string;
  /** The doctor's line to join; when omitted, the appointment's own doctor, else the default doctor. */
  doctorId?: string;
}

/** What a call changed: the room's previous token (completed) and the one now called. */
export interface QueueCallResult {
  called: QueueToken | null;
  completed: QueueToken | null;
}

export const queueService = {
  getBoard: (date?: string) => api<QueueBoard>('/queue', { query: { date } }),
  /** `existing` when the patient already held today's token (it is returned, not duplicated). */
  issue: (request: IssueTokenRequest) => api<{ token: QueueToken; existing: boolean }>('/queue/tokens', { method: 'POST', body: request }),
  /** `finish` is the room's current token; required while it has one. */
  callNext: (counter: string, finish?: string) => api<QueueCallResult>('/queue/next', { method: 'POST', body: { counter, finish } }),
  callToken: (id: string, counter: string, finish?: string) =>
    api<QueueCallResult>(`/queue/tokens/${enc(id)}/call`, { method: 'POST', body: { counter, finish } }),
  recall: (id: string) => api<QueueToken>(`/queue/tokens/${enc(id)}/recall`, { method: 'POST' }),
  skip: (id: string) => api<QueueToken>(`/queue/tokens/${enc(id)}/skip`, { method: 'POST' }),
  requeue: (id: string) => api<QueueToken>(`/queue/tokens/${enc(id)}/requeue`, { method: 'POST' }),
  complete: (id: string) => api<QueueToken>(`/queue/tokens/${enc(id)}/complete`, { method: 'POST' }),
  cancel: (id: string) => api<QueueToken>(`/queue/tokens/${enc(id)}/cancel`, { method: 'POST' }),
  getDisplays: () => api<QueueDisplayDevice[]>('/queue/displays'),
  /** The key comes back only here. */
  addDisplay: (name: string, kind: QueueDeviceKind = 'display', printSlips = false) =>
    api<{ display: QueueDisplayDevice; key: string }>('/queue/displays', { method: 'POST', body: { name, kind, printSlips } }),
  updateDisplay: (id: string, changes: { name?: string; printSlips?: boolean }) =>
    api<QueueDisplayDevice>(`/queue/displays/${enc(id)}`, { method: 'PATCH', body: changes }),
  removeDisplay: (id: string) => api<{ id: string; removed: boolean }>(`/queue/displays/${enc(id)}`, { method: 'DELETE' }),

  // Patient cards: a card's serial number, as the USB reader types it, linked to a patient.
  getCards: (uhid: string) => api<PatientCard[]>('/queue/cards', { query: { uhid } }),
  /** `reassign` moves a card that is linked to someone else (the API refuses with 409 otherwise). */
  linkCard: (cardId: string, uhid: string, reassign = false) => api<PatientCard>('/queue/cards', { method: 'POST', body: { cardId, uhid, reassign } }),
  unlinkCard: (id: string) => api<{ id: string; removed: boolean }>(`/queue/cards/${enc(id)}`, { method: 'DELETE' }),
  /** A card tapped on the front-desk reader: the patient's token for today. 404 for an unknown card. */
  tapCard: (cardId: string) => api<{ token: QueueToken; existing: boolean; cardId: string }>('/queue/cards/tap', { method: 'POST', body: { cardId } })
};

const POST = { method: 'POST' } as const;

// Beds: the board, AI-assisted suggestions, and the bed lifecycle.
export const bedService = {
  board: () => api<BedBoard>('/beds/board'),
  overview: () => api<BedOverview>('/beds/overview'),
  /** Hourly counts, oldest first. */
  snapshots: (range: SnapshotRange) => api<{ range: SnapshotRange; points: SnapshotPoint[] }>(`/beds/snapshots?range=${range}`),
  /** The admitted patient in a bed and their admission's needs; 404 for a bed with no admitted patient. */
  admission: (bedId: string) => api<BedAdmission>(`/beds/${enc(bedId)}/admission`),
  suggest: (req: SuggestBedsRequest) => api<SuggestionResult>('/beds/suggestions', { method: 'POST', body: req }),
  refine: (id: string) => api<AiRefinement>(`/beds/suggestions/${enc(id)}/refine`, POST),
  hold: (bedId: string, suggestionId: string) => api<{ bedId: string; holdExpiresAt: string }>(`/beds/${enc(bedId)}/hold`, { method: 'POST', body: { suggestionId } }),
  release: (bedId: string) => api<{ released: boolean }>(`/beds/${enc(bedId)}/hold`, { method: 'DELETE' }),
  admit: (bedId: string, body: { suggestionId: string; reason?: string; ruleOverride?: boolean; requestId?: string }) =>
    api<unknown>(`/beds/${enc(bedId)}/admit`, { method: 'POST', body }),
  transfer: (bedId: string, body: { toBedId: string; suggestionId: string; reason?: string; ruleOverride?: boolean; requestId?: string }) =>
    api<unknown>(`/beds/${enc(bedId)}/transfer`, { method: 'POST', body }),
  /** `admissionId`: the admission the panel showed (null for a sample occupant); the API refuses with 409 if the bed changed. */
  discharge: (bedId: string, admissionId: string | null) =>
    api<{ ok: boolean }>(`/beds/${enc(bedId)}/discharge`, { method: 'POST', body: { admissionId } }),
  clean: (bedId: string) => api<{ ok: boolean }>(`/beds/${enc(bedId)}/clean`, POST),
  block: (bedId: string, reason: string) => api<{ ok: boolean }>(`/beds/${enc(bedId)}/block`, { method: 'POST', body: { reason } }),
  unblock: (bedId: string) => api<{ ok: boolean }>(`/beds/${enc(bedId)}/unblock`, POST)
};

export const aiService = {
  status: () => api<AiStatus>('/ai/status'),
  /** Admin only: tests the connection to the AI provider. */
  check: () => api<{ provider: AiStatus['provider']; ok: boolean; detail: string }>('/ai/check', POST)
};

// The clinical assistant behind every "Ask AI" box (typed or spoken, English or Tamil).
export const assistantService = {
  ask: (body: { question: string; context: AssistContext; uhid?: string; draft?: string; reportId?: string }) =>
    api<AssistResult>('/assistant/ask', { method: 'POST', body })
};

// Voice to Notes: a speech transcript (English, Tamil or mixed) becomes a standard English clinical note.
export const voiceNoteService = {
  structure: (body: { transcript: string; language: VoiceNoteLanguage; template?: string; uhid?: string }) =>
    api<VoiceNoteResult>('/voice-to-notes/structure', { method: 'POST', body })
};

// Bed requests: what doctors ask for and the Bed Agent works through.
export const bedRequestService = {
  create: (body: CreateBedRequestBody) => api<BedRequest>('/beds/requests', { method: 'POST', body }),
  list: (q: BedRequestQuery = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(q)) if (value !== undefined) params.set(key, String(value));
    const qs = params.toString();
    return api<BedRequest[]>(`/beds/requests${qs ? `?${qs}` : ''}`);
  },
  get: (id: string) => api<BedRequest>(`/beds/requests/${enc(id)}`),
  /** For a waiting request: beds whose patient has a discharge order and that the rules would offer once free (nothing is held). */
  leavingSoon: (id: string) => api<LeavingSoonBed[]>(`/beds/requests/${enc(id)}/leaving-soon`),
  cancel: (id: string) => api<BedRequest>(`/beds/requests/${enc(id)}/cancel`, POST),
  /** `confirm` true adds a need found in the notes; false dismisses it. */
  notesNeed: (id: string, need: Need, confirm: boolean) =>
    api<BedRequest>(`/beds/requests/${enc(id)}/notes-need`, { method: 'POST', body: { need, confirm } })
};

// The Coordinator: cases, agent messages, approvals, rules and escalations.
export const coordinatorService = {
  overview: () => api<CoordinatorOverview>('/coordinator/overview'),
  /** Hourly counts, oldest first. */
  snapshots: (range: SnapshotRange) => api<{ range: SnapshotRange; points: CoordinatorSeriesPoint[] }>(`/coordinator/snapshots?range=${range}`),
  cases: (q: CoordinatorCaseQuery = {}) => api<CoordinatorCase[]>('/coordinator/cases', { query: { ...q } }),
  case: (id: string) => api<CoordinatorCaseDetail>(`/coordinator/cases/${enc(id)}`),
  messages: (q: CoordinatorMessageQuery = {}) => api<AgentMessage[]>('/coordinator/messages', { query: { ...q, openWork: q.openWork === undefined ? undefined : String(q.openWork) } }),
  agents: () => api<AgentStatus[]>('/coordinator/agents'),
  approvals: (state?: string) => api<Approval[]>('/coordinator/approvals', { query: { state } }),
  act: (id: string, decision: 'approved' | 'rejected') => api<Approval>(`/coordinator/approvals/${enc(id)}/act`, { method: 'POST', body: { decision } }),
  reassign: (id: string, target: { kind: 'title' | 'role'; key: string }, note: string) =>
    api<Approval>(`/coordinator/approvals/${enc(id)}/reassign`, { method: 'POST', body: { target, note } }),
  rules: () => api<RuleView[]>('/coordinator/rules'),
  setRule: (key: string, value: boolean) => api<RuleView>(`/coordinator/rules/${enc(key)}`, { method: 'PUT', body: { value } }),
  /** Admin only. */
  ladders: () => api<Ladder[]>('/coordinator/ladders'),
  saveLadder: (ladder: Ladder) => api<Ladder>('/coordinator/ladders', { method: 'PUT', body: ladder }),
  titles: () => api<DutyTitle[]>('/coordinator/titles'),
  saveTitle: (title: DutyTitle) => api<DutyTitle>('/coordinator/titles', { method: 'PUT', body: title }),
  staff: () => api<StaffUser[]>('/coordinator/staff'),
  requestTypes: () => api<RequestType[]>('/coordinator/request-types'),
  ask: (question: string) => api<ChatAnswer>('/coordinator/ask', { method: 'POST', body: { question } }),
  acknowledge: (escalationId: string) => api<{ ok: boolean }>(`/coordinator/escalations/${enc(escalationId)}/ack`, POST)
};

// The ER Agent: the board, arrivals, triage, pathways, bays and the doctor's decision.
export const erService = {
  board: () => api<ErBoard>('/er/board'),
  complaints: () => api<ErComplaintInfo>('/er/complaints'),
  overview: () => api<ErOverview>('/er/overview'),
  /** Hourly counts, oldest first. */
  snapshots: (range: SnapshotRange) => api<{ range: SnapshotRange; points: ErSeriesPoint[] }>(`/er/snapshots?range=${range}`),
  bays: () => api<{ bays: ErBay[] }>('/er/bays').then((r) => r.bays),
  suggestBay: (colour: TriageColour) => api<{ bay: ErBay | null }>(`/er/bays/suggest?colour=${colour}`).then((r) => r.bay),
  /** Admin only. Sends the bare list; the answer is the saved list. */
  saveBays: (bays: ErBayInput[]) => api<{ bays: ErBay[] }>('/er/bays', { method: 'PUT', body: bays }).then((r) => r.bays),
  targets: () => api<{ targets: Record<string, number> }>('/er/targets').then((r) => r.targets),
  /** Admin only: an object of "<pathway>.<step>": minutes. */
  saveTargets: (targets: Record<string, number>) => api<{ targets: Record<string, number> }>('/er/targets', { method: 'PUT', body: targets }).then((r) => r.targets),
  suggestTriage: (body: { complaint: string; vitals?: ErVitals; painScore?: number }) => api<ErTriageSuggestion>('/er/triage/suggest', { method: 'POST', body }),
  arrive: (body: ErArrivalInput) => api<ErVisit>('/er/arrivals', { method: 'POST', body }),
  addExpected: (body: ErExpectedInput) => api<ErExpected>('/er/expected', { method: 'POST', body }),
  deleteExpected: (id: string) => api<{ ok: boolean }>(`/er/expected/${enc(id)}`, { method: 'DELETE' }),
  visit: (id: string) => api<ErVisit>(`/er/visits/${enc(id)}`),
  triage: (id: string, body: ErTriageInput) => api<ErVisit>(`/er/visits/${enc(id)}/triage`, { method: 'POST', body }),
  retriage: (id: string, colour: TriageColour, reason: string) => api<ErVisit>(`/er/visits/${enc(id)}/retriage`, { method: 'POST', body: { colour, reason } }),
  startPathway: (id: string, key: ErPathwayKey) => api<ErVisit>(`/er/visits/${enc(id)}/pathways/${enc(key)}`, POST),
  cancelPathway: (id: string, key: ErPathwayKey, reason: string) => api<ErVisit>(`/er/visits/${enc(id)}/pathways/${enc(key)}/cancel`, { method: 'POST', body: { reason } }),
  tickStep: (id: string, step: string) => api<ErVisit>(`/er/visits/${enc(id)}/steps/${enc(step)}`, POST),
  doctorSeen: (id: string) => api<ErVisit>(`/er/visits/${enc(id)}/doctor-seen`, POST),
  assignBay: (id: string, bayId: string | null) => api<ErVisit>(`/er/visits/${enc(id)}/bay`, { method: 'POST', body: { bayId } }),
  disposition: (id: string, kind: ErDispositionKind, notes?: string) => api<ErVisit>(`/er/visits/${enc(id)}/disposition`, { method: 'POST', body: { kind, notes } }),
  handoverDraft: (id: string) => api<{ text: string; sample: boolean }>(`/er/visits/${enc(id)}/handover-draft`),
  saveHandover: (id: string, note: string) => api<ErVisit>(`/er/visits/${enc(id)}/handover`, { method: 'PUT', body: { note } })
};

// The Lab Agent (named apart from `labService` above, which reads a patient's lab reports).
export const labAgentService = {
  catalogue: () => api<LabCatalogue>('/lab/catalogue'),
  overview: () => api<LabOverview>('/lab/overview'),
  delays: () => api<LabDelays>('/lab/delays'),
  setDelayReason: (kind: 'sample' | 'line', id: string, reason: string, note?: string) =>
    api<{ ok: boolean }>('/lab/delays/reason', { method: 'POST', body: { kind, id, reason, note } }),
  /** Hourly counts, oldest first. */
  snapshots: (range: SnapshotRange) => api<{ range: SnapshotRange; points: LabSeriesPoint[] }>(`/lab/snapshots?range=${range}`),
  requests: (q: LabRequestQuery = {}) => api<{ requests: LabRequestView[] }>('/lab/requests', { query: { ...q } }).then((r) => r.requests),
  request: (id: string) => api<LabRequestView>(`/lab/requests/${enc(id)}`),
  labels: (id: string) => api<{ labels: LabSampleLabel[] }>(`/lab/requests/${enc(id)}/labels`).then((r) => r.labels),
  patientRequests: (patientId: string) => api<{ requests: LabRequestView[] }>(`/lab/patients/${enc(patientId)}/requests`).then((r) => r.requests),
  /** Admin and doctor. A repeat order answers with two requests. */
  order: (body: LabOrderInput) => api<{ requests: LabRequestView[] }>('/lab/requests', { method: 'POST', body }).then((r) => r.requests),
  cancelLine: (lineId: string, reason: string) => api<LabRequestView>(`/lab/lines/${enc(lineId)}/cancel`, { method: 'POST', body: { reason } }),
  notCollected: (requestId: string, reason: string) => api<LabRequestView>(`/lab/requests/${enc(requestId)}/not-collected`, { method: 'POST', body: { reason } }),
  collection: (area?: LabArea) => api<{ samples: LabCollectionItem[] }>('/lab/collection', { query: { area } }).then((r) => r.samples),
  collect: (sampleNumber: string) => api<{ ok: boolean }>('/lab/samples/collect', { method: 'POST', body: { sampleNumber } }),
  receive: (sampleId: string) => api<{ ok: boolean }>(`/lab/samples/${enc(sampleId)}/receive`, POST),
  reject: (sampleId: string, reason: LabRejectReason, note?: string) => api<{ ok: boolean }>(`/lab/samples/${enc(sampleId)}/reject`, { method: 'POST', body: { reason, note } }),
  worklist: () => api<LabWorklist>('/lab/worklist'),
  enterResults: (lineId: string, values: Record<string, number | string>, comments?: Record<string, string>) => api<{ ok: boolean }>(`/lab/lines/${enc(lineId)}/results`, { method: 'PUT', body: { values, comments } }),
  sendBack: (lineId: string, reason: string) => api<{ ok: boolean }>(`/lab/lines/${enc(lineId)}/send-back`, { method: 'POST', body: { reason } }),
  release: (lineId: string) => api<{ ok: boolean }>(`/lab/lines/${enc(lineId)}/release`, POST),
  amend: (lineId: string, values: Record<string, number | string>, reason: string, comments?: Record<string, string>) => api<{ ok: boolean }>(`/lab/lines/${enc(lineId)}/amend`, { method: 'POST', body: { values, reason, comments } }),
  critical: () => api<{ critical: LabCriticalRow[] }>('/lab/critical').then((r) => r.critical),
  acknowledge: (lineId: string, note?: string) => api<{ ok: boolean }>(`/lab/lines/${enc(lineId)}/acknowledge`, { method: 'POST', body: { note } }),
  targets: () => api<{ targets: LabTargets }>('/lab/targets').then((r) => r.targets),
  /** Admin only: an object of "<test>": { stat, routine }. Answers with the saved targets. */
  saveTargets: (targets: Partial<Record<string, { stat?: number; routine?: number }>>) => api<{ targets: LabTargets }>('/lab/targets', { method: 'PUT', body: targets }).then((r) => r.targets),
  limits: () => api<LabLimits>('/lab/limits'),
  /** Admin only: an object of "<test>.<parameter>": { low, high } (null clears a side). */
  saveLimits: (limits: Record<string, { low?: number | null; high?: number | null }>) => api<LabLimits>('/lab/limits', { method: 'PUT', body: limits })
};

// The Pharmacy Agent: medicine orders, checks, issue, queries and stock.
export const pharmacyAgentService = {
  catalogue: () => api<PharmacyCatalogue>('/pharmacy/catalogue'),
  overview: () => api<PharmacyOverview>('/pharmacy/overview'),
  /** Hourly counts, oldest first. */
  snapshots: (range: SnapshotRange) => api<{ range: SnapshotRange; points: PharmacySeriesPoint[] }>(`/pharmacy/snapshots?range=${range}`),
  orders: (q: PharmacyOrderQuery = {}) => api<{ orders: PharmacyOrderView[] }>('/pharmacy/orders', { query: { ...q } }).then((r) => r.orders),
  order: (id: string) => api<PharmacyOrderView>(`/pharmacy/orders/${enc(id)}`),
  line: (id: string) => api<PharmacyLineView>(`/pharmacy/lines/${enc(id)}`),
  patientLines: (patientId: string, since?: string) => api<{ lines: PharmacyLineView[] }>(`/pharmacy/patients/${enc(patientId)}/lines`, { query: { since } }).then((r) => r.lines),
  /** The pharmacist's lists: to check, to issue, queries. */
  worklist: (view: PharmacyWorklistView) => api<{ lines: PharmacyLineView[] }>('/pharmacy/worklist', { query: { view } }).then((r) => r.lines),
  /** Admin and doctor. Checks the lines without saving. */
  check: (body: PharmacyCheckInput) => api<PharmacyCheckResult>('/pharmacy/check', { method: 'POST', body }),
  placeOrder: (body: PharmacyOrderInput) => api<PharmacyOrderView>('/pharmacy/orders', { method: 'POST', body }),
  cancelLine: (lineId: string, reason: string) => api<PharmacyLineView>(`/pharmacy/lines/${enc(lineId)}/cancel`, { method: 'POST', body: { reason } }),
  answer: (lineId: string, body: PharmacyAnswerInput) => api<PharmacyLineView>(`/pharmacy/lines/${enc(lineId)}/answer`, { method: 'POST', body }),
  approve: (lineId: string, body: { reason?: string; allergyReviewed?: boolean } = {}) => api<PharmacyLineView>(`/pharmacy/lines/${enc(lineId)}/approve`, { method: 'POST', body }),
  query: (lineId: string, body: { kind: string; question: string }) => api<PharmacyLineView>(`/pharmacy/lines/${enc(lineId)}/query`, { method: 'POST', body }),
  reject: (lineId: string, reason: string) => api<PharmacyLineView>(`/pharmacy/lines/${enc(lineId)}/reject`, { method: 'POST', body: { reason } }),
  issueOptions: (lineId: string) => api<PharmacyIssueOptions>(`/pharmacy/lines/${enc(lineId)}/issue-options`),
  issue: (lineId: string, body: { store?: PharmacyStore; batchNo?: string; quantity?: number } = {}) => api<PharmacyLineView>(`/pharmacy/lines/${enc(lineId)}/issue`, { method: 'POST', body }),
  outOfStock: (lineId: string) => api<PharmacyLineView>(`/pharmacy/lines/${enc(lineId)}/out-of-stock`, POST),
  explain: (lineId: string, flagKey: string) => api<PharmacyExplain>(`/pharmacy/lines/${enc(lineId)}/flags/${enc(flagKey)}/explain`, POST),
  prescriptionStatus: (id: string) => api<Record<string, PharmacyItemStatus>>(`/pharmacy/prescriptions/${enc(id)}/status`),
  stock: (store?: PharmacyStore) => api<{ stock: PharmacyStockRow[] }>('/pharmacy/stock', { query: { store } }).then((r) => r.stock),
  /** Supplier email for every product below its reorder level (nothing is sent). */
  reorderDraft: (to?: string) => api<PharmacyReorderDraft>('/pharmacy/stock/reorder-draft', { query: { to } }),
  movements: (q: { product?: string; store?: PharmacyStore; limit?: number } = {}) => api<{ movements: PharmacyMovement[] }>('/pharmacy/stock/movements', { query: { ...q } }).then((r) => r.movements),
  receive: (body: { product: string; store: PharmacyStore; batchNo: string; expiry: string; quantity: number }) => api<{ ok?: boolean }>('/pharmacy/stock/receive', { method: 'POST', body }),
  adjust: (batchId: string, body: { change: number; reason: string }) => api<{ ok?: boolean }>(`/pharmacy/stock/batches/${enc(batchId)}/adjust`, { method: 'POST', body }),
  removeExpired: (batchId: string) => api<{ ok?: boolean }>(`/pharmacy/stock/batches/${enc(batchId)}/remove-expired`, POST),
  setLevel: (body: { product: string; store: PharmacyStore; reorderLevel: number }) => api<{ ok?: boolean }>('/pharmacy/stock/levels', { method: 'PUT', body }),
  settings: () => api<PharmacySettings>('/pharmacy/settings'),
  /** Admin only: `targets` and/or `nearExpiryDays`. */
  saveSettings: (body: { targets?: Partial<Record<keyof PharmacyTargets, Partial<Record<'stat' | 'urgent' | 'routine', number>>>>; nearExpiryDays?: number }) => api<PharmacySettings>('/pharmacy/settings', { method: 'PUT', body })
};

// Outpatient catalog: the departments and doctors the reception kiosk offers.
export type DepartmentInput = Omit<Department, 'id'>;
export type DepartmentChanges = Partial<Omit<DepartmentInput, 'code'>>;
export type OpDoctorInput = Omit<OpDoctor, 'id' | 'avgConsultMinutes' | 'active' | 'userId'> &
  Partial<Pick<OpDoctor, 'avgConsultMinutes' | 'active' | 'userId'>>;
export type OpDoctorChanges = Partial<Omit<OpDoctorInput, 'sessions'>> & { sessions?: OpSession[] };

export const opdService = {
  departments: (opts: { activeOnly?: boolean } = {}) =>
    api<Department[]>('/opd/departments', { query: { active: opts.activeOnly ? 'true' : undefined } }),
  doctors: (opts: { department?: string; activeOnly?: boolean } = {}) =>
    api<OpDoctor[]>('/opd/doctors', { query: { department: opts.department, active: opts.activeOnly ? 'true' : undefined } }),
  createDepartment: (input: DepartmentInput) => api<Department>('/opd/departments', { method: 'POST', body: input }),
  updateDepartment: (id: string, changes: DepartmentChanges) => api<Department>(`/opd/departments/${enc(id)}`, { method: 'PATCH', body: changes }),
  createDoctor: (input: OpDoctorInput) => api<OpDoctor>('/opd/doctors', { method: 'POST', body: input }),
  updateDoctor: (id: string, changes: OpDoctorChanges) => api<OpDoctor>(`/opd/doctors/${enc(id)}`, { method: 'PATCH', body: changes }),
  suggestPrefix: (departmentCode: string) => api<{ tokenPrefix: string }>('/opd/doctors/suggest-prefix', { query: { department: departmentCode } })
};


// Scheduling Agent: one method per route under /api/scheduling. Times are on the clinic clock.
export const schedulingService = {
  overview: (day?: string) => api<SchedulingOverview>('/scheduling/overview', { query: { day } }),
  snapshots: (range: SchedulingSeriesRange = '24h') => api<{ range: SchedulingSeriesRange; points: SchedulingSeriesPoint[] }>('/scheduling/snapshots', { query: { range } }),
  /** "Summarise today": the AI sees counts only. */
  summary: () => api<SchedulingSummary>('/scheduling/summary', { method: 'POST' }),
  catalogue: () => api<SchedulingCatalogue>('/scheduling/catalogue'),

  // Doctors and appointments
  /** Pickers pass `activeOnly: true`. */
  doctors: (opts: { activeOnly?: boolean } = {}) =>
    api<{ doctors: SchedulingDoctor[] }>('/scheduling/doctors', { query: { activeOnly: opts.activeOnly ? 'true' : undefined } }).then((r) => r.doctors),
  /** Admin: slot length and leave. A doctor: leave on their own profile. */
  setDoctorProfile: (id: string, body: { slotMinutes?: number; leave?: (Pick<SchedulingLeave, 'from' | 'to'> & { reason?: string })[] }) =>
    api<SchedulingDoctor>(`/scheduling/doctors/${enc(id)}/profile`, { method: 'PUT', body }),
  doctorSlots: (id: string, opts: { from?: string; count?: number } = {}) =>
    api<{ slots: SchedulingSlot[] }>(`/scheduling/doctors/${enc(id)}/slots`, { query: { from: opts.from, count: opts.count } }).then((r) => r.slots),
  appointments: (date: string, doctorId?: string) =>
    api<{ appointments: SchedulingAppointment[] }>('/scheduling/appointments', { query: { date, doctorId } }).then((r) => r.appointments),
  book: (body: SchedulingBookInput) => api<SchedulingAppointment>('/scheduling/appointments', { method: 'POST', body }),
  moveAppointment: (id: string, body: SchedulingMoveInput) => api<SchedulingAppointment>(`/scheduling/appointments/${enc(id)}/move`, { method: 'PATCH', body }),
  cancelAppointment: (id: string, reason: string) => api<SchedulingAppointment>(`/scheduling/appointments/${enc(id)}/cancel`, { method: 'PATCH', body: { reason } }),
  wantsEarlier: (id: string) => api<SchedulingWaitItem>(`/scheduling/appointments/${enc(id)}/wants-earlier`, { method: 'POST' }),

  // Procedures
  procedures: (opts: { status?: SchedulingProcedureStatus; day?: string; patientId?: string } = {}) =>
    api<{ procedures: SchedulingProcedure[] }>('/scheduling/procedures', { query: { status: opts.status, day: opts.day, patientId: opts.patientId } }).then((r) => r.procedures),
  board: (day: string) => api<SchedulingBoard>('/scheduling/procedures/board', { query: { day } }),
  requestProcedure: (body: SchedulingProcedureInput) => api<SchedulingProcedure>('/scheduling/procedures', { method: 'POST', body }),
  activateCathLab: (patientId: string, note?: string) => api<SchedulingProcedure>('/scheduling/procedures/activate-cath-lab', { method: 'POST', body: { patientId, note } }),
  startProcedure: (id: string) => api<SchedulingProcedure>(`/scheduling/procedures/${enc(id)}/start`, { method: 'POST' }),
  finishProcedure: (id: string, note?: string) => api<SchedulingProcedure>(`/scheduling/procedures/${enc(id)}/done`, { method: 'POST', body: { note } }),
  cancelProcedure: (id: string, reason: string) => api<SchedulingProcedure>(`/scheduling/procedures/${enc(id)}/cancel`, { method: 'POST', body: { reason } }),

  // Consults
  consults: (status?: SchedulingConsultStatus | 'open', patientId?: string) => api<{ consults: SchedulingConsult[] }>('/scheduling/consults', { query: { status, patientId } }).then((r) => r.consults),
  requestConsult: (body: SchedulingConsultInput) => api<SchedulingConsult>('/scheduling/consults', { method: 'POST', body }),
  acceptConsult: (id: string) => api<SchedulingConsult>(`/scheduling/consults/${enc(id)}/accept`, { method: 'POST' }),
  seenConsult: (id: string) => api<SchedulingConsult>(`/scheduling/consults/${enc(id)}/seen`, { method: 'POST' }),
  repageConsult: (id: string, userId: string) => api<SchedulingConsult>(`/scheduling/consults/${enc(id)}/repage`, { method: 'POST', body: { userId } }),
  cancelConsult: (id: string, reason: string) => api<SchedulingConsult>(`/scheduling/consults/${enc(id)}/cancel`, { method: 'POST', body: { reason } }),

  // Roster and staff
  roster: (from: string) => api<SchedulingRoster>('/scheduling/roster', { query: { from } }),
  /** Admin only. */
  setRosterEntry: (body: SchedulingRosterEntryInput) => api<SchedulingRosterEntry>('/scheduling/roster/entries', { method: 'PUT', body }),
  removeRosterEntry: (id: string) => api<{ ok?: boolean }>(`/scheduling/roster/entries/${enc(id)}`, { method: 'DELETE' }),
  copyWeek: (from: string, to: string) => api<{ copied: number; skipped: number }>('/scheduling/roster/copy-week', { method: 'POST', body: { from, to } }),
  staff: () => api<{ staff: SchedulingStaff[] }>('/scheduling/staff').then((r) => r.staff),
  /** Admin only: creates a staff member, or updates the one with `id`. */
  saveStaff: (body: SchedulingStaffInput) => api<SchedulingStaff>('/scheduling/staff', { method: 'PUT', body }),
  /** Admin only: logins not linked to another staff member; `staffId` keeps that member's own login in the list. */
  staffLogins: (staffId?: string) => api<{ logins: { id: string; name: string; email: string; role: string }[] }>('/scheduling/staff/logins', { query: { staffId } }).then((r) => r.logins),
  dutyNow: () => api<{ onDuty: SchedulingOnDuty[] }>('/scheduling/duty-now').then((r) => r.onDuty),

  // Rooms
  rooms: () => api<{ rooms: SchedulingRoom[] }>('/scheduling/rooms').then((r) => r.rooms),
  /** Admin only. `from` and `to` are moments like 2026-10-05T14:30. */
  blockRoom: (key: string, body: { from: string; to: string; reason?: string }) => api<SchedulingRoomBlock>(`/scheduling/rooms/${enc(key)}/blocks`, { method: 'POST', body }),
  removeRoomBlock: (id: string) => api<{ ok?: boolean }>(`/scheduling/rooms/blocks/${enc(id)}`, { method: 'DELETE' }),

  // Waitlist and follow-ups
  waitlist: (status: SchedulingWaitStatus = 'open') => api<{ items: SchedulingWaitItem[] }>('/scheduling/waitlist', { query: { status } }).then((r) => r.items),
  bookOffered: (id: string, index: number) => api<SchedulingWaitItem>(`/scheduling/waitlist/${enc(id)}/book`, { method: 'POST', body: { index } }),
  findOtherTimes: (id: string) => api<SchedulingWaitItem>(`/scheduling/waitlist/${enc(id)}/find`, { method: 'POST' }),
  cancelWaiting: (id: string, reason: string) => api<SchedulingWaitItem>(`/scheduling/waitlist/${enc(id)}/cancel`, { method: 'POST', body: { reason } }),
  orderFollowUp: (body: SchedulingFollowUpInput) =>
    api<{ followUpId: string; status: 'booked' | 'waitlisted'; appointmentId?: string; date?: string; time?: string; waitItemId?: string }>('/scheduling/followups', { method: 'POST', body }),

  // Settings
  settings: () => api<SchedulingConfig>('/scheduling/settings'),
  /** Admin only: any of the sections of SchedulingConfig. */
  saveSettings: (body: Partial<SchedulingConfig>) => api<SchedulingConfig>('/scheduling/settings', { method: 'PUT', body })
};


// Revenue Agent: one method per route under /api/revenue. Money is whole rupees; times are on the clinic clock.
export const revenueService = {
  /** `day` is a clinic day as YYYY-MM-DD; it defaults to today. */
  overview: (day?: string) => api<RevenueOverview>('/revenue/overview', { query: { day } }),
  snapshots: (range: RevenueSeriesRange = '24h') => api<{ range: RevenueSeriesRange; points: RevenueSeriesPoint[] }>('/revenue/snapshots', { query: { range } }),
  /** "Explain this bill": the AI sees category totals and counts only. */
  explain: (billId: string) => api<RevenueText>(`/revenue/explain/${enc(billId)}`, { method: 'POST' }),
  /** "Summarise today": the AI sees totals and counts only. */
  summary: () => api<RevenueText>('/revenue/summary', { method: 'POST' }),

  // Bills
  bills: (filter: RevenueBillFilter = {}) => api<RevenueBill[]>('/revenue/bills', { query: { state: filter.state, kind: filter.kind, q: filter.q } }),
  bill: (id: string) => api<RevenueBillView>(`/revenue/bills/${enc(id)}`),
  /** Write routes return the saved record keyed `id` (Saved<T>); reads are keyed `_id`. A desk charge returns the line itself. */
  addCharge: (id: string, body: RevenueChargeInput) => api<Saved<RevenueChargeLine>>(`/revenue/bills/${enc(id)}/charges`, { method: 'POST', body }),
  recordPayment: (id: string, body: RevenuePaymentInput) => api<Saved<RevenuePayment>>(`/revenue/bills/${enc(id)}/payments`, { method: 'POST', body }),
  requestFinal: (id: string) => api<{ requested: boolean }>(`/revenue/bills/${enc(id)}/final/request`, { method: 'POST' }),
  prepareFinal: (id: string) => api<{ warnings: RevenueFinalWarning[]; view: RevenueBillView }>(`/revenue/bills/${enc(id)}/final/prepare`, { method: 'POST' }),
  settle: (id: string) => api<Saved<RevenueBill>>(`/revenue/bills/${enc(id)}/settle`, { method: 'POST' }),
  /** An admin's own request applies at once; anyone else's waits in Approvals. */
  requestCorrection: (id: string, body: RevenueCorrectionInput) => api<Saved<RevenueCorrection> | null>(`/revenue/bills/${enc(id)}/corrections`, { method: 'POST', body }),
  requestRefund: (id: string) => api<Saved<RevenueRefund>>(`/revenue/bills/${enc(id)}/refund`, { method: 'POST' }),

  /** Corrections and refunds waiting for an admin, newest first. A desk user reads; an admin decides through the Coordinator. */
  pendingApprovals: () => api<RevenuePendingApproval[]>('/revenue/approvals'),

  // Estimates
  /** The estimate of every bill not yet settled, of any kind, newest first, each with its bill. */
  estimates: () => api<RevenueEstimateRow[]>('/revenue/estimates'),
  estimate: (billId: string) => api<RevenueEstimate | null>(`/revenue/estimates/${enc(billId)}`),
  editEstimate: (id: string, body: { days?: number; extra?: { name: string; amount: number }[] }) => api<RevenueEstimate>(`/revenue/estimates/${enc(id)}`, { method: 'PUT', body }),

  // Payments and refunds
  /** A clinic day's payments, newest first (`day` defaults to today). */
  payments: (day?: string) => api<RevenuePaymentRow[]>('/revenue/payments', { query: { day } }),
  /** Admin only. */
  cancelPayment: (id: string, reason: string) => api<Saved<RevenuePayment>>(`/revenue/payments/${enc(id)}/cancel`, { method: 'POST', body: { reason } }),
  receipt: (id: string) => api<RevenueReceipt>(`/revenue/payments/${enc(id)}/receipt`),
  payRefund: (id: string, body: { mode: RevenuePayMode; reference?: string }) => api<Saved<RevenueRefund>>(`/revenue/refunds/${enc(id)}/pay`, { method: 'POST', body }),

  // Price list and settings
  priceList: (filter: { category?: RevenuePriceCategory; q?: string } = {}) => api<RevenuePriceItem[]>('/revenue/price-list', { query: { category: filter.category, q: filter.q } }),
  /** Admin only. */
  savePrice: (body: RevenuePriceInput) => api<RevenuePriceItem>('/revenue/price-list', { method: 'PUT', body }),
  settings: () => api<RevenueConfig>('/revenue/settings'),
  /** Admin only. */
  saveSettings: (body: Partial<RevenueConfig>) => api<RevenueConfig>('/revenue/settings', { method: 'PUT', body }),

  // Running total (admin, front desk, doctor, nurse): one line, never a bill
  patientTotal: (patientId: string) => api<RevenuePatientTotal | null>(`/revenue/patients/${enc(patientId)}/total`)
};

// Reception: the front desk's side of the kiosk (cash at the counter, the day's visits).
export const receptionService = {
  status: () => api<{ paymentProvider: 'sample' | 'none'; smsProvider: 'sample' | 'none' }>('/reception/status'),
  visits: (query: { status?: OpVisitFilter; date?: string } = {}) => api<OpVisit[]>('/reception/visits', { query }),
  confirmCash: (id: string) => api<OpVisit>(`/reception/visits/${enc(id)}/confirm-cash`, { method: 'POST' }),
  cancel: (id: string) => api<OpVisit>(`/reception/visits/${enc(id)}/cancel`, { method: 'POST' })
};

// Discharge Agent: one method per route under /api/discharge (28). A change to a plan or an order answers with that
// plan's checklist panel (DischargeDetail), so the page shows what the server now holds; the summary routes answer with
// the summary, the gate pass with what it prints. Times are on the clinic clock, except the clocks' due times.
export const dischargeService = {
  // The page (admin, doctor, nurse, front desk)
  /** The five cards and "Today and tomorrow". */
  overview: () => api<DischargeOverview>('/discharge/overview'),
  /** Every plan in progress, filtered by ward, doctor, status or search. */
  queue: (filter: DischargeQueueFilter = {}) => api<DischargeQueueRow[]>('/discharge/queue', { query: { ward: filter.ward, doctor: filter.doctor, status: filter.status, q: filter.q } }),
  /** The checklist panel of a plan. */
  detail: (planId: string) => api<DischargeDetail>(`/discharge/plans/${enc(planId)}`),
  /** The checklist panel found by the admission (404 when it has no plan, such as a sample one). */
  byAdmission: (admissionId: string) => api<DischargeDetail>(`/discharge/admissions/${enc(admissionId)}`),
  /** "Discharge: 5 of 7 done"; null with no plan in progress. */
  patientLine: (patientId: string) => api<DischargePatientLine | null>(`/discharge/patients/${enc(patientId)}/line`),
  /** Unsigned summaries of orders in progress, oldest draft first. */
  toSign: () => api<DischargeSummaryRow[]>('/discharge/summaries/to-sign'),
  /** The stays that ended today, newest first. */
  leftToday: () => api<DischargeLeftRow[]>('/discharge/left-today'),
  /** "Summarise today": the AI sees counts only. */
  daySummary: () => api<DischargeText>('/discharge/day-summary', POST),

  // Plans
  /** Doctor or admin. `targetDay` is YYYY-MM-DD, today or later. */
  setTarget: (planId: string, targetDay: string, note?: string) => api<DischargeDetail>(`/discharge/plans/${enc(planId)}/target`, { method: 'PATCH', body: { targetDay, note } }),
  /** Doctor or admin: places the take-home medicines and books the follow-up. */
  order: (planId: string, body: DischargeOrderInput) => api<DischargeDetail>(`/discharge/plans/${enc(planId)}/order`, { method: 'POST', body }),
  /** Nurse or admin. */
  leftWithoutDischarge: (planId: string, body: DischargeLeftWithoutInput) => api<DischargeDetail>(`/discharge/plans/${enc(planId)}/left-without-discharge`, { method: 'POST', body }),

  // Orders
  /** Doctor or admin: the live safety flags of take-home medicines for the plan's patient (nothing is saved). */
  check: (planId: string, lines: PharmacyLineInput[]) => api<PharmacyCheckResult>('/discharge/orders/check', { method: 'POST', body: { planId, lines } }),
  /** Doctor or admin, while the patient is still in the bed: only what is sent changes. */
  edit: (orderId: string, body: DischargeOrderPatch) => api<DischargeDetail>(`/discharge/orders/${enc(orderId)}`, { method: 'PATCH', body }),
  /** Doctor or admin; the reason stays on the order. */
  cancel: (orderId: string, reason: string) => api<DischargeDetail>(`/discharge/orders/${enc(orderId)}/cancel`, { method: 'POST', body: { reason } }),
  /** Doctor or admin: open the discharge window now. */
  startNow: (orderId: string) => api<DischargeDetail>(`/discharge/orders/${enc(orderId)}/start-now`, POST),
  /** A doctor's line or "not needed" needs a doctor or admin; a nurse's line a nurse or admin. */
  tick: (orderId: string, key: DischargeLineKey, body: DischargeTickInput) => api<DischargeDetail>(`/discharge/orders/${enc(orderId)}/lines/${enc(key)}`, { method: 'POST', body }),
  /** Doctor or admin: never a request with a critical result to acknowledge. */
  followUpLater: (orderId: string, requestId: string) => api<DischargeDetail>(`/discharge/orders/${enc(orderId)}/lab/${enc(requestId)}/follow-up-later`, POST),
  /** Admin only: the bill line done when the stay has no bill at all. */
  overrideBill: (orderId: string, reason: string) => api<DischargeDetail>(`/discharge/orders/${enc(orderId)}/bill-override`, { method: 'POST', body: { reason } }),

  // The summary
  /** Drafted first if there is none. */
  summary: (orderId: string) => api<DischargeSummaryView>(`/discharge/orders/${enc(orderId)}/summary`),
  /** Doctor or admin: 409 SUMMARY_CHANGED unless `seen` is the version the editor loaded. */
  saveSummary: (orderId: string, body: DischargeSummarySave) => api<DischargeSummaryView>(`/discharge/orders/${enc(orderId)}/summary`, { method: 'PUT', body }),
  /** Doctor or admin: 409 SUMMARY_CHANGED unless `seen` is the version the editor loaded. */
  signSummary: (orderId: string, seen: string) => api<DischargeSummaryView>(`/discharge/orders/${enc(orderId)}/summary/sign`, { method: 'POST', body: { seen } }),
  /** Doctor or admin: Edit and re-sign (the signed document is archived). */
  unlockSummary: (orderId: string) => api<DischargeSummaryView>(`/discharge/orders/${enc(orderId)}/summary/unlock`, POST),
  /** Doctor or admin: only unsigned and not written by hand. */
  redraftCourse: (orderId: string) => api<DischargeSummaryView>(`/discharge/orders/${enc(orderId)}/summary/redraft-course`, POST),

  // Leaving (nurse, front desk, admin)
  /** Once Ready; a later print, and one after leaving, is a reprint. */
  gatePass: (orderId: string) => api<DischargeGatePass>(`/discharge/orders/${enc(orderId)}/gate-pass`, POST),
  /** After the gate pass (Home, Transfer, Against advice). */
  left: (orderId: string) => api<DischargeDetail>(`/discharge/orders/${enc(orderId)}/left`, POST),
  /** Died. */
  bodyReleased: (orderId: string) => api<DischargeDetail>(`/discharge/orders/${enc(orderId)}/body-released`, POST),

  // Settings
  settings: () => api<DischargeConfig>('/discharge/settings'),
  /** Admin only. */
  saveSettings: (body: Partial<DischargeConfig>) => api<DischargeConfig>('/discharge/settings', { method: 'PUT', body })
};

// Patient Support Agent: one method per route under /api/support (29). Every read is for admin, doctor, nurse and front
// desk; pharmacist and lab get 403 on every route. A change to a ticket or a check-up answers with its detail, so the page
// shows what the server now holds. Times are real time, except a check-up's leftAt, dueDay and nextTryAt (clinic clock).
export const supportService = {
  // The page
  /** The cards, the queues, the workflow and the rule insights. */
  overview: () => api<SupportOverview>('/support/overview'),
  /** "Summarise today": the AI sees counts only. */
  daySummary: () => api<SupportText>('/support/day-summary', POST),

  // Tickets
  /** Newest first. */
  tickets: (q: SupportTicketQuery = {}) =>
    api<SupportTicketRow[]>('/support/tickets', {
      query: { shown: q.shown, state: q.state, ticketType: q.ticketType, owner: q.owner, q: q.q, today: q.today ? 'true' : undefined, limit: q.limit }
    }),
  /** With its notes and the call transcript. */
  ticket: (id: string) => api<SupportTicketDetail>(`/support/tickets/${enc(id)}`),
  /** A ticket taken at the desk (its source is always `desk`). */
  openTicket: (body: SupportTicketInput) => api<SupportTicketRow>('/support/tickets', { method: 'POST', body }),
  /** The first note of a round is its first response. */
  addNote: (id: string, body: string) => api<SupportTicketDetail>(`/support/tickets/${enc(id)}/notes`, { method: 'POST', body: { body } }),
  setTicketState: (id: string, state: SupportTicketState) => api<SupportTicketDetail>(`/support/tickets/${enc(id)}/state`, { method: 'POST', body: { state } }),
  /** To the owner of another type: a new round with a fresh due time. */
  handOn: (id: string, ticketType: SupportTicketType, note?: string) =>
    api<SupportTicketDetail>(`/support/tickets/${enc(id)}/hand-on`, { method: 'POST', body: { ticketType, note } }),
  resolveTicket: (id: string, resolution: string) => api<SupportTicketDetail>(`/support/tickets/${enc(id)}/resolve`, { method: 'POST', body: { resolution } }),

  // Family updates
  /** Newest first; `to` is masked unless the reader is an admin. */
  updates: (q: SupportUpdateQuery = {}) =>
    api<PatientUpdateView[]>('/support/updates', { query: { status: q.status, reason: q.reason, trigger: q.trigger, patientId: q.patientId, limit: q.limit } }),
  /** Front desk or admin: an update held only by the automatic switch. */
  sendUpdate: (id: string) => api<PatientUpdateView>(`/support/updates/${enc(id)}/send`, POST),
  /** Front desk or admin: a held update. */
  dismissUpdate: (id: string) => api<PatientUpdateView>(`/support/updates/${enc(id)}/dismiss`, POST),

  // Check-up calls
  checkups: (tab: CheckupTab = 'to-do') => api<CheckupRow[]>('/support/checkups', { query: { tab } }),
  /** With its questions (in the patient's language) and answers. */
  checkup: (id: string) => api<CheckupDetail>(`/support/checkups/${enc(id)}`),
  /** The answers of a call made by hand. */
  submitCheckup: (id: string, body: CheckupAnswersInput) => api<CheckupDetail>(`/support/checkups/${enc(id)}/answers`, { method: 'POST', body }),
  checkupNoAnswer: (id: string) => api<CheckupDetail>(`/support/checkups/${enc(id)}/no-answer`, POST),
  /** Doctor or admin: a Needs doctor or Sent to ER check-up. */
  reviewCheckup: (id: string, note: string) => api<CheckupDetail>(`/support/checkups/${enc(id)}/review`, { method: 'POST', body: { note } }),

  // Feedback
  /** Newest first. */
  feedback: (q: SupportFeedbackQuery = {}) =>
    api<SupportFeedbackView[]>('/support/feedback', { query: { days: q.days, complaintsOnly: q.complaintsOnly ? 'true' : undefined, limit: q.limit } }),
  /** A rating taken at the desk; 1 or 2, or the complaint tick, opens a complaint ticket. */
  recordFeedback: (body: SupportFeedbackInput) => api<SupportFeedbackView>('/support/feedback', { method: 'POST', body }),

  // Templates and hospital facts
  templates: () => api<SupportTemplateView[]>('/support/templates'),
  faqs: () => api<SupportFaqView[]>('/support/faqs'),
  /** The approved facts that match the words. */
  searchFaqs: (q: string) => api<SupportFaqView[]>('/support/faqs/search', { query: { q } }),
  /** Admin only. */
  saveTemplate: (key: string, body: SupportTemplatePatch) => api<SupportTemplateView>(`/support/templates/${enc(key)}`, { method: 'PUT', body }),
  /** Admin only. */
  saveFaq: (topic: string, body: SupportFaqPatch) => api<SupportFaqView>(`/support/faqs/${enc(topic)}`, { method: 'PUT', body }),
  /** Admin only. */
  addFaq: (body: SupportFaqInput) => api<SupportFaqView>('/support/faqs', { method: 'POST', body }),

  // Contact and consent
  contact: (patientId: string) => api<SupportContactView>(`/support/patients/${enc(patientId)}/contact`),
  saveContact: (patientId: string, body: SupportContactInput) =>
    api<SupportContactView>(`/support/patients/${enc(patientId)}/contact`, { method: 'PUT', body }),

  // Settings
  settings: () => api<SupportConfig>('/support/settings'),
  /** Admin only: only the values sent change. */
  saveSettings: (body: Partial<SupportConfig>) => api<SupportConfig>('/support/settings', { method: 'PUT', body })
};
