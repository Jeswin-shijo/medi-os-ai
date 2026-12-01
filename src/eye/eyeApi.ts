import { api } from '../services/api';

// The Eye Hospital workstation's API (/api/eye on the backend). Eye accounts reach only these routes.

export type EyeStage = 'registered' | 'vision' | 'dilation' | 'doctor' | 'counselling' | 'optical' | 'billing' | 'done';
export type Side = 'RE' | 'LE' | 'BE';
export type Priority = 'urgent' | 'high' | 'normal' | 'low';
export type QueueStatus = 'waiting' | 'called' | 'in-progress' | 'on-hold';

export interface EyePatient {
  id: string;
  mrn: string;
  name: string;
  age: number;
  sex: string;
  phone: string;
  city: string;
  systemic: string[];
  allergies: string;
  ocularHistory: string;
  createdAt: string;
  photo?: string;
  address?: string;
  guardianName?: string;
  idType?: string;
  idLast4?: string;
  referralSource?: string;
  insuranceScheme?: string;
  insuranceId?: string;
  branch?: string;
}

export interface RefractionEye {
  sph?: number | string;
  cyl?: number | string;
  axis?: number | string;
  add?: number | string;
  va?: string;
}

/** Optometry workup: everything is optional; the form fills what was done. */
export interface Workup {
  va?: { re?: { unaided?: string; pinhole?: string; withGlasses?: string; near?: string }; le?: { unaided?: string; pinhole?: string; withGlasses?: string; near?: string } };
  iop?: { re?: number | string; le?: number | string; method?: string };
  autoRef?: { re?: RefractionEye; le?: RefractionEye };
  subjective?: { re?: RefractionEye; le?: RefractionEye };
  keratometry?: { re?: { k1?: number | string; k2?: number | string }; le?: { k1?: number | string; k2?: number | string } };
  colorVision?: string;
  notes?: string;
}

export interface Exam {
  anterior?: { re?: Record<string, string>; le?: Record<string, string> };
  fundus?: { re?: Record<string, string>; le?: Record<string, string> };
}

export interface GlassesRx {
  re?: RefractionEye;
  le?: RefractionEye;
  pd?: number | string;
  lensType?: string;
  use?: string;
}

export interface Diagnosis {
  eye: Side;
  name: string;
  code: string;
}
export interface Drop {
  name: string;
  eye: Side;
  frequency: string;
  duration: string;
  instructions: string;
}

export interface EyeVisit {
  id: string;
  patientId: string;
  mrn: string;
  patientName: string;
  age: number;
  sex: string;
  date: string;
  token: number;
  visitType: string;
  complaint: string;
  doctor: string;
  department: string;
  room: string;
  priority: Priority;
  queueStatus: QueueStatus;
  queuedAt: string;
  appointmentId: string | null;
  pharmacyBillId: string | null;
  notes?: { at: string; by: string; text: string }[];
  aiAssist?: EyeAssist | null;
  stage: EyeStage;
  stageLog: { stage: string; at: string; by: string }[];
  dilatedAt: string | null;
  workup: Workup | null;
  workupBy: string;
  exam: Exam | null;
  diagnoses: Diagnosis[];
  drops: Drop[];
  glassesRx: GlassesRx | null;
  advice: string;
  followUpDate: string;
  surgeryAdvised: boolean;
  examBy: string;
  examAt: string | null;
}

export interface EyeSurgery {
  id: string;
  patientId: string;
  mrn: string;
  patientName: string;
  age: number;
  sex: string;
  visitId: string | null;
  eye: 'RE' | 'LE';
  procedure: string;
  anaesthesia: string;
  surgeon: string;
  date: string;
  time: string;
  theatre: string;
  status: 'advised' | 'scheduled' | 'pre-op' | 'in-ot' | 'done' | 'cancelled';
  biometry: Record<string, string | number> | null;
  iol: Record<string, string | number> | null;
  checklist: Record<string, boolean>;
  preOpNotes: string;
  operativeNotes: string;
  complications: string;
  packagePrice: number;
  reviews: { label: string; date: string; va: string; iop: string; notes: string; by: string }[];
  nursing?: NursingState;
}

