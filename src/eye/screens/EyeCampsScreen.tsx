import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Plus, Save, Tent } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { eyeApi, niceDate, todayIso, type EyeCamp } from '../eyeApi';
import { useEye } from '../eyeCtx';

const COUNTS: [keyof EyeCamp, string][] = [
  ['screened', 'People screened'],
  ['cataract', 'Cataract found'],
  ['refractive', 'Refractive error'],
  ['glassesGiven', 'Glasses given'],
  ['diabeticScreened', 'Diabetics screened'],
  ['referred', 'Referred to hospital'],
  ['surgeriesBooked', 'Surgeries booked']
];

/** Outreach camps: villages, schools and PHCs, the way most Tamil Nadu eye hospitals find their cataract patients. */
export const EyeCampsScreen: React.FC = () => {
  const { toast } = useEye();
  const [camps, setCamps] = useState<EyeCamp[]>([]);
  const [sel, setSel] = useState<EyeCamp | null>(null);
  const [draft, setDraft] = useState<EyeCamp | null>(null);
  const [form, setForm] = useState({ name: '', place: '', date: '', sponsor: '', team: '' });

  const load = useCallback(
    (keep?: string) =>
      eyeApi
        .camps()
        .then((l) => {
          setCamps(l);
          const again = keep ? l.find((c) => c.id === keep) : null;
          if (again) {
            setSel(again);
            setDraft(again);
          }
        })
        .catch((e) => toast(errorMessage(e), 'error')),
    [toast]
  );
  useEffect(() => {
    load();
  }, [load]);

  const totals = COUNTS.map(([k, l]) => [l, camps.reduce((s, c) => s + (Number(c[k]) || 0), 0)] as const);
  const conversion = (() => {
    const cat = camps.reduce((s, c) => s + c.cataract, 0);
    const booked = camps.reduce((s, c) => s + c.surgeriesBooked, 0);
    return cat ? Math.round((booked / cat) * 100) : null;
  })();

  const save = async (status?: 'done') => {
    if (!draft) return;
    try {
      const body: Partial<EyeCamp> = { notes: draft.notes, ...(status ? { status } : {}) };
      for (const [k] of COUNTS) (body as Record<string, unknown>)[k] = draft[k];
      await eyeApi.updateCamp(draft.id, body);
      toast('Camp saved', 'success');
      load(draft.id);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  const create = async () => {
    try {
      const c = await eyeApi.createCamp(form);
      toast(`${c.name} planned`, 'success');
      setForm({ name: '', place: '', date: '', sponsor: '', team: '' });
      load(c.id);
    } catch (e) {
      toast(errorMessage(e), 'error');
    }
  };

  return (
    <div className="eye-stack">
      <div className="eye-grid k4">
        {totals.slice(0, 3).map(([l, n]) => (
          <div key={l} className="eye-card eye-kpi">
            <div className="eye-kpi-icon tone-blue">
              <Tent size={18} />
            </div>
            <div>
              <b>{n}</b>
              <small>{l} (all camps)</small>
            </div>
          </div>
        ))}
        <div className="eye-card eye-kpi">
          <div className="eye-kpi-icon tone-green">%</div>
          <div>
            <b>{conversion == null ? '—' : `${conversion}%`}</b>
            <small>Cataract cases who booked surgery</small>
          </div>
        </div>
      </div>

      <div className="eye-grid side">
        <div className="eye-stack">
          <div className="eye-card">
            <h3>
              <Tent size={16} /> Camps
            </h3>
            <div className="eye-list">
              {camps.length === 0 && <div className="eye-empty">No camps yet.</div>}
              {camps.map((c) => (
                <button
                  key={c.id}
                  className={`eye-item${sel?.id === c.id ? ' selected' : ''}`}
                  onClick={() => {
                    setSel(c);
                    setDraft(c);
                  }}
                >
                  <div className="eye-item-main">
                    <b>{c.name}</b>
                    <small>
                      <MapPin size={10} /> {c.place} · {niceDate(c.date)}
                    </small>
                  </div>
                  <span className={`eye-pill ${c.status === 'done' ? 'green' : 'blue'}`}>{c.status === 'done' ? `${c.screened} screened` : 'planned'}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="eye-card">
            <h3>
              <Plus size={16} /> Plan a camp
            </h3>
            <div className="eye-form">
              <div className="eye-field full">
                <label htmlFor="cp-name">Camp name</label>
                <input id="cp-name" className="eye-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Free cataract screening camp" />
              </div>
              <div className="eye-field full">
                <label htmlFor="cp-place">Place</label>
                <input id="cp-place" className="eye-input" value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} placeholder="Village / school / PHC" />
              </div>
              <div className="eye-field">
                <label htmlFor="cp-date">Date</label>
                <input id="cp-date" className="eye-input" type="date" min={todayIso()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
              </div>
              <div className="eye-field">
                <label htmlFor="cp-sp">Sponsor</label>
                <input id="cp-sp" className="eye-input" value={form.sponsor} onChange={(e) => setForm({ ...form, sponsor: e.target.value })} placeholder="Lions Club, NPCBVI…" />
              </div>
              <div className="eye-field full">
                <label htmlFor="cp-team">Team</label>
                <input id="cp-team" className="eye-input" value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} />
              </div>
            </div>
            <div className="eye-row" style={{ marginTop: 10 }}>
              <span className="eye-spacer" />
              <button className="eye-btn primary" disabled={!form.name || !form.place || !form.date} onClick={create}>
                <Plus size={14} /> Plan camp
              </button>
            </div>
          </div>
        </div>

        {!draft ? (
          <div className="eye-card">
            <div className="eye-empty">Pick a camp to record its results.</div>
          </div>
        ) : (
          <div className="eye-card">
            <h3>
              {draft.name}
              <span className={`eye-pill ${draft.status === 'done' ? 'green' : 'blue'} eye-card-action`}>{draft.status}</span>
            </h3>
            <p className="eye-muted" style={{ marginTop: 0 }}>
              {draft.place} · {niceDate(draft.date)} {draft.sponsor && `· Sponsor: ${draft.sponsor}`} {draft.team && `· Team: ${draft.team}`}
            </p>
            <div className="eye-form" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
              {COUNTS.map(([k, l]) => (
                <div key={k} className="eye-field">
                  <label htmlFor={`cp-${k}`}>{l}</label>
                  <input id={`cp-${k}`} className="eye-input" type="number" min={0} value={Number(draft[k]) || 0} onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) || 0 })} />
                </div>
              ))}
            </div>
            {draft.screened > 0 && (
              <div className="eye-funnel" style={{ marginTop: 14 }}>
                {COUNTS.slice(1).map(([k, l]) => (
                  <div key={k} className="eye-funnel-row" style={{ gridTemplateColumns: '160px 1fr 40px' }}>
                    <span>{l}</span>
                    <div className="eye-bar">
                      <i style={{ width: `${Math.min(100, ((Number(draft[k]) || 0) / draft.screened) * 100)}%` }} />
                    </div>
                    <span className="eye-num">{Number(draft[k]) || 0}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="eye-field" style={{ marginTop: 12 }}>
              <label htmlFor="cp-notes">Notes</label>
              <textarea id="cp-notes" className="eye-textarea" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
            </div>
            <div className="eye-row" style={{ marginTop: 12 }}>
              <span className="eye-spacer" />
              <button className="eye-btn" onClick={() => save()}>
                <Save size={14} /> Save
              </button>
              {draft.status !== 'done' && (
                <button className="eye-btn primary" onClick={() => save('done')}>
                  Mark camp done
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
