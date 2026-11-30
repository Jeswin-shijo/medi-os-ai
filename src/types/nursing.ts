// The nurse workstation's data, as /api/nursing sends it. Times are ISO strings.

export type WardStatus = 'stable' | 'watch' | 'critical';
export type NursePriority = 'urgent' | 'high' | 'normal' | 'low';
export type TaskTiming = 'overdue' | 'due-now' | 'due-soon' | 'upcoming' | 'later';

export interface NurseWard {
  code: string;
  name: string;
  shortName: string;
  floor: number;
  patients: number;
}

export interface VitalsPoint {
  id: string;
  at: string;
  bpSystolic: number;
  bpDiastolic: number;
  heartRate: number;
  temperature?: number;
  spo2?: number;
  respiratoryRate?: number;
  recordedBy: string;
  notes: string;
}

export interface NursePatientCard {
  uhid: string;
  patientId: string;
  admissionId: string;
  name: string;
  age: number | null;
  gender: string;
  avatar: string;
  bloodGroup: string;
  allergies: string[];
  conditions: string[];
  bedLabel: string;
  bedShort: string;
  wardCode: string;
  wardName: string;
  doctor: string;
  department: string;
  reason: string;
  admittedAt: string;
  expectedStayDays: number;
  status: WardStatus;
  score: number | null;
  flags: string[];
  latest: VitalsPoint | null;
  vitalsDueAt: string;
}

export interface NursePatientRow extends NursePatientCard {
  statusLabel: string;
  nextTask: { title: string; detail: string; dueAt: string; timing: TaskTiming; source: string } | null;
  openTasks: number;
}

export interface NursePatientsBoard {
  patients: NursePatientRow[];
  counts: { total: number; stable: number; watch: number; critical: number };
}

export type DoseState = 'given' | 'skipped' | 'held' | 'due' | 'overdue' | 'upcoming' | 'pending' | 'prn';

export interface DoseRow {
  key: string;
  medicationId: string;
  uhid: string;
  patientName: string;
  bedShort: string;
  wardCode: string;
  medicine: string;
  brand: string;
  dose: string;
  route: string;
  frequency: string;
  frequencyText: string;
  instructions: string;
  indication: string;
  slot?: string;
  sos: boolean;
  state: DoseState;
  allergyClash: string | null;
  recorded?: { outcome: string; by: string; at: string; reason: string; note: string };
  givenToday?: { at: string; by: string }[];
  nextSlot?: string;
}

export interface MarBoard {
  doses: DoseRow[];
  counts: { today: number; given: number; pending: number; overdue: number; notGiven: number; allergyBlocks: number };
}

export interface WardTask {
  id: string;
  source: 'task' | 'vitals' | 'dose' | 'sample';
  uhid: string;
  patientName: string;
  bedShort: string;
  wardCode: string;
  age: number | null;
  gender: string;
  kind: string;
  title: string;
  detail: string;
  priority: NursePriority;
  dueAt: string;
  timing: TaskTiming;
  status: 'pending' | 'in-progress' | 'completed' | 'cancelled';
  notes: string;
  action: 'record-vitals' | 'administer' | 'collect-sample' | 'complete';
  doseKey?: string;
  sampleNumber?: string;
  startedAt?: string;
  completedAt?: string;
  completedBy?: string;
  createdBy?: string;
  snoozeCount?: number;
}

export interface TasksBoard {
  tasks: WardTask[];
  counts: {
    total: number;
    completed: number;
    completedBreakdown: { tasks: number; doses: number; vitals: number; samples: number; total: number };
    pending: number;
    overdue: number;
  };
}

export type QueueBucket = 'immediate' | 'overdue' | 'due-soon' | 'upcoming';

export interface QueueItem extends WardTask {
  bucket: QueueBucket;
  reason: string;
}

export interface PriorityBoard {
  items: QueueItem[];
  counts: { immediate: number; overdue: number; dueSoon: number; upcoming: number; completedToday: number };
}

