import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/appContextCore';
import { Patient, SoapNote } from '../../types';
import { consultationService } from '../../services';
import { errorMessage } from '../../services/api';
import { usePatientChart } from '../../hooks/usePatientChart';
import { displayDate, displayTime } from '../../utils/clinicDate';
import { PatientBanner } from '../layout/PatientBanner';
import { CLINICAL_TABS } from '../layout/patientTabs';
import { ScreenHeader } from '../common/ScreenHeader';
import { AiSparkle } from '../common/icons';
import { AiAskPanel } from '../common/AiAskPanel';
import { AutoTextarea } from '../common/AutoTextarea';
import { Activity, List, ListOrdered, ListTodo, Mic, Plus, Search, Sparkles, Save, CheckCheck } from 'lucide-react';
import { ws3 } from '../../utils/layout';

type NoteType = 'SOAP' | 'Free Text';
type SoapKey = 'subjective' | 'objective' | 'assessment' | 'plan';
const NOTE_PROMPTS = ['What is missing from this note?', 'Summarise the previous visits', 'Explain the latest lab results', 'Suggest a follow-up plan'];

const card: React.CSSProperties = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border-color)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-card)',
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0
};

const SOAP_META: Record<SoapKey, { letter: string; title: string; hint: string; tileBg: string; tileFg: string }> = {
  subjective: { letter: 'S', title: 'Subjective', hint: 'Complaints, history and symptoms', tileBg: 'var(--blue-light)', tileFg: 'var(--blue-text)' },
  objective: { letter: 'O', title: 'Objective', hint: 'Examination findings and vitals', tileBg: 'var(--green-light)', tileFg: 'var(--green-dark)' },
  assessment: { letter: 'A', title: 'Assessment', hint: 'Clinical impression / differential diagnosis', tileBg: 'var(--orange-light)', tileFg: 'var(--orange-dark)' },
  plan: { letter: 'P', title: 'Plan', hint: 'Investigations, treatment, advice, follow-up', tileBg: 'var(--purple-light)', tileFg: 'var(--purple-dark)' }
};

const VISITS_SHOWN = 6;
const CONSULT_TYPES = ['Follow-up', 'New Consultation', 'Review'];

/** Timeline dot colour: open notes blue, emergencies red, then by visit type. */
const visitColor = (v: SoapNote) =>
  !v.isFinal
    ? 'var(--blue-primary)'
    : v.visitType === 'Emergency'
      ? 'var(--red-rose)'
      : v.visitType === 'OPD'
        ? 'var(--orange-amber)'
        : v.visitType === 'Follow-up'
          ? 'var(--green-emerald)'
          : 'var(--text-muted)';

/** Starting text for Free Text mode when a note has none of its own. */
const composeFreeText = (patient: Patient | null, note: SoapNote) => {
  const header = [
    `CLINICAL ENCOUNTER NOTE - ${note.visitDate.toUpperCase()}`,
    patient ? `Patient: ${patient.name} (${patient.age}${patient.gender.charAt(0)}) | UHID: ${patient.uhid}` : '',
    [note.doctor, note.department].filter(Boolean).join(' | ')
  ].filter(Boolean);
  const sections = (
    [
      ['CHIEF COMPLAINT', note.reason],
      ['HISTORY', note.subjective],
      ['EXAMINATION', note.objective],
      ['IMPRESSION', note.assessment],
      ['PLAN', note.plan]
    ] as const
  )
    .filter(([, text]) => text)
    .map(([title, text]) => `${title}:\n${text}`);
  return [...header, '', ...sections].join('\n').trim();
};

/**
 * The patient's clinical notes: the visits on the left, the note being written in the middle (SOAP or free text),
 * and the AI assistant on the right. Only what saves to the record is on screen.
 */
