// The early-warning score as the server works it out (NEWS2 on what the ward records), so the vitals form can show
// what a reading will mean before it is saved. The server stays the authority: the board shows its own result.

export interface WarningPreview {
  score: number;
  status: 'stable' | 'watch' | 'critical';
  flags: string[];
}

const tempC = (t: number) => (t > 45 ? ((t - 32) * 5) / 9 : t);

export function previewWarning(v: { bpSystolic?: number; heartRate?: number; temperature?: number; spo2?: number; respiratoryRate?: number }): WarningPreview {
  const flags: string[] = [];
  let score = 0;
  let red = false;
  const add = (points: number, text: string) => {
    if (points <= 0) return;
    score += points;
    if (points === 3) red = true;
    flags.push(text);
  };
  if (v.respiratoryRate) {
    const rr = v.respiratoryRate;
    add(rr <= 8 ? 3 : rr <= 11 ? 1 : rr <= 20 ? 0 : rr <= 24 ? 2 : 3, `Respiration ${rr <= 11 ? 'low' : 'high'}`);
  }
  if (v.spo2) add(v.spo2 <= 91 ? 3 : v.spo2 <= 93 ? 2 : v.spo2 <= 95 ? 1 : 0, 'SpO₂ low');
  if (v.bpSystolic) {
    const s = v.bpSystolic;
    add(s <= 90 ? 3 : s <= 100 ? 2 : s <= 110 ? 1 : s <= 219 ? 0 : 3, s >= 220 ? 'BP very high' : 'BP low');
  }
  if (v.heartRate) {
    const h = v.heartRate;
    add(h <= 40 ? 3 : h <= 50 ? 1 : h <= 90 ? 0 : h <= 110 ? 1 : h <= 130 ? 2 : 3, h <= 50 ? 'HR low' : 'HR high');
  }
  if (v.temperature) {
    const c = tempC(v.temperature);
    add(c <= 35 ? 3 : c <= 36 ? 1 : c <= 38 ? 0 : c <= 39 ? 1 : 2, c <= 36 ? 'Temperature low' : 'Fever');
  }
  return { score, status: score >= 7 ? 'critical' : score >= 5 || red ? 'watch' : 'stable', flags };
}

export const NOTE_TYPES = [
  { id: 'general', label: 'General nursing note' },
  { id: 'assessment', label: 'Assessment note' },
  { id: 'medication', label: 'Medication note' },
  { id: 'io', label: 'Intake / output note' },
  { id: 'wound', label: 'Wound care note' },
  { id: 'procedure', label: 'Procedure note' },
  { id: 'critical', label: 'Critical note' }
] as const;

export const NOTE_TYPE_LABEL: Record<string, string> = Object.fromEntries(NOTE_TYPES.map((t) => [t.id, t.label.replace(/ note$/, '')]));

/** Quick templates for the note box: text a nurse edits before saving. */
export const NOTE_TEMPLATES: { label: string; type: string; text: string; tags: string[] }[] = [
  { label: 'Routine round', type: 'general', text: 'Patient comfortable. No complaints. Vitals stable. Continue current treatment.', tags: ['Routine'] },
  { label: 'Medication given', type: 'medication', text: 'Medication given as charted. No adverse reaction observed.', tags: ['Medication'] },
  { label: 'Pain assessment', type: 'assessment', text: 'Pain score __/10 at __. Analgesic given as charted; reassess in 1 hour.', tags: ['Assessment', 'Pain'] },
  { label: 'Fall risk', type: 'assessment', text: 'Fall risk assessed: bed in low position, side rails up, call bell within reach.', tags: ['Safety'] },
  { label: 'Wound dressing', type: 'wound', text: 'Wound dressed with aseptic technique. Site clean, no discharge or redness.', tags: ['Wound care'] },
  { label: 'Doctor informed', type: 'assessment', text: 'Doctor informed about __. Advised: __.', tags: ['Escalation'] },
  { label: 'IV site check', type: 'procedure', text: 'IV cannula site checked: patent, no swelling or redness. Dressing intact.', tags: ['IV'] }
];

export const TASK_KINDS = [
  { id: 'vitals', label: 'Vitals check' },
  { id: 'medication', label: 'Medication' },
  { id: 'iv', label: 'IV line / fluids' },
  { id: 'sample', label: 'Sample collection' },
  { id: 'dressing', label: 'Wound dressing' },
  { id: 'assessment', label: 'Assessment' },
  { id: 'hygiene', label: 'Hygiene / personal care' },
  { id: 'mobility', label: 'Mobility / position change' },
  { id: 'other', label: 'Other' }
] as const;

export const REQUEST_TYPES = [
  { id: 'bathroom', label: 'Bathroom assistance' },
  { id: 'water', label: 'Water please' },
  { id: 'food', label: 'Food request' },
  { id: 'pain', label: 'Pain / discomfort' },
  { id: 'bed-adjustment', label: 'Bed adjustment' },
  { id: 'medication', label: 'Medication query' },
  { id: 'call-bell', label: 'Call bell (general)' },
  { id: 'other', label: 'Other' }
] as const;

export const INTAKE_KINDS = [
  { id: 'oral', label: 'Oral fluids' },
  { id: 'iv', label: 'IV fluids' },
  { id: 'ng-feed', label: 'NG feed' },
  { id: 'blood', label: 'Blood / products' },
  { id: 'other', label: 'Other' }
] as const;

export const OUTPUT_KINDS = [
  { id: 'urine', label: 'Urine' },
  { id: 'drain', label: 'Drain' },
  { id: 'vomit', label: 'Vomit' },
  { id: 'stool', label: 'Stool' },
  { id: 'ng-aspirate', label: 'NG aspirate' },
  { id: 'other', label: 'Other' }
] as const;

export const IO_LABEL: Record<string, string> = Object.fromEntries([...INTAKE_KINDS, ...OUTPUT_KINDS].map((k) => [k.id, k.label]));

/** A datetime-local value for now. */
export const localNow = (offsetMin = 0) => {
  const d = new Date(Date.now() + offsetMin * 60_000);
  d.setSeconds(0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
