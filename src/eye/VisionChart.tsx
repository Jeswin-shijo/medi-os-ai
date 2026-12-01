import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';

// A computerised vision chart for a monitor or TV in the refraction room. Letter height follows the Snellen rule:
// a 6/6 letter subtends 5 minutes of arc, 8.73 mm tall at 6 m. Calibrate once with a ruler (the 50 mm bar).

const LINES = [60, 36, 24, 18, 12, 9, 6, 5] as const;
const SETS = {
  letters: 'CDEFHKNPRUVZ'.split(''),
  numbers: '23456789'.split(''),
  tamil: ['ப', 'ட', 'ம', 'க', 'ல', 'வ', 'ன', 'ற', 'ச', 'த'],
  e: ['0', '90', '180', '270']
};
type Mode = keyof typeof SETS;
const PER_LINE: Record<number, number> = { 60: 1, 36: 2, 24: 3, 18: 4, 12: 5, 9: 5, 6: 6, 5: 6 };

const shuffle = (set: string[], n: number) => {
  const out: string[] = [];
  while (out.length < n) {
    const c = set[Math.floor(Math.random() * set.length)];
    if (out[out.length - 1] !== c) out.push(c);
  }
  return out;
};

const TumblingE: React.FC<{ rotate: number; size: number }> = ({ rotate, size }) => (
  <svg width={size} height={size} viewBox="0 0 5 5" style={{ transform: `rotate(${rotate}deg)` }} aria-hidden="true">
    <path d="M0 0H5V1H1V2H5V3H1V4H5V5H0Z" fill="#000" />
  </svg>
);

const readCalibration = () => {
  try {
    return Number(localStorage.getItem('eyeChartPxPerMm')) || 3.78;
  } catch {
    return 3.78;
  }
};

export const VisionChart: React.FC<{ onClose: () => void; onPick?: (acuity: string) => void }> = ({ onClose, onPick }) => {
  const [mode, setMode] = useState<Mode>('letters');
  const [line, setLine] = useState<number>(4); // 6/12
  const [single, setSingle] = useState(false);
  const [duo, setDuo] = useState(false);
  const [distance, setDistance] = useState<6 | 3>(6);
  const [pxPerMm, setPxPerMm] = useState(readCalibration);
  const [seed, setSeed] = useState(0);
  const den = LINES[line];

  const glyphs = useMemo(() => shuffle(SETS[mode], single ? 1 : PER_LINE[den]), [mode, den, single, seed]);
  // Height in mm at the chosen distance, then on screen.
  const px = Math.max(6, Math.round(8.73 * (den / 6) * (distance / 6) * pxPerMm));

  const key = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowDown') setLine((l) => Math.min(LINES.length - 1, l + 1));
      else if (e.key === 'ArrowUp') setLine((l) => Math.max(0, l - 1));
      else if (e.key.toLowerCase() === 'r' || e.key === ' ') setSeed((s) => s + 1);
    },
    [onClose]
  );
  useEffect(() => {
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [key]);

  const saveCal = (v: number) => {
    setPxPerMm(v);
    try {
      localStorage.setItem('eyeChartPxPerMm', String(v));
    } catch {
      // not remembered
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Vision chart" style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', flexDirection: 'column', background: '#fff', color: '#000' }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '10px 14px', background: 'var(--bg-header)', color: 'var(--text-primary)' }}>
        <b style={{ marginRight: 8 }}>Vision chart</b>
        {(['letters', 'e', 'numbers', 'tamil'] as Mode[]).map((m) => (
          <button key={m} className={`eye-chip${mode === m ? ' on' : ''}`} aria-pressed={mode === m} onClick={() => setMode(m)}>
            {m === 'e' ? 'Tumbling E' : m === 'tamil' ? 'தமிழ் letters' : m[0].toUpperCase() + m.slice(1)}
          </button>
        ))}
        <button className={`eye-chip${single ? ' on' : ''}`} aria-pressed={single} onClick={() => setSingle(!single)}>Single letter</button>
        <button className={`eye-chip${duo ? ' on' : ''}`} aria-pressed={duo} onClick={() => setDuo(!duo)}>Duochrome</button>
        <select className="eye-select" style={{ width: 90 }} value={distance} onChange={(e) => setDistance(Number(e.target.value) as 6 | 3)} aria-label="Test distance">
          <option value={6}>6 m</option>
          <option value={3}>3 m</option>
        </select>
        <label className="eye-muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          Calibrate
          <input type="range" min={2} max={8} step={0.02} value={pxPerMm} onChange={(e) => saveCal(Number(e.target.value))} aria-label="Pixels per millimetre" />
        </label>
        <span style={{ flex: 1 }} />
        <span className="eye-muted">↑ ↓ change line · R new letters · Esc close</span>
        <button className="eye-icon-btn" onClick={onClose} aria-label="Close chart">
          <X size={16} />
        </button>
      </div>

      <div style={{ flex: 1, display: 'grid', placeItems: 'center', position: 'relative', background: duo ? 'linear-gradient(90deg,#e23 0 50%,#1a3 50% 100%)' : '#fff' }}>
        <div style={{ display: 'flex', gap: px * 0.9, alignItems: 'center', fontFamily: mode === 'tamil' ? 'Noto Sans Tamil, Latha, sans-serif' : '"Arial Black", Arial, sans-serif', fontWeight: 700, fontSize: px * (mode === 'tamil' ? 0.95 : 1.36), lineHeight: 1 }}>
          {glyphs.map((g, i) => (mode === 'e' ? <TumblingE key={i} rotate={Number(g)} size={px} /> : <span key={i}>{g}</span>))}
        </div>
        <div style={{ position: 'absolute', left: 16, bottom: 14, display: 'flex', alignItems: 'center', gap: 8, color: duo ? '#fff' : '#444', fontSize: 12 }}>
          <span style={{ display: 'inline-block', width: 50 * pxPerMm, height: 6, background: duo ? '#fff' : '#000' }} /> 50 mm (measure with a ruler to calibrate)
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, padding: '10px 14px', background: 'var(--bg-header)', alignItems: 'center', flexWrap: 'wrap' }}>
        {LINES.map((d, i) => (
          <button key={d} className={`eye-chip${line === i ? ' on' : ''}`} onClick={() => setLine(i)}>
            6/{d}
          </button>
        ))}
        <span style={{ flex: 1 }} />
        {onPick && (
          <>
            <span className="eye-muted">Patient read this line with:</span>
            <button className="eye-btn sm" onClick={() => onPick(`re:6/${den}`)}>Right eye</button>
            <button className="eye-btn sm" onClick={() => onPick(`le:6/${den}`)}>Left eye</button>
          </>
        )}
      </div>
    </div>
  );
};
