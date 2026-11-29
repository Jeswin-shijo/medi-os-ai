import React from 'react';

/** The MediOS cross (the logo's own outline and pulse trace), drawn as a glowing mark for the dark shell. */
export const BrandMark: React.FC<{ size?: number }> = ({ size = 38 }) => (
  <svg className="brand-mark" width={size} height={size} viewBox="196 196 632 632" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="brand-mark-fill" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stopColor="#9fd6ff" />
        <stop offset="0.38" stopColor="#3a95ff" />
        <stop offset="1" stopColor="#0f55e0" />
      </linearGradient>
    </defs>
    <path
      d="M382 292 A80 80 0 0 1 462 212 L562 212 A80 80 0 0 1 642 292 L642 348 A34 34 0 0 0 676 382 L732 382 A80 80 0 0 1 812 462 L812 562 A80 80 0 0 1 732 642 L676 642 A34 34 0 0 0 642 676 L642 732 A80 80 0 0 1 562 812 L462 812 A80 80 0 0 1 382 732 L382 676 A34 34 0 0 0 348 642 L292 642 A80 80 0 0 1 212 562 L212 462 A80 80 0 0 1 292 382 L348 382 A34 34 0 0 0 382 348 Z"
      fill="url(#brand-mark-fill)"
    />
    <polyline
      points="286,554 364,554 428,408 512,536 596,408 660,554 738,554"
      fill="none"
      stroke="#011629"
      strokeWidth={46}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);
