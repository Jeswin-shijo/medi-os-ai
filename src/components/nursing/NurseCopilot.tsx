import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Sparkles, X } from 'lucide-react';
import { AiAskPanel } from '../common/AiAskPanel';
import { nursingService } from '../../services/nursing';
import { useNurseWard } from '../../hooks/useNursing';
import type { NursePatientRow } from '../../types/nursing';
import './nurse.css';

/**
 * The AI Nurse Copilot: the hospital's clinical assistant, asked about one inpatient (or in general). It reads the
 * patient's record on the server, never their name or phone, and answers are suggestions: the nurse decides.
 */
export const NurseCopilotButton: React.FC = () => {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="nr-copilot-btn" onClick={() => setOpen(true)}>
        <Sparkles size={20} aria-hidden="true" />
        <span>
          <b>AI Nurse Copilot</b>
          <small>Ask anything…</small>
        </span>
        <Plus size={16} aria-hidden="true" className="nr-copilot-plus" />
      </button>
      {open && createPortal(<CopilotDrawer onClose={() => setOpen(false)} />, document.body)}
    </>
  );
};

const CopilotDrawer: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [ward] = useNurseWard();
  const [patients, setPatients] = useState<NursePatientRow[]>([]);
  const [uhid, setUhid] = useState('');
  useEffect(() => {
    nursingService
      .patients(ward)
      .then((b) => setPatients(b.patients))
      .catch(() => {});
  }, [ward]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  const p = patients.find((x) => x.uhid === uhid);
  return (
    <div className="nr-drawer-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="nr-drawer" role="dialog" aria-modal="true" aria-label="AI Nurse Copilot">
        <div className="nr-drawer-head">
          <Sparkles size={20} aria-hidden="true" />
          <h2>AI Nurse Copilot</h2>
          <button type="button" className="nr-icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>
        <label className="form-label" htmlFor="copilot-patient">
          About
        </label>
        <select id="copilot-patient" className="input-field" value={uhid} onChange={(e) => setUhid(e.target.value)}>
          <option value="">General nursing question</option>
          {patients.map((x) => (
            <option key={x.uhid} value={x.uhid}>
              {x.name} · {x.bedShort}
            </option>
          ))}
        </select>
        {p && (
          <p className="nr-muted nr-small">
            {p.statusLabel} · {p.reason || p.department}
            {p.allergies.length ? ` · Allergy: ${p.allergies.join(', ')}` : ''}
          </p>
        )}
        <div className="nr-drawer-body">
          <AiAskPanel
            key={uhid || 'general'}
            context="dashboard"
            uhid={uhid || undefined}
            compact
            placeholder={p ? `Ask about ${p.name}… (type or tap the mic)` : 'Ask a nursing question… (type or tap the mic)'}
            starters={
              p
                ? ['Summarize this patient for my shift', 'What should I watch for in the next few hours?', 'Explain the latest lab results simply', 'Any medication safety points?']
                : ['How do I calculate an IV drip rate?', 'Signs of fluid overload to watch for', 'Pressure injury prevention checklist']
            }
          />
        </div>
        <p className="nr-muted nr-small">AI answers are suggestions. Follow the doctor’s orders and ward protocols.</p>
      </aside>
    </div>
  );
};
