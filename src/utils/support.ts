import type {
  CheckupChoiceView,
  CheckupResult,
  CheckupState,
  CheckupTab,
  SupportChannel,
  SupportContactInput,
  SupportLanguage,
  SupportHoldReason,
  SupportOwner,
  SupportPriority,
  SupportRatingBand,
  SupportShownStatus,
  SupportSkipReason,
  SupportTicketSource,
  SupportTicketState,
  SupportTicketType,
  SupportTrigger,
  SupportUpdateStatus
} from '../types';
import { indianMobile } from './er';

// The same role sets as the API (support-roles.ts). Pharmacist and lab are in none: every /support route is 403 for them.
/** The page and every read; tickets, contact and consent, check-up calls by hand and feedback. */
export const SUP_READ = ['admin', 'doctor', 'nurse', 'staff'];
/** Send now, or dismiss, a Held update. */
export const SUP_SEND = ['admin', 'staff'];
/** Mark a Needs doctor or Sent to ER check-up reviewed. */
export const SUP_REVIEW = ['admin', 'doctor'];
/** Templates & FAQs, Settings → Patient Support, and an update's full phone number. */
export const SUP_ADMIN = ['admin'];

export const canReadSupport = (role: string): boolean => SUP_READ.includes(role);
export const canSendSupport = (role: string): boolean => SUP_SEND.includes(role);
export const canReviewSupport = (role: string): boolean => SUP_REVIEW.includes(role);
export const canAdminSupport = (role: string): boolean => SUP_ADMIN.includes(role);

/** sessionStorage key for the Patient Support Agent's open tab. */
export const SUPPORT_TAB_KEY = 'mediosSupportTab';
/** sessionStorage key for the ticket the page should open once (set by "Open ticket" elsewhere). */
export const SUPPORT_TICKET_KEY = 'mediosSupportTicket';
/** sessionStorage key for the check-up call the page should open once (set by "Open check-up" elsewhere). */
export const SUPPORT_CHECKUP_KEY = 'mediosSupportCheckup';

/** Point the Patient Support Agent at Inquiries & Tickets, with one ticket open when its id is known. Storage that fails just opens the last tab. */
export function stageSupportTicket(ticketId?: string | null): void {
  try {
    sessionStorage.setItem(SUPPORT_TAB_KEY, 'tickets');
    if (ticketId) sessionStorage.setItem(SUPPORT_TICKET_KEY, ticketId);
    else sessionStorage.removeItem(SUPPORT_TICKET_KEY);
  } catch {
    // The page opens on its last tab instead.
  }
}

/** Point the Patient Support Agent at Check-up Calls, with one check-up open when its id is known. */
export function stageSupportCheckup(checkupId?: string | null): void {
  try {
    sessionStorage.setItem(SUPPORT_TAB_KEY, 'checkups');
    if (checkupId) sessionStorage.setItem(SUPPORT_CHECKUP_KEY, checkupId);
    else sessionStorage.removeItem(SUPPORT_CHECKUP_KEY);
  } catch {
    // The page opens on its last tab instead.
  }
}

/** The ticket a `support-ticket:<ticketId>:<round | urgent>` link names (an urgent alert or a clock escalation). */
export const supportLinkTicket = (link?: string | null): string | null => /^support-ticket:([a-f\d]{24})(?::|$)/.exec(link ?? '')?.[1] ?? null;
/** The check-up a `support-checkup:<checkupId>[:er | :doctor]` link names. */
export const supportLinkCheckup = (link?: string | null): string | null => /^support-checkup:([a-f\d]{24})(?::|$)/.exec(link ?? '')?.[1] ?? null;

/** The longest question, note or resolution the API takes. */
export const TEXT_MAX = 1000;

/** True while a `{detail}` token is left in a text: it must never be copied, read out or filed as an answer. */
export const hasPlaceholder = (text: string): boolean => /\{\w+\}/.test(text);
export const PLACEHOLDER_REFUSAL = 'The answer still has a {detail} in it. Fill that detail in Settings, or write the answer out by hand.';

