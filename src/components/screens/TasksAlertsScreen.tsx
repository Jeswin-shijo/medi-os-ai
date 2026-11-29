import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { TaskAlertItem } from '../../types';
import { labAgentService, revenueService, schedulingService, taskService } from '../../services';
import { errorMessage } from '../../services/api';
import { useLoader } from '../../hooks/useLoader';
import { useEscalationAck } from '../../hooks/useEscalationAck';
import { ScreenHeader } from '../common/ScreenHeader';
import { AiSparkle } from '../common/icons';
import { AckDialog } from '../lab/LabCritical';
import { LAB_TAB_KEY, canAckLab, canReadLab } from '../../utils/lab';
import type { LabCriticalRow } from '../../types';
import { QueryAnswerDialog } from '../pharmacy/QueryAnswerDialog';
import { SCHEDULING_TAB_KEY, canClinicalScheduling, canReadScheduling } from '../../utils/scheduling';
import { canReadRevenue, stageRevenueBill } from '../../utils/revenue';
import { PHARMACY_TAB_KEY, canOrderPharmacy, canReadPharmacy } from '../../utils/pharmacy';
import { canReadDischarge, dischargeLinkOrder, dischargeLinkPlan } from '../../utils/discharge';
import { canReadSupport, stageSupportCheckup, stageSupportTicket, supportLinkCheckup, supportLinkTicket } from '../../utils/support';
import { useOpenDischarge } from '../discharge/useOpenDischarge';
import {
  createLucideIcon,
  Plus,
  Search,
  Funnel,
  CalendarDays,
  LayoutList,
  SquareKanban,
  ClipboardList,
  TriangleAlert,
  Clock,
  FlaskConical,
  ImageIcon,
  Eye,
  Phone,
  Pill,
  FileText,
  Siren,
  Server,
  EllipsisVertical,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Heart,
  CalendarCheck,
  Triangle,
  CirclePlus,
  Bell,
  UsersRound,
  CircleCheck,
  type LucideIcon
} from 'lucide-react';
import { tableMin } from '../../utils/layout';
import { ADMIT_ROLES } from '../../utils/beds';

/** Lungs glyph for the chest X-ray alert (not in Lucide). */
const Lungs = createLucideIcon('lungs', [
  ['path', { d: 'M12 4v7', key: 't' }],
  ['path', { d: 'M12 11l-2.5 2.5M12 11l2.5 2.5', key: 'b' }],
  ['path', { d: 'M9 7.5C6.5 7.5 5 12 5 15.5 5 18 6 19 7.5 19S10 18 10 16v-5', key: 'l' }],
  ['path', { d: 'M15 7.5c2.5 0 4 4.5 4 8 0 2.5-1 3.5-2.5 3.5S14 18 14 16v-5', key: 'r' }]
]);