export interface OpticalOrder {
  id: string;
  orderNo: string;
  patientId: string;
  mrn: string;
  patientName: string;
  phone: string;
  visitId: string | null;
  rx: GlassesRx | null;
  frame: string;
  framePrice: number;
  lensType: string;
  lensMaterial: string;
  coatings: string[];
  lensPrice: number;
  total: number;
  advance: number;
  dueDate: string;
  status: 'ordered' | 'in-lab' | 'ready' | 'delivered' | 'cancelled';
  createdAt: string;
}

export interface EyeBill {
  id: string;
  billNo: string;
  patientId: string;
  mrn: string;
  patientName: string;
  visitId: string | null;
  date: string;
  items: BillItem[];
  category: 'OPD' | 'Pharmacy' | 'Optical' | 'Surgery';
  discount: number;
  discountReason: string;
  gstAmount: number;
  total: number;
  paid: number;
  refunded: number;
  paymentMode: string;
  payments: { mode: string; amount: number; ref: string; at: string; by: string }[];
  insuranceScheme: string;
  claimNo: string;
  status: 'unpaid' | 'partial' | 'paid';
  createdBy: string;
  createdAt: string;
}

export interface BillItem {
  label: string;
  category: string;
  amount: number;
  qty?: number;
  rate?: number;
  gstRate?: number;
  stockId?: string | null;
  batch?: string;
}

export interface Recall {
  kind: 'review' | 'post-op';
  patientId: string;
  mrn: string;
  patientName: string;
  dueDate: string;
  reason: string;
  phone: string;
}

export interface EyeCatalog {
  stages: EyeStage[];
  visitTypes: string[];
  priceList: { label: string; category: string; amount: number }[];
  procedures: { name: string; price: number; anaesthesia: string }[];
  diagnoses: { name: string; code: string }[];
  drops: { name: string; frequency: string; duration: string }[];
  lensTypes: string[];
  lensMaterials: string[];
  lensCoatings: string[];
  preOpChecks: { key: string; label: string }[];
  dilationMinutes: number;
  investigationTests: string[];
}

export interface EyeDashboard {
  date: string;
  opd: { total: number; waiting: number; done: number; byStage: Record<EyeStage, number>; byType: Record<string, number> };
  turnaroundMinutes: number | null;
  dilationReady: number;
  surgeriesToday: EyeSurgery[];
  surgeriesPipeline: number;
  optical: { open: number; ready: number; inLab: number };
  revenue: { billed: number; collected: number; pending: number; bills: number };
  diagnosisMix: { name: string; count: number }[];
  patients: { total: number; newToday: number };
  recallsDue: number;
  recallsUpcoming: number;
  lowStock: StockItem[];
  investigationsPending: number;
}

export interface EyeAssist {
  summary: string;
  differentials: { name: string; eye: Side; likelihood: 'High' | 'Medium' | 'Low'; why: string }[];
  redFlags: string[];
  investigations: string[];
  plan: string[];
  adviceEnglish: string;
  adviceTamil: string;
  sample: boolean;
  model: string;
  latencyMs: number;
}

export interface EyeImageRead {
  imageType: string;
  findings: string[];
  impression: string;
  grading: string;
  urgency: 'Routine' | 'Soon' | 'Urgent';
  confidence: number;
  limitations: string[];
  imageQuality: string;
  sample: boolean;
  model: string;
  readAt: string;
}

export interface Investigation {
  id: string;
  patientId: string;
  mrn: string;
  patientName: string;
  age: number;
  sex: string;
  visitId: string | null;
  test: string;
  eye: Side;
  date: string;
  status: 'ordered' | 'done' | 'reported';
  images: string[];
  findings: string;
  report: string;
  orderedBy: string;
  reportedBy: string;
  aiRead: EyeImageRead | null;
  createdAt: string;
}

export interface StockItem {
  id: string;
  kind: string;
  name: string;
  brand: string;
  power: number;
  qty: number;
  reorderLevel: number;
  price: number;
  expiry: string;
  sku?: string;
  batch?: string;
  gstRate?: number;
  counter?: string;
}

export interface EyeCamp {
  id: string;
  name: string;
  place: string;
  date: string;
  sponsor: string;
  team: string;
  status: 'planned' | 'done';
  screened: number;
  cataract: number;
  refractive: number;
  glassesGiven: number;
  diabeticScreened: number;
  referred: number;
  surgeriesBooked: number;
  notes: string;
}

