import React from 'react';
import { MessageCircleQuestion, PackageMinus, PackageX, ShieldAlert, Siren, type LucideIcon } from 'lucide-react';
import type { PharmacyLineView, PharmacyOrderView, PharmacyOverview } from '../../types';
import { matchesOrderFilter } from '../../utils/pharmacy';
import type { PharmacyTab } from './PharmacyOverview';

const SHOWN = 4;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

interface Insight {
  key: string;
  icon: LucideIcon;
  tone: string;
  title: string;
  sub: string;
  action: string;
  tab: PharmacyTab;
}

interface PharmacyInsightsProps {
  overview: PharmacyOverview | null;
  orders: PharmacyOrderView[] | null;
  check: PharmacyLineView[] | null;
  issue: PharmacyLineView[] | null;
  queries: PharmacyLineView[] | null;
  onTab(tab: PharmacyTab): void;
}

/**
 * The mockup's "AI Insights & Recommendations", worked out by fixed rules from the live lists (no AI): STAT medicines
 * waiting, red flags to check, open queries, expired batches and low stock, each with a button to the tab that holds it.
 */
export const PharmacyInsights: React.FC<PharmacyInsightsProps> = ({ overview, orders, check, issue, queries, onTab }) => {
  const all: Insight[] = [];
  const statWaiting = [...(check ?? []), ...(issue ?? [])].filter((l) => l.priority === 'stat');
  if (statWaiting.length)
    all.push({
      key: 'stat',
      icon: Siren,
      tone: 'var(--red-rose)',
      title: `${plural(statWaiting.length, 'STAT medicine waits', 'STAT medicines wait')}`,
      sub: `${statWaiting[0].medicineLabel} for ${statWaiting[0].patient.name}`,
      action: 'Open',
      tab: statWaiting[0].status === 'to-check' ? 'to-check' : 'to-issue'
    });
  const redFlags = (orders ?? []).filter((o) => matchesOrderFilter(o, 'flagged') && matchesOrderFilter(o, 'to-check')).length;
  if (redFlags)
    all.push({
      key: 'flags',
      icon: ShieldAlert,
      tone: 'var(--orange-amber)',
      title: `${plural(redFlags, 'order with a red flag', 'orders with a red flag')} to check`,
      sub: 'Approving past a red flag needs a written reason',
      action: 'Review',
      tab: 'to-check'
    });
  if (queries?.length)
    all.push({
      key: 'queries',
      icon: MessageCircleQuestion,
      tone: 'var(--pink-accent)',
      title: `${plural(queries.length, 'query waits', 'queries wait')} for a doctor`,
      sub: `${queries[0].medicineLabel} · ${queries[0].patient.name}`,
      action: 'View',
      tab: 'queries'
    });
  const expired = overview?.stockAlerts.expired.length ?? 0;
  if (expired)
    all.push({
      key: 'expired',
      icon: PackageX,
      tone: 'var(--red-rose)',
      title: `${plural(expired, 'expired batch', 'expired batches')} to remove`,
      sub: overview!.stockAlerts.expired[0].label,
      action: 'Remove',
      tab: 'stock'
    });
  const low = overview?.stockAlerts.low ?? [];
  if (low.length)
    all.push({
      key: 'low',
      icon: PackageMinus,
      tone: 'var(--orange-amber)',
      title: `${plural(low.length, 'medicine is', 'medicines are')} below the reorder level`,
      sub: `${low[0].label}: ${low[0].usable} left, level ${low[0].reorderLevel}`,
      action: 'Reorder',
      tab: 'stock'
    });
  const shown = all.slice(0, SHOWN);
  return (
    <section className="medios-card bagent-card er-card er-inscard phov-ins" aria-label="Agent insights and recommendations">
      <div className="card-header-row">
        <h3 className="card-title">Agent Insights & Recommendations</h3>
        <span className="er-rules-tag" data-tip="Worked out by fixed rules from the live pharmacy lists; no AI is involved">
          Rules
        </span>
      </div>
      {!overview ? (
        <p className="data-empty">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="data-empty">All clear: nothing waiting past its priority, no red flags, no queries and no stock alerts.</p>
      ) : (
        <ul className="er-ins">
          {shown.map((i) => (
            <li key={i.key} className="er-ins-row" style={{ '--kpi': i.tone } as React.CSSProperties}>
              <span className="er-ins-icon" aria-hidden="true">
                <i.icon size={18} strokeWidth={2} />
              </span>
              <span className="er-ins-text">
                <span className="er-ins-title">{i.title}</span>
                <span className="er-ins-sub">{i.sub}</span>
              </span>
              <button type="button" className="btn-primary btn-sm er-ins-btn" onClick={() => onTab(i.tab)} aria-label={`${i.action}: ${i.title}`}>
                {i.action}
              </button>
            </li>
          ))}
        </ul>
      )}
      {all.length > SHOWN && <p className="er-ins-more">{plural(all.length - SHOWN, 'more suggestion', 'more suggestions')} once these clear</p>}
    </section>
  );
};