/** In the backend's order (support-catalogue.ts). */
export const TICKET_TYPES: SupportTicketType[] = [
  'appointment',
  'billing',
  'reports',
  'admission',
  'discharge',
  'directions',
  'medicines',
  'clinical',
  'complaint',
  'other'
];
export const TICKET_TYPE_LABEL: Record<SupportTicketType, string> = {
  appointment: 'Appointment',
  billing: 'Billing',
  reports: 'Reports',
  admission: 'Admission & ward',
  discharge: 'Discharge',
  directions: 'Directions & visiting',
  medicines: 'Medicines',
  clinical: 'Clinical',
  complaint: 'Complaint',
  other: 'Other'
};

export const OWNER_LABEL: Record<SupportOwner, string> = {
  desk: 'Front desk',
  billing: 'Billing in charge',
  ward: 'Ward nurse in charge',
  clinical: 'Duty doctor',
  relations: 'Patient relations officer'
};

export const TICKET_STATE_LABEL: Record<SupportTicketState, string> = {
  open: 'Open',
  'in-progress': 'In progress',
  waiting: 'Waiting on caller',
  resolved: 'Resolved'
};
/** The status-pill colour of a shown status. */
export const SHOWN_TONE: Record<SupportShownStatus, string> = {
  Open: 'gray',
  'In progress': 'blue',
  'Waiting on caller': 'orange',
  Resolved: 'green',
  Escalated: 'red'
};

export const PRIORITY_LABEL: Record<SupportPriority, string> = { urgent: 'Urgent', normal: 'Normal' };
/** As the design's priority badges: Urgent rose (as High), Normal azure (as Medium). */
export const PRIORITY_TONE: Record<SupportPriority, string> = { urgent: 'red', normal: 'blue' };

export const CHANNEL_LABEL: Record<SupportChannel, string> = { phone: 'Phone', desk: 'Desk' };
export const SOURCE_LABEL: Record<SupportTicketSource, string> = {
  desk: 'Taken at the desk',
  'call-back': 'Call-back request',
  'call-unanswered': 'Call the agent could not answer',
  'emergency-call': 'Emergency call',
  feedback: 'Feedback'
};

export const TRIGGER_LABEL: Record<SupportTrigger, string> = {
  admitted: 'Admitted',
  transferred: 'Moved to another ward or bed',
  'procedure-booked': 'Procedure booked',
  'procedure-reminder': 'Procedure reminder',
  'procedure-done': 'Procedure done',
  'estimate-ready': 'Estimate ready',
  'bill-final': 'Final bill ready',
  'discharge-pack': 'Discharge pack',
  'followup-booked': 'Follow-up booked',
  'followup-reminder': 'Follow-up reminder'
};

/** A waiting update reads "Waiting for <time>" with its `sendAt`; a skipped one "Skipped: <reason>". */
export const UPDATE_STATUS_LABEL: Record<SupportUpdateStatus, string> = {
  waiting: 'Waiting',
  held: 'Held',
  sample: 'Sample · not sent',
  sent: 'Sent',
  failed: 'Failed',
  skipped: 'Skipped'
};
export const UPDATE_STATUS_TONE: Record<SupportUpdateStatus, string> = {
  waiting: 'blue',
  held: 'orange',
  sample: 'purple',
  sent: 'green',
  failed: 'red',
  skipped: 'gray'
};
export const SKIP_REASON_LABEL: Record<SupportSkipReason, string> = {
  'no-consent': 'No consent',
  'no-phone': 'No phone number',
  'do-not-contact': 'Do not contact',
  deceased: 'Deceased',
  'messaging-off': 'Messaging is off',
  'trigger-off': 'Switched off',
  stale: 'Too old',
  superseded: 'No longer current',
  dismissed: 'Dismissed'
};
export const HOLD_REASON_LABEL: Record<SupportHoldReason, string> = {
  'missing-detail': 'A detail is missing',
  'no-template': 'No approved text',
  'auto-off': 'Automatic sending is off'
};