export interface EyeCounsel {
  titleEnglish: string;
  titleTamil: string;
  whatIsItEnglish: string;
  whatIsItTamil: string;
  treatmentEnglish: string;
  treatmentTamil: string;
  dosEnglish: string[];
  dosTamil: string[];
  dontsEnglish: string[];
  dontsTamil: string[];
  comeBackEnglish: string;
  comeBackTamil: string;
  sample: boolean;
  model: string;
}

export interface PatientFile {
  patient: EyePatient;
  visits: EyeVisit[];
  surgeries: EyeSurgery[];
  opticalOrders: OpticalOrder[];
  bills: EyeBill[];
}

export const eyeApi = {
  catalog: () => api<EyeCatalog>('/eye/catalog'),
  dashboard: () => api<EyeDashboard>('/eye/dashboard'),
  patients: (q?: string) => api<EyePatient[]>('/eye/patients', { query: { q } }),
  createPatient: (body: Partial<EyePatient>) => api<EyePatient>('/eye/patients', { method: 'POST', body }),
  patient: (id: string) => api<PatientFile>(`/eye/patients/${id}`),
  visits: (date?: string) => api<EyeVisit[]>('/eye/visits', { query: { date } }),
  checkIn: (body: { patientId: string; visitType: string; complaint: string; doctor?: string; department?: string; room?: string; priority?: Priority }) => api<EyeVisit>('/eye/visits', { method: 'POST', body }),
  visit: (id: string) => api<{ visit: EyeVisit; previous: EyeVisit | null; patient: EyePatient }>(`/eye/visits/${id}`),
  moveStage: (id: string, stage: EyeStage) => api<EyeVisit>(`/eye/visits/${id}/stage`, { method: 'PATCH', body: { stage } }),
  saveWorkup: (id: string, workup: Workup, next?: EyeStage) => api<EyeVisit>(`/eye/visits/${id}/workup`, { method: 'PATCH', body: { workup, next } }),
  saveExam: (id: string, body: Partial<EyeVisit> & { next?: EyeStage }) => api<EyeVisit>(`/eye/visits/${id}/exam`, { method: 'PATCH', body }),
  surgeries: (status?: string) => api<EyeSurgery[]>('/eye/surgeries', { query: { status } }),
  createSurgery: (body: Record<string, unknown>) => api<EyeSurgery>('/eye/surgeries', { method: 'POST', body }),
  updateSurgery: (id: string, body: Record<string, unknown>) => api<EyeSurgery>(`/eye/surgeries/${id}`, { method: 'PATCH', body }),
  addReview: (id: string, body: Record<string, unknown>) => api<EyeSurgery>(`/eye/surgeries/${id}/reviews`, { method: 'POST', body }),
  optical: () => api<OpticalOrder[]>('/eye/optical'),
  createOptical: (body: Record<string, unknown>) => api<OpticalOrder>('/eye/optical', { method: 'POST', body }),
  opticalStatus: (id: string, status: string, balancePaid?: boolean) => api<OpticalOrder>(`/eye/optical/${id}/status`, { method: 'PATCH', body: { status, balancePaid } }),
  bills: (date?: string) => api<EyeBill[]>('/eye/bills', { query: { date } }),
  createBill: (body: Record<string, unknown>) => api<EyeBill>('/eye/bills', { method: 'POST', body }),
  payBill: (id: string, amount: number, paymentMode: string) => api<EyeBill>(`/eye/bills/${id}/pay`, { method: 'PATCH', body: { amount, paymentMode } }),
  recalls: () => api<Recall[]>('/eye/recalls'),
  aiStatus: () => api<{ provider: string; model: string }>('/eye/ai/status'),
  aiAssist: (visitId: string) => api<EyeAssist>(`/eye/visits/${visitId}/ai-assist`, { method: 'POST' }),
  aiCounsel: (body: { topic: string; eye?: string; age?: number; systemic?: string[] }) => api<EyeCounsel>('/eye/ai/counsel', { method: 'POST', body }),
  investigations: (query: { patientId?: string; status?: string; date?: string } = {}) => api<Investigation[]>('/eye/investigations', { query }),
  createInvestigation: (body: { patientId: string; visitId?: string; test: string; eye: Side }) => api<Investigation>('/eye/investigations', { method: 'POST', body }),
  updateInvestigation: (id: string, body: { images?: string[]; findings?: string; report?: string }) => api<Investigation>(`/eye/investigations/${id}`, { method: 'PATCH', body }),
  aiRead: (id: string) => api<Investigation>(`/eye/investigations/${id}/ai-read`, { method: 'POST' }),
  stock: (kind?: string) => api<StockItem[]>('/eye/stock', { query: { kind } }),
  iolStock: (power: number) => api<StockItem[]>('/eye/stock/iol', { query: { power } }),
  createStock: (body: Partial<StockItem>) => api<StockItem>('/eye/stock', { method: 'POST', body }),
  adjustStock: (id: string, delta: number) => api<StockItem>(`/eye/stock/${id}/adjust`, { method: 'PATCH', body: { delta } }),
  camps: () => api<EyeCamp[]>('/eye/camps'),
  createCamp: (body: Partial<EyeCamp>) => api<EyeCamp>('/eye/camps', { method: 'POST', body }),
  updateCamp: (id: string, body: Partial<EyeCamp>) => api<EyeCamp>(`/eye/camps/${id}`, { method: 'PATCH', body }),
  // operations
  command: () => api<CommandCenter>('/eye/command'),
  brief: () => api<AiBrief>('/eye/ai/brief', { method: 'POST' }),
  queue: () => api<QueueData>('/eye/queue'),
  queueAction: (id: string, body: { action: string; room?: string; priority?: Priority; doctor?: string; department?: string }) => api<EyeVisit>(`/eye/visits/${id}/queue`, { method: 'PATCH', body }),
  callNext: (body: { stage: string; doctor?: string; room?: string }) => api<EyeVisit>('/eye/queue/next', { method: 'POST', body }),
  settings: () => api<HospitalSettings>('/eye/settings'),
  updateSettings: (body: Partial<HospitalSettings>) => api<HospitalSettings>('/eye/settings', { method: 'PATCH', body }),
  setEquipment: (id: string, status: string) => api<HospitalSettings>(`/eye/equipment/${id}`, { method: 'PATCH', body: { status } }),
  staff: (role?: string) => api<StaffMember[]>('/eye/staff', { query: { role } }),
  createStaff: (body: Partial<StaffMember>) => api<StaffMember>('/eye/staff', { method: 'POST', body }),
  updateStaff: (id: string, body: Partial<StaffMember>) => api<StaffMember>(`/eye/staff/${id}`, { method: 'PATCH', body }),
  updatePatient: (id: string, body: Partial<EyePatient>) => api<EyePatient>(`/eye/patients/${id}`, { method: 'PATCH', body }),
  duplicates: (phone?: string, name?: string) => api<EyePatient[]>('/eye/patients/duplicates', { query: { phone, name } }),
  appointments: (query: { from?: string; to?: string; status?: string; q?: string; department?: string }) => api<Appointment[]>('/eye/appointments', { query }),
  appointmentStats: (month?: string) => api<AppointmentStats>('/eye/appointments/stats', { query: { month } }),
  createAppointment: (body: Record<string, unknown>) => api<Appointment>('/eye/appointments', { method: 'POST', body }),
  updateAppointment: (id: string, body: Record<string, unknown>) => api<Appointment>(`/eye/appointments/${id}`, { method: 'PATCH', body }),
  checkInAppointment: (id: string, body: Record<string, unknown> = {}) => api<{ appointment: Appointment; visit: EyeVisit }>(`/eye/appointments/${id}/check-in`, { method: 'POST', body }),
  pharmacyQueue: () => api<PharmacyRx[]>('/eye/pharmacy/queue'),
  pharmacyStats: () => api<PharmacyStats>('/eye/pharmacy/stats'),
  receiveStock: (id: string, body: { qty: number; batch?: string; expiry?: string; price?: number }) => api<StockItem>(`/eye/stock/${id}/receive`, { method: 'PATCH', body }),
  opticalDashboard: () => api<OpticalDashboard>('/eye/optical/dashboard'),
  billingSummary: (date?: string) => api<BillingSummary>('/eye/billing/summary', { query: { date } }),
  billSuggest: (visitId: string) => api<{ items: BillItem[]; alreadyBilled: string[]; insuranceScheme: string; insuranceId: string }>(`/eye/visits/${visitId}/bill-suggest`),
  refundBill: (id: string, body: { amount: number; reason: string; paymentMode?: string }) => api<EyeBill>(`/eye/bills/${id}/refund`, { method: 'PATCH', body }),
  payBillSplit: (id: string, amount: number, paymentMode: string, ref?: string) => api<EyeBill>(`/eye/bills/${id}/pay`, { method: 'PATCH', body: { amount, paymentMode, ref } }),
  reports: (days: number) => api<Reports>('/eye/reports', { query: { days } }),
  addNote: (visitId: string, text: string) => api<EyeVisit>(`/eye/visits/${visitId}/notes`, { method: 'POST', body: { text } }),
  addFeedback: (body: { patientId: string; visitId?: string; rating: number; comment?: string; source?: string }) => api<unknown>('/eye/feedback', { method: 'POST', body }),
  feedbackSummary: () => api<FeedbackSummary>('/eye/feedback/summary'),
  offers: () => api<Offer[]>('/eye/offers'),
  createOffer: (body: Partial<Offer>) => api<Offer>('/eye/offers', { method: 'POST', body }),
  updateOffer: (id: string, body: Partial<Offer>) => api<Offer>(`/eye/offers/${id}`, { method: 'PATCH', body }),
  opticalCustomers: (q?: string) => api<OpticalCustomer[]>('/eye/optical/customers', { query: { q } }),
  nursing: () => api<NursingBoard>('/eye/nursing'),
  nursingUpdate: (id: string, body: { checks?: Record<string, boolean>; vitals?: { bp?: string; pulse?: number; rbs?: number }; drop?: string; note?: string; discharge?: boolean }) => api<EyeSurgery>(`/eye/surgeries/${id}/nursing`, { method: 'PATCH', body }),
  screeningStats: () => api<ScreeningStats>('/eye/screening/stats')
};

