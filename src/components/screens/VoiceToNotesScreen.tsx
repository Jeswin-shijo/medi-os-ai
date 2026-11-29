import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/appContextCore';
import { PatientBanner } from '../layout/PatientBanner';
import { ScreenHeader } from '../common/ScreenHeader';
import { AutoTextarea } from '../common/AutoTextarea';
import { mockQuickTemplates } from '../../mock/voiceToNotesData';
import { consultationService } from '../../services';
import { displayDate, displayTime } from '../../utils/clinicDate';
import type { SoapNote } from '../../types';
import {
  CalendarDays,
  Captions,
  Check,
  ChevronDown,
  CircleHelp,
  ClipboardList,
  Copy,
  FileText,
  Languages,
  ListChecks,
  Mic,
  MicVocal,
  NotebookPen,
  Pause,
  PhoneCall,
  Play,
  Plus,
  RefreshCw,
  Save,
  Scissors,
  Send,
  Settings,
  SquarePen,
  type LucideIcon
} from 'lucide-react';
import { ws3 } from '../../utils/layout';

type SoapKey = 'subjective' | 'objective' | 'assessment' | 'plan';
type CenterTab = 'Transcription' | 'Clinical Note Draft' | 'Summary' | 'Action Items';

const CENTER_TABS: { id: CenterTab; icon: LucideIcon }[] = [
  { id: 'Transcription', icon: Captions },
  { id: 'Clinical Note Draft', icon: NotebookPen },
  { id: 'Summary', icon: FileText },
  { id: 'Action Items', icon: ListChecks }
];

const TEMPLATE_ICONS: Record<string, LucideIcon> = {
  'qt-1': ClipboardList,
  'qt-2': CalendarDays,
  'qt-3': FileText,
  'qt-4': Scissors,
  'qt-5': Send,
  'qt-6': PhoneCall
};

const SOAP_CHIPS: Record<SoapKey, { letter: string; title: string; color: string }> = {
  subjective: { letter: 'S', title: 'Subjective', color: 'var(--blue-primary)' },
  objective: { letter: 'O', title: 'Objective', color: 'var(--green-emerald)' },
  assessment: { letter: 'A', title: 'Assessment', color: 'var(--orange-amber)' },
  plan: { letter: 'P', title: 'Plan', color: 'var(--purple-ai)' }
};

const MODES = ['Consultation Mode', 'Dictation Mode', 'Procedure Mode'];

type SpeechRecognitionResultLike = { isFinal: boolean; 0: { transcript: string } };
type SpeechRecognitionEventLike = { resultIndex: number; results: ArrayLike<SpeechRecognitionResultLike> };
type SpeechRecognitionLike = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;
type TranscriptLine = { id: number; time: string; text: string };

const cardStyle: React.CSSProperties = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border-color)',
  borderRadius: 'var(--radius-lg)',
  boxShadow: 'var(--shadow-card)',
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0
};
const fieldLabel: React.CSSProperties = { display: 'block', fontSize: 12, color: 'var(--text-primary)', marginBottom: 3 };

/** Select with a leading icon, as in the Record Consultation panel. */
const IconSelect: React.FC<{
  icon: LucideIcon;
  value: string;
  options: string[];
  onChange: (v: string) => void;
  label: string;
  prefix?: string;
}> = ({ icon: Icon, value, options, onChange, label, prefix }) => (
  <div style={{ position: 'relative' }}>
    <Icon size={15} style={{ position: 'absolute', left: 11, top: 9, color: 'var(--blue-text)', pointerEvents: 'none' }} />
    <select
      aria-label={label}
      className="form-select"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{ height: 33, fontSize: 12, paddingLeft: 33, appearance: 'none', borderRadius: 6 }}
    >
      {options.map((o) => (
        <option key={o} value={o}>
          {prefix ? `${prefix}${o}` : o}
        </option>
      ))}
    </select>
    <ChevronDown size={14} style={{ position: 'absolute', right: 10, top: 10, color: 'var(--text-primary)', pointerEvents: 'none' }} />
  </div>
);

