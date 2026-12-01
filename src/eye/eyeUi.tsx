import React from 'react';

// Small pieces shared by the optometry and consultation forms.

export const SNELLEN = ['6/6', '6/9', '6/12', '6/18', '6/24', '6/36', '6/60', '5/60', '3/60', '1/60', 'CF 1m', 'HM', 'PL+', 'PL-'];
export const NEAR = ['N5', 'N6', 'N8', 'N10', 'N12', 'N18', 'N24', 'N36'];

/** Reads a dotted path from a nested object. */
export const getPath = (obj: unknown, path: string): any => path.split('.').reduce<any>((o, k) => (o == null ? undefined : o[k]), obj);

/** Returns a copy of obj with the dotted path set. */
export function setPath<T extends object>(obj: T | null | undefined, path: string, value: unknown): T {
  const keys = path.split('.');
  const root: any = { ...(obj ?? {}) };
  let cur = root;
  for (let i = 0; i < keys.length - 1; i++) {
    cur[keys[i]] = { ...(cur[keys[i]] ?? {}) };
    cur = cur[keys[i]];
  }
  cur[keys[keys.length - 1]] = value;
  return root;
}

export interface OcRow {
  label: string;
  /** Path inside the form object with {eye} where re / le go, e.g. va.{eye}.unaided */
  path: string;
  kind?: 'snellen' | 'near' | 'number' | 'text';
  step?: number;
  placeholder?: string;
}

/** A right eye / left eye grid of inputs. */
export const OcGrid: React.FC<{
  rows: OcRow[];
  value: unknown;
  onChange: (path: string, v: unknown) => void;
  previous?: unknown;
  idPrefix: string;
}> = ({ rows, value, onChange, previous, idPrefix }) => (
  <table className="eye-oc">
    <thead>
      <tr>
        <th />
        <th className="re"><span className="eye-side-tag re">RE · OD</span></th>
        <th className="le"><span className="eye-side-tag le">LE · OS</span></th>
      </tr>
    </thead>
    <tbody>
      {rows.map((r) => (
        <tr key={r.path}>
          <td className="lbl">{r.label}</td>
          {(['re', 'le'] as const).map((eye) => {
            const path = r.path.replace('{eye}', eye);
            const v = getPath(value, path) ?? '';
            const prev = previous ? getPath(previous, path) : undefined;
            const id = `${idPrefix}-${path.replace(/\./g, '-')}`;
            const common = { id, 'aria-label': `${r.label} ${eye === 're' ? 'right eye' : 'left eye'}`, className: r.kind === 'snellen' || r.kind === 'near' ? 'eye-select' : 'eye-input' };
            return (
              <td key={eye}>
                {r.kind === 'snellen' || r.kind === 'near' ? (
                  <select {...common} value={v} onChange={(e) => onChange(path, e.target.value)}>
                    <option value="">—</option>
                    {(r.kind === 'snellen' ? SNELLEN : NEAR).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    {...common}
                    type={r.kind === 'number' ? 'number' : 'text'}
                    step={r.step}
                    placeholder={r.placeholder}
                    value={v}
                    onChange={(e) => onChange(path, r.kind === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)}
                  />
                )}
                {prev !== undefined && prev !== '' && <div className="eye-muted" style={{ textAlign: 'center', fontSize: 10.5 }}>last: {String(prev)}</div>}
              </td>
            );
          })}
        </tr>
      ))}
    </tbody>
  </table>
);

/** IOP above 21 mmHg needs a glaucoma work-up. */
export const iopHigh = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) && n > 21;
};
