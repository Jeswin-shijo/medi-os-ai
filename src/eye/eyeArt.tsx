import React, { useId } from 'react';

// Hand-drawn SVG illustrations for the eye workstation: they follow the theme tokens, scale to any width,
// and need no image files. Each one is a teaching picture, not a measurement.

const T = {
  ink: 'var(--text-secondary)',
  faint: 'var(--border-strong)',
  label: 'var(--text-muted)',
  accent: 'var(--blue-text)',
  hot: 'var(--orange-amber)',
  bad: 'var(--red-rose)',
  good: 'var(--green-emerald)'
};

export type AnatomyPart = 'lids' | 'conjunctiva' | 'cornea' | 'ac' | 'pupil' | 'lens' | 'vitreous' | 'retina' | 'macula' | 'disc' | null;

/** Side view of the eye. `highlight` lights up the part being examined; `cloudyLens` shows a cataract. */
export const EyeAnatomy: React.FC<{ highlight?: AnatomyPart; cloudyLens?: boolean; showLabels?: boolean; title?: string }> = ({ highlight = null, cloudyLens, showLabels = true, title = 'Cross-section of the eye' }) => {
  const id = useId().replace(/:/g, '');
  const on = (p: AnatomyPart) => highlight === p;
  const stroke = (p: AnatomyPart) => (on(p) ? T.hot : T.ink);
  const sw = (p: AnatomyPart) => (on(p) ? 3 : 1.6);
  return (
    <svg viewBox="0 0 360 220" role="img" aria-label={title} style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <radialGradient id={`vit${id}`} cx="55%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#0d2a4a" />
          <stop offset="100%" stopColor="#081b31" />
        </radialGradient>
        <linearGradient id={`lens${id}`} x1="0" x2="1">
          <stop offset="0%" stopColor={cloudyLens ? '#d8cfa8' : '#9fd4ff'} stopOpacity={cloudyLens ? 0.95 : 0.35} />
          <stop offset="100%" stopColor={cloudyLens ? '#b9a66a' : '#5fb0ff'} stopOpacity={cloudyLens ? 0.9 : 0.25} />
        </linearGradient>
        <filter id={`glow${id}`} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <title>{title}</title>
      {/* optic nerve */}
      <path d="M262 98 L330 92 L330 128 L262 122 Z" fill="#1a3556" stroke={stroke('disc')} strokeWidth={sw('disc')} />
      {/* sclera + vitreous */}
      <circle cx="190" cy="110" r="80" fill={`url(#vit${id})`} stroke={T.ink} strokeWidth="2" />
      {/* retina: inner back wall */}
      <path d="M150 42 A72 72 0 0 1 150 178" transform="translate(40 0) rotate(0)" fill="none" stroke={on('retina') ? T.hot : '#e07a4f'} strokeWidth={on('retina') ? 5 : 3} filter={on('retina') ? `url(#glow${id})` : undefined} opacity="0.9" />
      {/* macula / fovea */}
      <circle cx="262" cy="110" r={on('macula') ? 7 : 5} fill={on('macula') ? T.hot : '#b4472a'} filter={on('macula') ? `url(#glow${id})` : undefined} />
      {/* disc */}
      <ellipse cx="259" cy="98" rx="3" ry="8" fill={on('disc') ? T.hot : '#f4d68a'} transform="rotate(-8 259 98)" />
      {/* vitreous highlight */}
      {on('vitreous') && <circle cx="200" cy="110" r="58" fill="none" stroke={T.hot} strokeDasharray="5 5" strokeWidth="2" />}
      {/* cornea */}
      <path d="M118 66 Q86 110 118 154" fill="#0a2240" stroke={stroke('cornea')} strokeWidth={sw('cornea') + 0.6} filter={on('cornea') ? `url(#glow${id})` : undefined} />
      {/* anterior chamber */}
      <path d="M118 70 Q98 110 118 150 L126 140 L126 80 Z" fill={on('ac') ? 'rgba(255,178,30,.25)' : 'rgba(95,200,255,.12)'} />
      {/* iris (top and bottom) */}
      <path d="M126 70 L130 92" stroke={on('pupil') ? T.hot : '#7a5a3a'} strokeWidth="6" strokeLinecap="round" />
      <path d="M126 150 L130 128" stroke={on('pupil') ? T.hot : '#7a5a3a'} strokeWidth="6" strokeLinecap="round" />
      {/* lens */}
      <ellipse cx="142" cy="110" rx="12" ry="26" fill={`url(#lens${id})`} stroke={stroke('lens')} strokeWidth={sw('lens')} filter={on('lens') ? `url(#glow${id})` : undefined} />
      {/* conjunctiva: thin layer over the white */}
      <path d="M120 60 Q150 32 190 30" fill="none" stroke={on('conjunctiva') ? T.hot : 'rgba(255,120,140,.55)'} strokeWidth={on('conjunctiva') ? 3 : 1.4} />
      <path d="M120 160 Q150 188 190 190" fill="none" stroke={on('conjunctiva') ? T.hot : 'rgba(255,120,140,.55)'} strokeWidth={on('conjunctiva') ? 3 : 1.4} />
      {/* lids */}
      <path d="M70 40 Q105 44 124 62" fill="none" stroke={stroke('lids')} strokeWidth={on('lids') ? 7 : 5} strokeLinecap="round" />
      <path d="M70 180 Q105 176 124 158" fill="none" stroke={stroke('lids')} strokeWidth={on('lids') ? 7 : 5} strokeLinecap="round" />
      {/* light entering */}
      <g stroke="#ffd36b" strokeWidth="1.2" opacity="0.7">
        <line x1="10" y1="100" x2="100" y2="100" />
        <line x1="10" y1="110" x2="100" y2="110" />
        <line x1="10" y1="120" x2="100" y2="120" />
      </g>
      {showLabels && (
        <g fontSize="10" fill={T.label} fontFamily="inherit">
          <text x="58" y="32" fill={on('lids') ? T.hot : T.label}>Eyelid</text>
          <text x="150" y="22" fill={on('conjunctiva') ? T.hot : T.label}>Conjunctiva</text>
          <text x="70" y="78" fill={on('cornea') ? T.hot : T.label}>Cornea</text>
          <text x="92" y="200" fill={on('ac') ? T.hot : T.label}>Anterior chamber</text>
          <text x="128" y="62" fill={on('pupil') ? T.hot : T.label}>Iris</text>
          <text x="152" y="148" fill={on('lens') ? T.hot : T.label}>{cloudyLens ? 'Lens (cataract)' : 'Lens'}</text>
          <text x="180" y="96" fill={on('vitreous') ? T.hot : T.label}>Vitreous</text>
          <text x="232" y="56" fill={on('retina') ? T.hot : T.label}>Retina</text>
          <text x="270" y="140" fill={on('macula') ? T.hot : T.label}>Macula</text>
          <text x="290" y="84" fill={on('disc') ? T.hot : T.label}>Optic nerve</text>
        </g>
      )}
    </svg>
  );
};

