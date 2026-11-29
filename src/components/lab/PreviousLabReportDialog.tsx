import React, { useId, useState } from 'react';
import { History } from 'lucide-react';
import { labService } from '../../services';
import type { LabTestReport } from '../../types';
import { dobFromInput, isoDay } from '../../utils/clinicDate';
import { useErAction } from '../er/useErAction';
import { LabDialogShell } from './LabDialogShell';

type Flag = 'Normal' | 'High' | 'Low';
interface Row { name: string; result: string; unit: string; range: string }

const EMPTY: Row = { name: '', result: '', unit: '', range: '' };

/** High / Low / Normal from a range like "0.5–1.1", "> 90" or "< 200"; Normal when it cannot tell. */
function flagFor(result: string, range: string): Flag {
  const v = Number(result);
  if (!Number.isFinite(v)) return 'Normal';
  const r = range.replace(/\s/g, '');
  const between = /^(-?\d+(?:\.\d+)?)[-–](-?\d+(?:\.\d+)?)$/.exec(r);
  if (between) return v < Number(between[1]) ? 'Low' : v > Number(between[2]) ? 'High' : 'Normal';
  const above = /^>=?(-?\d+(?:\.\d+)?)$/.exec(r);
  if (above) return v < Number(above[1]) ? 'Low' : 'Normal';
  const below = /^<=?(-?\d+(?:\.\d+)?)$/.exec(r);
  if (below) return v > Number(below[1]) ? 'High' : 'Normal';
  return 'Normal';
}

interface Props {
  uhid: string;
  patientName: string;
  onClose(): void;
  onDone(report: LabTestReport): void;
}

/** Enters a report done earlier or at an outside lab, with its real date, so trends include it. */
export const PreviousLabReportDialog: React.FC<Props> = ({ uhid, patientName, onClose, onDone }) => {
  const uid = useId();
  const { busy, error, run } = useErAction();
  const [testName, setTestName] = useState('');
  const [category, setCategory] = useState('Biochemistry');
  const [date, setDate] = useState('');
  const [rows, setRows] = useState<Row[]>([{ ...EMPTY }, { ...EMPTY }, { ...EMPTY }]);

  const filled = rows.filter((r) => r.name.trim() && r.result.trim());
  const problem = !testName.trim()
    ? 'Name the test, e.g. Kidney Function Test.'
    : !date || date > isoDay()
      ? 'Give the date the test was done (not in the future).'
      : !filled.length
        ? 'Enter at least one result.'
        : '';

  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    const parameters = filled.map((r) => {
      const n = Number(r.result);
      return {
        name: r.name.trim(),
        result: Number.isFinite(n) && r.result.trim() !== '' ? n : r.result.trim(),
        unit: r.unit.trim(),
        referenceRange: r.range.trim(),
        status: flagFor(r.result, r.range),
      };
    });
    const saved = await run('save', () =>
      labService.create({
        uhid,
        testName: testName.trim(),
        category,
        date: dobFromInput(date),
        time: '09:00 AM',
        status: parameters.some((p) => p.status !== 'Normal') ? 'Abnormal' : 'Completed',
        groups: [{ category: testName.trim(), parameters }],
      })
    );
    if (!saved) return;
    onDone(saved);
    onClose();
  };

  return (
    <LabDialogShell title="Add a previous report" icon={<History size={18} color="var(--blue-text)" aria-hidden="true" />} busy={busy !== null} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} noValidate>
        <div className="modal-body admit-body">
          <p className="rev-dlg-sub">{patientName} · an older or outside lab report, with the date it was done</p>
          <div className="ph-line-grid">
            <div>
              <label className="form-label" htmlFor={`${uid}-test`}>Test *</label>
              <input id={`${uid}-test`} className="input-field" maxLength={80} value={testName} onChange={(e) => setTestName(e.target.value)} placeholder="e.g. Kidney Function Test" />
            </div>
            <div>
              <label className="form-label" htmlFor={`${uid}-date`}>Date done *</label>
              <input id={`${uid}-date`} className="input-field" type="date" max={isoDay()} value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="form-label" htmlFor={`${uid}-cat`}>Section</label>
            <select id={`${uid}-cat`} className="input-field" value={category} onChange={(e) => setCategory(e.target.value)}>
              {['Biochemistry', 'Haematology', 'Clinical Pathology', 'Microbiology', 'Serology', 'Other'].map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--fs-xs)' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: 'var(--text-secondary)' }}>
                <th style={{ padding: '4px 4px 4px 0' }}>Parameter</th><th style={{ padding: 4 }}>Result</th><th style={{ padding: 4 }}>Unit</th><th style={{ padding: 4 }}>Normal range</th><th style={{ padding: 4 }}>Flag</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  <td style={{ padding: '3px 4px 3px 0' }}><input aria-label={`Parameter ${i + 1}`} className="input-field" maxLength={60} value={r.name} onChange={(e) => setRow(i, { name: e.target.value })} placeholder={i === 0 ? 'eGFR' : ''} /></td>
                  <td style={{ padding: 3, width: 80 }}><input aria-label={`Result ${i + 1}`} className="input-field" maxLength={20} value={r.result} onChange={(e) => setRow(i, { result: e.target.value })} /></td>
                  <td style={{ padding: 3, width: 90 }}><input aria-label={`Unit ${i + 1}`} className="input-field" maxLength={20} value={r.unit} onChange={(e) => setRow(i, { unit: e.target.value })} /></td>
                  <td style={{ padding: 3, width: 100 }}><input aria-label={`Range ${i + 1}`} className="input-field" maxLength={30} value={r.range} onChange={(e) => setRow(i, { range: e.target.value })} placeholder={i === 0 ? '> 90' : ''} /></td>
                  <td style={{ padding: 3, width: 56 }}>{r.result ? flagFor(r.result, r.range) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length < 12 && (
            <button type="button" className="text-link" style={{ alignSelf: 'flex-start' }} onClick={() => setRows((rs) => [...rs, { ...EMPTY }])}>+ Add a row</button>
          )}
          {problem && (testName || date || filled.length > 0) && <p className="admit-hint">{problem}</p>}
        </div>
        {error && <p className="admit-error" role="alert">{error}</p>}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy !== null}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={!!problem || busy !== null}>{busy ? 'Saving…' : 'Save report'}</button>
        </div>
      </form>
    </LabDialogShell>
  );
};