export const CHECKUP_TAB_LABEL: Record<CheckupTab, string> = {
  'to-do': 'To do',
  'needs-doctor': 'Needs doctor',
  'sent-to-er': 'Sent to ER',
  done: 'Done',
  'not-reached': 'Not reached',
  'coming-up': 'Coming up'
};
export const CHECKUP_STATE_LABEL: Record<CheckupState, string> = {
  scheduled: 'Coming up',
  due: 'To do',
  calling: 'Calling',
  completed: 'Completed',
  'not-reached': 'Not reached',
  skipped: 'Skipped'
};
export const CHECKUP_RESULT_LABEL: Record<CheckupResult, string> = { fine: 'Fine', 'needs-doctor': 'Needs doctor', 'sent-to-er': 'Sent to ER' };

/** Good (4–5), Neutral (3), Poor (1–2); an average between takes the band below it reaches (3.5 is Neutral). */
export const ratingBand = (n: number): SupportRatingBand => (n >= 4 ? 'Good' : n >= 3 ? 'Neutral' : 'Poor');
export const BAND_TONE: Record<SupportRatingBand, string> = { Good: 'green', Neutral: 'orange', Poor: 'red' };

/** Every skip and hold reason, for the updates filter (a status is chosen separately). */
export const UPDATE_REASONS: (SupportSkipReason | SupportHoldReason)[] = [
  'missing-detail',
  'no-template',
  'auto-off',
  'no-consent',
  'no-phone',
  'do-not-contact',
  'deceased',
  'messaging-off',
  'trigger-off',
  'stale',
  'superseded',
  'dismissed'
];
export const UPDATE_REASON_LABEL: Record<SupportSkipReason | SupportHoldReason, string> = { ...SKIP_REASON_LABEL, ...HOLD_REASON_LABEL };
export const TRIGGERS = Object.keys(TRIGGER_LABEL) as SupportTrigger[];

/** A check-up question as the detail view sends it. */
export interface CheckupQuestionView {
  key: string;
  en: string;
  ta: string;
  text: string;
  choices: CheckupChoiceView[];
}

const yesNo = (shortNo: string, taShortNo: string): CheckupChoiceView[] => [
  { key: 'yes', en: 'Yes', ta: 'ஆம்', text: '', level: 'ok', short: null },
  { key: 'no', en: 'No, or not sure', ta: taShortNo, text: '', level: 'worrying', short: shortNo }
];

/**
 * The two questions only the cardiac list asks (support-catalogue.ts). A check-up's detail carries only its own list, so a
 * caller who switches a general check-up to the cardiac list gets these two added after "symptoms".
 */
export const CARDIAC_EXTRA_QUESTIONS: CheckupQuestionView[] = [
  {
    key: 'antiplatelets',
    en: 'Are you taking both blood thinners every day?',
    ta: 'இரண்டு ரத்தம் மெலிதாக்கும் மருந்துகளையும் தினமும் எடுத்துக்கொள்கிறீர்களா?',
    text: '',
    choices: yesNo('Not taking both blood thinners', 'இல்லை, அல்லது உறுதியாகத் தெரியவில்லை')
  },
  {
    key: 'exertion',
    en: 'Any chest pain or breathlessness when walking?',
    ta: 'நடக்கும்போது நெஞ்சு வலி அல்லது மூச்சுத்திணறல் ஏதேனும் உள்ளதா?',
    text: '',
    choices: [
      { key: 'no', en: 'No', ta: 'இல்லை', text: '', level: 'ok', short: null },
      { key: 'walking', en: 'Yes, when walking', ta: 'ஆம், நடக்கும்போது', text: '', level: 'worrying', short: 'Chest pain on walking' },
      { key: 'rest', en: 'Yes, even at rest', ta: 'ஆம், ஓய்விலும் உள்ளது', text: '', level: 'emergency', short: 'Chest pain at rest' }
    ]
  }
];
/** The questions only the cardiac list asks. */
export const CARDIAC_ONLY_KEYS = CARDIAC_EXTRA_QUESTIONS.map((q) => q.key);

