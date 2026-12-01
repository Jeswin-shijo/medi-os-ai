import React, { useEffect, useState } from 'react';
import { BookOpenText, Bot, Printer } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { eyeApi, type EyeCounsel, type EyePatient } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { EyeAnatomy, FundusDiagram, RefractionDiagram, VisionSimulation, type VisionSim } from '../eyeArt';

interface Topic {
  id: string;
  en: string;
  ta: string;
  sims: [VisionSim, string][];
  art: React.ReactNode;
  photo?: string;
  oneLine: string;
}

const TOPICS: Topic[] = [
  {
    id: 'cataract',
    en: 'Cataract and cataract surgery',
    ta: 'கண்புரை',
    sims: [
      ['normal', 'Normal vision'],
      ['cataract', 'With cataract: dull, yellow, hazy']
    ],
    art: <EyeAnatomy highlight="lens" cloudyLens />,
    photo: '/demo/eye/cataract.png',
    oneLine: 'The clear lens inside the eye turns cloudy. A 15-minute surgery replaces it with an artificial lens (IOL).'
  },
  {
    id: 'glaucoma',
    en: 'Glaucoma',
    ta: 'கண் அழுத்த நோய் (குளுக்கோமா)',
    sims: [
      ['normal', 'Normal vision'],
      ['glaucoma', 'Advanced glaucoma: tunnel vision']
    ],
    art: (
      <div className="eye-row" style={{ justifyContent: 'center' }}>
        <FundusDiagram eye="re" cdr={0.3} size={140} title="Healthy optic nerve, small cup" />
        <FundusDiagram eye="re" cdr={0.8} size={140} title="Glaucoma: large cup" />
      </div>
    ),
    oneLine: 'High pressure slowly damages the optic nerve. Side vision goes first, without pain. Lost vision does not come back — drops every day keep the rest.'
  },
  {
    id: 'dr',
    en: 'Diabetic retinopathy',
    ta: 'சர்க்கரை நோயால் விழித்திரை பாதிப்பு',
    sims: [
      ['normal', 'Normal vision'],
      ['dr', 'Diabetic retinopathy: dark patches']
    ],
    art: (
      <div className="eye-row" style={{ justifyContent: 'center' }}>
        <FundusDiagram eye="re" cdr={0.3} size={140} title="Healthy retina" />
        <FundusDiagram eye="re" cdr={0.3} dr="npdr" size={140} title="Bleeding spots and exudates" />
      </div>
    ),
    photo: '/demo/eye/fundus-npdr.jpg',
    oneLine: 'High sugar damages the small blood vessels of the retina. Every diabetic needs a dilated eye check once a year, even with good vision.'
  },
  {
    id: 'refractive',
    en: 'Refractive error and glasses (myopia, hypermetropia, presbyopia)',
    ta: 'பார்வைக் குறைபாடு மற்றும் கண்ணாடி',
    sims: [
      ['normal', 'With the right glasses'],
      ['myopia', 'Short sight without glasses: distance is blurred']
    ],
    art: <RefractionDiagram sph={-2} cyl={-0.75} />,
    oneLine: 'The eye focuses light in front of or behind the retina. The right glasses bring it back onto the retina.'
  },
  {
    id: 'amd',
    en: 'Age-related macular degeneration and macular oedema',
    ta: 'மாகுலா பாதிப்பு (மைய பார்வை குறைவு)',
    sims: [
      ['normal', 'Normal vision'],
      ['amd', 'Macular disease: a blur in the centre']
    ],
    art: <EyeAnatomy highlight="macula" />,
    photo: '/demo/eye/fundus-dme.jpg',
    oneLine: 'The macula gives sharp central vision for reading and faces. Injections and laser can stop it getting worse.'
  },
  {
    id: 'pterygium',
    en: 'Pterygium',
    ta: 'கண்ணில் சதை வளர்ச்சி (டெரிஜியம்)',
    sims: [['normal', 'Vision is usually normal until it reaches the centre']],
    art: <EyeAnatomy highlight="conjunctiva" />,
    photo: '/demo/eye/pterygium.jpg',
    oneLine: 'A fleshy growth from the white of the eye onto the cornea, from sun and dust. Removed with surgery if it grows towards the pupil.'
  },
  {
    id: 'dry-eye',
    en: 'Dry eye',
    ta: 'கண் வறட்சி',
    sims: [['normal', 'Vision is normal; eyes burn and feel gritty']],
    art: <EyeAnatomy highlight="cornea" />,
    oneLine: 'Too few tears for the front of the eye, common with screens, age and AC rooms. Lubricant drops and screen breaks help.'
  },
  {
    id: 'conjunctivitis',
    en: 'Conjunctivitis (madras eye)',
    ta: 'கண் சிவப்பு / மெட்ராஸ் ஐ',
    sims: [['normal', 'Vision is normal; eyes red, sticky and watering']],
    art: <EyeAnatomy highlight="conjunctiva" />,
    oneLine: 'Infection or allergy of the thin covering of the eye. It spreads by hands and towels; it is not spread by looking at someone.'
  },
  {
    id: 'post-op',
    en: 'Care after cataract surgery',
    ta: 'கண்புரை ஆபரேஷனுக்குப் பிறகு கவனிப்பு',
    sims: [['normal', 'Vision clears over a few days']],
    art: <EyeAnatomy highlight="lens" />,
    oneLine: 'Drops on time, shield at night, no head bath or rubbing for 2 weeks, review on Day 1, Week 1 and Month 1.'
  },
  {
    id: 'amblyopia',
    en: 'Lazy eye (amblyopia) and squint in children',
    ta: 'குழந்தைகளில் சோம்பல் கண் / மாறுகண்',
    sims: [
      ['normal', 'Good eye'],
      ['myopia', 'Lazy eye: blurred even with glasses']
    ],
    art: <RefractionDiagram sph={3} />,
    oneLine: 'One eye does not learn to see clearly. Glasses and patching work best before 8 years of age.'
  }
];

