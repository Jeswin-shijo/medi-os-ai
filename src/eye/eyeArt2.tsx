import React from 'react';

// More drawn pictures for the command-center look: the AI copilot robot, eye-clinic equipment, the hospital
// building, and optical products. Pure SVG, theme-safe, no image files.

const LINE = '#6cb8ff';

/** The friendly AI copilot robot. */
export const RobotArt: React.FC<{ size?: number }> = ({ size = 96 }) => (
  <svg viewBox="0 0 120 140" width={size} height={(size * 140) / 120} aria-hidden="true">
    <defs>
      <linearGradient id="rbBody" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#e8f3ff" />
        <stop offset="100%" stopColor="#9cc8ff" />
      </linearGradient>
      <radialGradient id="rbGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#3aa0ff" stopOpacity="0.55" />
        <stop offset="100%" stopColor="#3aa0ff" stopOpacity="0" />
      </radialGradient>
    </defs>
    <ellipse cx="60" cy="70" rx="58" ry="66" fill="url(#rbGlow)" />
    <line x1="60" y1="6" x2="60" y2="20" stroke={LINE} strokeWidth="3" />
    <circle cx="60" cy="6" r="5" fill="#22d3ee" />
    <rect x="22" y="20" width="76" height="58" rx="26" fill="url(#rbBody)" stroke="#2a82ff" strokeWidth="2" />
    <rect x="32" y="32" width="56" height="32" rx="16" fill="#061b3a" />
    <circle cx="48" cy="48" r="7" fill="#22d3ee" />
    <circle cx="72" cy="48" r="7" fill="#22d3ee" />
    <circle cx="50" cy="46" r="2.4" fill="#fff" />
    <circle cx="74" cy="46" r="2.4" fill="#fff" />
    <rect x="12" y="40" width="10" height="20" rx="5" fill="#9cc8ff" />
    <rect x="98" y="40" width="10" height="20" rx="5" fill="#9cc8ff" />
    <rect x="34" y="82" width="52" height="44" rx="18" fill="url(#rbBody)" stroke="#2a82ff" strokeWidth="2" />
    <circle cx="60" cy="102" r="8" fill="#0a6cf0" />
    <circle cx="60" cy="102" r="4" fill="#22d3ee" />
    <rect x="20" y="88" width="12" height="28" rx="6" fill="#9cc8ff" />
    <rect x="88" y="88" width="12" height="28" rx="6" fill="#9cc8ff" />
  </svg>
);

/** A recognisable outline for each kind of clinic equipment. */
export const EquipmentIcon: React.FC<{ kind: string; size?: number }> = ({ kind, size = 46 }) => {
  const k = kind.toLowerCase();
  const common = { width: size, height: size, viewBox: '0 0 64 64', fill: 'none', stroke: LINE, strokeWidth: 2.4, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true };
  if (k.includes('slit'))
    return (
      <svg {...common}>
        <rect x="10" y="50" width="44" height="6" rx="2" />
        <path d="M18 50 V30 M46 50 V30" />
        <rect x="14" y="16" width="14" height="14" rx="3" />
        <path d="M28 23 H40" />
        <circle cx="46" cy="22" r="7" />
        <path d="M46 29 V36 M40 36 H52" />
      </svg>
    );
  if (k.includes('imaging') || k.includes('oct') || k.includes('fundus'))
    return (
      <svg {...common}>
        <rect x="8" y="10" width="30" height="22" rx="3" />
        <path d="M14 27 L20 20 L26 24 L32 16" />
        <rect x="40" y="18" width="16" height="22" rx="4" />
        <circle cx="48" cy="29" r="4" />
        <path d="M23 32 V44 M14 44 H32 M48 40 V50 M38 54 H58" />
      </svg>
    );
  if (k.includes('perimetry') || k.includes('field'))
    return (
      <svg {...common}>
        <path d="M10 40 A22 22 0 0 1 54 40" />
        <path d="M18 40 A14 14 0 0 1 46 40" />
        <circle cx="32" cy="40" r="3" fill={LINE} />
        <path d="M10 40 V50 H54 V40 M26 50 V56 M38 50 V56 M20 56 H44" />
      </svg>
    );
  if (k.includes('biometry'))
    return (
      <svg {...common}>
        <rect x="16" y="8" width="32" height="26" rx="4" />
        <circle cx="32" cy="21" r="7" />
        <path d="M32 34 V44 M18 44 H46 M22 44 V54 M42 44 V54 M16 54 H48" />
      </svg>
    );
  if (k.includes('laser'))
    return (
      <svg {...common}>
        <rect x="10" y="10" width="44" height="18" rx="4" />
        <path d="M32 28 V36" />
        <path d="M28 36 L32 46 L36 36 Z" fill={LINE} />
        <path d="M14 54 H50 M20 46 L16 54 M44 46 L48 54" />
      </svg>
    );
  if (k.includes('surgery') || k.includes('phaco'))
    return (
      <svg {...common}>
        <rect x="16" y="8" width="32" height="20" rx="3" />
        <path d="M22 16 H42 M22 22 H34" />
        <path d="M32 28 V40 M20 40 H44 L40 56 H24 Z" />
      </svg>
    );
  if (k.includes('tono'))
    return (
      <svg {...common}>
        <rect x="18" y="10" width="28" height="30" rx="6" />
        <circle cx="32" cy="22" r="5" />
        <path d="M32 40 V50 M20 50 H44 M24 50 V56 M40 50 V56" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect x="12" y="12" width="40" height="28" rx="4" />
      <circle cx="32" cy="26" r="6" />
      <path d="M32 40 V50 M18 54 H46" />
    </svg>
  );
};

