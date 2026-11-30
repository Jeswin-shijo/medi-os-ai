import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCheck, Clock, FileText, LayoutTemplate, Mic, MicOff, NotebookPen, Star, Trash2, X } from 'lucide-react';
import { nursingService } from '../../../services/nursing';
import { useNurseAction, useNurseData, useNurseWard } from '../../../hooks/useNursing';
import { useSpeechInput, type SpeechLang } from '../../../hooks/useSpeechInput';
import { useApp } from '../../../context/appContextCore';
import { Avatar } from '../../common/Avatar';
import { EmptyState, LoadingRows, NurseHeader, SearchBox, StatusChip, Tabs, VitalsTiles, ageSex, fmtDay, fmtTime, matches } from '../NurseUi';
import { NOTE_TEMPLATES, NOTE_TYPES, NOTE_TYPE_LABEL } from '../../../utils/nursing';

type PanelTab = 'notes' | 'history';

export const NursingNotesScreen: React.FC = () => {
  const [ward] = useNurseWard();
  const { user, showToast } = useApp();
  const patients = useNurseData(() => nursingService.patients(ward), [ward], 60_000);
  const [sel, setSel] = useState<string | null>(null);
  const [pq, setPq] = useState('');
  const [type, setType] = useState('');
  const [range, setRange] = useState('today');
  const [tab, setTab] = useState<PanelTab>('notes');
  const list = useMemo(() => (patients.data?.patients ?? []).filter((p) => matches(pq, p.name, p.uhid, p.bedShort)), [patients.data, pq]);
  const p = patients.data?.patients.find((x) => x.uhid === sel) ?? list[0] ?? null;
  const notesRange = tab === 'history' ? 'all' : range;
  const notes = useNurseData(() => nursingService.notes(ward, { uhid: p?.uhid, type: type || undefined, range: notesRange }), [ward, p?.uhid, type, notesRange]);
  const counts = useNurseData(() => nursingService.notes(ward, { range: 'today' }), [ward]).data?.counts;
  const { busy, run } = useNurseAction();

  // the composer
  const [ntype, setNtype] = useState('general');
  const [text, setText] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagIn, setTagIn] = useState('');
  const [important, setImportant] = useState(false);
  const [showTpl, setShowTpl] = useState(false);
  const [lang, setLang] = useState<SpeechLang>('en-IN');
  const speech = useSpeechInput(
    (t) => setText((cur) => `${cur}${cur && !cur.endsWith(' ') ? ' ' : ''}${t}`.slice(0, 1000)),
    (m) => showToast(m, 'error')
  );
  useEffect(() => {
    setText('');
    setTags([]);
    setImportant(false);
  }, [p?.uhid]);
  const addTag = () => {
    const t = tagIn.trim();
    if (t && !tags.includes(t) && tags.length < 8) setTags([...tags, t]);
    setTagIn('');
  };
  const save = async () => {
    if (!p || text.trim().length < 3) return;
    const ok = await run('save', () => nursingService.addNote({ uhid: p.uhid, type: ntype, text: text.trim(), tags, important }), 'Note saved');
    if (ok) {
      setText('');
      setTags([]);
      setImportant(false);
    }
  };

  return (
    <div className="nr-screen">
      <NurseHeader
        icon={NotebookPen}
        title="Nursing Notes"
        subtitle="Document care, track progress, ensure continuity"
        onRefresh={() => { patients.reload(); notes.reload(); }}
        refreshing={notes.loading}
        kpis={[
          { label: 'Total notes', value: counts?.total ?? '—', icon: FileText, tone: 'blue' },
          { label: 'Today', value: counts?.today ?? '—', icon: CheckCheck, tone: 'green' },
          { label: 'Pending review', value: counts?.pendingReview ?? '—', icon: Clock, tone: 'violet' },
          { label: 'Critical note', value: counts?.critical ?? '—', icon: Star, tone: 'amber' }
        ]}
      />
      <div className="nr-toolbar nr-toolbar-card">
        <select className="nr-select" value={type} onChange={(e) => setType(e.target.value)} aria-label="Note type">
          <option value="">All types</option>
          {NOTE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
        <label className="nr-select-wrap">
          <CalendarDays size={15} />
          <select className="nr-select" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Period">
            <option value="today">Today</option>
            <option value="24h">Last 24 hours</option>
            <option value="7d">Last 7 days</option>
            <option value="all">All</option>
          </select>
        </label>
      </div>
      <div className="nr-notes-layout">
        <section className="nr-card nr-list-col">
          <h3 className="nr-card-title">Patients</h3>
          <SearchBox value={pq} onChange={setPq} placeholder="Search patient, UHID…" />
          {patients.loading && !patients.data ? (
            <LoadingRows rows={5} />
          ) : (
            <ul className="nr-vlist">
              {list.map((x) => (
                <li key={x.uhid}>
                  <button type="button" className={`nr-vrow${p?.uhid === x.uhid ? ' is-selected' : ''}`} onClick={() => setSel(x.uhid)}>
                    <span className="nr-person-avatar">
                      <Avatar name={x.name} size={40} radius="10px" />
                      <span className={`nr-person-dot nr-dot-${x.status}`} />
                    </span>
                    <span className="nr-vrow-id">
                      <b>{x.name}</b>
                      <small>UHID: {x.uhid}</small>
                      <small>Bed: {x.bedShort}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="nr-foot-note">Showing {list.length} of {patients.data?.patients.length ?? 0} patients</p>
        </section>

        <section className="nr-card nr-main">
          {p ? (
            <>
              <div className="nr-note-head">
                <Avatar name={p.name} size={84} radius="50%" />
                <div>
                  <div className="nr-vhead-name"><h2>{p.name}</h2><StatusChip status={p.status} /></div>
                  <p className="nr-muted">UHID: {p.uhid} · {ageSex(p.age, p.gender)}</p>
                  <p className="nr-muted">{p.bedShort} · {p.wardName}</p>
                </div>
                <VitalsTiles v={p.latest} compact />
              </div>
              <Tabs<PanelTab> label="Notes" value={tab} onChange={setTab} tabs={[{ id: 'notes', label: 'Notes' }, { id: 'history', label: 'History' }]} />
              {notes.loading && !notes.data ? (
                <LoadingRows />
              ) : !notes.data?.notes.length ? (
                <EmptyState icon={NotebookPen} title={tab === 'history' ? 'No notes for this patient yet' : 'No notes in this period'} text="Write the first note on the right." />
              ) : (
                <ol className="nr-note-tl">
                  {notes.data.notes.map((n) => (
                    <li key={n.id} className={`nr-note nr-note-${n.type}`}>
                      <span className="nr-note-time">
                        <b>{fmtTime(n.at)}</b>
                        <small>{fmtDay(n.at)}</small>
                      </span>
                      <div className="nr-note-card">
                        <div className="nr-note-top">
                          <b>{NOTE_TYPE_LABEL[n.type] ?? n.type} note</b>
                          <span className="nr-note-by"><Avatar name={n.by} size={22} /> {n.by}</span>
                        </div>
                        <p>{n.text}</p>
                        <div className="nr-note-tags">
                          {n.important && !n.reviewedAt && <span className="nr-tag nr-tag-red">Awaiting review</span>}
                          {n.reviewedAt && <span className="nr-tag nr-tag-green">Reviewed by {n.reviewedBy}</span>}
                          {n.tags.map((t) => <span key={t} className="nr-tag">{t}</span>)}
                          {n.important && !n.reviewedAt && n.byId !== user?.id && (
                            <button type="button" className="nr-btn-sm" disabled={busy === n.id} onClick={() => void run(n.id, () => nursingService.reviewNote(n.id), 'Note reviewed')}>
                              <CheckCheck size={13} /> Mark reviewed
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </>
          ) : (
            <EmptyState title="No patient selected" />
          )}
        </section>

        <section className="nr-card nr-composer">
          <div className="nr-seg nr-seg-full">
            <button type="button" className="is-on"><NotebookPen size={16} /> Add note</button>
            <button type="button" onClick={() => setShowTpl((s) => !s)}><LayoutTemplate size={16} /> Quick templates</button>
          </div>
          {showTpl && (
            <ul className="nr-templates">
              {NOTE_TEMPLATES.map((t) => (
                <li key={t.label}>
                  <button type="button" onClick={() => { setNtype(t.type); setText(t.text); setTags(t.tags); setShowTpl(false); }}>
                    <b>{t.label}</b>
                    <small>{t.text}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <label className="form-label" htmlFor="nt-type">Note type</label>
          <select id="nt-type" className="input-field" value={ntype} onChange={(e) => setNtype(e.target.value)}>
            {NOTE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
          <label className="form-label" htmlFor="nt-text">Note details</label>
          <textarea id="nt-text" className="input-field nr-note-text" rows={6} maxLength={1000} value={speech.interim ? `${text} ${speech.interim}` : text} onChange={(e) => setText(e.target.value)} placeholder={p ? `Note for ${p.name}…` : 'Choose a patient first'} disabled={!p} />
          <span className="nr-muted nr-small nr-right">{text.length}/1000</span>
          <div className="nr-grid-2 nr-gap-sm">
            <button
              type="button"
              className={`nr-voice-btn${speech.listening ? ' is-live' : ''}`}
              disabled={!p || !speech.supported}
              onClick={() => (speech.listening ? speech.stop() : speech.start(lang))}
              title={speech.supported ? undefined : 'Voice needs Chrome or Edge'}
            >
              {speech.listening ? <MicOff size={18} /> : <Mic size={18} />} {speech.listening ? 'Stop' : 'Voice to text'}
            </button>
            <select className="input-field" value={lang} onChange={(e) => setLang(e.target.value as SpeechLang)} aria-label="Voice language">
              <option value="en-IN">English</option>
              <option value="ta-IN">தமிழ் (Tamil)</option>
            </select>
          </div>
          <label className="form-label">Tags</label>
          <div className="nr-tag-input">
            {tags.map((t) => (
              <span key={t} className="nr-tag nr-tag-blue">{t}<button type="button" aria-label={`Remove ${t}`} onClick={() => setTags(tags.filter((x) => x !== t))}><X size={12} /></button></span>
            ))}
            <input value={tagIn} onChange={(e) => setTagIn(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); addTag(); } }} onBlur={addTag} placeholder={tags.length ? '' : 'Type a tag, press Enter'} maxLength={30} aria-label="Add a tag" />
          </div>
          <label className="nr-check">
            <input type="checkbox" checked={important || ntype === 'critical'} disabled={ntype === 'critical'} onChange={(e) => setImportant(e.target.checked)} />
            <Star size={14} className="nr-text-amber" /> Mark as important (needs review by another nurse or the doctor)
          </label>
          <div className="nr-grid-2 nr-gap-sm">
            <button type="button" className="btn-primary" disabled={!p || text.trim().length < 3 || busy !== null} onClick={() => void save()}>
              {busy === 'save' ? 'Saving…' : 'Save note'}
            </button>
            <button type="button" className="btn-secondary" onClick={() => { setText(''); setTags([]); setImportant(false); }}>
              <Trash2 size={15} /> Clear
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
