import { api } from './api';
import type {
  HandoverBoard,
  HandoverHistoryRow,
  HandoverItem,
  IoBoard,
  IoRange,
  LabBoard,
  MarBoard,
  NotesBoard,
  NurseDashboard,
  NursePatientsBoard,
  NursePriority,
  NurseWard,
  PatientDetail,
  PriorityBoard,
  RequestsBoard,
  SuppliesBoard,
  SupplyItemHistory,
  TasksBoard,
  VitalsBoard,
  VitalsInput
} from '../types/nursing';

const enc = encodeURIComponent;
const w = (ward: string) => ({ ward: ward || undefined });

// The nurse workstation: one method per route under /api/nursing. `ward` is a ward code, or '' for every ward.
export const nursingService = {
  wards: () => api<NurseWard[]>('/nursing/wards'),
  dashboard: (ward: string) => api<NurseDashboard>('/nursing/dashboard', { query: w(ward) }),
  patients: (ward: string) => api<NursePatientsBoard>('/nursing/patients', { query: w(ward) }),
  patient: (uhid: string) => api<PatientDetail>(`/nursing/patients/${enc(uhid)}`),
  priority: (ward: string) => api<PriorityBoard>('/nursing/priority', { query: w(ward) }),
  tasks: (ward: string) => api<TasksBoard>('/nursing/tasks', { query: w(ward) }),
  mar: (ward: string) => api<MarBoard>('/nursing/mar', { query: w(ward) }),
  vitals: (ward: string, hours: number) => api<VitalsBoard>('/nursing/vitals', { query: { ...w(ward), hours } }),
  io: (ward: string, range: IoRange, uhid?: string) => api<IoBoard>('/nursing/io', { query: { ...w(ward), range, uhid } }),
  notes: (ward: string, q: { uhid?: string; type?: string; range?: string }) => api<NotesBoard>('/nursing/notes', { query: { ...w(ward), ...q } }),
  requests: (ward: string) => api<RequestsBoard>('/nursing/requests', { query: w(ward) }),
  lab: (ward: string) => api<LabBoard>('/nursing/lab', { query: w(ward) }),
  handover: (ward: string) => api<HandoverBoard>('/nursing/handover', { query: w(ward) }),
  handoverHistory: (ward: string) => api<HandoverHistoryRow[]>('/nursing/handover/history', { query: w(ward) }),
  supplies: () => api<SuppliesBoard>('/nursing/supplies'),
  supplyItem: (id: string) => api<SupplyItemHistory>(`/nursing/supplies/items/${enc(id)}`),

  recordVitals: (body: VitalsInput) => api<{ id: string; status: string }>('/nursing/vitals', { method: 'POST', body }),
  administer: (body: { medicationId: string; slot?: string; outcome: 'given' | 'skipped' | 'held'; reason?: string; note?: string }) =>
    api<{ ok: true }>('/nursing/mar/administer', { method: 'POST', body }),
  createTask: (body: { uhid: string; title: string; detail?: string; kind: string; priority: NursePriority; dueAt: string }) =>
    api<{ id: string }>('/nursing/tasks', { method: 'POST', body }),
  taskAction: (id: string, body: { action: 'start' | 'complete' | 'snooze' | 'cancel' | 'reopen'; notes?: string; minutes?: number }) =>
    api<{ ok: true }>(`/nursing/tasks/${enc(id)}`, { method: 'PATCH', body }),
  addIo: (body: { uhid: string; direction: 'intake' | 'output'; kind: string; volumeMl: number; at?: string; note?: string }) =>
    api<{ id: string }>('/nursing/io', { method: 'POST', body }),
  removeIo: (id: string) => api<{ ok: true }>(`/nursing/io/${enc(id)}`, { method: 'DELETE' }),
  addNote: (body: { uhid: string; type: string; text: string; tags?: string[]; important?: boolean }) => api<{ id: string }>('/nursing/notes', { method: 'POST', body }),
  reviewNote: (id: string) => api<{ ok: true }>(`/nursing/notes/${enc(id)}/review`, { method: 'POST' }),
  raiseRequest: (body: { uhid: string; type: string; priority?: NursePriority; via?: string; note?: string }) => api<{ id: string }>('/nursing/requests', { method: 'POST', body }),
  requestAction: (id: string, body: { action: 'respond' | 'resolve' | 'note' | 'escalate'; note?: string }) =>
    api<{ ok: true }>(`/nursing/requests/${enc(id)}`, { method: 'PATCH', body }),
  notifyLab: (lineId: string, note?: string) => api<{ ok: true }>('/nursing/lab/notify', { method: 'POST', body: { lineId, note } }),
  collectSample: (sampleNumber: string) => api<{ ok: true }>('/lab/samples/collect', { method: 'POST', body: { sampleNumber } }),
  saveHandover: (body: { ward?: string; summary?: string; actions?: HandoverItem[]; questions?: HandoverItem[]; reviewed?: string[] }) =>
    api<HandoverBoard>('/nursing/handover', { method: 'PATCH', body: { ...body, ward: body.ward || undefined } }),
  completeHandover: (ward: string, receivedBy: string) =>
    api<HandoverBoard>('/nursing/handover/complete', { method: 'POST', body: { ward: ward || undefined, receivedBy } }),
  moveStock: (id: string, body: { kind: 'use' | 'restock' | 'count'; qty: number; note?: string }) =>
    api<{ stock: number; status: string }>(`/nursing/supplies/items/${enc(id)}/move`, { method: 'POST', body }),
  requestSupplies: (body: { lines: { item: string; qty: number }[]; note?: string }) => api<{ id: string; number: string }>('/nursing/supplies/requests', { method: 'POST', body }),
  supplyRequestAction: (id: string, action: 'receive' | 'cancel') => api<{ ok: true }>(`/nursing/supplies/requests/${enc(id)}`, { method: 'PATCH', body: { action } }),
  equipmentStatus: (id: string, body: { status: string; uhid?: string; issue?: string }) => api<{ ok: true }>(`/nursing/equipment/${enc(id)}/status`, { method: 'PATCH', body }),
  equipmentServiced: (id: string, nextInDays?: number) => api<{ ok: true }>(`/nursing/equipment/${enc(id)}/serviced`, { method: 'POST', body: { nextInDays } })
};