export interface PatientDetail {
  patient: NursePatientCard;
  trend: VitalsPoint[];
  doses: DoseRow[];
  tasks: WardTask[];
  io: { intake: number; output: number; balance: number };
  notes: { id: string; type: string; text: string; by: string; at: string; important: boolean }[];
}

export interface VitalsRow extends NursePatientCard {
  previous: VitalsPoint | null;
  series: VitalsPoint[];
  overdue: boolean;
}

export interface VitalsBoard {
  rows: VitalsRow[];
  alerts: { uhid: string; name: string; bedShort: string; text: string; at: string; status: WardStatus }[];
  counts: { monitored: number; alerts: number; watch: number; stable: number; overdue: number };
}

export interface IoRow {
  uhid: string;
  name: string;
  bedShort: string;
  wardCode: string;
  age: number | null;
  gender: string;
  status: WardStatus;
  intake: number;
  output: number;
  balance: number;
  trend: 'positive' | 'negative' | 'balanced';
  byKind: { intake: Record<string, number>; output: Record<string, number> };
  entries: number;
  lastAt: string | null;
  intakeGoal: number;
  urineGoal: number;
}

export type IoRange = 'today' | '24h' | '48h' | '7d';

export interface IoBoard {
  range: IoRange;
  since: string;
  rows: IoRow[];
  chosen: string | null;
  series: { at: string; intake: number; output: number }[];
  recent: { id: string; direction: 'intake' | 'output'; kind: string; volumeMl: number; at: string; by: string; byId: string; note: string }[];
  totals: { intake: number; output: number };
}

export interface NursingNote {
  id: string;
  uhid: string;
  patientName: string;
  type: string;
  text: string;
  tags: string[];
  important: boolean;
  by: string;
  byId: string;
  at: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
}

export interface NotesBoard {
  notes: NursingNote[];
  counts: { total: number; today: number; pendingReview: number; critical: number };
}

export interface PatientRequestRow {
  id: string;
  uhid: string;
  patientName: string;
  age: number | null;
  gender: string;
  wardName: string;
  bedShort: string;
  type: string;
  typeLabel: string;
  priority: NursePriority;
  status: 'pending' | 'in-progress' | 'resolved';
  note: string;
  via: string;
  assignedTo: string | null;
  raisedAt: string;
  respondedAt: string | null;
  resolvedAt: string | null;
  timeline: { at: string; text: string; by: string }[];
}

export interface RequestsBoard {
  requests: PatientRequestRow[];
  counts: { total: number; open: number; urgent: number; inProgress: number; resolvedToday: number; avgResponseMin: number | null };
}

export interface LabRow {
  lineId: string;
  requestId: string;
  requestNumber: string;
  uhid: string;
  patientName: string;
  age: number | null;
  gender: string;
  bedShort: string;
  wardName: string;
  test: string;
  category: string;
  priority: 'stat' | 'urgent' | 'routine';
  orderedBy: string;
  orderedAt: string;
  sampleNumber: string | null;
  sampleStatus: string | null;
  tube: string | null;
  sampleTime: string;
  sampleTimeKind: 'collected' | 'due';
  tatDueAt: string;
  stage: 'pending' | 'scheduled' | 'collected' | 'processing' | 'completed';
  delayed: boolean;
  critical: boolean;
  results: { param: string; value: string; unit: string; flag: string; critical: boolean }[];
  steps: { key: string; label: string; at: string | null; done: boolean }[];
  events: { at: string; text: string }[];
}

export interface LabBoard {
  rows: LabRow[];
  counts: { total: number; pending: number; completed: number; delayed: number };
}

export interface HandoverItem {
  text: string;
  done: boolean;
}