/** Solid red tile with a white lungs glyph (design's "Chest X-Ray abnormal" icon). */
const XRayAlertIcon: React.FC<{ size?: number }> = ({ size = 18 }) => (
  <span style={{ width: size, height: size, borderRadius: 6, backgroundColor: 'var(--red-rose)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
    <Lungs size={size - 4} color="#ffffff" strokeWidth={2.2} />
  </span>
);

/** Column widths (px) measured on the design's 857px-wide table. */
const COL_WIDTHS = [37, 38, 156, 113, 129, 78, 126, 103, 77];

const TABS = ['All', 'My Tasks', 'Follow-ups', 'Lab Alerts', 'Imaging Alerts', 'Medication Alerts', 'System Alerts'] as const;

type TaskType = TaskAlertItem['type'];

/** Row icon + colour per task type (as drawn in the design). */
const TYPE_ICON: Record<TaskType, { icon: LucideIcon; color: string }> = {
  'Lab Alert': { icon: TriangleAlert, color: 'var(--red-rose)' },
  'Follow-up': { icon: Phone, color: 'var(--blue-text)' },
  Medication: { icon: Pill, color: 'var(--blue-text)' },
  'Imaging Alert': { icon: ImageIcon, color: 'var(--blue-text)' },
  'Patient Communication': { icon: Phone, color: 'var(--green-emerald)' },
  Documentation: { icon: FileText, color: 'var(--blue-text)' },
  'Preventive Care': { icon: Siren, color: 'var(--red-rose)' },
  'Medication Alert': { icon: TriangleAlert, color: 'var(--orange-amber)' },
  System: { icon: Server, color: 'var(--text-secondary)' }
};

const TYPE_PILL: Record<TaskType, string> = {
  'Lab Alert': 'red',
  'Imaging Alert': 'red',
  'Medication Alert': 'red',
  'Follow-up': 'blue',
  Medication: 'blue',
  Documentation: 'blue',
  'Patient Communication': 'blue',
  System: 'blue',
  'Preventive Care': 'green'
};

const PRIORITY_PILL = { High: 'high', Medium: 'medium', Low: 'green' } as const;
const STATUS_PILL = { Pending: 'pending', Scheduled: 'green', 'In Progress': 'in-progress', Completed: 'completed' } as const;

/** Primary row action shown before the ⋮ menu (eye / calendar / phone), by task type. */
const rowActionKind = (t: TaskAlertItem): 'schedule' | 'call' | undefined =>
  t.type === 'Patient Communication' ? 'call' : t.type === 'Follow-up' || t.type === 'Preventive Care' ? 'schedule' : undefined;

const isOpen = (t: TaskAlertItem) => t.status !== 'Completed';

/** A Lab critical-result alert. It closes only when the result is acknowledged on the Lab page, so check this before `escalation`: an escalated critical takes over the line's own alert. */
const isLabLine = (t: TaskAlertItem) => !!t.link?.startsWith('lab-line:');
/** A pharmacy query alert. It closes only when the doctor answers the query, so it has no tick box and no plain Acknowledge. */
const isPharmacyLine = (t: TaskAlertItem) => !!t.link?.startsWith('pharmacy-line:');
/** A Coordinator escalation that closes with the plain Acknowledge (never a lab-critical one). */
/** A scheduling consult page: Accept (while paged), Seen (once accepted) and Open in Scheduling; it has no checkbox. */
const isSchedulingConsult = (t: TaskAlertItem) => !!t.link?.startsWith('scheduling-consult:');

/** A Revenue deposit, top-up, final-bill or refund task. It closes only when the money event happens (paid, met, settled), so it has no tick box and no plain Acknowledge. */
const isRevenueLink = (t: TaskAlertItem) => !!t.link?.startsWith('revenue-bill:') || !!t.link?.startsWith('revenue-refund:');

/**
 * A Discharge alert: the morning reminder (`discharge-plan:<planId>:reminder`) or an order's clock escalation
 * (`discharge-order:<orderId>[:summary]`). It closes on the Discharge page, so it has no tick box and no plain
 * Acknowledge. The Left-without-discharge escalation carries no `discharge-` link: it stays a plain escalation.
 */
const isDischargeLink = (t: TaskAlertItem) => !!t.link?.startsWith('discharge-');

/**
 * A Patient Support alert: an urgent ticket or a clock escalation (`support-ticket:<ticketId>:urgent | <round>`) or a
 * check-up call (`support-checkup:<checkupId>[:er | :doctor]`). It closes on the Patient Support page, so it has no tick
 * box and no plain Acknowledge.
 */
const isSupportLink = (t: TaskAlertItem) => !!t.link?.startsWith('support-');

const plainEscalation = (t: TaskAlertItem) => !!t.escalation && !isLabLine(t) && !isPharmacyLine(t) && !isSchedulingConsult(t) && !isRevenueLink(t) && !isDischargeLink(t) && !isSupportLink(t);

const KPIS = [
  { tab: 'My Tasks', tint: 'sky', tile: 'var(--blue-light)', icon: ClipboardList, iconColor: 'var(--blue-text)', label: 'Pending Tasks', subColor: 'var(--text-secondary)' },
  { tab: 'Critical', tint: 'red', tile: 'var(--red-light)', icon: TriangleAlert, iconColor: 'var(--red-rose)', valueColor: 'var(--red-dark)', label: 'Critical Alerts', labelWeight: 600, subColor: 'var(--red-dark)' },
  { tab: 'Follow-ups', tint: 'orange', tile: 'var(--orange-light)', icon: Clock, iconColor: 'var(--orange-amber)', label: 'Follow-ups Due', subColor: 'var(--orange-dark)' },
  { tab: 'Lab Alerts', tint: 'green', tile: 'var(--green-light)', icon: FlaskConical, iconColor: 'var(--green-emerald)', label: 'Lab Results Pending', subColor: 'var(--green-dark)' },
  { tab: 'Imaging Alerts', tint: 'purple', tile: 'var(--purple-light)', icon: ImageIcon, iconColor: 'var(--purple-ai)', label: 'Imaging Results', subColor: 'var(--purple-dark)' }
] as const;

const CRITICAL_META: Record<string, { icon: LucideIcon | React.FC<{ size?: number }>; fill?: boolean; badgeBg: string; badgeColor: string }> = {
  Lab: { icon: TriangleAlert, badgeBg: 'var(--red-light)', badgeColor: 'var(--red-dark)' },
  Imaging: { icon: XRayAlertIcon, badgeBg: 'color-mix(in srgb, var(--pink-accent) 15%, var(--bg-card))', badgeColor: 'var(--pink-accent)' },
  Medication: { icon: TriangleAlert, badgeBg: 'var(--orange-light)', badgeColor: 'var(--orange-dark)' },
  Vitals: { icon: Heart, fill: true, badgeBg: 'var(--blue-light)', badgeColor: 'var(--blue-text)' }
};

type ReminderKind = 'lab' | 'follow-up' | 'imaging' | 'diabetes' | 'call';
const reminderKind = (t: TaskAlertItem): ReminderKind =>
  t.type === 'Lab Alert' ? 'lab' : t.type === 'Follow-up' ? 'follow-up' : t.type === 'Imaging Alert' ? 'imaging' : t.type === 'Patient Communication' ? 'call' : 'diabetes';
/** Badge used for a critical alert in the side panel. */
const criticalBadge = (t: TaskAlertItem) =>
  t.type === 'Imaging Alert' ? 'Imaging' : t.type === 'Medication' || t.type === 'Medication Alert' ? 'Medication' : t.type === 'Lab Alert' ? 'Lab' : 'Vitals';

const REMINDER_ICON: Record<ReminderKind, { icon: LucideIcon; color: string }> = {
  lab: { icon: CalendarCheck, color: 'var(--blue-text)' },
  'follow-up': { icon: Phone, color: 'var(--blue-text)' },
  imaging: { icon: ImageIcon, color: 'var(--blue-text)' },
  diabetes: { icon: Triangle, color: 'var(--text-primary)' },
  call: { icon: Phone, color: 'var(--green-emerald)' }
};

// Design proportions at 1536px; narrower windows get fewer columns (scoped CSS).
const LAYOUT_CSS = `
.ta-kpis { display: grid; gap: var(--gap); grid-template-columns: minmax(0, 225fr) minmax(0, 225fr) minmax(0, 225fr) minmax(0, 256fr) minmax(0, 291fr); }
.ta-main { display: grid; gap: var(--gap); margin-top: 5px; grid-template-columns: minmax(0, 879fr) minmax(0, 396fr); }
.ta-right { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
@media (max-width: 1480px) { .ta-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 1400px) {
  .ta-main { grid-template-columns: minmax(0, 1fr); }
  .ta-right { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 1024px) { .ta-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 700px) { .ta-right { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 480px) { .ta-kpis .stat-icon-wrapper { display: none; } }
.ta-kpis > * { min-width: 0; }
`;

const cell: React.CSSProperties = { padding: '0 4px', borderBottom: '1px solid var(--border-subtle)', verticalAlign: 'middle' };
const headCell: React.CSSProperties = { padding: '0 4px', height: 30, fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', textAlign: 'left', whiteSpace: 'nowrap', background: 'var(--bg-body)', borderBottom: 'none' };
const line1: React.CSSProperties = { fontSize: 12, fontWeight: 500, color: 'var(--text-primary)', lineHeight: 1.4 };
const line2: React.CSSProperties = { fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.4, whiteSpace: 'nowrap' };
const pill: React.CSSProperties = { fontSize: 11, height: 22, padding: '0 8px', border: '1px solid var(--border-subtle)' };
const checkbox: React.CSSProperties = { width: 15, height: 15, accentColor: 'var(--blue-primary)', cursor: 'pointer', verticalAlign: 'middle' };
const ctrlBtn: React.CSSProperties = { height: 33, padding: '0 16px', fontWeight: 400 };

export const TasksAlertsScreen: React.FC = () => {
  const { showToast, setOpenAlertCount, openBedRequest, setActiveScreen, user } = useApp();
  // Pharmacy and lab have no bed pages, so their alerts never offer "Open request".
  const canOpenRequests = ADMIT_ROLES.includes(user?.role ?? '');
  const [tasks, setTasksState] = useState<TaskAlertItem[]>([]);
  const criticalOpen = (list: TaskAlertItem[]) => list.filter((t) => t.category === 'Critical' && t.status !== 'Completed').length;
  const setTasks = (list: TaskAlertItem[]) => {
    setTasksState(list);
    setOpenAlertCount(criticalOpen(list));
  };
  const { loading } = useLoader(() => taskService.getTasks(), setTasks, []);
  const replaceTasks = (updated: TaskAlertItem[]) => {
    const byId = new Map(updated.map((t) => [t.id, t]));
    setTasks(tasks.map((t) => byId.get(t.id) ?? t));
  };
  const [activeTab, setActiveTab] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [doneSuggestions, setDoneSuggestions] = useState<Set<string>>(() => new Set());
  const [view, setView] = useState<'list' | 'board'>('list');
  const [todayOnly, setTodayOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [priorityFilter, setPriorityFilter] = useState<'All' | TaskAlertItem['priority']>('All');
  const [statusFilter, setStatusFilter] = useState<'All' | TaskAlertItem['status']>('All');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const toggleTask = async (id: string) => {
    try {
      replaceTasks([await taskService.toggleTaskStatus(id)]);
      showToast('Task status updated');
    } catch (err) {
      showToast(`Task not updated: ${errorMessage(err)}`, 'error');
    }
  };

  const { acking, ackErrors, acknowledge } = useEscalationAck(async () => setTasks(await taskService.getTasks()));
  // A lab-line alert: Acknowledge (admin, doctor) opens the Lab Agent's own acknowledge dialog; other Lab roles go to the Lab Agent's Critical tab.
  const canAckResults = canAckLab(user?.role ?? '');
  const canOpenLab = canReadLab(user?.role ?? '');
  const [labAck, setLabAck] = useState<LabCriticalRow | null>(null);
  const [labAckBusy, setLabAckBusy] = useState<string | null>(null);
  const openLabAck = async (task: TaskAlertItem) => {
    setLabAckBusy(task.id);
    try {
      const lineId = task.link!.slice('lab-line:'.length);
      const row = (await labAgentService.critical()).find((c) => c.lineId === lineId && !c.ackAt);
      if (row) setLabAck(row);
      else {
        showToast('This result was already acknowledged.', 'info');
        setTasks(await taskService.getTasks());
      }
    } catch (err) {
      showToast(`Could not open the result: ${errorMessage(err)}`, 'error');
    } finally {
      setLabAckBusy(null);
    }
  };
  const openLabAgent = () => {
    try {
      sessionStorage.setItem(LAB_TAB_KEY, 'critical');
    } catch {
      // The Lab Agent opens on its last tab instead.
    }
    setActiveScreen('lab-agent');
  };
  const labAction = (task: TaskAlertItem) =>
    task.status === 'Completed' ? null : canAckResults ? (
      <button type="button" className="btn-outline-blue cs-ack" style={{ height: 30, padding: '0 12px' }} disabled={labAckBusy === task.id} aria-label={`Acknowledge the critical result: ${task.title}`} onClick={() => void openLabAck(task)}>
        {labAckBusy === task.id ? 'Opening…' : 'Acknowledge'}
      </button>
    ) : canOpenLab ? (
      <button type="button" className="text-link" style={{ fontSize: 12, whiteSpace: 'nowrap' }} onClick={openLabAgent}>
        Open in Lab Agent
      </button>
    ) : null;
  // A pharmacy-line alert: Answer (admin, doctor) opens the query dialog in place; other Pharmacy roles go to the Queries tab.
  const canAnswer = canOrderPharmacy(user?.role ?? '');
  const canOpenPharmacy = canReadPharmacy(user?.role ?? '');
  const [answerLine, setAnswerLine] = useState<string | null>(null);
  const openPharmacyAgent = () => {
    try {
      sessionStorage.setItem(PHARMACY_TAB_KEY, 'queries');
    } catch {
      // The Pharmacy Agent opens on its last tab instead.
    }
    setActiveScreen('pharmacy-agent');
  };
  const pharmacyAction = (task: TaskAlertItem) =>
    task.status === 'Completed' ? null : canAnswer ? (
      <button type="button" className="btn-outline-blue cs-ack" style={{ height: 30, padding: '0 12px' }} aria-label={`Answer the pharmacy query: ${task.title}`} onClick={() => setAnswerLine(task.link!.slice('pharmacy-line:'.length))}>
        Answer
      </button>
    ) : canOpenPharmacy ? (
      <button type="button" className="text-link" style={{ fontSize: 12, whiteSpace: 'nowrap' }} onClick={openPharmacyAgent}>
        Open in Pharmacy Agent
      </button>
    ) : null;
  // A revenue alert (deposit, top-up, final bill, refund): "Open bill" for the desk (admin, front desk); nobody ticks it off.
  const canOpenBill = canReadRevenue(user?.role ?? '');
  const [openingBill, setOpeningBill] = useState<string | null>(null);
  const openBill = async (task: TaskAlertItem) => {
    const link = task.link ?? '';
    let billId = /^revenue-bill:([a-f\d]{24}):/.exec(link)?.[1] ?? null;
    setOpeningBill(task.id);
    try {
      if (!billId) {
        // A refund task points at the refund; the Revenue overview knows which bill it belongs to.
        const ov = await revenueService.overview();
        billId = ov.needsAction.find((r) => r.need === 'refund' && r.title === task.title)?.billId ?? null;
      }
    } catch {
      // The Running bills tab opens without a bill chosen.
    }
    stageRevenueBill(billId);
    setOpeningBill(null);
    setActiveScreen('revenue-agent');
  };
  const billAction = (task: TaskAlertItem) =>
    task.status === 'Completed' || !canOpenBill ? null : (
      <button type="button" className="text-link" style={{ fontSize: 12, whiteSpace: 'nowrap' }} disabled={openingBill === task.id} aria-label={`Open the bill: ${task.title}`} onClick={() => void openBill(task)}>
        Open bill
      </button>
    );
  // A discharge alert: "Open discharge" for the Discharge roles, on the plan's checklist when the link names it (the
  // reminder), or on the checklist of the order's row (a clock escalation; the Overview alone once the order is no
  // longer in the queue); nobody ticks it off.
  const canOpenDischarge = canReadDischarge(user?.role ?? '');
  const openDischarge = useOpenDischarge();
  const dischargeAction = (task: TaskAlertItem) =>
    task.status === 'Completed' || !canOpenDischarge ? null : (
      <button type="button" className="text-link" style={{ fontSize: 12, whiteSpace: 'nowrap' }} aria-label={`Open discharge: ${task.title}`} onClick={() => openDischarge(dischargeLinkPlan(task.link), dischargeLinkOrder(task.link))}>
        Open discharge
      </button>
    );
  // A Patient Support alert: "Open ticket" or "Open check-up" for the roles that can read the page; nobody ticks it off.
  const canOpenSupport = canReadSupport(user?.role ?? '');
  const supportAction = (task: TaskAlertItem) => {
    if (task.status === 'Completed' || !canOpenSupport) return null;
    const ticketId = supportLinkTicket(task.link);
    const checkupId = supportLinkCheckup(task.link);
    if (!ticketId && !checkupId) return null;
    return (
      <button
        type="button"
        className="text-link"
        style={{ fontSize: 12, whiteSpace: 'nowrap' }}
        aria-label={`${ticketId ? 'Open ticket' : 'Open check-up'}: ${task.title}`}
        onClick={() => {
          if (ticketId) stageSupportTicket(ticketId);
          else stageSupportCheckup(checkupId);
          setActiveScreen('patient-support-agent');
        }}
      >
        {ticketId ? 'Open ticket' : 'Open check-up'}
      </button>
    );
  };
  // A scheduling-consult alert: Accept (admin, doctor) calls the consult route; others open the Consults tab.
  const canAccept = canClinicalScheduling(user?.role ?? '');
  const canOpenScheduling = canReadScheduling(user?.role ?? '');
  const [accepting, setAccepting] = useState<string | null>(null);
  const [acceptErrors, setAcceptErrors] = useState<Record<string, string>>({});
  // Each open consult's status (paged or accepted), so Accept shows only while a consult is still paged and Seen only after it is accepted.
  const [consultStatus, setConsultStatus] = useState<Record<string, string>>({});
  const loadConsultStatus = async () => {
    try {
      const list = await schedulingService.consults('open');
      setConsultStatus(Object.fromEntries(list.map((c) => [c.id, c.status])));
    } catch {
      // Without it the buttons stay hidden and Open in Scheduling remains.
    }
  };
  const consultKey = tasks.filter((t) => isSchedulingConsult(t) && t.status !== 'Completed').map((t) => t.link).join('|');
  useEffect(() => {
    if (!consultKey || !canOpenScheduling) return;
    let alive = true;
    schedulingService
      .consults('open')
      .then((list) => alive && setConsultStatus(Object.fromEntries(list.map((c) => [c.id, c.status]))))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [consultKey, canOpenScheduling]);
  const runConsult = async (task: TaskAlertItem, kind: 'accept' | 'seen') => {
    if (accepting) return;
    setAccepting(`${kind}-${task.id}`);
    setAcceptErrors((m) => {
      const { [task.id]: _gone, ...rest } = m;
      return rest;
    });
    const id = task.link!.slice('scheduling-consult:'.length);
    try {
      await (kind === 'accept' ? schedulingService.acceptConsult(id) : schedulingService.seenConsult(id));
      showToast(kind === 'accept' ? 'Consult accepted' : 'Consult marked seen');
      setTasks(await taskService.getTasks());
      await loadConsultStatus();
    } catch (err) {
      setAcceptErrors((m) => ({ ...m, [task.id]: errorMessage(err) }));
      void loadConsultStatus();
    } finally {
      setAccepting(null);
    }
  };
  const openScheduling = () => {
    try {
      sessionStorage.setItem(SCHEDULING_TAB_KEY, 'consults');
    } catch {
      // The Scheduling Agent opens on its last tab instead.
    }
    setActiveScreen('scheduling-agent');
  };
  const consultAction = (task: TaskAlertItem) => {
    if (task.status === 'Completed') return null;
    const status = consultStatus[task.link!.slice('scheduling-consult:'.length)];
    return (
      <>
        <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {canAccept && status === 'paged' && (
            <button type="button" className="btn-outline-blue cs-ack" style={{ height: 30, padding: '0 12px' }} disabled={accepting !== null} aria-label={`Accept the consult: ${task.title}`} onClick={() => void runConsult(task, 'accept')}>
              {accepting === `accept-${task.id}` ? 'Accepting…' : 'Accept'}
            </button>
          )}
          {canAccept && status === 'accepted' && (
            <button type="button" className="btn-outline-blue cs-ack" style={{ height: 30, padding: '0 12px' }} disabled={accepting !== null} aria-label={`Mark the consult seen: ${task.title}`} onClick={() => void runConsult(task, 'seen')}>
              {accepting === `seen-${task.id}` ? 'Saving…' : 'Seen'}
            </button>
          )}
          {canOpenScheduling && (
            <button type="button" className="text-link" style={{ fontSize: 12, whiteSpace: 'nowrap' }} onClick={openScheduling}>
              Open in Scheduling
            </button>
          )}
        </span>
        {acceptErrors[task.id] && (
          <span className="cs-ack-err" role="alert">
            {acceptErrors[task.id]}
          </span>
        )}
      </>
    );
  };
  const escalationLine = (task: TaskAlertItem) =>
    task.escalation ? (
      <>
        <span className="cs-esc">
          Step {task.escalation.step + 1}: {task.escalation.titleLabel} · {task.escalation.holderNames.join(', ') || 'No one on duty'}
        </span>
        {ackErrors[task.id] && (
          <span className="cs-ack-err" role="alert">
            {ackErrors[task.id]}
          </span>
        )}
      </>
    ) : null;
  const ackButton = (task: TaskAlertItem) =>
    task.status === 'Completed' ? null : (
      <button type="button" className="btn-outline-blue cs-ack" style={{ height: 30, padding: '0 12px' }} disabled={acking === task.id} onClick={() => void acknowledge(task)}>
        {acking === task.id ? 'Acknowledging…' : 'Acknowledge'}
      </button>
    );

  const toggleSuggestion = (text: string) =>
    setDoneSuggestions((prev) => {
      const next = new Set(prev);
      if (next.has(text)) next.delete(text);
      else next.add(text);
      return next;
    });

  // Panels and KPI tiles computed from the task list.
  const open = tasks.filter(isOpen);
  const criticalAlerts = open.filter((t) => t.category === 'Critical');
  const dueToday = open.filter((t) => t.dueDateTime.startsWith('Today'));
  const countOpen = (type: TaskAlertItem['type']) => open.filter((t) => t.type === type).length;
  const kpiValues: Record<string, { value: number; sub: string }> = {
    'My Tasks': { value: open.length, sub: `${open.filter((t) => t.priority === 'High').length} high priority` },
    Critical: { value: criticalAlerts.length, sub: criticalAlerts.length ? 'Requires attention' : 'None open' },
    'Follow-ups': { value: countOpen('Follow-up'), sub: `${dueToday.filter((t) => t.type === 'Follow-up').length} due today` },
    'Lab Alerts': { value: countOpen('Lab Alert'), sub: 'Review reports' },
    'Imaging Alerts': { value: countOpen('Imaging Alert'), sub: 'Unread reports' }
  };
  const suggestions = [
    criticalAlerts.length && `Review ${criticalAlerts.length} open critical alert${criticalAlerts.length === 1 ? '' : 's'}`,
    countOpen('Lab Alert') && `Follow up on ${countOpen('Lab Alert')} pending lab alert${countOpen('Lab Alert') === 1 ? '' : 's'}`,
    countOpen('Imaging Alert') && `Review ${countOpen('Imaging Alert')} imaging report${countOpen('Imaging Alert') === 1 ? '' : 's'}`,
    countOpen('Follow-up') && `Schedule ${countOpen('Follow-up')} follow-up${countOpen('Follow-up') === 1 ? '' : 's'}`,
    (countOpen('Medication') + countOpen('Medication Alert')) && 'Resolve open medication alerts'
  ].filter((x): x is string => typeof x === 'string');

  const selectTab = (tab: string) => {
    setActiveTab(tab);
    setPage(1);
  };

  const q = search.toLowerCase();
  // Open escalations are pinned first; everything else keeps the server's order (newest first).
  const openEscalation = (t: TaskAlertItem) => (!!t.escalation || isLabLine(t) || isPharmacyLine(t) || isSchedulingConsult(t) || isRevenueLink(t) || isDischargeLink(t) || isSupportLink(t)) && t.status !== 'Completed';
  const pinned = [...tasks.filter(openEscalation), ...tasks.filter((t) => !openEscalation(t))];
  const filteredTasks = pinned.filter((t) => {
    if (q && !t.title.toLowerCase().includes(q) && !t.patientName.toLowerCase().includes(q)) return false;
    if (todayOnly && !t.dueDateTime.startsWith('Today')) return false;
    if (priorityFilter !== 'All' && t.priority !== priorityFilter) return false;
    if (statusFilter !== 'All' && t.status !== statusFilter) return false;
    switch (activeTab) {
      case 'My Tasks':
        return t.status === 'Pending' || t.status === 'In Progress';
      case 'Critical':
        return t.priority === 'High';
      case 'Follow-ups':
        return t.type === 'Follow-up';
      case 'Lab Alerts':
        return t.type === 'Lab Alert';
      case 'Imaging Alerts':
        return t.type === 'Imaging Alert';
      case 'Medication Alerts':
        return t.type === 'Medication' || t.type === 'Medication Alert';
      case 'System Alerts':
        return t.category === 'System';
      default:
        return true;
    }
  });

  const pageCount = Math.max(1, Math.ceil(filteredTasks.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageTasks = filteredTasks.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  // Escalation alerts close only through Acknowledge (their toggle returns 409), so the bulk toggle skips them.
  const toggleable = pageTasks.filter((t) => !t.escalation && !isLabLine(t) && !isPharmacyLine(t) && !isSchedulingConsult(t) && !isRevenueLink(t) && !isDischargeLink(t) && !isSupportLink(t));
  const allPageDone = toggleable.length > 0 && toggleable.every((t) => t.status === 'Completed');

  const toggleAllOnPage = async () => {
    const status: TaskAlertItem['status'] = allPageDone ? 'Pending' : 'Completed';
    const targets = toggleable.filter((t) => t.status !== status);
    try {
      replaceTasks(await Promise.all(targets.map((t) => taskService.updateStatus(t.id, status))));
      showToast(allPageDone ? 'Tasks marked as pending' : `${targets.length} tasks marked complete`);
    } catch (err) {
      showToast(`Tasks not updated: ${errorMessage(err)}`, 'error');
    }
  };

  const renderDue = (due: string) => {
    if (due.startsWith('Today ')) {
      return (
        <>
          <div style={line1}>Today</div>
          <div style={{ ...line2, color: 'var(--text-primary)' }}>{due.slice(6)}</div>
        </>
      );
    }
    return <div style={line1}>{due}</div>;
  };

  const requestId = (task: TaskAlertItem) =>
    canOpenRequests && task.link?.startsWith('bed-request:') ? task.link.slice('bed-request:'.length) : null;

  const rowAction = (task: TaskAlertItem) => {
    const id = requestId(task);
    if (id)
      return (
        <button type="button" className="text-link" style={{ fontSize: 12, whiteSpace: 'nowrap' }} onClick={() => openBedRequest(id)}>
          Open request
        </button>
      );
    const kind = rowActionKind(task);
    const Icon = kind === 'schedule' ? CalendarDays : kind === 'call' ? Phone : Eye;
    const msg = kind === 'schedule' ? `Reschedule: ${task.title}` : kind === 'call' ? `Calling ${task.patientName}...` : `Viewing task: ${task.title}`;
    return (
      <button style={{ color: 'var(--blue-text)', display: 'inline-flex', padding: 2 }} aria-label={kind ?? 'view'} onClick={() => showToast(msg, 'info')}>
        <Icon size={18} />
      </button>
    );
  };

  const pageBtn = (active = false): React.CSSProperties => ({
    width: 29,
    height: 31,
    borderRadius: 6,
    border: `1px solid ${active ? 'var(--blue-text)' : 'var(--border-strong)'}`,
    background: active ? 'var(--blue-light)' : 'var(--bg-card)',
    color: active ? 'var(--blue-text)' : 'var(--text-primary)',
    fontSize: 13,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center'
  });

  return (
    <div className="page-scroll-body" style={{ paddingTop: 4, paddingBottom: 22 }}>
      <style>{LAYOUT_CSS}</style>
      <ScreenHeader
        title="Tasks & Alerts"
        subtitle="Stay on top of your clinical tasks, patient follow-ups and important alerts"
        actions={
          <button className="btn-primary" style={{ height: 38, padding: '0 22px 0 20px', gap: 10 }} onClick={() => showToast('Task creation form is not built yet', 'info')}>
            <Plus size={19} />
            <span>New Task</span>
          </button>
        }
      />

      {/* Tabs + view controls */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px 12px', marginTop: -6, borderBottom: '1px solid var(--border-color)', background: 'color-mix(in srgb, var(--bg-card) 45%, transparent)', borderRadius: '8px 8px 0 0' }}>
        <div style={{ display: 'flex', alignItems: 'stretch', overflowX: 'auto', scrollbarWidth: 'none', flex: '1 1 340px', minWidth: 0 }}>
          {TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                onClick={() => selectTab(tab)}
                style={{
                  height: 44,
                  minWidth: tab === 'All' ? 70 : undefined,
                  padding: '0 20px',
                  fontSize: 13.5,
                  fontWeight: active ? 500 : 400,
                  color: active ? 'var(--blue-text)' : 'var(--text-primary)',
                  whiteSpace: 'nowrap',
                  boxShadow: active ? 'inset 0 -3px 0 var(--blue-text)' : 'none',
                  background: active ? 'var(--bg-card)' : 'transparent',
                  borderRadius: '8px 8px 0 0'
                }}
              >
                {tab}
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 11, padding: '0 6px 6px', marginLeft: 'auto' }}>
          <button
            className="btn-outline-blue"
            style={{ ...ctrlBtn, width: 90, backgroundColor: showFilters ? 'var(--blue-light)' : undefined }}
            onClick={() => setShowFilters((v) => !v)}
          >
            <Funnel size={15} />
            <span>Filters</span>
          </button>
          <button
            className="btn-outline-blue"
            style={{ ...ctrlBtn, width: 90, backgroundColor: todayOnly ? 'var(--blue-light)' : undefined }}
            onClick={() => {
              setTodayOnly((v) => !v);
              setPage(1);
            }}
          >
            <CalendarDays size={15} />
            <span>Today</span>
          </button>
          <div style={{ display: 'flex', marginLeft: 10, border: '1px solid var(--blue-border)', borderRadius: 6, overflow: 'hidden', background: 'var(--bg-card)' }}>
            {(
              [
                { id: 'list', label: 'List', icon: LayoutList },
                { id: 'board', label: 'Board', icon: SquareKanban }
              ] as const
            ).map((v) => {
              const active = view === v.id;
              const Icon = v.icon;
              return (
                <button
                  key={v.id}
                  onClick={() => setView(v.id)}
                  style={{
                    width: 86,
                    height: 31,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    fontSize: 13,
                    background: active ? 'var(--blue-primary)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-primary)'
                  }}
                >
                  {active && <Icon size={15} />}
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* KPI cards */}
      <div className="ta-kpis">
        {KPIS.map((k) => {
          const Icon = k.icon;
          return (
            <button
              key={k.label}
              className={`stat-card-item tint-${k.tint}`}
              style={{ padding: '15px 14px', alignItems: 'flex-start', gap: 16, textAlign: 'left', height: 105 }}
              onClick={() => selectTab(k.tab)}
            >
              <div className="stat-icon-wrapper" style={{ width: 48, height: 48, backgroundColor: k.tile, color: k.iconColor }}>
                <Icon size={26} strokeWidth={2.2} />
              </div>
              <div className="stat-data-box" style={{ whiteSpace: 'nowrap' }}>
                <span className="stat-number" style={{ fontSize: 25, lineHeight: 1.2, marginTop: 0, color: 'valueColor' in k ? k.valueColor : undefined }}>
                  {loading ? '–' : kpiValues[k.tab].value}
                </span>
                <span style={{ fontSize: 14, fontWeight: 'labelWeight' in k ? k.labelWeight : 500, color: 'var(--text-primary)', marginTop: 2 }}>{k.label}</span>
                <span style={{ fontSize: 12, color: k.subColor, marginTop: 2 }}>{kpiValues[k.tab].sub}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main: table | right column */}
      <div className="ta-main">
        {/* Tasks table */}
        <div className="medios-card" style={{ padding: '10px 10px 10px 10px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '0 2px 12px 2px' }}>
            <h3 className="card-title">Tasks &amp; Alerts ({tasks.length})</h3>
            <div style={{ display: 'flex', width: 318, height: 32, border: '1px solid var(--border-strong)', borderRadius: 6, overflow: 'hidden', background: 'var(--bg-card)' }}>
              <input
                type="text"
                placeholder="Search tasks, patients..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                style={{ flex: 1, minWidth: 0, border: 'none', outline: 'none', padding: '0 10px', fontSize: 12, background: 'transparent' }}
              />
              <span style={{ width: 32, borderLeft: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-primary)' }}>
                <Search size={15} />
              </span>
            </div>
          </div>

          {showFilters && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 2px 10px', fontSize: 'var(--fs-sm)' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Priority</span>
              <select className="form-select" style={{ width: 120, height: 30, fontSize: 12 }} value={priorityFilter} onChange={(e) => { setPriorityFilter(e.target.value as typeof priorityFilter); setPage(1); }}>
                {['All', 'High', 'Medium', 'Low'].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              <span style={{ color: 'var(--text-secondary)', marginLeft: 6 }}>Status</span>
              <select className="form-select" style={{ width: 130, height: 30, fontSize: 12 }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as typeof statusFilter); setPage(1); }}>
                {['All', 'Pending', 'Scheduled', 'In Progress', 'Completed'].map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </select>
              <button className="text-link" style={{ marginLeft: 'auto' }} onClick={() => { setPriorityFilter('All'); setStatusFilter('All'); setTodayOnly(false); }}>
                Clear filters
              </button>
            </div>
          )}

          {view === 'list' ? (
            <div className="table-scroll" style={tableMin(760)}>
              <table className="medios-table" style={{ tableLayout: 'fixed' }}>
                <colgroup>
                  {COL_WIDTHS.map((w, i) => (
                    <col key={i} style={{ width: `${((w / 857) * 100).toFixed(2)}%` }} />
                  ))}
                </colgroup>
                <thead>
                  <tr>
                    <th style={{ ...headCell, paddingLeft: 8, borderRadius: '6px 0 0 6px' }}>
                      <input type="checkbox" style={checkbox} checked={allPageDone} onChange={toggleAllOnPage} aria-label="Toggle all on page" />
                    </th>
                    <th style={headCell} />
                    <th style={headCell}>Task / Alert</th>
                    <th style={headCell}>Patient</th>
                    <th style={headCell}>Type</th>
                    <th style={headCell}>Priority</th>
                    <th style={headCell}>Due Date / Time</th>
                    <th style={headCell}>Status</th>
                    <th style={{ ...headCell, borderRadius: '0 6px 6px 0' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageTasks.map((task) => {
                    const isDone = task.status === 'Completed';
                    const meta = TYPE_ICON[task.type];
                    const TypeIcon = meta.icon;
                    return (
                      <tr key={task.id} style={{ height: 54, opacity: isDone ? 0.6 : 1 }}>
                        <td style={{ ...cell, paddingLeft: 8 }}>
                          {task.escalation || isLabLine(task) || isPharmacyLine(task) || isSchedulingConsult(task) || isRevenueLink(task) || isDischargeLink(task) || isSupportLink(task) ? null : <input type="checkbox" style={checkbox} checked={isDone} onChange={() => toggleTask(task.id)} aria-label={`Mark ${task.title} complete`} />}
                        </td>
                        <td style={{ ...cell, paddingLeft: 8 }}>
                          <TypeIcon size={19} color={meta.color} style={{ display: 'block' }} />
                        </td>
                        <td style={cell}>
                          <div style={{ ...line1, textDecoration: isDone ? 'line-through' : 'none' }}>{task.title}</div>
                          {task.subtitle && <div style={{ ...line2, overflow: 'hidden', textOverflow: 'ellipsis' }}>{task.subtitle}</div>}
                          {escalationLine(task)}
                          {plainEscalation(task) && <div style={{ marginTop: 6 }}>{ackButton(task)}</div>}
                          {isLabLine(task) && <div style={{ marginTop: 6 }}>{labAction(task)}</div>}
                          {isPharmacyLine(task) && <div style={{ marginTop: 6 }}>{pharmacyAction(task)}</div>}
                          {isSchedulingConsult(task) && <div style={{ marginTop: 6 }}>{consultAction(task)}</div>}
                          {isRevenueLink(task) && <div style={{ marginTop: 6 }}>{billAction(task)}</div>}
                          {isDischargeLink(task) && <div style={{ marginTop: 6 }}>{dischargeAction(task)}</div>}
                          {isSupportLink(task) && <div style={{ marginTop: 6 }}>{supportAction(task)}</div>}
                        </td>
                        <td style={cell}>
                          <div style={line1}>{task.patientName}</div>
                          <div style={line2}>{task.uhid}</div>
                        </td>
                        <td style={cell}>
                          <span
                            className={`status-pill ${TYPE_PILL[task.type]}`}
                            style={task.type.length > 16 ? { ...pill, fontSize: 10.5, padding: '0 5px', letterSpacing: '-0.2px' } : pill}
                          >
                            {task.type}
                          </span>
                        </td>
                        <td style={cell}>
                          <span className={`status-pill ${PRIORITY_PILL[task.priority]}`} style={pill}>
                            {task.priority}
                          </span>
                        </td>
                        <td style={cell}>{renderDue(task.dueDateTime)}</td>
                        <td style={cell}>
                          <span className={`status-pill ${STATUS_PILL[task.status]}`} style={pill}>
                            {task.status}
                          </span>
                        </td>
                        <td style={cell}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 22, paddingLeft: 6 }}>
                            {isLabLine(task) || isPharmacyLine(task) || isSchedulingConsult(task) || isRevenueLink(task) || isDischargeLink(task) || isSupportLink(task) || (plainEscalation(task) && !requestId(task)) ? null : rowAction(task)}
                            <button style={{ color: 'var(--text-primary)', display: 'inline-flex', padding: 2 }} aria-label="More actions" onClick={() => showToast(`More actions for "${task.title}"`, 'info')}>
                              <EllipsisVertical size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {pageTasks.length === 0 && (
                    <tr>
                      <td colSpan={9} style={{ ...cell, height: 80, textAlign: 'center', color: 'var(--text-muted)' }}>
                        No tasks match the current filters
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="cols-4" style={{ gap: 10, flex: 1, minHeight: 0 }}>
              {(['Pending', 'Scheduled', 'In Progress', 'Completed'] as const).map((status) => {
                const col = pageTasks.filter((t) => t.status === status);
                return (
                  <div key={status} style={{ background: 'var(--bg-body)', borderRadius: 8, padding: 8, display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '2px 4px' }}>
                      <span style={{ fontSize: 12.5, fontWeight: 600 }}>{status}</span>
                      <span className={`status-pill ${STATUS_PILL[status]}`} style={pill}>
                        {col.length}
                      </span>
                    </div>
                    {col.map((task) => {
                      const meta = TYPE_ICON[task.type];
                      const TypeIcon = meta.icon;
                      return (
                        <div key={task.id} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: 8, padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <div style={{ display: 'flex', gap: 6, alignItems: 'flex-start' }}>
                            <TypeIcon size={15} color={meta.color} style={{ flexShrink: 0, marginTop: 2 }} />
                            <span style={{ ...line1, flex: 1 }}>{task.title}</span>
                            {!task.escalation && !isLabLine(task) && !isPharmacyLine(task) && !isSchedulingConsult(task) && !isRevenueLink(task) && !isDischargeLink(task) && !isSupportLink(task) && <input type="checkbox" style={checkbox} checked={task.status === 'Completed'} onChange={() => toggleTask(task.id)} aria-label={`Mark ${task.title} complete`} />}
                          </div>
                          <span style={line2}>
                            {task.patientName} • {task.dueDateTime}
                          </span>
                          {escalationLine(task)}
                          {plainEscalation(task) && <div>{ackButton(task)}</div>}
                          {isLabLine(task) && <div>{labAction(task)}</div>}
                          {isPharmacyLine(task) && <div>{pharmacyAction(task)}</div>}
                          {isSchedulingConsult(task) && <div>{consultAction(task)}</div>}
                          {isRevenueLink(task) && <div>{billAction(task)}</div>}
                          {isDischargeLink(task) && <div>{dischargeAction(task)}</div>}
                          {isSupportLink(task) && <div>{supportAction(task)}</div>}
                          {requestId(task) && (
                            <button type="button" className="text-link" style={{ fontSize: 12, alignSelf: 'flex-start' }} onClick={() => openBedRequest(requestId(task)!)}>
                              Open request
                            </button>
                          )}
                          <div style={{ display: 'flex', gap: 6 }}>
                            <span className={`status-pill ${TYPE_PILL[task.type]}`} style={{ ...pill, fontSize: 10.5 }}>
                              {task.type}
                            </span>
                            <span className={`status-pill ${PRIORITY_PILL[task.priority]}`} style={{ ...pill, fontSize: 10.5 }}>
                              {task.priority}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginTop: 'auto', padding: '14px 2px 0' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Showing {filteredTasks.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredTasks.length)} of {filteredTasks.length} tasks
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <button style={{ ...pageBtn(), color: 'var(--text-muted)' }} disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="Previous page">
                <ChevronLeft size={15} />
              </button>
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                <button key={n} style={pageBtn(n === currentPage)} onClick={() => setPage(n)}>
                  {n}
                </button>
              ))}
              <button style={pageBtn()} disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)} aria-label="Next page">
                <ChevronRight size={15} />
              </button>
              <div style={{ position: 'relative', marginLeft: 17 }}>
                <select
                  className="form-select"
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  style={{ width: 112, height: 31, fontSize: 13, padding: '0 34px 0 10px', appearance: 'none', cursor: 'pointer', borderColor: 'var(--border-strong)' }}
                  aria-label="Rows per page"
                >
                  {[10, 20, 50].map((n) => (
                    <option key={n} value={n}>
                      {n} / page
                    </option>
                  ))}
                </select>
                <span style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 30, borderLeft: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                  <ChevronDown size={15} />
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="ta-right">
          {/* AI Task Suggestions */}
          <div className="ai-assistant-card" style={{ gap: 0, padding: '12px 14px 12px 12px' }}>
            <div className="ai-header-bar" style={{ marginBottom: 8 }}>
              <div className="ai-title-row" style={{ fontSize: 14.5, gap: 9 }}>
                <AiSparkle size={20} />
                <span>Suggested Next Steps</span>
              </div>
              <button style={{ color: 'var(--blue-text)', display: 'inline-flex' }} aria-label="AI suggestion options" onClick={() => showToast('AI suggestion settings', 'info')}>
                <EllipsisVertical size={16} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {!suggestions.length && <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{loading ? 'Loading…' : 'Nothing outstanding.'}</span>}
              {suggestions.map((text) => {
                const checked = doneSuggestions.has(text);
                return (
                  <label key={text} style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12.5, color: checked ? 'var(--text-muted)' : 'var(--text-primary)', cursor: 'pointer', lineHeight: 1.45, paddingLeft: 3 }}>
                    <input type="checkbox" style={checkbox} checked={checked} onChange={() => toggleSuggestion(text)} />
                    <span style={{ textDecoration: checked ? 'line-through' : 'none' }}>{text}</span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Critical Alerts */}
          <div className="medios-card" style={{ padding: '12px 12px 10px 12px', backgroundColor: 'var(--red-light)', borderColor: 'var(--red-border)' }}>
            <div className="card-header-row" style={{ marginBottom: 6 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'var(--red-dark)', fontWeight: 700, fontSize: 15.5 }}>
                <TriangleAlert size={22} fill="var(--red-rose)" color="#ffffff" strokeWidth={2.2} />
                <span>Critical Alerts ({criticalAlerts.length})</span>
              </div>
              <button className="text-link" style={{ fontSize: 13 }} onClick={() => selectTab('Critical')}>
                View All
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {!criticalAlerts.length && <span style={{ fontSize: 12, color: 'var(--text-secondary)', paddingLeft: 6 }}>{loading ? 'Loading…' : 'No open critical alerts.'}</span>}
              {criticalAlerts.slice(0, 4).map((t) => ({ id: t.id, title: t.title, patient: t.patientName || t.subtitle, time: t.dueDateTime, badge: criticalBadge(t), request: requestId(t), task: t })).map((ca) => {
                const meta = CRITICAL_META[ca.badge] ?? CRITICAL_META.Lab;
                const Icon = meta.icon;
                return (
                  <div key={ca.id} style={{ display: 'flex', alignItems: 'center', gap: 14, minHeight: 35, paddingLeft: 6 }}>
                    {Icon === XRayAlertIcon ? (
                      <XRayAlertIcon size={19} />
                    ) : (
                      <Icon size={19} color="var(--red-rose)" fill={meta.fill ? 'var(--red-rose)' : 'none'} style={{ flexShrink: 0 }} />
                    )}
                    <div style={{ flex: 1, minWidth: 0, lineHeight: 1.4 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ca.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {ca.patient} | {ca.time}
                      </div>
                      {escalationLine(ca.task)}
                    </div>
                    {plainEscalation(ca.task) && ackButton(ca.task)}
                    {isLabLine(ca.task) && labAction(ca.task)}
                    {isPharmacyLine(ca.task) && pharmacyAction(ca.task)}
                    {isSchedulingConsult(ca.task) && consultAction(ca.task)}
                    {isRevenueLink(ca.task) && billAction(ca.task)}
                    {isDischargeLink(ca.task) && dischargeAction(ca.task)}
                    {isSupportLink(ca.task) && supportAction(ca.task)}
                    {ca.request && (
                      <button type="button" className="text-link" style={{ fontSize: 12, flexShrink: 0 }} onClick={() => openBedRequest(ca.request!)}>
                        Open request
                      </button>
                    )}
                    <span className="status-pill" style={{ ...pill, backgroundColor: meta.badgeBg, color: meta.badgeColor, height: 23, flexShrink: 0 }}>
                      {ca.badge}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Today's Schedule & Reminders */}
          <div className="medios-card" style={{ padding: '10px 14px 7px 12px' }}>
            <div className="card-header-row" style={{ marginBottom: 6 }}>
              <h3 className="card-title" style={{ fontSize: 15.5 }}>Today's Schedule &amp; Reminders</h3>
              <button className="text-link" style={{ fontSize: 13 }} onClick={() => { setTodayOnly(true); setPage(1); showToast('Showing tasks due today', 'info'); }}>
                View All
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {!dueToday.length && <span style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '4px 3px' }}>{loading ? 'Loading…' : 'Nothing due today.'}</span>}
              {dueToday.slice(0, 5).map((t) => ({ id: t.id, time: t.dueDateTime.replace(/^Today\s*/, '') || 'Today', task: t.title, patient: t.patientName, kind: reminderKind(t) })).map((r) => {
                const meta = REMINDER_ICON[r.kind];
                const Icon = meta.icon;
                return (
                  <div key={r.id} style={{ display: 'grid', gridTemplateColumns: '70px 36px minmax(0, 1fr) 96px', alignItems: 'center', height: 25, fontSize: 12.5 }}>
                    <span style={{ color: 'var(--text-secondary)', paddingLeft: 3 }}>{r.time}</span>
                    <span style={{ display: 'flex', alignItems: 'center', height: '100%', borderLeft: '1px dotted var(--border-strong)', paddingLeft: 10 }}>
                      <Icon size={15} color={meta.color} />
                    </span>
                    <span style={{ color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.task}</span>
                    <span style={{ color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{r.patient}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Actions */}
          <div className="medios-card" style={{ padding: '9px 10px 8px 10px', flex: 1 }}>
            <h3 className="card-title" style={{ fontSize: 15, marginBottom: 8 }}>Quick Actions</h3>
            <div className="cols-2" style={{ gap: 7 }}>
              {(
                [
                  { label: 'Create Task', icon: CirclePlus, msg: 'Task creation form is not built yet' },
                  { label: 'Set Reminder', icon: Bell, msg: 'Reminders are not built yet' },
                  { label: 'Assign Task', icon: UsersRound, msg: 'Task assignment is not built yet' },
                  { label: 'Mark Complete', icon: CircleCheck, msg: '' }
                ] as const
              ).map((a) => {
                const Icon = a.icon;
                return (
                  <button key={a.label} className="btn-outline-blue" style={{ height: 35, fontSize: 13, borderColor: 'var(--blue-border)' }} onClick={() => (a.label === 'Mark Complete' ? toggleAllOnPage() : showToast(a.msg, 'info'))}>
                    <Icon size={15} />
                    <span>{a.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
      {answerLine && <QueryAnswerDialog lineId={answerLine} onClose={() => setAnswerLine(null)} onDone={() => void taskService.getTasks().then(setTasks).catch((err) => showToast(`Could not refresh alerts: ${errorMessage(err)}`, 'error'))} />}
      {labAck && <AckDialog row={labAck} onClose={() => setLabAck(null)} onDone={() => void taskService.getTasks().then(setTasks).catch((err) => showToast(`Could not refresh alerts: ${errorMessage(err)}`, 'error'))} />}
    </div>
  );
};
