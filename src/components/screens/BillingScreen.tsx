import React, { useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { PatientBanner } from '../layout/PatientBanner';
import { ScreenHeader } from '../common/ScreenHeader';
import { AiSparkle } from '../common/icons';
import { mockAIBillingSuggestions } from '../../mock/billingData';
import { BillInvoice } from '../../types';
import { billingService } from '../../services';
import { useLoader } from '../../hooks/useLoader';
import { usePatientChart } from '../../hooks/usePatientChart';
import { canReadRevenue } from '../../utils/revenue';
import { PatientRevenueBills } from '../revenue/PatientRevenueBills';
import { RevenueBills } from '../revenue/RevenueBills';
import { RevenuePayments } from '../revenue/RevenuePayments';
import { RevenueEstimates } from '../revenue/RevenueEstimates';
import { useRevenue } from '../../hooks/useRevenue';
import type { RevenueCardKey } from '../../types';
import {
  Search,
  Printer,
  Send,
  ChevronDown,
  EllipsisVertical,
  CalendarDays,
  Check,
  CircleCheck,
  Clock,
  ShieldCheck,
  SquarePen,
  ClipboardPlus,
  ClipboardList,
  Download,
  Mail,
  MessageCircle,
  Smartphone,
  UserRound,
  Files,
  Wallet,
  Calculator,
  IndianRupee,
  FileClock,
  BadgeIndianRupee,
  HandCoins,
  RotateCcw
} from 'lucide-react';
import { ws3 } from '../../utils/layout';

type BillFilter = 'All Bills' | 'Unpaid' | 'Partially Paid' | 'Paid';
type AiTab = 'Suggestions' | 'Coding' | 'Insurance' | 'Patient Insights';
type Dot = 'check-green' | 'check-red' | 'ring-gray' | 'ring-orange' | 'ring-red';


/** List caption and status marker for a bill. */
const billMeta = (b: BillInvoice): { label: string; dot: Dot } => ({
  label: b.visitType || b.items[0]?.service || 'Invoice',
  dot: b.status === 'Paid' ? 'check-green' : b.status === 'Partially Paid' ? 'ring-orange' : 'ring-red'
});

const CATEGORY_CHIP: Record<string, { bg: string; fg: string }> = {
  Consultation: { bg: 'var(--blue-light)', fg: 'var(--blue-text)' },
  Lab: { bg: 'var(--green-light)', fg: 'var(--green-dark)' },
  Radiology: { bg: 'var(--purple-light)', fg: 'var(--purple-dark)' },
  Others: { bg: 'var(--orange-light)', fg: 'var(--orange-dark)' },
  Administrative: { bg: 'var(--gray-pill-bg)', fg: 'var(--text-primary)' }
};

/** An older invoice whose category is not one of the five known ones still shows (neutral chip). */
const chipFor = (category: string) => CATEGORY_CHIP[category] ?? CATEGORY_CHIP.Administrative;

const inr = (n: number) => n.toLocaleString('en-IN');
const splitDate = (d: string) => {
  const [date, time] = d.split(/,\s*/);
  return { date, time };
};

const StatusDot: React.FC<{ dot: Dot | 'selected' }> = ({ dot }) => {
  const color =
    dot === 'selected' ? 'var(--blue-primary)'
      : dot === 'check-green' ? 'var(--green-emerald)'
        : dot === 'check-red' || dot === 'ring-red' ? 'var(--red-rose)'
          : dot === 'ring-orange' ? 'var(--orange-amber)'
            : 'var(--text-muted)';
  const filled = dot === 'selected' || dot.startsWith('check');
  return (
    <span
      style={{
        width: 12,
        height: 12,
        borderRadius: '50%',
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: filled ? color : 'var(--bg-card)',
        border: filled ? 'none' : `3px solid ${color}`,
        marginTop: 4
      }}
    >
      {filled && <Check size={8} color="#ffffff" strokeWidth={4} />}
    </span>
  );
};

const menuStyle: React.CSSProperties = {
  position: 'absolute',
  right: 0,
  top: 'calc(100% + 4px)',
  zIndex: 21,
  background: 'var(--bg-card-raised)',
  border: '1px solid var(--border-color)',
  borderRadius: 8,
  boxShadow: 'var(--shadow-md)',
  padding: 4,
  minWidth: 170
};
const menuItem: React.CSSProperties = { width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', fontSize: 12, borderRadius: 6, textAlign: 'left' };
const th: React.CSSProperties = { padding: '9px 8px', fontSize: 11, fontWeight: 600, background: 'var(--bg-subtle)' };
const td: React.CSSProperties = { padding: '5px 8px', fontSize: 11.5, borderBottom: '1px solid var(--border-subtle)' };
const right: React.CSSProperties = { textAlign: 'right' };

/** Billing is for the desk (admin, front desk): the API refuses everyone else. */
export const BillingScreen: React.FC = () => {
  const { user } = useApp();
  if (!canReadRevenue(user?.role ?? '')) {
    return (
      <div className="page-scroll-body">
        <ScreenHeader title="Billing" subtitle="Bills, payments and older invoices" />
        <div className="medios-card" role="alert">
          <p className="data-empty">Billing is for the front desk and admin. Doctors and nurses see a patient&apos;s running bill on their record.</p>
        </div>
      </div>
    );
  }
  return <BillingDesk />;
};

type DeskTab = 'patient' | 'bills' | 'payments' | 'estimates';

/** The day at a glance; each card opens the list that acts on it. */
const DESK_CARDS: { key: RevenueCardKey; label: string; icon: typeof IndianRupee; tint: string; tab: DeskTab }[] = [
  { key: 'collectedToday', label: 'Collected today', icon: IndianRupee, tint: 'green', tab: 'payments' },
  { key: 'openBills', label: 'Open bills', icon: Files, tint: 'blue', tab: 'bills' },
  { key: 'depositsDue', label: 'Deposits due', icon: Wallet, tint: 'orange', tab: 'bills' },
  { key: 'finalWaiting', label: 'Final bills waiting', icon: FileClock, tint: 'purple', tab: 'bills' },
  { key: 'refundsDue', label: 'Refunds due', icon: RotateCcw, tint: 'red', tab: 'bills' }
];

const MODE_LABEL: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', kiosk: 'Kiosk' };

/**
 * The front desk's billing: the day's money on top, then four working lists. "This patient" is the open patient's
 * running bill (take payment, add charge, final bill); the others are the hospital-wide lists from the Revenue Agent.
 */
const BillingDesk: React.FC = () => {
  const { activePatient } = useApp();
  const revenue = useRevenue();
  const [tab, setTab] = useState<DeskTab>(activePatient ? 'patient' : 'bills');
  const needs = revenue.overview?.needsAction.length ?? 0;
  const byMode = revenue.overview?.byMode;

  const tabs: { id: DeskTab; label: string; icon: typeof IndianRupee; count?: number }[] = [
    { id: 'patient', label: activePatient ? `This patient · ${activePatient.name}` : 'This patient', icon: UserRound },
    { id: 'bills', label: 'All bills', icon: Files, count: needs || undefined },
    { id: 'payments', label: "Today's payments", icon: HandCoins },
    { id: 'estimates', label: 'Estimates', icon: Calculator }
  ];

  return (
    <div className="page-scroll-body">
      <ScreenHeader title="Billing" subtitle="Running bills, payments, deposits and estimates for the day" />

      {/* The day's money */}
      <div className="bill-kpis">
        {DESK_CARDS.map((c) => {
          const card = revenue.overview?.cards[c.key];
          const Icon = c.icon;
          return (
            <button key={c.key} className={`bill-kpi tint-${c.tint}`} onClick={() => setTab(c.tab)} title={card?.note}>
              <span className="bill-kpi-icon">
                <Icon size={22} />
              </span>
              <span className="bill-kpi-text">
                <span className="bill-kpi-label">{c.label}</span>
                <span className="bill-kpi-value">{card ? (card.display ?? card.value) : '–'}</span>
                <span className="bill-kpi-note">{card?.note ?? (revenue.error ? 'Not loaded' : 'Loading…')}</span>
              </span>
            </button>
          );
        })}
      </div>
      {byMode && (
        <div className="bill-modes" aria-label="Collected today by payment mode">
          <BadgeIndianRupee size={16} />
          {Object.entries(byMode).map(([mode, amount]) => (
            <span key={mode} className="bill-mode">
              {MODE_LABEL[mode] ?? mode} <b>₹{inr(amount)}</b>
            </span>
          ))}
        </div>
      )}

      <div className="bill-tabs" role="tablist" aria-label="Billing lists">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={`bill-tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)}>
              <Icon size={17} />
              <span>{t.label}</span>
              {t.count ? <span className="bill-tab-count">{t.count}</span> : null}
            </button>
          );
        })}
      </div>

      {tab === 'patient' &&
        (activePatient ? (
          <PatientBilling />
        ) : (
          <div className="medios-card">
            <p className="data-empty">Search a patient in the header to see their running bill, or open All bills.</p>
          </div>
        ))}
      {tab === 'bills' && <RevenueBills version={revenue.version} onChanged={revenue.reload} />}
      {tab === 'payments' && <RevenuePayments version={revenue.version} onChanged={revenue.reload} />}
      {tab === 'estimates' && <RevenueEstimates version={revenue.version} onChanged={revenue.reload} />}
    </div>
  );
};

const PatientBilling: React.FC = () => {
  const { showToast, activePatient, setActiveScreen } = useApp();
  const uhid = activePatient?.uhid;
  const [loaded, setLoaded] = useState<{ uhid: string; bills: BillInvoice[] } | null>(null);
  const { loading } = useLoader(async () => (uhid ? { uhid, bills: await billingService.getInvoices(uhid) } : null), setLoaded, [uhid]);
  const bills = loaded && loaded.uhid === uhid ? loaded.bills : [];
  const { chart } = usePatientChart(uhid);
  const [selectedBillId, setSelectedBillId] = useState('');
  const [billFilter, setBillFilter] = useState<BillFilter>('All Bills');
  const [searchBill, setSearchBill] = useState('');
  const [aiTab, setAiTab] = useState<AiTab>('Suggestions');
  const [openMenu, setOpenMenu] = useState<'send' | 'more' | null>(null);

  const insurance = activePatient?.insurance;
  const [nextDate, ...nextTime] = (activePatient?.nextAppointment ?? '').split(/\s(?=\d{1,2}:\d{2})/);

  const currentBill: BillInvoice | undefined = bills.find((b) => b.id === selectedBillId) || bills[0];

  const filteredBills = bills.filter((b) => {
    const q = searchBill.toLowerCase();
    const matchesSearch =
      !q ||
      b.billNumber.toLowerCase().includes(q) ||
      b.billDate.toLowerCase().includes(q) ||
      billMeta(b).label.toLowerCase().includes(q) ||
      b.items.some((i) => i.service.toLowerCase().includes(q));
    return matchesSearch && (billFilter === 'All Bills' || b.status === billFilter);
  });

  // Assistant tabs, built from this patient's records (no AI model is connected yet).
  const latestDiagnoses = chart?.visits[0]?.icd10 ?? [];
  const totalBilled = bills.reduce((acc, b) => acc + b.totalAmount, 0);
  const outstanding = bills.filter((b) => b.balanceDue > 0);
  const paymentModes = [...new Set(bills.map((b) => b.paymentMode).filter(Boolean))];
  const AI_CONTENT: Record<AiTab, { title: string; items: string[] }> = {
    Suggestions: { title: 'Billing Checklist', items: mockAIBillingSuggestions },
    Coding: {
      title: 'Diagnosis Codes (latest note)',
      items: latestDiagnoses.length
        ? latestDiagnoses.map((d) => `${d.code} – ${d.description}`)
        : ['No diagnosis codes in the latest consultation note.']
    },
    Insurance: {
      title: 'Insurance',
      items: insurance
        ? [
            `${insurance.provider} · policy ${insurance.policyNumber}`,
            `Valid ${insurance.validity}`,
            `Coverage: ${insurance.coverageType}`,
            `Claim status: ${insurance.claimStatus}`
          ]
        : ['No insurance on record; bills are self-pay.']
    },
    'Patient Insights': {
      title: 'Patient Billing Summary',
      items: [
        `${bills.length} bill${bills.length === 1 ? '' : 's'} on record, total ₹${inr(totalBilled)}.`,
        outstanding.length
          ? `${outstanding.length} with a balance due: ₹${inr(outstanding.reduce((acc, b) => acc + b.balanceDue, 0))}.`
          : 'No outstanding balance.',
        paymentModes.length ? `Payment modes used: ${paymentModes.join(', ')}.` : 'No payments recorded yet.'
      ]
    }
  };
  const ai = AI_CONTENT[aiTab];

  if (!currentBill) {
    return (
      <div className="bill-panel">
        <PatientBanner showSubtabs={false} />
        <PatientRevenueBills uhid={uhid} />
        {uhid && (
          <div className="medios-card">
            <h3 className="card-title">Older invoices</h3>
            <p className="data-empty">{loading ? 'Loading older invoices…' : 'No older invoices for this patient.'}</p>
          </div>
        )}
      </div>
    );
  }

  const billDate = splitDate(currentBill.billDate);
  const paid = currentBill.status === 'Paid';
  const partial = currentBill.status === 'Partially Paid';
  const statusTone = paid ? 'var(--green-dark)' : partial ? 'var(--orange-dark)' : 'var(--red-dark)';

  return (
    <div className="bill-panel">
      <PatientBanner
        metrics={[
          { label: 'Last Visit', value: activePatient?.lastVisit || '—' },
          { label: 'Next Appointment', value: nextDate || '—', sub: nextTime.join(' ') || undefined },
          { label: 'Department', value: activePatient?.department || '—' },
          { label: 'Insurance', value: insurance?.provider ?? 'Self-pay', sub: insurance ? `Policy: ${insurance.policyNumber}` : undefined }
        ]}
        action={
          <button className="btn-outline-blue patient-banner-action" style={{ minWidth: 154, marginLeft: 6 }} onClick={() => setActiveScreen('patients')}>
            <ClipboardList size={18} />
            <span>Patient Summary</span>
          </button>
        }
        showSubtabs={false}
      />

      <PatientRevenueBills uhid={uhid} />

      <div className="rev-older">
        <h3 className="card-title">Older invoices</h3>
        <span className="bagent-hint">From before the Revenue Agent. Read only.</span>
      </div>
      <div className="ws-3" style={{ ...ws3('280px', '330px'), gap: 12, alignItems: 'stretch' }}>
        {/* Left column: bill list */}
        <div className="medios-card" style={{ padding: '10px 8px 10px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div style={{ display: 'flex', gap: 5 }}>
            {(['All Bills', 'Unpaid', 'Partially Paid', 'Paid'] as const).map((tab) => (
              <button
                key={tab}
                className={`page-tab-btn ${billFilter === tab ? 'active' : ''}`}
                style={{ height: 31, padding: '0 6px', fontSize: 11, flex: tab === 'Partially Paid' ? '1.5 1 0' : '1 1 0', justifyContent: 'center', minWidth: 0 }}
                onClick={() => setBillFilter(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', marginTop: 12 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search size={13} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-secondary)', pointerEvents: 'none' }} />
              <input
                type="text"
                className="input-field"
                style={{ height: 34, fontSize: 11, paddingLeft: 31, borderTopRightRadius: 0, borderBottomRightRadius: 0 }}
                placeholder="Search by bill no, date or service..."
                value={searchBill}
                onChange={(e) => setSearchBill(e.target.value)}
              />
            </div>
            <button
              aria-label="Filter by date"
              className="icon-btn"
              style={{ width: 36, height: 34, borderRadius: '0 6px 6px 0', borderLeft: 'none' }}
              onClick={() => showToast('Filter bills by date range', 'info')}
            >
              <CalendarDays size={15} />
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 10, flex: '1 1 auto', overflowY: 'auto', minHeight: 0 }}>
            {filteredBills.map((b, i) => {
              const isSelected = selectedBillId === b.id;
              const m = billMeta(b);
              const d = splitDate(b.billDate);
              return (
                <button
                  key={b.id}
                  onClick={() => setSelectedBillId(b.id)}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '12px minmax(0, 1fr) auto',
                    columnGap: 12,
                    alignItems: 'start',
                    textAlign: 'left',
                    padding: '9px 10px 9px 12px',
                    minHeight: 72,
                    borderRadius: isSelected ? 6 : 0,
                    background: isSelected ? 'var(--blue-light)' : 'transparent',
                    boxShadow: isSelected ? 'inset 2px 0 0 var(--blue-primary)' : 'none',
                    position: 'relative',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <StatusDot dot={isSelected ? 'selected' : m.dot} />
                  <div style={{ minWidth: 0, gridRow: 'span 2' }}>
                    <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-primary)' }}>{b.billNumber}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2, whiteSpace: 'pre' }}>
                      {d.time ? `${d.date}  ${d.time}` : d.date}
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>{m.label}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                    <span
                      className={`status-pill ${b.status === 'Paid' ? 'paid' : b.status === 'Partially Paid' ? 'partially-paid' : 'red'}`}
                      style={{ height: 20, fontSize: 10.5, padding: b.status === 'Paid' ? '0 10px' : '0 6px' }}
                    >
                      {b.status}
                    </span>
                    <span style={{ fontSize: 14.5, fontWeight: 700, color: 'var(--text-primary)' }}>₹ {inr(b.totalAmount)}</span>
                  </div>
                  {!isSelected && i < filteredBills.length - 1 && selectedBillId !== filteredBills[i + 1]?.id && (
                    <span style={{ position: 'absolute', left: 36, right: 8, bottom: 0, height: 1, background: 'var(--border-subtle)' }} />
                  )}
                </button>
              );
            })}
            {filteredBills.length === 0 && (
              <div style={{ padding: '28px 8px', textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>No bills match this filter.</div>
            )}
          </div>

          <button className="btn-outline-blue" style={{ width: '100%', height: 35, fontSize: 12.5, marginTop: 8 }} onClick={() => showToast('All bills for this patient are loaded', 'info')}>
            Load More Bills
          </button>
        </div>

        {/* Center column: bill details */}
        <div className="medios-card" style={{ padding: '12px 12px 10px', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
              <h3 style={{ fontSize: 19, fontWeight: 700 }}>Bill Details</h3>
              <span className={`status-pill ${paid ? 'paid' : partial ? 'partially-paid' : 'red'}`} style={{ height: 25, fontSize: 11.5, padding: '0 9px' }}>
                {paid ? <CircleCheck size={13} fill="currentColor" color="var(--green-light)" strokeWidth={2.4} /> : <Clock size={12} />}
                <span>{currentBill.status}</span>
              </span>
            </div>

            <div style={{ display: 'flex', gap: 9, position: 'relative' }}>
              <button className="btn-outline-blue" style={{ height: 37, fontSize: 12, padding: '0 14px' }} onClick={() => showToast('Printing invoice receipt')}>
                <Printer size={15} />
                <span>Print Bill</span>
              </button>
              <div style={{ position: 'relative' }}>
                <button className="btn-outline-blue" style={{ height: 37, fontSize: 12, padding: '0 12px 0 14px' }} onClick={() => setOpenMenu(openMenu === 'send' ? null : 'send')}>
                  <Send size={15} />
                  <span>Send to Patient</span>
                  <ChevronDown size={14} />
                </button>
                {openMenu === 'send' && (
                  <>
                    <div style={{ position: 'fixed', inset: 0, zIndex: 20 }} onClick={() => setOpenMenu(null)} />
                    <div className="pop-menu" style={menuStyle}>
                      {[
                        { label: 'WhatsApp', icon: MessageCircle },
                        { label: 'Email', icon: Mail },
                        { label: 'SMS', icon: Smartphone }
                      ].map((o) => (
                        <button
                          key={o.label}
                          style={menuItem}
                          onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
                          onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                          onClick={() => {
                            setOpenMenu(null);
                            showToast(`Invoice ${currentBill.billNumber} sent via ${o.label}`);
                          }}
                        >
                          <o.icon size={13} />
                          <span>Send via {o.label}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
              <div style={{ position: 'relative' }}>
                <button aria-label="More bill actions" className="icon-btn" style={{ width: 34, height: 37 }} onClick={() => setOpenMenu(openMenu === 'more' ? null : 'more')}>
                  <EllipsisVertical size={16} />
                </button>
                {openMenu === 'more' && (
                  <>
                    <div style={{ position: 'fixed', inset: 0, zIndex: 20 }} onClick={() => setOpenMenu(null)} />
                    <div className="pop-menu" style={menuStyle}>
                      <button
                        style={menuItem}
                        onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--bg-hover)')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                        onClick={() => {
                          setOpenMenu(null);
                          showToast(`${currentBill.billNumber}.pdf downloaded`);
                        }}
                      >
                        <Download size={13} />
                        <span>Download PDF</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Meta strip */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1.45fr 1.05fr 0.8fr 1.6fr 0.88fr 1fr',
              border: '1px solid var(--border-subtle)',
              borderRadius: 8,
              marginTop: 10,
              minHeight: 66
            }}
          >
            {[
              { label: 'Bill Number', value: currentBill.billNumber },
              { label: 'Bill Date', value: billDate.date, sub: billDate.time },
              { label: 'Visit Type', value: currentBill.visitType },
              { label: 'Consultation ID', value: currentBill.consultationId },
              { label: 'Created By', value: currentBill.createdBy },
              { label: 'Payment Mode', value: currentBill.paymentMode }
            ].map((c, i) => (
              <div key={c.label} style={{ padding: '10px 6px 8px 7px', borderLeft: i === 0 ? 'none' : '1px solid var(--border-subtle)', minWidth: 0 }}>
                <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{c.label}</div>
                <div style={{ fontSize: 12, color: 'var(--text-primary)', marginTop: 4, whiteSpace: 'nowrap' }}>{c.value}</div>
                {c.sub && <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>{c.sub}</div>}
              </div>
            ))}
          </div>

          {/* Items table */}
          <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 8, marginTop: 10, overflow: 'hidden' }}>
            <table className="medios-table">
              <thead>
                <tr>
                  <th style={{ ...th, width: 34, paddingLeft: 10 }}>#</th>
                  <th style={th}>Service / Item</th>
                  <th style={th}>Category</th>
                  <th style={th}>Qty</th>
                  <th style={{ ...th, ...right }}>Unit Price (₹)</th>
                  <th style={{ ...th, ...right }}>Discount (₹)</th>
                  <th style={{ ...th, ...right, paddingRight: 10 }}>Amount (₹)</th>
                </tr>
              </thead>
              <tbody>
                {currentBill.items.map((item, idx) => {
                  const chip = chipFor(item.category);
                  const last = idx === currentBill.items.length - 1;
                  const cell = { ...td, paddingTop: 7, ...(last ? { borderBottom: 'none' } : null) };
                  return (
                    <tr key={item.id}>
                      <td style={{ ...cell, paddingLeft: 10, verticalAlign: 'top' }}>{idx + 1}</td>
                      <td style={{ ...cell, verticalAlign: 'top' }}>
                        <div>{item.service}</div>
                        {item.subCategory && <div style={{ color: 'var(--text-secondary)', marginTop: 3 }}>{item.subCategory}</div>}
                      </td>
                      <td style={{ ...cell, paddingTop: 5, verticalAlign: 'top' }}>
                        <span className="status-pill" style={{ background: chip.bg, color: chip.fg, minWidth: 66, justifyContent: 'flex-start', height: 21, fontSize: 11 }}>
                          {item.category}
                        </span>
                      </td>
                      <td style={{ ...cell, verticalAlign: 'top' }}>{item.qty}</td>
                      <td style={{ ...cell, ...right, verticalAlign: 'top' }}>{inr(item.unitPrice)}</td>
                      <td style={{ ...cell, ...right, verticalAlign: 'top' }}>{inr(item.discount)}</td>
                      <td style={{ ...cell, ...right, paddingRight: 10, verticalAlign: 'top' }}>{inr(item.amount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <div style={{ width: 186, marginRight: 10, display: 'flex', flexDirection: 'column', fontSize: 12 }}>
              {[
                { label: 'Subtotal', value: currentBill.subtotal, style: { fontWeight: 600 } },
                { label: 'Discount', value: currentBill.discount, style: { color: 'var(--text-secondary)' } },
                { label: 'Tax (GST 0%)', value: currentBill.tax, style: { color: 'var(--text-secondary)' } },
                { label: 'Total Amount', value: currentBill.totalAmount, style: { fontWeight: 600 } },
                { label: 'Paid Amount', value: currentBill.paidAmount, style: { fontWeight: 600, color: 'var(--green-dark)' } },
                { label: 'Balance Due', value: currentBill.balanceDue, style: { fontWeight: 600, color: 'var(--red-rose)' } }
              ].map((r, i, arr) => (
                <div
                  key={r.label}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '4px 0',
                    borderBottom: i === arr.length - 1 ? 'none' : '1px solid var(--border-subtle)',
                    ...r.style
                  }}
                >
                  <span>{r.label}</span>
                  <span style={{ color: r.label === 'Discount' || r.label.startsWith('Tax') ? 'var(--text-primary)' : undefined }}>{inr(r.value)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div style={{ border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '8px 10px 10px', marginTop: 'auto' }}>
            <label htmlFor="bill-notes" style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
              Notes
            </label>
            <textarea
              id="bill-notes"
              className="input-field"
              style={{ minHeight: 60, height: 60, fontSize: 11.5, padding: '8px 8px', resize: 'none', borderColor: 'var(--border-subtle)' }}
              value={currentBill.notes}
              readOnly
            />
          </div>
        </div>

        {/* Right column: payment status, insurance, AI billing assistant */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
          <div className="medios-card" style={{ padding: '12px 14px 10px' }}>
            <div style={{ fontSize: 14.5, fontWeight: 700 }}>Payment Status</div>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 5 }}>
              <span
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  background: paid ? 'var(--green-emerald)' : partial ? 'var(--orange-amber)' : 'var(--red-rose)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  marginTop: 2
                }}
              >
                {paid ? <Check size={16} color="#ffffff" strokeWidth={3} /> : <Clock size={15} color="#ffffff" strokeWidth={2.5} />}
              </span>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 700, color: statusTone }}>{paid ? 'Fully Paid' : partial ? 'Partially Paid' : 'Payment Pending'}</div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 1 }}>
                  {paid
                    ? `Paid in full · ${currentBill.paymentMode || 'payment mode not recorded'}`
                    : `₹ ${inr(currentBill.balanceDue)} outstanding since ${billDate.date}`}
                </div>
              </div>
            </div>

            <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', borderRadius: 8, padding: '7px 12px', marginTop: 10, display: 'flex', flexDirection: 'column', gap: 5 }}>
              {[
                { label: 'Total Amount', value: currentBill.totalAmount, color: 'var(--text-primary)' },
                { label: 'Paid Amount', value: currentBill.paidAmount, color: 'var(--green-dark)' },
                { label: 'Balance Due', value: currentBill.balanceDue, color: 'var(--red-rose)' }
              ].map((r) => (
                <div key={r.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11 }}>
                  <span>{r.label}</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: r.color }}>₹ {inr(r.value)}</span>
                </div>
              ))}
            </div>

            <button className="btn-outline-blue" style={{ width: '100%', height: 34, fontSize: 12, marginTop: 9 }} onClick={() => showToast('Online transaction receipt generated')}>
              View Payment Details
            </button>

            <div className="divider" style={{ margin: '9px -14px 9px' }} />

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <ShieldCheck size={16} color="#ffffff" fill="var(--blue-primary)" strokeWidth={2} />
                <span style={{ fontSize: 12, fontWeight: 700 }}>Insurance Details</span>
              </div>
              <button className="btn-outline-blue" style={{ height: 28, fontSize: 11.5, padding: '0 9px', gap: 6 }} onClick={() => showToast('Insurance details editing enabled', 'info')}>
                <SquarePen size={13} />
                <span>Edit</span>
              </button>
            </div>

            {insurance ? (
            <div style={{ display: 'grid', gridTemplateColumns: '130px 1fr', rowGap: 3, fontSize: 12, marginTop: 6 }}>
              <span>Insurance Provider</span>
              <span>{insurance.provider}</span>
              <span>Policy Number</span>
              <span>{insurance.policyNumber}</span>
              <span>Validity</span>
              <span>{insurance.validity}</span>
              <span>Coverage Type</span>
              <span>{insurance.coverageType}</span>
              <span>Claim Status</span>
              <span style={{ color: insurance.claimStatus === 'Not Claimed' ? 'var(--orange-dark)' : 'var(--blue-text)' }}>{insurance.claimStatus}</span>
            </div>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>No insurance on record for this patient (self-pay).</p>
            )}

            <button
              className="btn-outline-blue"
              style={{ width: '100%', height: 34, fontSize: 11.5, marginTop: 10 }}
              disabled={!insurance}
              onClick={() => showToast('Insurance claim submission is not connected yet', 'info')}
            >
              <ClipboardPlus size={14} />
              <span>Initiate Insurance Claim</span>
            </button>
          </div>

          <div className="ai-assistant-card" style={{ padding: '10px 12px 9px', gap: 7, flex: 1 }}>
            <div className="ai-title-row" style={{ fontSize: 14, gap: 8, paddingLeft: 2 }}>
              <AiSparkle size={20} />
              <span>Billing Assistant</span>
            </div>

            <div style={{ display: 'flex', gap: 5 }}>
              {(Object.keys(AI_CONTENT) as AiTab[]).map((t) => (
                <button
                  key={t}
                  className={`page-tab-btn ${aiTab === t ? 'active' : ''}`}
                  style={{ height: 31, padding: '0 6px', fontSize: 11, flex: t === 'Patient Insights' ? '1.4 1 0' : '1 1 0', justifyContent: 'center', minWidth: 0 }}
                  onClick={() => setAiTab(t)}
                >
                  {t}
                </button>
              ))}
            </div>

            <div>
              <div className="ai-section-title" style={{ fontSize: 11, marginBottom: 6 }}>
                <AiSparkle size={13} />
                <span>{ai.title}</span>
              </div>
              <ol style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 5, fontSize: 10.5, color: 'var(--text-primary)', paddingLeft: 2 }}>
                {ai.items.map((s, i) => (
                  <li key={s} style={{ display: 'flex', gap: 7 }}>
                    <span style={{ fontWeight: 600, minWidth: 11 }}>{i + 1}.</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto' }}>
              <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Built from the patient record; AI suggestions are not connected yet.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