export const ClinicalNotesScreen: React.FC = () => {
  const { activePatient, showToast, setActiveScreen, user } = useApp();
  const uhid = activePatient?.uhid;
  const { chart, patchChart } = usePatientChart(uhid);
  const [selectedVisitId, setSelectedVisitId] = useState('');
  /** A note started with "New Note" and not yet saved. */
  const [newNote, setNewNote] = useState<SoapNote | null>(null);
  const [visitQuery, setVisitQuery] = useState('');
  const [showOlder, setShowOlder] = useState(false);
  const [noteType, setNoteType] = useState<NoteType>('SOAP');
  const [saving, setSaving] = useState(false);
  // The AI panel: which section "Add" writes to, and questions asked by buttons outside the panel.
  const [applyTo, setApplyTo] = useState<SoapKey>('plan');
  const [aiRequest, setAiRequest] = useState<{ key: number; question?: string }>({ key: 0 });
  const askAi = (question: string, target?: SoapKey) => {
    if (target) setApplyTo(target);
    setAiRequest((r) => ({ key: r.key + 1, question }));
  };
  const [consultType, setConsultType] = useState('Follow-up');

  // Editor state, loaded from the selected visit's note.
  const [soap, setSoap] = useState<Record<SoapKey, string>>({ subjective: '', objective: '', assessment: '', plan: '' });
  const [reason, setReason] = useState('');
  const [icdCode, setIcdCode] = useState('');
  const [icdDesc, setIcdDesc] = useState('');
  const [freeTextNote, setFreeTextNote] = useState('');

  const unsavedNew = newNote && newNote.uhid === uhid ? newNote : null;
  const allVisits = [...(unsavedNew ? [unsavedNew] : []), ...(chart?.visits ?? [])];
  const visitKey = (v: SoapNote) => v.id ?? 'new';
  const shownVisits = showOlder ? allVisits : allVisits.slice(0, VISITS_SHOWN);
  const q = visitQuery.trim().toLowerCase();
  const visits = q
    ? allVisits.filter((v) => `${v.visitDate} ${v.visitType} ${v.doctor} ${v.reason ?? ''}`.toLowerCase().includes(q))
    : shownVisits;
  const selectedVisit = allVisits.find((v) => visitKey(v) === selectedVisitId) ?? allVisits[0];
  const selectedKey = selectedVisit ? `${uhid}:${visitKey(selectedVisit)}` : '';
  const vitals = activePatient?.vitals;
  const olderCount = allVisits.length - VISITS_SHOWN;

  // Load the editor whenever a different note is opened.
  useEffect(() => {
    if (!selectedVisit) return;
    setSoap({
      subjective: selectedVisit.subjective,
      objective: selectedVisit.objective,
      assessment: selectedVisit.assessment,
      plan: selectedVisit.plan
    });
    setReason(selectedVisit.reason ?? '');
    setIcdCode(selectedVisit.icd10[0]?.code ?? '');
    setIcdDesc(selectedVisit.icd10[0]?.description ?? '');
    setConsultType(selectedVisit.visitType || 'Follow-up');
    setFreeTextNote(selectedVisit.freeText || composeFreeText(activePatient, selectedVisit));
    // Keyed on the note's identity, not the object, so a save does not reset edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKey]);

  const updateSoap = (key: SoapKey, value: string) => setSoap((prev) => ({ ...prev, [key]: value }));

  const startNewNote = () => {
    if (!activePatient) return;
    setNewNote({
      uhid: activePatient.uhid,
      visitDate: displayDate(),
      visitTime: displayTime(),
      visitType: 'Follow-up',
      doctor: user?.name ?? '',
      department: activePatient.department,
      reason: '',
      subjective: '',
      objective: '',
      assessment: '',
      plan: '',
      icd10: [],
      isFinal: false
    });
    setSelectedVisitId('new');
    setNoteType('SOAP');
  };

  const saveNote = async (final: boolean) => {
    if (!selectedVisit || saving) return;
    const existing = selectedVisit.icd10;
    const icd10 = icdCode.trim()
      ? [{ code: icdCode.trim(), description: icdDesc.trim(), type: existing[0]?.type ?? 'Acute' }, ...existing.slice(1)]
      : existing.slice(1);
    // Only keep free text the doctor actually wrote, not the generated starting text.
    const composed = composeFreeText(activePatient, selectedVisit);
    setSaving(true);
    try {
      const saved = await consultationService.saveSoapNote({
        ...selectedVisit,
        ...soap,
        reason,
        icd10,
        visitType: consultType,
        freeText: freeTextNote === composed ? selectedVisit.freeText ?? '' : freeTextNote,
        isFinal: final
      });
      patchChart((c) => ({
        ...c,
        visits: selectedVisit.id ? c.visits.map((v) => (v.id === saved.id ? saved : v)) : [saved, ...c.visits]
      }));
      if (!selectedVisit.id) setNewNote(null);
      setSelectedVisitId(saved.id ?? '');
      showToast(final ? 'Note finalised and saved to EMR' : 'Draft saved');
    } catch (err) {
      showToast(`Note not saved: ${errorMessage(err)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  /** Adds an AI suggestion the doctor accepted to the chosen SOAP section, as a new line. */
  const applySuggestion = (key: SoapKey, text: string) => {
    setSoap((prev) => ({ ...prev, [key]: prev[key].trim() ? `${prev[key]}\n${text}` : text }));
    showToast(`Added to ${SOAP_META[key].title}`);
  };

  /** What the AI sees of the note on screen. */
  const notesDraft = () =>
    [
      `Note type: ${noteType}; consultation: ${consultType}`,
      `Chief complaint: ${reason || '(empty)'}`,
      ...(['subjective', 'objective', 'assessment', 'plan'] as SoapKey[]).map((k) => `${SOAP_META[k].title}: ${soap[k] || '(empty)'}`),
      `Diagnosis: ${[icdCode, icdDesc].filter(Boolean).join(' ') || '(none)'}`,
      ...(noteType === 'Free Text' ? [`Free text: ${freeTextNote}`] : [])
    ].join('\n');

  /** The latest recorded vitals as one line, for Objective. */
  const vitalsLine = () => {
    if (!vitals) return '';
    const parts = [
      vitals.bpSystolic && vitals.bpDiastolic ? `BP ${vitals.bpSystolic}/${vitals.bpDiastolic} mmHg` : '',
      vitals.heartRate ? `HR ${vitals.heartRate} bpm` : '',
      vitals.temperature ? `Temp ${vitals.temperature}°F` : '',
      vitals.spo2 ? `SpO₂ ${vitals.spo2}%` : '',
      vitals.weightKg ? `Weight ${vitals.weightKg} kg` : ''
    ].filter(Boolean);
    return parts.length ? `Vitals (${vitals.recordedAt}): ${parts.join(', ')}` : '';
  };
  const addVitals = () => {
    const line = vitalsLine();
    if (!line) return showToast('No vitals recorded for this patient.', 'info');
    if (soap.objective.includes(line)) return showToast('Latest vitals are already in Objective.', 'info');
    updateSoap('objective', soap.objective.trim() ? `${soap.objective}\n${line}` : line);
  };

  const listPrefix = (kind: 'bullet' | 'number' | 'check') => {
    const lines = soap.subjective.split('\n').map((l) => l.replace(/^(•|\d+\.|☐)\s*/, ''));
    updateSoap('subjective', lines.map((l, i) => `${kind === 'bullet' ? '• ' : kind === 'number' ? `${i + 1}. ` : '☐ '}${l}`).join('\n'));
  };

  /** One action per section, each doing something real. */
  const sectionAction = (key: SoapKey) => {
    const cfg = {
      subjective: { label: 'Dictate', icon: Mic, run: () => setActiveScreen('voice-to-notes') },
      objective: { label: 'Add latest vitals', icon: Activity, run: addVitals },
      assessment: { label: 'AI suggestions', icon: Sparkles, run: () => askAi('Suggest a possible assessment / differential diagnosis for this note, as short lines.', 'assessment') },
      plan: { label: 'AI plan', icon: Sparkles, run: () => askAi('Suggest a plan (investigations, treatment, advice, follow-up) for this note, as short lines.', 'plan') }
    }[key];
    const Icon = cfg.icon;
    return (
      <button className="soap-ai-btn" onClick={cfg.run}>
        <Icon size={14} />
        <span>{cfg.label}</span>
      </button>
    );
  };

  const renderSoapSection = (key: SoapKey) => {
    const meta = SOAP_META[key];
    return (
      <div key={key} className="soap-sec" style={{ borderLeftColor: meta.tileFg }}>
        <div className="soap-sec-head">
          <span className="soap-letter" style={{ background: meta.tileBg, color: meta.tileFg }}>{meta.letter}</span>
          <div className="soap-sec-title">
            <span>{meta.title}</span>
            <small>{meta.hint}</small>
          </div>
          {key === 'subjective' && (
            <div className="soap-toolbar" role="toolbar" aria-label="List style">
              <button title="Bulleted list" aria-label="Bulleted list" onClick={() => listPrefix('bullet')}>
                <List size={15} />
              </button>
              <button title="Numbered list" aria-label="Numbered list" onClick={() => listPrefix('number')}>
                <ListOrdered size={15} />
              </button>
              <button title="Checklist" aria-label="Checklist" onClick={() => listPrefix('check')}>
                <ListTodo size={15} />
              </button>
            </div>
          )}
          {sectionAction(key)}
        </div>
        <AutoTextarea
          label={meta.title}
          value={soap[key]}
          onChange={(v) => updateSoap(key, v)}
          placeholder={`Write the ${meta.title.toLowerCase()} here…`}
          style={{ fontSize: 14, lineHeight: 1.6, minHeight: 64, padding: '10px 12px', borderRadius: 8, background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
        />
      </div>
    );
  };

  return (
    <div className="page-scroll-body">
      <ScreenHeader title="EMR / Clinical Notes" subtitle="Write and review the patient's clinical notes" />

      <PatientBanner
        metrics={[
          { label: 'Last Visit', value: activePatient?.lastVisit ?? '—' },
          { label: 'Department', value: activePatient?.department ?? '—' },
          { label: 'Blood Group', value: activePatient?.bloodGroup || '—' }
        ]}
        action={null}
        tabs={CLINICAL_TABS}
        activeTab="emr"
      />

      <div className="ws-3" style={{ ...ws3('260px', '380px', 'minmax(0, 250fr) minmax(0, 660fr) minmax(0, 370fr)'), gap: 12, alignItems: 'stretch' }}>
        {/* Left: visits */}
        <div style={{ ...card, padding: 12, gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h4 style={{ fontSize: 16, fontWeight: 700 }}>Visits</h4>
            <button className="btn-primary" style={{ height: 34, padding: '0 14px', fontSize: 13, gap: 6 }} onClick={startNewNote} disabled={!activePatient}>
              <Plus size={15} />
              <span>New note</span>
            </button>
          </div>
          <div className="chat-search" style={{ margin: 0 }}>
            <Search size={15} />
            <input placeholder="Search visits" value={visitQuery} onChange={(e) => setVisitQuery(e.target.value)} aria-label="Search visits" />
          </div>
          <div className="emr-visits">
            {visits.map((visit) => {
              const isSelected = selectedVisit !== undefined && visitKey(selectedVisit) === visitKey(visit);
              return (
                <button key={visitKey(visit)} className={`emr-visit${isSelected ? ' active' : ''}`} onClick={() => setSelectedVisitId(visitKey(visit))}>
                  <span className="emr-visit-dot" style={{ background: visitColor(visit) }} />
                  <span className="emr-visit-main">
                    <b>
                      {visit.visitDate} <small>{visit.visitTime}</small>
                    </b>
                    <span>
                      {visit.id ? visit.visitType : `${visit.visitType} · not saved`}
                      {visit.doctor ? ` · ${visit.doctor}` : ''}
                    </span>
                    {visit.reason && <small>{visit.reason}</small>}
                  </span>
                  {!visit.isFinal && <span className="emr-draft">Draft</span>}
                </button>
              );
            })}
            {!visits.length && (
              <p className="chat-empty-note">{q ? <>No visits match “{visitQuery}”.</> : chart ? 'No visits yet. Start a new note.' : 'Loading visits…'}</p>
            )}
          </div>
          {!q && !showOlder && olderCount > 0 && (
            <button className="btn-secondary" style={{ height: 34, fontSize: 13 }} onClick={() => setShowOlder(true)}>
              Show {olderCount} older visit{olderCount === 1 ? '' : 's'}
            </button>
          )}
        </div>

        {/* Center: the note */}
        <div style={{ ...card, padding: 14, gap: 12 }}>
          <div className="emr-note-head">
            <div>
              <h3>{selectedVisit ? `Clinical note · ${selectedVisit.visitDate}` : 'Clinical note'}</h3>
              {selectedVisit && (
                <small>
                  {selectedVisit.visitTime}
                  {selectedVisit.doctor ? ` · ${selectedVisit.doctor}` : ''}
                </small>
              )}
            </div>
            {selectedVisit && <span className={`status-pill ${selectedVisit.isFinal ? 'completed' : 'blue'}`}>{selectedVisit.isFinal ? 'Final' : 'Draft'}</span>}
            <div className="emr-mode" role="tablist" aria-label="Note format">
              {(['SOAP', 'Free Text'] as const).map((t) => (
                <button key={t} role="tab" aria-selected={noteType === t} className={noteType === t ? 'active' : ''} onClick={() => setNoteType(t)}>
                  {t === 'SOAP' ? 'SOAP' : 'Free text'}
                </button>
              ))}
            </div>
          </div>

          {!selectedVisit && <p className="data-empty">{chart ? 'No clinical notes for this patient yet. Use “New note” to start one.' : 'Loading notes…'}</p>}

          {selectedVisit && (
            <div className="emr-fields">
              <label className="emr-field emr-field-wide">
                <span>Chief complaint</span>
                <input className="input-field" placeholder="e.g. Fever and cough for 3 days" value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <label className="emr-field">
                <span>Consultation type</span>
                <select className="form-select" value={consultType} onChange={(e) => setConsultType(e.target.value)}>
                  {(CONSULT_TYPES.includes(consultType) ? CONSULT_TYPES : [consultType, ...CONSULT_TYPES]).map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {selectedVisit && noteType === 'SOAP' && (['subjective', 'objective', 'assessment', 'plan'] as const).map(renderSoapSection)}

          {selectedVisit && noteType === 'Free Text' && (
            <div className="soap-sec">
              <div className="soap-sec-head">
                <div className="soap-sec-title">
                  <span>Free-text note</span>
                  <small>Write it your way; AI can sort it into SOAP</small>
                </div>
                <button
                  className="soap-ai-btn"
                  onClick={() =>
                    freeTextNote.trim()
                      ? askAi('Organise this free-text note into Subjective, Objective, Assessment and Plan lines, keeping only what is written.', 'subjective')
                      : showToast('Write the free-text note first.', 'info')
                  }
                >
                  <Sparkles size={14} />
                  <span>Sort into SOAP</span>
                </button>
              </div>
              <AutoTextarea
                label="Free text note"
                value={freeTextNote}
                onChange={setFreeTextNote}
                style={{ fontSize: 14, lineHeight: 1.6, minHeight: 280, padding: '10px 12px', borderRadius: 8, background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
              />
            </div>
          )}

          {selectedVisit && (
            <div className="emr-footer">
              <label className="emr-field emr-diagnosis">
                <span>Diagnosis (ICD-10)</span>
                <div className="emr-icd">
                  <input aria-label="ICD-10 code" placeholder="Code" value={icdCode} onChange={(e) => setIcdCode(e.target.value)} className="emr-icd-code" />
                  <input aria-label="Diagnosis" placeholder="Diagnosis" value={icdDesc} onChange={(e) => setIcdDesc(e.target.value)} />
                  <button aria-label="Suggest ICD-10 codes with AI" title="Suggest ICD-10 codes with AI" onClick={() => askAi("Suggest the most fitting ICD-10 codes (code and description) for this note's assessment.", 'assessment')}>
                    <Sparkles size={15} />
                  </button>
                </div>
              </label>
              <div className="emr-actions">
                <button className="btn-secondary" style={{ height: 40, padding: '0 18px', fontSize: 14, gap: 7 }} onClick={() => void saveNote(false)} disabled={saving}>
                  <Save size={16} />
                  Save draft
                </button>
                <button className="btn-primary" style={{ height: 40, padding: '0 20px', fontSize: 14, gap: 7 }} onClick={() => void saveNote(true)} disabled={saving}>
                  <CheckCheck size={16} />
                  {saving ? 'Saving…' : 'Save & finalise'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: AI Clinical Assistant (real AI on this patient's record) */}
        <div style={{ ...card, padding: 12, gap: 10, background: 'var(--bg-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 16, fontWeight: 700, whiteSpace: 'nowrap' }}>
              <AiSparkle size={20} />
              AI Assistant
            </span>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Add to
              <select
                className="form-select"
                aria-label="Section that AI suggestions are added to"
                value={applyTo}
                onChange={(e) => setApplyTo(e.target.value as SoapKey)}
                style={{ height: 32, fontSize: 13, width: 'auto', padding: '0 24px 0 8px' }}
              >
                {(['subjective', 'objective', 'assessment', 'plan'] as SoapKey[]).map((k) => (
                  <option key={k} value={k}>
                    {SOAP_META[k].title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
            <AiAskPanel
              context="clinical-notes"
              uhid={uhid}
              getDraft={notesDraft}
              starters={NOTE_PROMPTS}
              autoAsk={aiRequest.question}
              autoAskKey={aiRequest.key}
              placeholder="Ask about this patient… (type or speak)"
              onApply={(text) => applySuggestion(applyTo, text)}
              applyLabel={`Add to ${SOAP_META[applyTo].title}`}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