export const VoiceToNotesScreen: React.FC = () => {
  const { activePatient } = useApp();
  return <VoiceToNotesWorkspace key={activePatient?.uhid ?? 'no-patient'} />;
};

const VoiceToNotesWorkspace: React.FC = () => {
  const { showToast, setActiveScreen, activePatient, user } = useApp();
  const [isRecording, setIsRecording] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptLine[]>([]);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [centerTab, setCenterTab] = useState<CenterTab>('Transcription');
  const [mode, setMode] = useState(MODES[0]);
  const [showModeMenu, setShowModeMenu] = useState(false);
  const [language, setLanguage] = useState('English');
  const [noteTemplate, setNoteTemplate] = useState('SOAP (Default)');
  const [activeTemplate, setActiveTemplate] = useState('qt-1');
  const [isEditing, setIsEditing] = useState(false);
  const [note, setNote] = useState({ subjective: '', objective: '', assessment: '', plan: '' });
  const [noteUhid, setNoteUhid] = useState(activePatient?.uhid);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recordingActiveRef = useRef(false);
  const timerSecondsRef = useRef(0);
  const transcriptIdRef = useRef(0);

  // Timer tick effect when recording
  useEffect(() => {
    if (!isRecording) return;
    const interval = setInterval(() => {
      timerSecondsRef.current += 1;
      setTimerSeconds(timerSecondsRef.current);
    }, 1000);
    return () => clearInterval(interval);
  }, [isRecording]);

  useEffect(() => () => {
    recordingActiveRef.current = false;
    recognitionRef.current?.abort();
  }, []);

  const formatTimer = (totalSeconds: number) => {
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
  };

  const transcriptText = transcript.map((line) => line.text).join(' ').trim();

  const startRecognition = () => {
    if (!activePatient) {
      showToast('Select a patient before starting a transcription.', 'info');
      return;
    }
    const speechWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor;
      webkitSpeechRecognition?: SpeechRecognitionConstructor;
    };
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      recordingActiveRef.current = false;
      setIsRecording(false);
      showToast('Speech recognition is not supported by this browser. Try the latest Chrome or Edge.', 'error');
      return;
    }

    const recognition = new Recognition();
    recognitionRef.current = recognition;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = language.startsWith('Tamil') ? 'ta-IN'
      : language.startsWith('Hindi') ? 'hi-IN'
        : language.startsWith('Malayalam') ? 'ml-IN' : 'en-US';
    recognition.onresult = (event) => {
      let interim = '';
      const finalLines: TranscriptLine[] = [];
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result[0].transcript.trim();
        if (!text) continue;
        if (result.isFinal) {
          finalLines.push({ id: ++transcriptIdRef.current, time: formatTimer(timerSecondsRef.current), text });
        } else {
          interim += `${text} `;
        }
      }
      if (finalLines.length) setTranscript((current) => [...current, ...finalLines]);
      setInterimTranscript(interim.trim());
    };
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        recordingActiveRef.current = false;
        setIsRecording(false);
        showToast('Microphone access was denied. Allow microphone access in your browser and try again.', 'error');
      } else if (event.error === 'audio-capture' || event.error === 'language-not-supported') {
        recordingActiveRef.current = false;
        setIsRecording(false);
        showToast(`Speech recognition stopped: ${event.error}`, 'error');
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        showToast(`Speech recognition error: ${event.error}`, 'error');
      }
    };
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null;
      if (recordingActiveRef.current && !recognitionRef.current) window.setTimeout(startRecognition, 250);
    };
    try {
      recognition.start();
      recordingActiveRef.current = true;
      setIsRecording(true);
    } catch {
      recordingActiveRef.current = false;
      setIsRecording(false);
      showToast('Could not start speech recognition. Check microphone permissions and try again.', 'error');
    }
  };

  const handlePause = () => {
    if (isRecording) {
      recordingActiveRef.current = false;
      recognitionRef.current?.stop();
      setIsRecording(false);
      showToast('Transcription paused');
    } else {
      startRecognition();
    }
  };

  const handleStop = () => {
    recordingActiveRef.current = false;
    recognitionRef.current?.stop();
    setIsRecording(false);
    setInterimTranscript('');
    showToast('Transcription stopped');
  };

  const handleGenerateNote = () => {
    if (!transcriptText) {
      showToast('Record some speech before creating a note draft.', 'info');
      return;
    }
    setNote({ subjective: transcriptText, objective: '', assessment: '', plan: '' });
    setNoteUhid(activePatient?.uhid);
    setCenterTab('Clinical Note Draft');
    setIsEditing(true);
    showToast('Draft created from the captured transcript. Review and complete the clinical sections.', 'info');
  };

  const handleSaveToEmr = async () => {
    if (!activePatient) {
      showToast('Select a patient before saving this note.', 'error');
      return;
    }
    if (noteUhid !== activePatient.uhid) {
      showToast('This draft belongs to a different patient. Create a new draft for the selected patient.', 'error');
      return;
    }
    if (!Object.values(note).some((value) => value.trim())) {
      showToast('Create or enter a note before saving.', 'info');
      return;
    }
    const soapNote: SoapNote = {
      uhid: activePatient.uhid,
      visitDate: displayDate(),
      visitTime: displayTime(),
      visitType: noteTemplate === 'SOAP (Default)' ? 'OPD' : noteTemplate,
      doctor: user?.name ?? '',
      department: activePatient.department,
      reason: '',
      ...note,
      icd10: [],
      isFinal: false
    };
    try {
      await consultationService.saveSoapNote(soapNote);
      showToast('Draft note saved to the patient EMR');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Please try again.';
      showToast(`Note not saved: ${message}`, 'error');
    }
  };

  const handleCopy = async () => {
    const text = (Object.keys(SOAP_CHIPS) as SoapKey[]).map((k) => `${SOAP_CHIPS[k].title}:\n${note[k]}`).join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* clipboard may be unavailable (e.g. insecure context) */
    }
    showToast('Copied to clipboard');
  };

  const applyTemplate = (id: string, title: string) => {
    setActiveTemplate(id);
    if (id === 'qt-1') setNoteTemplate('SOAP (Default)');
    if (id === 'qt-2') setNoteTemplate('Follow-up');
    if (id === 'qt-3') setNoteTemplate('Discharge');
    showToast(`Applied ${title} template structure`);
  };

  return (
    <div className="page-scroll-body">
      <style>{`
        @keyframes vtnPing { 0% { transform: scale(0.92); opacity: 0.55; } 100% { transform: scale(1.18); opacity: 0; } }
      `}</style>

      <ScreenHeader
        title="Voice to Notes"
        subtitle={
          'Transcribe speech in your browser and prepare an editable clinical note'
        }
        actions={
          <>
            <div style={{ position: 'relative' }}>
              <button className="btn-outline-blue" style={{ background: 'var(--blue-light)', gap: 12 }} onClick={() => setShowModeMenu((v) => !v)}>
                <Mic size={17} />
                <span>{mode}</span>
                <ChevronDown size={15} />
              </button>
              {showModeMenu && <div style={{ position: 'fixed', inset: 0, zIndex: 19 }} onClick={() => setShowModeMenu(false)} />}
              {showModeMenu && (
                <div
                  className="pop-menu"
                  style={{
                    position: 'absolute',
                    top: 46,
                    left: 0,
                    right: 0,
                    zIndex: 20,
                    background: 'var(--bg-card-raised)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 8,
                    boxShadow: 'var(--shadow-md)',
                    padding: 4
                  }}
                >
                  {MODES.map((m) => (
                    <button
                      key={m}
                      onClick={() => {
                        setMode(m);
                        setShowModeMenu(false);
                        showToast(`${m} enabled`, 'info');
                      }}
                      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', padding: '7px 10px', fontSize: 12.5, borderRadius: 5 }}
                    >
                      {m}
                      {m === mode && <Check size={14} color="var(--blue-text)" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button className="btn-secondary" onClick={() => setActiveScreen('settings')}>
              <Settings size={17} color="var(--blue-text)" />
              <span>Settings</span>
            </button>
            <button
              className="btn-secondary"
              onClick={() => showToast('Browser speech recognition transcribes words only. It does not identify speakers or generate clinical interpretations.', 'info')}
            >
              <CircleHelp size={17} />
              <span>How it works?</span>
            </button>
          </>
        }
      />

      <PatientBanner showSubtabs={false} />

      {/* 3 columns: Record console | Live transcription | Generated SOAP note */}
      <div className="ws-3" style={{ ...ws3('300px', '440px', 'minmax(0, 320fr) minmax(0, 487fr) minmax(0, 451fr)'), gap: 14, alignItems: 'stretch' }}>
        {/* Left: recording console */}
        <div style={{ ...cardStyle, padding: '12px 14px 12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 15.5, fontWeight: 700 }}>Record Consultation</span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 24,
                padding: '0 9px',
                borderRadius: 5,
                background: isRecording ? 'var(--green-light)' : 'var(--gray-pill-bg)',
                color: isRecording ? 'var(--green-dark)' : 'var(--gray-pill-text)',
                fontSize: 11.5
              }}
            >
              <span style={{ width: 9, height: 9, borderRadius: '50%', border: `2.5px solid ${isRecording ? 'var(--green-emerald)' : 'var(--text-muted)'}` }} />
              {isRecording ? 'Online' : 'Paused'}
            </span>
          </div>

          {/* Big mic button with pulsing halo */}
          <div style={{ position: 'relative', width: 128, height: 128, margin: '8px auto 0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'radial-gradient(circle, var(--red-light) 55%, color-mix(in srgb, var(--red-light) 50%, transparent) 100%)' }} />
            {isRecording && (
              <span style={{ position: 'absolute', inset: 6, borderRadius: '50%', background: 'color-mix(in srgb, var(--red-rose) 18%, transparent)', animation: 'vtnPing 1.6s cubic-bezier(0, 0, 0.2, 1) infinite' }} />
            )}
            <button
              aria-label={isRecording ? 'Pause recording' : 'Resume recording'}
              onClick={handlePause}
              style={{
                position: 'relative',
                width: 90,
                height: 90,
                borderRadius: '50%',
                background: 'linear-gradient(180deg, #f2434f 0%, #e22a38 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 6px 14px rgba(224, 45, 60, 0.3)'
              }}
            >
              <Mic size={38} strokeWidth={1.9} />
            </button>
          </div>

          <div style={{ textAlign: 'center', marginTop: 4 }}>
            <div style={{ fontSize: 19, fontWeight: 700, lineHeight: '24px', fontVariantNumeric: 'tabular-nums' }}>{formatTimer(timerSeconds)}</div>
            <div style={{ fontSize: 12.5, color: isRecording ? 'var(--text-primary)' : 'var(--text-muted)', marginTop: 1 }}>{isRecording ? 'Recording...' : 'Paused'}</div>
          </div>

          <div style={{ minHeight: 60, margin: '10px 0 12px', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontSize: 12, color: 'var(--text-secondary)' }}>
            {isRecording ? 'Listening with the browser default microphone' : 'Start transcription when you are ready'}
          </div>
              <p style={{ fontSize: 11, lineHeight: '16px', color: 'var(--orange-amber)', margin: '0 0 10px' }}>
            Browser speech recognition may process audio through its provider. Use with identifiable patient speech only if approved by your hospital.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button className="btn-secondary" style={{ height: 36, fontSize: 13, gap: 10, color: 'var(--blue-text)' }} onClick={handlePause}>
              {isRecording ? <Pause size={15} fill="currentColor" strokeWidth={0} /> : <Play size={15} fill="currentColor" strokeWidth={0} />}
              <span>{isRecording ? 'Pause' : 'Resume'}</span>
            </button>
            <button className="btn-secondary" style={{ height: 36, fontSize: 13, gap: 10, color: 'var(--red-dark)' }} onClick={handleStop}>
              <span style={{ width: 12, height: 12, borderRadius: 2, background: 'var(--red-rose)' }} />
              <span>Stop</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '4px 0' }}>Microphone: browser default</div>

            <div>
              <label style={fieldLabel}>Language</label>
              <IconSelect icon={Languages} label="Language" value={language} onChange={setLanguage} options={['English', 'Tamil', 'Hindi', 'Malayalam']} />
            </div>
            <div>
              <label style={fieldLabel}>Note Template</label>
              <IconSelect icon={FileText} label="Note Template" value={noteTemplate} onChange={setNoteTemplate} options={['SOAP (Default)', 'Follow-up', 'Discharge']} />
            </div>
          </div>

          <div style={{ marginTop: 'auto', paddingTop: 12 }}>
            <button
              className="btn-primary"
              style={{ width: '100%', height: 37, fontSize: 13, gap: 10 }}
              onClick={handleGenerateNote}
            >
              <FileText size={16} />
              <span>Create Note Draft</span>
            </button>
          </div>
        </div>

        {/* Center: live transcription */}
        <div style={{ ...cardStyle, overflow: 'hidden' }}>
          <div style={{ display: 'flex', gap: 4, padding: '4px 6px 0', borderBottom: '1px solid var(--border-subtle)', overflowX: 'auto', scrollbarWidth: 'none' }}>
            {CENTER_TABS.map(({ id, icon: Icon }) => (
              <button
                key={id}
                className={`page-tab-btn ${centerTab === id ? 'active' : ''}`}
                style={{ height: 36, padding: '0 16px', fontSize: 11.5, gap: 6, borderRadius: '6px 6px 0 0', background: centerTab === id ? 'var(--bg-card)' : undefined }}
                onClick={() => setCenterTab(id)}
              >
                <Icon size={13} />
                {id}
              </button>
            ))}
          </div>

          <div style={{ padding: '12px 12px 12px 15px', display: 'flex', flexDirection: 'column', gap: 10, flex: 1, minHeight: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ fontSize: 15.5, fontWeight: 700, lineHeight: '20px' }}>{centerTab === 'Transcription' ? 'Live Transcription' : centerTab}</h3>
                <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {centerTab === 'Transcription' ? 'Live browser speech recognition; speaker identity is not detected' : 'Review captured words before adding clinical interpretation'}
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <span className="chip-btn" style={{ height: 30, padding: '0 12px', fontSize: 12.5, display: 'inline-flex', alignItems: 'center' }}>{language}</span>
              </div>
            </div>

            {centerTab === 'Transcription' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, overflowY: 'auto', minHeight: 0 }}>
                {transcript.map((line) => (
                    <div
                      key={line.id}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '38px 22px 46px 1fr',
                        columnGap: 8,
                        alignItems: 'start',
                        padding: '9px 10px',
                        borderRadius: 6,
                        background: 'var(--bg-subtle)',
                        border: '1px solid var(--border-subtle)'
                      }}
                    >
                      <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', lineHeight: '22px', fontVariantNumeric: 'tabular-nums' }}>{line.time}</span>
                      <span style={{ width: 22, height: 22, borderRadius: '50%', background: 'var(--blue-primary)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <MicVocal size={12} />
                      </span>
                      <span style={{ fontSize: 11.5, fontWeight: 600, lineHeight: '22px' }}>Voice</span>
                      <span style={{ fontSize: 11.5, lineHeight: '20px', color: 'var(--text-primary)', paddingTop: 1 }}>{line.text}</span>
                    </div>
                ))}
                {interimTranscript && (
                  <div style={{ padding: '9px 10px', borderRadius: 6, background: '#f9fafd', border: '1px solid var(--border-subtle)', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    {interimTranscript}
                  </div>
                )}
                {!transcript.length && !interimTranscript && <p className="data-empty">Transcript will appear here when speech is recognized.</p>}
              </div>
            )}

                  {centerTab === 'Clinical Note Draft' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', background: '#f9fafd', borderRadius: 8, border: '1px solid var(--border-subtle)', fontSize: 12, lineHeight: '18px' }}>
                <div style={{ fontWeight: 700 }}>SOAP draft</div>
                {(Object.keys(SOAP_CHIPS) as SoapKey[]).map((key) => (
                  <div key={key}><strong>{SOAP_CHIPS[key].title}:</strong> {note[key] || 'Not documented'}</div>
                ))}
                <p style={{ color: 'var(--text-secondary)' }}>This draft uses transcript text only. Add examination, assessment and plan details yourself.</p>
              </div>
            )}

            {centerTab === 'Summary' && (
              <div style={{ padding: '10px 12px', background: 'var(--purple-light)', borderRadius: 8, border: '1px solid var(--purple-border)', fontSize: 12, lineHeight: '18px' }}>
                <div style={{ fontWeight: 600, color: 'var(--purple-dark)', marginBottom: 4 }}>Summary unavailable</div>
                <p style={{ color: 'var(--text-primary)' }}>An AI summarization service is not connected. Review the live transcript and create a draft note instead.</p>
              </div>
            )}

            {centerTab === 'Action Items' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', background: '#f9fafd', borderRadius: 8, border: '1px solid var(--border-subtle)', fontSize: 12 }}>
                {note.plan.split('\n').filter((item) => item.trim()).map((item) => (
                  <label key={item} style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                    <input type="checkbox" style={{ accentColor: 'var(--blue-primary)' }} />
                    <span>{item}</span>
                  </label>
                ))}
                {!note.plan.trim() && <p className="data-empty">Document plan items in the SOAP draft to see them here.</p>}
              </div>
            )}

            <div
              style={{
                marginTop: 'auto',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 10px',
                borderRadius: 7,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                fontSize: 10.3,
                color: 'var(--text-secondary)'
              }}
            >
              <MicVocal size={16} color="var(--blue-text)" style={{ flexShrink: 0 }} />
              <span>Browser speech recognition does not identify speakers or generate clinical interpretations. Review every transcript before saving.</span>
            </div>
          </div>
        </div>

        {/* Right: generated SOAP note */}
        <div style={{ ...cardStyle, padding: '12px 14px 12px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h3 style={{ fontSize: 15.5, fontWeight: 700 }}>Clinical Note Draft (SOAP)</h3>
            <button
              className="btn-secondary"
              style={{ height: 30, padding: '0 12px', fontSize: 12.5, color: 'var(--blue-text)', gap: 7 }}
              onClick={() => {
                if (isEditing) showToast('Clinical note updated');
                setIsEditing((v) => !v);
              }}
            >
              {isEditing ? <Check size={14} /> : <SquarePen size={14} />}
              <span>{isEditing ? 'Done' : 'Edit'}</span>
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 10 }}>
            {(Object.keys(SOAP_CHIPS) as SoapKey[]).map((key) => {
              const chip = SOAP_CHIPS[key];
              return (
                <div key={key}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                    <span
                      style={{
                        width: 23,
                        height: 23,
                        borderRadius: 5,
                        background: chip.color,
                        color: /emerald|amber/.test(chip.color) ? 'var(--ink-on-bright)' : '#ffffff',
                        fontSize: 12.5,
                        fontWeight: 600,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center'
                      }}
                    >
                      {chip.letter}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700 }}>{chip.title}</span>
                  </div>
                  {isEditing ? (
                    <div style={{ border: '1px solid var(--blue-border)', borderRadius: 6, padding: '4px 8px', background: 'var(--bg-input)' }}>
                      <AutoTextarea label={chip.title} value={note[key]} onChange={(v) => setNote((n) => ({ ...n, [key]: v }))} style={{ fontSize: 12.5, lineHeight: '19px' }} />
                    </div>
                  ) : key === 'subjective' ? (
                    <p style={{ fontSize: 12.5, lineHeight: '20px', whiteSpace: 'pre-line' }}>{note.subjective}</p>
                  ) : (
                    <ul style={{ listStyle: 'disc', paddingLeft: 26, fontSize: 12.5, lineHeight: '20px' }}>
                      {note[key]
                        .split('\n')
                        .filter(Boolean)
                        .map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5, marginTop: 'auto', paddingTop: 10 }}>
            <button className="btn-secondary" style={{ height: 30, padding: '0 9px', fontSize: 11, gap: 5, color: 'var(--blue-text)', borderColor: 'var(--blue-border)' }} onClick={handleCopy}>
              <Copy size={13} />
              <span>Copy</span>
            </button>
            <button className="btn-secondary" style={{ height: 30, padding: '0 9px', fontSize: 11, gap: 5, color: 'var(--blue-text)', borderColor: 'var(--blue-border)' }} onClick={handleGenerateNote}>
              <RefreshCw size={13} />
              <span>Refresh draft</span>
            </button>
            <button className="btn-primary" style={{ height: 30, padding: '0 10px', fontSize: 11, gap: 6 }} onClick={handleSaveToEmr}>
              <Save size={13} />
              <span>Save to EMR</span>
            </button>
            <button
              className="btn-secondary"
              style={{ height: 30, padding: '0 9px', fontSize: 11, gap: 5, color: 'var(--blue-text)', borderColor: 'var(--blue-border)' }}
              onClick={() => setActiveScreen('prescriptions')}
            >
              <span style={{ fontSize: 13, fontWeight: 700, fontStyle: 'italic', lineHeight: 1 }}>℞</span>
              <span>Create Prescription</span>
            </button>
          </div>
        </div>
      </div>

      {/* Quick templates */}
      <div>
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Quick Templates</h3>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 158px))', gap: 10 }}>
          {mockQuickTemplates.map((tpl) => {
            const Icon = TEMPLATE_ICONS[tpl.id] ?? FileText;
            const active = activeTemplate === tpl.id;
            return (
              <button
                key={tpl.id}
                onClick={() => applyTemplate(tpl.id, tpl.title)}
                style={{
                  ...cardStyle,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  height: 48,
                  padding: '0 12px',
                  textAlign: 'left',
                  background: active ? 'var(--blue-light)' : 'var(--bg-card-raised)',
                  borderColor: active ? 'var(--blue-border)' : 'var(--border-color)',
                  borderRadius: 7
                }}
              >
                <Icon size={21} color={active ? 'var(--blue-text)' : 'var(--text-primary)'} strokeWidth={1.8} style={{ flexShrink: 0 }} />
                <span style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 500, color: active ? 'var(--blue-text)' : 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>{tpl.title}</span>
                  <span style={{ fontSize: 10.5, color: active ? 'var(--blue-text)' : 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tpl.subtitle}</span>
                </span>
              </button>
            );
          })}
          <button
            onClick={() => showToast('Create custom template builder')}
            style={{ ...cardStyle, flexDirection: 'row', alignItems: 'center', gap: 12, height: 48, padding: '0 12px', textAlign: 'left', borderRadius: 7 }}
          >
            <Plus size={22} color="var(--blue-text)" strokeWidth={1.8} style={{ flexShrink: 0 }} />
            <span style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 11.5, fontWeight: 500 }}>Custom Template</span>
              <span style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>Create your own</span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