/** Which check-up tab a check-up belongs to (the lists of GET /support/checkups). */
export function checkupTabOf(c: { state: CheckupState; result: CheckupResult | null; reviewed: boolean }): CheckupTab {
  if (c.state === 'scheduled') return 'coming-up';
  if (c.state === 'due' || c.state === 'calling') return 'to-do';
  if (c.state === 'not-reached') return 'not-reached';
  if (c.state === 'completed' && !c.reviewed && c.result === 'needs-doctor') return 'needs-doctor';
  if (c.state === 'completed' && !c.reviewed && c.result === 'sent-to-er') return 'sent-to-er';
  return 'done';
}

/** The template groups of Templates & FAQs, in the order shown; a key belongs to the first group whose test it passes. */
export const TEMPLATE_GROUPS: { id: string; title: string; feeds: string; test(key: string, trigger: SupportTrigger | null): boolean }[] = [
  { id: 'updates', title: 'Family updates', feeds: '', test: (_k, trigger) => trigger !== null },
  { id: 'prep', title: 'Preparation instructions', feeds: 'Preparation instructions in procedure updates', test: (k) => k.startsWith('prep:') },
  { id: 'signs', title: 'Warning signs', feeds: 'Warning signs in the discharge pack', test: (k) => k.startsWith('signs:') },
  { id: 'emergency', title: 'Emergency line', feeds: 'The emergency line in a check-up call', test: (k) => k === 'emergency-line' }
];

export const LANGUAGE_LABEL: Record<SupportLanguage, string> = { en: 'English', ta: 'Tamil' };
export const CONSENT_MESSAGES_LABEL = 'Send updates about this patient by message';
export const CONSENT_CALLS_LABEL = 'Allow the automatic check-up call after going home';
export const MAX_CONTACTS = 5;

/** What Add Patient and Fill in details ask for: a language, one family contact and the two consent ticks. */
export interface SupportContactDraft {
  language: SupportLanguage;
  name: string;
  relation: string;
  phone: string;
  /** Updates go to the family contact, not the patient. */
  toContact: boolean;
  messages: boolean;
  calls: boolean;
}
export const EMPTY_CONTACT_DRAFT: SupportContactDraft = { language: 'en', name: '', relation: '', phone: '', toContact: false, messages: false, calls: false };

const hasContactPerson = (d: SupportContactDraft): boolean => !!(d.name.trim() || d.relation.trim() || d.phone.trim());
/** True when anything beyond the defaults was given: only then is the contact route called. */
export const contactDraftTouched = (d: SupportContactDraft): boolean => d.language !== 'en' || hasContactPerson(d) || d.messages || d.calls;
/** The server's words for a family contact's phone that is not an Indian mobile number. */
export const contactPhoneProblem = (name: string): string => `Enter a 10-digit mobile number for ${name.trim()}.`;
/** A contact's phone as the server keeps it: the ten digits when it is a mobile number, else as typed (the server refuses it). */
export const contactPhone = (phone: string): string => indianMobile(phone) ?? phone.trim();
/**
 * A family contact needs all three of name, relation and phone, and the phone must be a mobile number, checked here the
 * way the server checks it so the patient is never saved without the contact; none is fine.
 */
export const contactDraftProblem = (d: SupportContactDraft): string | null => {
  if (!hasContactPerson(d)) return null;
  if (!(d.name.trim() && d.relation.trim() && d.phone.trim())) return 'A family contact needs a name, a relation and a phone number.';
  return indianMobile(d.phone) ? null : contactPhoneProblem(d.name);
};
/** The body for PUT /support/patients/:id/contact. A new contact chosen as the recipient is index 0. */
export const contactDraftInput = (d: SupportContactDraft, via: 'desk' | 'ward'): SupportContactInput => ({
  preferredLanguage: d.language,
  ...(hasContactPerson(d) && {
    contacts: [{ name: d.name.trim(), relation: d.relation.trim(), phone: contactPhone(d.phone) }],
    ...(d.toContact && { updatesToIndex: 0 })
  }),
  consent: { messages: d.messages, calls: d.calls },
  via
});
/** Nurses record consent from the ward; everyone else from the desk. */
export const contactVia = (role: string): 'desk' | 'ward' => (role === 'nurse' ? 'ward' : 'desk');
