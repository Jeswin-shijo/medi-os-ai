import React from 'react';
import { Ban } from 'lucide-react';
import type { BedBoard } from '../../types';
import { durationText } from '../../utils/er';

interface MaintenanceListProps {
  board: BedBoard;
  /** A row opens that bed on the bed map (where it can be unblocked). */
  onOpen(bedId: string): void;
  /** Show only the first this many (longest blocked first); "View all" then opens the full list. */
  limit?: number;
  onViewAll?: () => void;
}

/** The mockup's "Bed Maintenance": beds taken out of use, with the reason staff gave and for how long, longest first. */
export const MaintenanceList: React.FC<MaintenanceListProps> = ({ board, onOpen, limit, onViewAll }) => {
  // Minutes come from the board's own clock (the clinic clock, like `since`), so they match the tiles and the cleaning list.
  const now = new Date(board.updatedAt).getTime();
  const rows = board.beds
    .filter((b) => b.state === 'blocked')
    .map((b) => ({ bed: b, ward: board.wards.find((w) => w.id === b.wardId), minutes: Math.max(0, Math.floor((now - new Date(b.since).getTime()) / 60_000)) || 0 }))
    .sort((a, b) => b.minutes - a.minutes);
  const shown = limit ? rows.slice(0, limit) : rows;
  return (
    <section className="medios-card bagent-card maint-card">
      <div className="card-header-row">
        <div className="bagent-title-group">
          <h3 className="card-title">Bed Maintenance</h3>
          <span className="bagent-hint">{rows.length ? `${rows.length} out of use` : 'None out of use'}</span>
        </div>
        {onViewAll && shown.length < rows.length && (
          <button type="button" className="text-link bagent-link" onClick={onViewAll}>
            View all
          </button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="data-empty">Every bed is in use or ready. Block a bed from its panel on the bed map.</p>
      ) : (
        <ul className="maint-list">
          {shown.map(({ bed, ward, minutes }) => (
            <li key={bed.id}>
              <button type="button" className="maint-row" onClick={() => onOpen(bed.id)} aria-label={`${bed.label}, ${ward?.name ?? ''}: ${bed.blockedReason ?? 'blocked'}, for ${durationText(minutes)}. Show on the bed map.`}>
                <span className="maint-icon" aria-hidden="true">
                  <Ban size={15} strokeWidth={2} />
                </span>
                <span className="maint-text">
                  <span className="maint-bed">{bed.label}</span>
                  <span className="maint-why">{bed.blockedReason || 'No reason given'}</span>
                </span>
                <span className="maint-meta">
                  <span className="maint-ward">{ward?.shortName ?? ward?.name}</span>
                  <span className="maint-for">{durationText(minutes)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