/**
 * The back of the eye as the doctor sees it. Draws the disc with the cup at the given cup-disc ratio (glaucoma),
 * and optional diabetic changes. The disc sits on the nose side: right of the picture for RE, left for LE.
 */
export const FundusDiagram: React.FC<{ eye?: 're' | 'le'; cdr?: number | null; dr?: 'none' | 'npdr' | 'pdr'; title?: string; size?: number }> = ({ eye = 're', cdr = 0.3, dr = 'none', title, size }) => {
  const id = useId().replace(/:/g, '');
  const c = Math.min(0.95, Math.max(0.1, Number.isFinite(Number(cdr)) && cdr ? Number(cdr) : 0.3));
  const dx = eye === 're' ? 150 : 50;
  const suspicious = c >= 0.6;
  const vessels = (sign: number) => [
    `M${dx} 96 C ${dx - sign * 30} 70, ${dx - sign * 70} 50, ${dx - sign * 120} 40`,
    `M${dx} 104 C ${dx - sign * 30} 130, ${dx - sign * 70} 150, ${dx - sign * 120} 162`,
    `M${dx} 94 C ${dx - sign * 10} 60, ${dx - sign * 20} 35, ${dx - sign * 40} 12`,
    `M${dx} 106 C ${dx - sign * 10} 140, ${dx - sign * 20} 165, ${dx - sign * 44} 190`,
    `M${dx} 98 C ${dx + sign * 20} 80, ${dx + sign * 30} 60, ${dx + sign * 38} 40`,
    `M${dx} 102 C ${dx + sign * 20} 120, ${dx + sign * 30} 140, ${dx + sign * 38} 160`
  ];
  const sign = eye === 're' ? 1 : -1;
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={title ?? `Fundus ${eye.toUpperCase()}, cup-disc ratio ${c.toFixed(1)}`} style={{ width: size ?? '100%', height: 'auto', display: 'block' }}>
      <defs>
        <radialGradient id={`fd${id}`} cx="50%" cy="50%" r="55%">
          <stop offset="0%" stopColor="#d9783a" />
          <stop offset="70%" stopColor="#b9512a" />
          <stop offset="100%" stopColor="#6b2414" />
        </radialGradient>
        <radialGradient id={`disc${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffe7a8" />
          <stop offset="100%" stopColor="#f0b866" />
        </radialGradient>
        <clipPath id={`clip${id}`}>
          <circle cx="100" cy="100" r="96" />
        </clipPath>
      </defs>
      <circle cx="100" cy="100" r="98" fill="#05101e" />
      <g clipPath={`url(#clip${id})`}>
        <circle cx="100" cy="100" r="96" fill={`url(#fd${id})`} />
        {vessels(sign).map((d, i) => (
          <path key={i} d={d} fill="none" stroke={i % 2 ? '#7a1c12' : '#9a2a1a'} strokeWidth={i < 2 ? 3.2 : 2.2} strokeLinecap="round" />
        ))}
        {/* macula and fovea, temporal to the disc */}
        <circle cx={dx - sign * 62} cy="100" r="16" fill="#8f3a1e" opacity="0.55" />
        <circle cx={dx - sign * 62} cy="100" r="3" fill="#5a1a0c" />
        {/* diabetic changes */}
        {dr !== 'none' && (
          <g>
            {[
              [70, 60],
              [120, 140],
              [60, 130],
              [130, 55],
              [90, 150],
              [45, 80]
            ].map(([x, y], i) => (
              <circle key={`h${i}`} cx={x} cy={y} r={i % 2 ? 2.4 : 3.4} fill="#4a0c06" />
            ))}
            {[
              [80, 120],
              [110, 75],
              [64, 92]
            ].map(([x, y], i) => (
              <circle key={`e${i}`} cx={x} cy={y} r="2.6" fill="#ffe38a" />
            ))}
            {dr === 'pdr' && <path d={`M${dx - 6} 92 q 6 -10 12 0 q 6 10 12 0 M${dx - 8} 108 q 5 8 10 0 q 5 -8 10 0`} stroke="#ff3a2a" strokeWidth="1" fill="none" />}
          </g>
        )}
        {/* disc and cup */}
        <circle cx={dx} cy="100" r="17" fill={`url(#disc${id})`} />
        <circle cx={dx} cy="100" r={17 * c} fill="#fff8e6" />
      </g>
      {suspicious && <circle cx={dx} cy="100" r="23" fill="none" stroke={T.bad} strokeWidth="2" strokeDasharray="4 3" />}
      <text x="100" y="196" textAnchor="middle" fontSize="11" fill={suspicious ? 'var(--red-dark)' : T.label} fontFamily="inherit">
        {eye.toUpperCase()} · CDR {c.toFixed(1)}
        {suspicious ? ' · glaucoma suspect' : ''}
      </text>
    </svg>
  );
};

/** How light focuses for this spectacle power: on the retina, in front of it (myopia) or behind it (hypermetropia). */
export const RefractionDiagram: React.FC<{ sph?: number | string | null; cyl?: number | string | null }> = ({ sph, cyl }) => {
  const s = Number(sph);
  const kind = !Number.isFinite(s) || Math.abs(s) < 0.25 ? 'emmetropia' : s < 0 ? 'myopia' : 'hypermetropia';
  const retinaX = 250;
  const focusX = kind === 'emmetropia' ? retinaX : kind === 'myopia' ? retinaX - Math.min(70, 18 + Math.abs(s) * 9) : retinaX + Math.min(60, 16 + s * 9);
  const astig = Number.isFinite(Number(cyl)) && Math.abs(Number(cyl)) >= 0.5;
  const label = {
    emmetropia: 'Normal focus: light meets on the retina',
    myopia: 'Myopia (short sight): focus falls in front of the retina — corrected with a minus (concave) lens',
    hypermetropia: 'Hypermetropia (long sight): focus falls behind the retina — corrected with a plus (convex) lens'
  }[kind];
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox="0 0 320 150" role="img" aria-label={label} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {/* eye outline */}
        <ellipse cx="200" cy="72" rx="62" ry="58" fill="#071a30" stroke={T.ink} strokeWidth="1.6" />
        <path d={`M${retinaX} 26 A58 58 0 0 1 ${retinaX} 118`} fill="none" stroke="#e07a4f" strokeWidth="3" />
        <ellipse cx="150" cy="72" rx="7" ry="20" fill="rgba(95,180,255,.3)" stroke={T.ink} />
        {/* rays */}
        {[46, 60, 72, 84, 98].map((y) => (
          <g key={y} stroke="#ffd36b" strokeWidth="1.3" fill="none" opacity="0.9">
            <line x1="8" y1={y} x2="150" y2={y} />
            <line x1="150" y1={y} x2={focusX} y2="72" />
            {kind === 'myopia' && <line x1={focusX} y1="72" x2={retinaX} y2={72 + (72 - y) * ((retinaX - focusX) / (focusX - 150))} strokeDasharray="3 3" />}
          </g>
        ))}
        <circle cx={Math.min(focusX, 300)} cy="72" r="4" fill={kind === 'emmetropia' ? T.good : T.hot} />
        {kind === 'hypermetropia' && <text x={Math.min(focusX, 300) - 10} y="62" fontSize="9" fill={T.hot}>focus</text>}
        {astig && <text x="168" y="142" fontSize="10" fill={T.hot}>+ astigmatism: two focal lines (cylinder)</text>}
        <text x="8" y="14" fontSize="10" fill={T.label}>Light from a distant object</text>
        <text x={retinaX - 8} y="16" fontSize="10" fill={T.label}>Retina</text>
      </svg>
      <figcaption className="eye-muted" style={{ marginTop: 4 }}>
        {label}
        {Number.isFinite(s) && kind !== 'emmetropia' ? ` (${s > 0 ? '+' : ''}${s.toFixed(2)} D)` : ''}
      </figcaption>
    </figure>
  );
};