/** The hospital building with a sunset sky, for the sidebar footer. */
export const HospitalArt: React.FC<{ name?: string }> = ({ name }) => (
  <svg viewBox="0 0 220 130" role="img" aria-label={name ?? 'Hospital'} style={{ width: '100%', height: 'auto', display: 'block', borderRadius: 12 }}>
    <defs>
      <linearGradient id="skyG" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#0b3a7a" />
        <stop offset="60%" stopColor="#3b6fc0" />
        <stop offset="100%" stopColor="#f2a65a" />
      </linearGradient>
      <linearGradient id="glassG" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#9fd4ff" />
        <stop offset="100%" stopColor="#3a7bd5" />
      </linearGradient>
    </defs>
    <rect width="220" height="130" fill="url(#skyG)" />
    <rect x="30" y="30" width="110" height="80" fill="#eef4fb" />
    <rect x="140" y="50" width="60" height="60" fill="#dfe9f5" />
    {Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 6 }, (_, c) => <rect key={`${r}-${c}`} x={38 + c * 16} y={38 + r * 13} width="11" height="8" rx="1" fill="url(#glassG)" />)
    )}
    {Array.from({ length: 4 }, (_, r) =>
      Array.from({ length: 3 }, (_, c) => <rect key={`b${r}-${c}`} x={148 + c * 17} y={58 + r * 12} width="12" height="7" rx="1" fill="url(#glassG)" />)
    )}
    <rect x="70" y="92" width="30" height="18" fill="#2a5aa0" />
    <rect x="76" y="20" width="18" height="12" rx="2" fill="#e3283b" />
    <path d="M85 22 V30 M81 26 H89" stroke="#fff" strokeWidth="2" />
    <rect x="0" y="110" width="220" height="20" fill="#0d2b4a" />
    <circle cx="14" cy="104" r="8" fill="#1f6b3a" />
    <circle cx="206" cy="104" r="9" fill="#1f6b3a" />
    <path d="M0 118 H220" stroke="#f6c82e" strokeDasharray="8 6" strokeWidth="1.5" opacity="0.6" />
  </svg>
);

/** A product picture by kind, for the optical shop. */
export const ProductArt: React.FC<{ kind?: string; label?: string; size?: number }> = ({ kind = '', label = '', size = 54 }) => {
  const k = `${kind} ${label}`.toLowerCase();
  if (k.includes('sun') || k.includes('aviator') || k.includes('wayfarer') || k.includes('dark glass'))
    return (
      <svg viewBox="0 0 80 40" width={size * 1.4} height={size * 0.7} aria-hidden="true">
        <path d="M4 10 H76" stroke="#222" strokeWidth="3" />
        <ellipse cx="22" cy="20" rx="16" ry="12" fill="#1b1b1b" />
        <ellipse cx="58" cy="20" rx="16" ry="12" fill="#1b1b1b" />
        <path d="M14 14 Q20 10 26 13" stroke="#6e8fb5" strokeWidth="2" fill="none" />
        <path d="M50 14 Q56 10 62 13" stroke="#6e8fb5" strokeWidth="2" fill="none" />
      </svg>
    );
  if (k.includes('contact') || k.includes('acuvue') || k.includes('biofinity') || k.includes('daily'))
    return (
      <svg viewBox="0 0 80 50" width={size * 1.3} height={size * 0.8} aria-hidden="true">
        <rect x="8" y="10" width="54" height="34" rx="4" fill="#e8f3ff" stroke="#3a7bd5" />
        <rect x="8" y="10" width="54" height="10" fill="#3a7bd5" />
        <ellipse cx="66" cy="32" rx="10" ry="6" fill="#bfe3ff" stroke="#5fb6ff" />
        <text x="35" y="34" textAnchor="middle" fontSize="8" fill="#0a2f6b" fontWeight="700">LENS</text>
      </svg>
    );
  if (k.includes('solution') || k.includes('case') || k.includes('accessory'))
    return (
      <svg viewBox="0 0 80 50" width={size * 1.3} height={size * 0.8} aria-hidden="true">
        <rect x="10" y="8" width="20" height="38" rx="5" fill="#e8f3ff" stroke="#3a7bd5" />
        <rect x="14" y="4" width="12" height="6" rx="2" fill="#3a7bd5" />
        <rect x="38" y="22" width="36" height="20" rx="10" fill="#2a5aa0" />
      </svg>
    );
  if (k.includes('lens') && !k.includes('frame'))
    return (
      <svg viewBox="0 0 80 40" width={size * 1.4} height={size * 0.7} aria-hidden="true">
        <ellipse cx="22" cy="20" rx="17" ry="14" fill="rgba(140,200,255,.35)" stroke="#6cb8ff" strokeWidth="2" />
        <ellipse cx="58" cy="20" rx="17" ry="14" fill="rgba(140,200,255,.35)" stroke="#6cb8ff" strokeWidth="2" />
      </svg>
    );
  return (
    <svg viewBox="0 0 80 40" width={size * 1.4} height={size * 0.7} aria-hidden="true">
      <rect x="4" y="8" width="30" height="22" rx="10" fill="rgba(140,200,255,.2)" stroke={k.includes('kids') || k.includes('fastrack') ? '#e76624' : '#c9d6e6'} strokeWidth="3" />
      <rect x="46" y="8" width="30" height="22" rx="10" fill="rgba(140,200,255,.2)" stroke={k.includes('kids') || k.includes('fastrack') ? '#e76624' : '#c9d6e6'} strokeWidth="3" />
      <path d="M34 16 Q40 10 46 16" stroke="#c9d6e6" strokeWidth="3" fill="none" />
    </svg>
  );
};