export interface HandoverBoard {
  shift: { key: string; label: string; hours: string; start: string; end: string };
  next: { key: string; label: string; hours: string };
  ward: string;
  rows: {
    uhid: string;
    name: string;
    age: number | null;
    gender: string;
    bedShort: string;
    wardName: string;
    status: WardStatus;
    statusLabel: string;
    points: string[];
    openTasks: number;
    reviewed: boolean;
  }[];
  pendingTasks: { id: string; title: string; detail: string; patientName: string; bedShort: string; dueAt: string; timing: TaskTiming; priority: NursePriority }[];
  alerts: { uhid: string; name: string; text: string; at: string }[];
  updates: { at: string; text: string }[];
  highlights: { admissions: number; dosesGiven: number; notes: number; requestsResolved: number; closeMonitoring: number };
  counts: { patients: number; pendingTasks: number; critical: number; alerts: number };
  suggestedActions: string[];
  draft: {
    status: 'draft' | 'completed';
    summary: string;
    actions: HandoverItem[];
    questions: HandoverItem[];
    reviewed: string[];
    givenBy: string | null;
    receivedBy: string;
    completedAt: string | null;
    updatedAt: string | null;
  };
  progress: number;
}

export interface HandoverHistoryRow {
  key: string;
  shift: string;
  ward: string;
  shiftStart: string;
  givenBy: string;
  receivedBy: string;
  completedAt: string | null;
  summary: string;
  patients: number;
}

export interface SupplyRow {
  id: string;
  code: string;
  name: string;
  category: string;
  unit: string;
  stock: number;
  minLevel: number;
  status: 'in-stock' | 'low' | 'critical';
  updatedAt: string | null;
}

export interface EquipmentRow {
  id: string;
  code: string;
  name: string;
  type: string;
  location: string;
  status: 'available' | 'in-use' | 'maintenance' | 'out-of-service';
  assignedUhid: string;
  assignedName: string;
  issue: string;
  lastServiceAt: string | null;
  nextServiceAt: string | null;
  serviceDue: boolean;
  statusSince: string | null;
  statusBy: string;
}

export interface SupplyRequestRow {
  id: string;
  number: string;
  status: 'requested' | 'received' | 'cancelled';
  lines: { item: string; name: string; qty: number }[];
  note: string;
  by: string;
  at: string;
  closedBy: string | null;
  closedAt: string | null;
}

export interface SupplySuggestion {
  id: string;
  name: string;
  unit: string;
  stock: number;
  minLevel: number;
  usedThisWeek: number;
  daysLeft: number | null;
  reorder: number;
  reason: string;
}

export interface SuppliesBoard {
  inventory: SupplyRow[];
  equipment: EquipmentRow[];
  alerts: { kind: string; severity: 'critical' | 'warning' | 'info'; text: string; at: string }[];
  trend: { day: string; stock: number; minLevel: number }[];
  requests: SupplyRequestRow[];
  suggestions: SupplySuggestion[];
  counts: {
    totalItems: number;
    inStock: number;
    lowStock: number;
    outOfService: number;
    equipment: { total: number; available: number; inUse: number; maintenance: number; outOfService: number };
  };
}

export interface SupplyItemHistory {
  item: { id: string; name: string; unit: string; stock: number; minLevel: number; category: string; code: string };
  moves: { kind: string; change: number; balance: number; note: string; by: string; at: string }[];
}

export interface NurseDashboard {
  shift: { key: string; label: string; hours: string; end: string };
  counts: {
    patients: number;
    critical: number;
    watch: number;
    immediate: number;
    overdue: number;
    dueSoon: number;
    completedToday: number;
    dosesDue: number;
    dosesOverdue: number;
    dosesGiven: number;
    openRequests: number;
    urgentRequests: number;
    notesToReview: number;
    lowStock: number;
    equipmentDown: number;
  };
  queue: QueueItem[];
  patients: NursePatientRow[];
  requests: PatientRequestRow[];
  supplyAlerts: SuppliesBoard['alerts'];
}

export interface VitalsInput {
  uhid: string;
  bpSystolic: number;
  bpDiastolic: number;
  heartRate: number;
  temperature?: number;
  spo2?: number;
  respiratoryRate?: number;
  notes?: string;
}