/** What a spectacle lens of each type looks like from the front. */
export const LensArt: React.FC<{ type: string }> = ({ type }) => {
  const id = useId().replace(/:/g, '');
  const t = type.toLowerCase();
  return (
    <svg viewBox="0 0 120 80" role="img" aria-label={`${type} lens`} style={{ width: 120, height: 80 }}>
      <defs>
        <linearGradient id={`pg${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(95,200,255,.10)" />
          <stop offset="55%" stopColor="rgba(95,200,255,.22)" />
          <stop offset="100%" stopColor="rgba(166,107,255,.45)" />
        </linearGradient>
      </defs>
      <rect x="10" y="10" width="100" height="60" rx="26" fill={t.includes('progressive') ? `url(#pg${id})` : 'rgba(95,200,255,.12)'} stroke={T.ink} strokeWidth="2" />
      {t.includes('d-top') && <path d="M42 52 L78 52 L78 58 Q60 66 42 58 Z" fill="rgba(166,107,255,.45)" stroke={T.accent} />}
      {t.includes('kryptok') && <circle cx="60" cy="56" r="10" fill="rgba(166,107,255,.45)" stroke={T.accent} />}
      {t.includes('progressive') && <path d="M54 30 L66 30 L70 64 L50 64 Z" fill="rgba(255,255,255,.08)" stroke={T.accent} strokeDasharray="3 2" />}
      {t.includes('reading') && <rect x="10" y="40" width="100" height="30" rx="14" fill="rgba(166,107,255,.35)" />}
      <text x="60" y="26" textAnchor="middle" fontSize="8" fill={T.label}>
        {t.includes('progressive') ? 'far → near' : t.includes('bifocal') ? 'far' : t.includes('reading') ? '' : 'one power'}
      </text>
      {(t.includes('bifocal') || t.includes('reading')) && (
        <text x="60" y={t.includes('reading') ? 58 : 76} textAnchor="middle" fontSize="8" fill={T.label}>
          near
        </text>
      )}
    </svg>
  );
};

export type VisionSim = 'normal' | 'myopia' | 'cataract' | 'glaucoma' | 'dr' | 'amd';

/** The same street scene as a patient with each condition sees it. */
export const VisionSimulation: React.FC<{ kind: VisionSim; caption?: string }> = ({ kind, caption }) => {
  const id = useId().replace(/:/g, '');
  const filter = kind === 'myopia' ? `url(#blur${id})` : kind === 'cataract' ? `url(#haze${id})` : undefined;
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox="0 0 240 150" role="img" aria-label={caption ?? kind} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 10 }}>
        <defs>
          <filter id={`blur${id}`}>
            <feGaussianBlur stdDeviation="2.6" />
          </filter>
          <filter id={`haze${id}`}>
            <feGaussianBlur stdDeviation="1.6" />
            <feColorMatrix type="matrix" values="0.75 0.25 0.1 0 0.12  0.2 0.7 0.1 0 0.1  0.1 0.15 0.45 0 0.04  0 0 0 1 0" />
          </filter>
          <radialGradient id={`tunnel${id}`} cx="50%" cy="50%" r="50%">
            <stop offset="35%" stopColor="#000" stopOpacity="0" />
            <stop offset="75%" stopColor="#000" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#000" stopOpacity="1" />
          </radialGradient>
          <radialGradient id={`central${id}`} cx="50%" cy="50%" r="22%">
            <stop offset="0%" stopColor="#1a1208" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#1a1208" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g filter={filter}>
          <rect width="240" height="150" fill="#8fd0ff" />
          <circle cx="200" cy="28" r="14" fill="#ffd34d" />
          <rect y="100" width="240" height="50" fill="#5bb04f" />
          <rect x="30" y="58" width="60" height="44" fill="#f2e6cf" />
          <path d="M24 60 L60 30 L96 60 Z" fill="#c0392b" />
          <rect x="52" y="76" width="16" height="26" fill="#7a4b2a" />
          <rect x="36" y="66" width="12" height="10" fill="#6fb5e8" />
          <rect x="72" y="66" width="12" height="10" fill="#6fb5e8" />
          <rect x="150" y="80" width="8" height="24" fill="#7a4b2a" />
          <circle cx="154" cy="70" r="20" fill="#2e8b3e" />
          <rect x="112" y="40" width="26" height="16" rx="2" fill="#ffffff" stroke="#333" />
          <text x="125" y="51" fontSize="8" textAnchor="middle" fill="#c0392b" fontWeight="700">BUS</text>
          <rect x="120" y="56" width="2" height="44" fill="#555" />
        </g>
        {kind === 'glaucoma' && <rect width="240" height="150" fill={`url(#tunnel${id})`} />}
        {kind === 'amd' && <rect width="240" height="150" fill={`url(#central${id})`} />}
        {kind === 'dr' && (
          <g fill="#1a0e06" opacity="0.85">
            {[
              [60, 40, 9],
              [130, 70, 12],
              [180, 110, 8],
              [95, 115, 10],
              [200, 60, 6],
              [30, 100, 7]
            ].map(([x, y, r], i) => (
              <circle key={i} cx={x} cy={y} r={r} />
            ))}
          </g>
        )}
      </svg>
      {caption && <figcaption className="eye-muted" style={{ marginTop: 4, textAlign: 'center' }}>{caption}</figcaption>}
    </figure>
  );
};