const printLeaflet = (c: EyeCounsel, patient: EyePatient | null) => {
  const list = (a: string[]) => `<ul>${a.map((x) => `<li>${escapeHtml(x)}</li>`).join('')}</ul>`;
  printDocument(
    c.titleEnglish,
    `<style>body{font-family:Arial,'Noto Sans Tamil',Latha,sans-serif;color:#000;font-size:13px} h1{font-size:18px;margin:0} h2{font-size:14px;border-bottom:1px solid #000;margin:12px 0 4px}
      .cols{display:grid;grid-template-columns:1fr 1fr;gap:18px} .ta{font-size:14px;line-height:1.6}</style>
     <h1>MediOS Eye Care — ${escapeHtml(c.titleEnglish)} / ${escapeHtml(c.titleTamil)}</h1>
     ${patient ? `<p>For: <b>${escapeHtml(patient.name)}</b> · ${escapeHtml(patient.mrn)}</p>` : ''}
     <div class="cols">
       <div><h2>What is it?</h2><p>${escapeHtml(c.whatIsItEnglish)}</p><h2>Treatment</h2><p>${escapeHtml(c.treatmentEnglish)}</p>
         <h2>Do</h2>${list(c.dosEnglish)}<h2>Don't</h2>${list(c.dontsEnglish)}<h2>Come back</h2><p>${escapeHtml(c.comeBackEnglish)}</p></div>
       <div class="ta"><h2>இது என்ன?</h2><p>${escapeHtml(c.whatIsItTamil)}</p><h2>சிகிச்சை</h2><p>${escapeHtml(c.treatmentTamil)}</p>
         <h2>செய்ய வேண்டியவை</h2>${list(c.dosTamil)}<h2>செய்யக் கூடாதவை</h2>${list(c.dontsTamil)}<h2>உடனே வர வேண்டியது</h2><p>${escapeHtml(c.comeBackTamil)}</p></div>
     </div>`
  );
};

