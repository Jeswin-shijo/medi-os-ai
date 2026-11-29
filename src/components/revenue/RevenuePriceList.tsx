import React, { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Search } from 'lucide-react';
import { useApp } from '../../context/appContextCore';
import { revenueService } from '../../services';
import { errorMessage } from '../../services/api';
import type { RevenuePriceCategory, RevenuePriceItem } from '../../types';
import { tableMin } from '../../utils/layout';
import { formatRupees } from '../../utils/money';
import { CATEGORY_LABEL, CHARGE_CATEGORIES, canAdminRevenue } from '../../utils/revenue';
import { PriceDialog } from './PriceDialog';

interface Props {
  version: number;
  onChanged(): void;
}

/** The Price list tab: search and filter by category; the admin edits. Doctor fees and ward rates live elsewhere. */
export const RevenuePriceList: React.FC<Props> = ({ version, onChanged }) => {
  const { user, setActiveScreen } = useApp();
  const admin = canAdminRevenue(user?.role ?? '');
  const [items, setItems] = useState<RevenuePriceItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [category, setCategory] = useState<RevenuePriceCategory | ''>('');
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<{ item?: RevenuePriceItem } | null>(null);
  const [mine, setMine] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setQuery(q.trim()), 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const load = useCallback(() => {
    revenueService
      .priceList({ category: category || undefined, q: query || undefined })
      .then((r) => {
        setItems(r);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, [category, query]);
  useEffect(() => {
    load();
  }, [load, version, mine]);

  const needing = items?.filter((i) => i.price === 0 && i.active).length ?? 0;

  return (
    <div className="rev-body rev-bills">
      <section className="medios-card bagent-card" aria-label="Price list">
        <div className="card-header-row">
          <div className="bagent-title-group">
            <h3 className="card-title">Price list</h3>
            <span className="bagent-hint">What the agent charges. A change applies only to new charges; lines already on a bill keep their price.</span>
          </div>
          <div className="rev-actions">
            {needing > 0 && <span className="status-pill sm orange">{needing} need{needing === 1 ? 's' : ''} a price</span>}
            {admin && (
              <button type="button" className="btn-primary btn-sm" onClick={() => setDialog({})}>
                <Plus size={13} aria-hidden="true" /> Add a price
              </button>
            )}
          </div>
        </div>
        <div className="rev-filters">
          <label className="rev-search">
            <Search size={14} aria-hidden="true" />
            <input type="search" className="input-field" placeholder="Name or code" aria-label="Search the price list" value={q} onChange={(e) => setQ(e.target.value)} maxLength={60} />
          </label>
          <select className="rev-select" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value as RevenuePriceCategory | '')}>
            <option value="">Every category</option>
            {CHARGE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
            ))}
          </select>
        </div>
        {error && (
          <p className="data-empty" role="alert">
            {error} <button type="button" className="btn-secondary btn-sm" onClick={load}>Try again</button>
          </p>
        )}
        {!items && !error ? (
          <p className="data-empty">Loading the price list…</p>
        ) : items && items.length === 0 ? (
          <p className="data-empty">No item matches.</p>
        ) : (
          items && (
            <div className="table-scroll rev-list-scroll rev-price-scroll" style={tableMin(640)}>
              <table className="data-table lab-table">
                <thead>
                  <tr>
                    <th scope="col">Item</th>
                    <th scope="col">Category</th>
                    <th scope="col">Unit</th>
                    <th scope="col" className="rev-money">Price</th>
                    {admin && <th scope="col"><span className="sr-only">Actions</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {items.map((i) => (
                    <tr key={i._id} className={i.active ? undefined : 'rev-cancelled'}>
                      <td>
                        <span className="er-name">{i.name}</span>
                        <span className="er-sub lab-block">{i.code}{!i.active && ' · not in use'}</span>
                      </td>
                      <td>{CATEGORY_LABEL[i.category] ?? i.category}</td>
                      <td>{i.unit || '—'}</td>
                      <td className="rev-money lab-num">{i.price === 0 ? <span className="status-pill sm orange">Needs price</span> : formatRupees(i.price)}</td>
                      {admin && (
                        <td className="rev-act">
                          <button type="button" className="btn-secondary btn-sm" aria-label={`Change the price of ${i.name}`} onClick={() => setDialog({ item: i })}>
                            <Pencil size={13} aria-hidden="true" /> Edit
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
        <p className="co-note">
          Doctor fees are set in{' '}
          <button type="button" className="text-link" onClick={() => setActiveScreen('settings')}>Settings → Departments</button>
          , and ward bed rates in the{' '}
          <button type="button" className="text-link" onClick={() => setActiveScreen('bed-agent')}>Bed Agent</button>.
        </p>
      </section>
      {dialog && (
        <PriceDialog
          item={dialog.item}
          onClose={() => setDialog(null)}
          onDone={() => {
            setMine((n) => n + 1);
            onChanged();
          }}
        />
      )}
    </div>
  );
};
