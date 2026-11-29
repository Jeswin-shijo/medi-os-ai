import React from 'react';
import { X } from 'lucide-react';
import { schedulingService } from '../../services';
import { errorMessage } from '../../services/api';
import type { SchedulingDoctor, SchedulingLeave } from '../../types';
import { displayDay } from '../../utils/clinicDate';

const range = (l: SchedulingLeave) => (l.from === l.to ? displayDay(l.from) : `${displayDay(l.from)} to ${displayDay(l.to)}`);

interface LeaveListProps {
  doctor: Pick<SchedulingDoctor, 'id' | 'name'>;
  leave: SchedulingLeave[];
  /** The list after a removal, as the server saved it. */
  onChanged(leave: SchedulingLeave[]): void;
}

/**
 * One doctor's leave periods, each with Remove. The server takes the whole list, so a removal sends the others.
 * Removing leave cancels the waitlist items it made that no longer apply.
 */
export const LeaveList: React.FC<LeaveListProps> = ({ doctor, leave, onChanged }) => {
  const [busy, setBusy] = React.useState<number | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const remove = async (index: number) => {
    if (busy !== null) return;
    setBusy(index);
    setError(null);
    try {
      const saved = await schedulingService.setDoctorProfile(doctor.id, { leave: leave.filter((_, i) => i !== index).map((l) => ({ from: l.from, to: l.to, reason: l.reason })) });
      onChanged(saved.leave);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };
  if (leave.length === 0) return <p className="bagent-hint">No leave set.</p>;
  return (
    <>
      <ul className="sch-conflicts" aria-label={`${doctor.name} leave`}>
        {leave.map((l, i) => (
          <li key={`${l.from}-${l.to}-${i}`} className="sch-conflict" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span>
              {range(l)}
              {l.reason ? `, ${l.reason}` : ''}
            </span>
            <button type="button" className="cs-ib" aria-label={`Remove leave ${range(l)} for ${doctor.name}`} disabled={busy !== null} onClick={() => void remove(i)}>
              <X size={14} />
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p className="cs-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
};
