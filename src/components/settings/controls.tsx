import React from 'react';
import { ChevronDown, LucideIcon } from 'lucide-react';
import { INPUT } from './styles';

// Compact form controls shared by Settings and its panels (Departments, the doctor dialog, Reception).
// They live here, not in SettingsScreen, so the panels do not import the screen that imports them.

const SELECT_BASE: React.CSSProperties = { ...INPUT, appearance: 'none', WebkitAppearance: 'none', paddingRight: 32, cursor: 'pointer' };

export const SectionTitle: React.FC<{ icon: LucideIcon; color: string; title: string; fill?: boolean; subtitle?: string; right?: React.ReactNode }> = ({ icon: Icon, color, title, fill, subtitle, right }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 12, minHeight: 28 }}>
    <Icon size={24} color={color} strokeWidth={2.1} fill={fill ? color : 'none'} style={{ flexShrink: 0 }} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <h2 style={{ fontSize: 'var(--fs-h3)', fontWeight: 700, color: 'var(--text-primary)', lineHeight: '22px' }}>{title}</h2>
      {subtitle && <p style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-secondary)', marginTop: 1 }}>{subtitle}</p>}
    </div>
    {right}
  </div>
);

export const Field: React.FC<{ label: string; children: React.ReactNode; style?: React.CSSProperties }> = ({ label, children, style }) => (
  <div style={style}>
    <label className="form-label" style={{ fontSize: 12.5, marginBottom: 4, lineHeight: '15px' }}>{label}</label>
    {children}
  </div>
);

interface SelectProps {
  value: string | number;
  onChange: (value: string) => void;
  options: (string | { value: string | number; label: string })[];
  leading?: React.ReactNode;
  style?: React.CSSProperties;
}

/** Native select with the design's chevron (and an optional leading icon). */
export const Select: React.FC<SelectProps> = ({ value, onChange, options, leading, style }) => (
  <div style={{ position: 'relative' }}>
    {leading && (
      <span style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', display: 'flex', pointerEvents: 'none' }}>{leading}</span>
    )}
    <select
      className="form-select"
      style={{ ...SELECT_BASE, paddingLeft: leading ? 38 : 11, ...style }}
      value={value}
      onChange={e => onChange(e.target.value)}
    >
      {options.map(o => {
        const opt = typeof o === 'string' ? { value: o, label: o } : o;
        return <option key={opt.value} value={opt.value}>{opt.label}</option>;
      })}
    </select>
    <ChevronDown size={15} color="var(--text-primary)" strokeWidth={2.2} style={{ position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
  </div>
);

export type ToggleProps = { checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean };

export const Toggle: React.FC<ToggleProps & { label: string }> = ({ checked, onChange, label, disabled }) => (
  <label className="switch-label" aria-label={label} style={disabled ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />
    <span className="switch-slider"></span>
  </label>
);