/** Shrinks a photo in the browser (max 1280 px, JPEG) so an upload stays well under the API's 1 MB limit. */
export function compressImage(file: File, maxSide = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return reject(new Error('Choose a JPEG, PNG or WebP photo'));
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file could not be opened as a photo'));
    };
    img.src = url;
  });
}

// ---------- shared helpers ----------

export const STAGE_LABEL: Record<EyeStage, string> = {
  registered: 'Registered',
  vision: 'Vision / Refraction',
  dilation: 'Dilation',
  doctor: 'Doctor',
  counselling: 'Counselling',
  optical: 'Optical',
  billing: 'Billing',
  done: 'Done'
};

export const FLOW: EyeStage[] = ['vision', 'dilation', 'doctor', 'counselling', 'optical', 'billing', 'done'];

export const rupees = (n: number) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`;

/** +1.25 / -0.50 / 0.00, the way refraction is written. */
export const dioptre = (v: unknown) => {
  if (v === '' || v == null) return '';
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  if (!Number.isFinite(n)) return String(v);
  return n === 0 ? 'Plano' : `${n > 0 ? '+' : ''}${n.toFixed(2)}`;
};

export const minutesSince = (iso?: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000)) : 0);

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const niceDate = (day?: string) => {
  if (!day) return '';
  const d = new Date(`${day}T12:00:00`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

export const timeOf = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '');

/** "-1.50 / -0.50 × 180 add +2.00" for one eye, or "—" when nothing is written. */
export const rxLine = (e?: RefractionEye) => {
  if (!e || (e.sph === undefined && e.cyl === undefined)) return '—';
  const cyl = e.cyl !== undefined && e.cyl !== '' && Number(e.cyl) !== 0 ? ` / ${dioptre(e.cyl)} × ${e.axis ?? ''}` : ' DS';
  const add = e.add ? ` add ${dioptre(e.add)}` : '';
  return `${dioptre(e.sph) || 'Plano'}${cyl}${add}`;
};


// ---------- operations types ----------

export interface Kpi {
  value: number;
  prev: number | null;
}

export interface CommandCenter {
  date: string;
  hospital: { productName: string; hospitalName: string; tagline: string };
  kpis: { totalOp: Kpi; waitingConsultation: Kpi; investigationsPending: Kpi; surgeriesToday: Kpi; postOp: Kpi; completedToday: Kpi; appointmentsPending: Kpi };
  flow: { key: string; label: string; count: number }[];
  priorityQueue: { id: string; token: number; patientName: string; mrn: string; department: string; priority: Priority; waitMinutes: number; stage: EyeStage; queueStatus: QueueStatus }[];
  assistant: { headline: string; checks: { ok: boolean; text: string }[] };
  alerts: { level: 'critical' | 'warning' | 'info' | 'good'; title: string; detail: string; screen: string }[];
  departmentStatus: { name: string; pct: number | null }[];
  equipment: Equipment[];
  surgerySchedule: { id: string; time: string; patientName: string; procedure: string; eye: string; status: string; theatre: string }[];
  otReadiness: number | null;
  hourly: { hour: number; visits: number; surgeries: number }[];
  weekly: { date: string; visits: number; surgeries: number }[];
  highlights: { satisfactionPct: number | null; averageRating: number | null; feedbackCount: number; avgWaitMinutes: number | null; avgWaitYesterday: number | null; surgerySuccessPct: number | null; surgeries90: number };
}

export interface AiBrief {
  headline: string;
  highlights: string[];
  risks: string[];
  actions: string[];
  sample: boolean;
  model: string;
  at: string;
}

export type QueueRow = EyeVisit & { waitMinutes: number; inClinicMinutes: number; hasPendingTests: boolean };

export interface QueueData {
  rows: QueueRow[];
  counts: { all: number; consultation: number; screening: number; diagnostics: number; surgery: number; followUp: number; byPriority: Record<Priority, number>; completed: number; inConsultation: number; waitingConsultation: number; surgeriesToday: number };
  prev: { todayOp: number; waitingConsultation: number; completed: number; surgeriesToday: number };
  byDepartment: { name: string; count: number }[];
  quickInfo: { avgWaitMinutes: number | null; longestWaitMinutes: number; todayOp: number; onTimePct: number | null; targetMinutes: number };
  rooms: Room[];
}

export interface Room {
  name: string;
  type: string;
  capacity: number;
}
export interface Equipment {
  id: string;
  name: string;
  kind: string;
  room: string;
  status: 'available' | 'in-use' | 'maintenance';
}

export interface HospitalSettings {
  productName: string;
  hospitalName: string;
  tagline: string;
  address: string;
  phone: string;
  accreditation: string;
  branches: string[];
  departments: string[];
  insuranceSchemes: string[];
  rooms: Room[];
  equipment: Equipment[];
  waitTargetMinutes: number;
}

export interface StaffMember {
  id: string;
  name: string;
  role: string;
  qualification: string;
  department: string;
  room: string;
  branch: string;
  timings: string;
  active: boolean;
}

export type AppointmentStatus = 'confirmed' | 'pending' | 'cancelled' | 'completed' | 'no-show';
export interface Appointment {
  id: string;
  date: string;
  time: string;
  patientId: string | null;
  patientName: string;
  mrn: string;
  phone: string;
  age: number;
  sex: string;
  department: string;
  doctor: string;
  room: string;
  reason: string;
  source: string;
  status: AppointmentStatus;
  visitId: string | null;
  notes: string;
}
export interface AppointmentStats {
  month: string;
  perDay: Record<string, number>;
  today: number;
  tomorrow: number;
  week: number;
  walkIns: number;
  prev: { today: number; walkIns: number; completed: number };
  byStatus: Record<AppointmentStatus, number>;
  byDepartment: { name: string; count: number }[];
  upcoming: Appointment[];
}

export interface PharmacyRx {
  id: string;
  token: number;
  patientId: string;
  patientName: string;
  mrn: string;
  age: number;
  sex: string;
  doctor: string;
  examBy: string;
  stage: EyeStage;
  lines: { drop: Drop; candidates: StockItem[] }[];
}
export interface PharmacyStats {
  todaySales: number;
  todayBills: number;
  monthSales: number;
  stockValue: number;
  lowStock: StockItem[];
  expiring: StockItem[];
  topItems: { label: string; qty: number; amount: number }[];
}

export interface OpticalDashboard {
  kpis: { customers: number; monthSales: number; appointmentsToday: number; framesSold: number };
  prev: { customers: number | null; monthSales: number; framesSold: number };
  trend30: { date: string; amount: number }[];
  offers: Offer[];
  newArrivals: { id: string; name: string; brand: string; kind: string; price: number }[];
  trend: { date: string; amount: number }[];
  byCategory: { name: string; amount: number }[];
  revenueByWeek: { week: string; from: string; to: string; amount: number }[];
  topProducts: { label: string; qty: number }[];
  inventory: { kind: string; qty: number; items: number }[];
  lowStock: StockItem[];
  queue: { id: string; token: number; patientName: string; mrn: string; patientId: string; glassesRx: GlassesRx | null }[];
  appointments: Appointment[];
  readyOrders: number;
  inLab: number;
}

export interface BillingSummary {
  date: string;
  billed: number;
  collected: number;
  discount: number;
  gst: number;
  refunded: number;
  count: number;
  byMode: { mode: string; amount: number }[];
  byCategory: { name: string; amount: number }[];
  dues: { id: string; billNo: string; patientName: string; mrn: string; date: string; due: number; category: string }[];
}

export interface Reports {
  from: string;
  to: string;
  days: number;
  totals: { visits: number; newPatients: number; revenue: number; collected: number; surgeries: number; avgTurnaroundMinutes: number | null };
  daily: { date: string; newPatients: number; reviews: number; revenue: number; surgeries: number }[];
  byDepartment: { name: string; count: number }[];
  byDoctor: { name: string; count: number }[];
  topDiagnoses: { name: string; count: number }[];
  surgeriesByProcedure: { name: string; count: number }[];
  revenueByCategory: { name: string; amount: number }[];
}

export const PRIORITY_LABEL: Record<Priority, string> = { urgent: 'Urgent', high: 'High', normal: 'Normal', low: 'Low' };
export const PRIORITY_TONE: Record<Priority, string> = { urgent: 'red', high: 'orange', normal: 'blue', low: 'green' };
export const QUEUE_LABEL: Record<QueueStatus, string> = { waiting: 'Waiting', called: 'Called', 'in-progress': 'In progress', 'on-hold': 'On hold' };
/** "00:12"-style wait (hh:mm) for the queue tables. */
export const hms = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
/** +12% against yesterday, or null when there is nothing to compare with. */
export const delta = (k: Kpi) => (k.prev && k.prev > 0 ? Math.round(((k.value - k.prev) / k.prev) * 100) : null);

export interface NursingState {
  checks?: Record<string, boolean>;
  vitals?: { at: string; bp: string; pulse: number | null; rbs: number | null; by: string }[];
  drops?: { at: string; drug: string; by: string }[];
  notes?: { at: string; text: string; by: string }[];
  dischargedAt?: string;
  dischargedBy?: string;
}
export type NursingRow = EyeSurgery & {
  nursingStage: 'pre-op' | 'ready' | 'in-ot' | 'recovery' | 'discharged';
  preDone: number;
  postDone: number;
  lastVitals: { bp: string; pulse: number | null; rbs: number | null; at: string } | null;
  flags: string[];
  systemic: string[];
  phone: string;
};
export interface NursingBoard {
  date: string;
  checklists: { pre: { key: string; label: string }[]; post: { key: string; label: string }[] };
  rows: NursingRow[];
  dilation: (EyeVisit & { minutes: number })[];
  kpis: { total: number; preOp: number; ready: number; inOt: number; recovery: number; discharged: number; dilating: number };
}
export interface FeedbackSummary {
  count: number;
  satisfactionPct: number | null;
  average: number | null;
  byStars: { stars: number; count: number }[];
  recent: { rating: number; comment: string; date: string; source: string }[];
}
export interface Offer {
  id: string;
  name: string;
  appliesTo: string;
  percent: number;
  from: string;
  to: string;
  active: boolean;
}
export interface OpticalCustomer {
  patientId: string;
  name: string;
  mrn: string;
  phone: string;
  orders: number;
  purchases: number;
  spent: number;
  last: string;
  openOrders: number;
}
export interface ScreeningStats {
  today: number;
  completed: number;
  inProgress: number;
  pending: number;
  prev: { today: number; completed: number };
}
/** % change, or null when there is nothing to compare with. */
export const pctChange = (value: number, prev: number | null | undefined) => (prev && prev > 0 ? Math.round(((value - prev) / prev) * 100) : null);

/** "00:05:12" from a start time, for live waiting clocks. */
export const clockSince = (iso?: string | null) => {
  const s = iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000)) : 0;
  return `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