export const EyeEducationScreen: React.FC = () => {
  const { toast } = useEye();
  const [topic, setTopic] = useState<Topic>(TOPICS[0]);
  const [leaflet, setLeaflet] = useState<EyeCounsel | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<EyePatient[]>([]);
  const [patient, setPatient] = useState<EyePatient | null>(null);

  useEffect(() => {
    if (!q.trim()) return;
    const t = window.setTimeout(() => eyeApi.patients(q).then((r) => setResults(r.slice(0, 5))).catch(() => undefined), 250);
    return () => window.clearTimeout(t);
  }, [q]);

  const generate = async () => {
    setBusy(true);
    try {
      setLeaflet(await eyeApi.aiCounsel({ topic: topic.en, age: patient?.age, systemic: patient?.systemic }));
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="eye-grid side">
      <div className="eye-card">
        <h3>
          <BookOpenText size={16} /> Topics
        </h3>
        <div className="eye-list">
          {TOPICS.map((t) => (
            <button
              key={t.id}
              className={`eye-item${t.id === topic.id ? ' selected' : ''}`}
              onClick={() => {
                setTopic(t);
                setLeaflet(null);
              }}
            >
              <div className="eye-item-main">
                <b>{t.en}</b>
                <small className="eye-ta">{t.ta}</small>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="eye-stack">
        <div className="eye-card">
          <h3 style={{ flexWrap: 'wrap' }}>
            {topic.en} <span className="eye-ta eye-muted">· {topic.ta}</span>
          </h3>
          <p style={{ marginTop: 0, fontSize: 14, lineHeight: 1.6 }}>{topic.oneLine}</p>
          <div className="eye-grid c2">
            <div>
              <div className="eye-section-title">How the patient sees</div>
              <div className="eye-grid c2" style={{ gap: 10 }}>
                {topic.sims.map(([k, cap]) => (
                  <VisionSimulation key={k + cap} kind={k} caption={cap} />
                ))}
              </div>
            </div>
            <div>
              <div className="eye-section-title">Inside the eye</div>
              {topic.art}
            </div>
          </div>
          {topic.photo && (
            <div style={{ marginTop: 12 }}>
              <div className="eye-section-title">Real photo</div>
              <img src={topic.photo} alt={topic.en} className="eye-photo" style={{ maxHeight: 260, objectFit: 'contain' }} />
            </div>
          )}
        </div>

        <div className="eye-card eye-ai-card">
          <h3>
            <Bot size={16} /> Leaflet in Tamil and English
            <span className="eye-spacer" />
            {leaflet && (
              <button className="eye-btn sm" onClick={() => printLeaflet(leaflet, patient)}>
                <Printer size={12} /> Print
              </button>
            )}
            <button className="eye-btn sm primary" disabled={busy} onClick={generate}>
              {busy ? 'Writing…' : leaflet ? 'Write again' : 'Write with AI'}
            </button>
          </h3>
          <div className="eye-row" style={{ marginBottom: 10 }}>
            {patient ? (
              <span className="eye-pill blue">
                For {patient.name} · {patient.age} y{patient.systemic.length ? ` · ${patient.systemic.join(', ')}` : ''}
                <button className="eye-btn sm" style={{ border: 0, padding: '0 4px', background: 'none' }} onClick={() => setPatient(null)} aria-label="Clear patient">
                  ✕
                </button>
              </span>
            ) : (
              <>
                <input className="eye-input" style={{ maxWidth: 260 }} placeholder="Optional: personalise for a patient" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find patient" />
                {q &&
                  results.map((p) => (
                    <button
                      key={p.id}
                      className="eye-chip"
                      onClick={() => {
                        setPatient(p);
                        setQ('');
                        setResults([]);
                      }}
                    >
                      {p.name}
                    </button>
                  ))}
              </>
            )}
          </div>
          {busy && (
            <div className="eye-ai-thinking" role="status">
              <span />
              <span />
              <span /> Writing in simple Tamil and English…
            </div>
          )}
          {!leaflet && !busy && <p className="eye-muted">The AI writes a one-page leaflet in simple spoken Tamil and English (only age and illnesses are sent, never the name). Read it, then print it for the patient.</p>}
          {leaflet && !busy && (
            <>
              {leaflet.sample && <div className="eye-alert">SAMPLE — the AI service is not connected.</div>}
              <div className="eye-grid c2">
                {(
                  [
                    ['English', leaflet.titleEnglish, leaflet.whatIsItEnglish, leaflet.treatmentEnglish, leaflet.dosEnglish, leaflet.dontsEnglish, leaflet.comeBackEnglish, ['What is it?', 'Treatment', 'Do', "Don't", 'Come back if']],
                    ['தமிழ்', leaflet.titleTamil, leaflet.whatIsItTamil, leaflet.treatmentTamil, leaflet.dosTamil, leaflet.dontsTamil, leaflet.comeBackTamil, ['இது என்ன?', 'சிகிச்சை', 'செய்ய வேண்டியவை', 'செய்யக் கூடாதவை', 'உடனே வர வேண்டியது']]
                  ] as const
                ).map(([lang, title, what, treat, dos, donts, back, h]) => (
                  <div key={lang} className={lang === 'தமிழ்' ? 'eye-ta' : ''} style={{ fontSize: 13.5, lineHeight: 1.6 }}>
                    <span className="eye-pill purple">{lang}</span>
                    <h4 style={{ margin: '8px 0' }}>{title}</h4>
                    <div className="eye-section-title">{h[0]}</div>
                    <p style={{ marginTop: 0 }}>{what}</p>
                    <div className="eye-section-title">{h[1]}</div>
                    <p style={{ marginTop: 0 }}>{treat}</p>
                    <div className="eye-section-title">{h[2]}</div>
                    <ul style={{ marginTop: 0, paddingLeft: 18 }}>{dos.map((x) => <li key={x}>{x}</li>)}</ul>
                    <div className="eye-section-title">{h[3]}</div>
                    <ul style={{ marginTop: 0, paddingLeft: 18 }}>{donts.map((x) => <li key={x}>{x}</li>)}</ul>
                    <div className="eye-section-title">{h[4]}</div>
                    <p style={{ marginTop: 0 }}>{back}</p>
                  </div>
                ))}
              </div>
              <p className="eye-muted" style={{ margin: 0 }}>{leaflet.model} · check before giving to the patient</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
