import React, { useEffect, useState } from 'react';
import { Activity, BarChart3, Clock, IndianRupee, Printer, Stethoscope, Syringe, UserPlus, Users } from 'lucide-react';
import { errorMessage } from '../../services/api';
import { escapeHtml, printDocument } from '../../utils/print';
import { eyeApi, niceDate, rupees, type Reports } from '../eyeApi';
import { useEye } from '../eyeCtx';
import { BarChart, Donut, KpiTile, LineChart, Panel, Tabs } from '../eyeKit';

const short = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

export const EyeReportsScreen: React.FC = () => {
  const { toast, settings } = useEye();
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const [r, setR] = useState<Reports | null>(null);
  useEffect(() => {
    setR(null);
    eyeApi
      .reports(Number(days))
      .then(setR)
      .catch((e) => toast(errorMessage(e), 'error'));
  }, [days, toast]);

  const print = () =>
    r &&
    printDocument(
      'Eye hospital report',
      `<style>body{font-family:Arial,sans-serif;color:#000;font-size:12.5px} table{border-collapse:collapse;width:100%;margin:6px 0 14px} td,th{border-bottom:1px solid #999;padding:4px;text-align:left} .r{text-align:right}</style>
       <h2 style="margin:0">${escapeHtml(settings?.hospitalName ?? 'Eye Hospital')} — ${r.days}-day report</h2><p>${niceDate(r.from)} to ${niceDate(r.to)}</p>
       <table><tr><th>OP visits</th><td>${r.totals.visits}</td><th>New patients</th><td>${r.totals.newPatients}</td><th>Surgeries</th><td>${r.totals.surgeries}</td></tr>
       <tr><th>Revenue</th><td>${rupees(r.totals.revenue)}</td><th>Collected</th><td>${rupees(r.totals.collected)}</td><th>Avg time in clinic</th><td>${r.totals.avgTurnaroundMinutes ?? '—'} min</td></tr></table>
       <h3>Departments</h3><table>${r.byDepartment.map((d) => `<tr><td>${escapeHtml(d.name)}</td><td class="r">${d.count}</td></tr>`).join('')}</table>
       <h3>Doctors</h3><table>${r.byDoctor.map((d) => `<tr><td>${escapeHtml(d.name)}</td><td class="r">${d.count}</td></tr>`).join('')}</table>
       <h3>Top diagnoses</h3><table>${r.topDiagnoses.map((d) => `<tr><td>${escapeHtml(d.name)}</td><td class="r">${d.count}</td></tr>`).join('')}</table>
       <h3>Surgeries</h3><table>${r.surgeriesByProcedure.map((d) => `<tr><td>${escapeHtml(d.name)}</td><td class="r">${d.count}</td></tr>`).join('')}</table>
       <h3>Revenue by counter</h3><table>${r.revenueByCategory.map((d) => `<tr><td>${escapeHtml(d.name)}</td><td class="r">${rupees(d.amount)}</td></tr>`).join('')}</table>`
    );

  return (
    <div className="eye-stack">
      <div className="eye-row">
        <Tabs<'7' | '30' | '90'>
          value={days}
          onChange={setDays}
          options={[
            { id: '7', label: 'Last 7 days' },
            { id: '30', label: 'Last 30 days' },
            { id: '90', label: 'Last 90 days' }
          ]}
        />
        <span className="eye-spacer" />
        {r && <span className="eye-muted">
          {niceDate(r.from)} – {niceDate(r.to)}
        </span>}
        <button className="eye-btn sm" disabled={!r} onClick={print}>
          <Printer size={13} /> Print report
        </button>
      </div>
      {!r ? (
        <div className="eye-empty">Loading…</div>
      ) : (
        <>
          <div className="eye-tiles">
            <KpiTile icon={Users} tone="blue" label="OP visits" value={r.totals.visits.toLocaleString('en-IN')} sub={`${Math.round(r.totals.visits / r.days)} a day on average`} />
            <KpiTile icon={UserPlus} tone="green" label="New patients" value={r.totals.newPatients} sub={`${r.totals.visits ? Math.round((r.totals.newPatients / r.totals.visits) * 100) : 0}% of visits`} />
            <KpiTile icon={Syringe} tone="orange" label="Surgeries" value={r.totals.surgeries} />
            <KpiTile icon={IndianRupee} tone="purple" label="Revenue" value={rupees(r.totals.revenue)} sub={`${rupees(r.totals.collected)} collected`} />
            <KpiTile icon={Clock} tone="cyan" label="Avg time in clinic" value={r.totals.avgTurnaroundMinutes != null ? `${r.totals.avgTurnaroundMinutes} min` : '—'} sub="check-in to done" />
          </div>
          <div className="eye-grid c2">
            <Panel title="OP visits per day" icon={Activity}>
              <LineChart ariaLabel="New patients and reviews per day" labels={r.daily.map((d) => short(d.date))} series={[{ name: 'New patients', values: r.daily.map((d) => d.newPatients) }, { name: 'Reviews & post-op', values: r.daily.map((d) => d.reviews) }]} />
            </Panel>
            <Panel title="Revenue per day" icon={IndianRupee}>
              <LineChart ariaLabel="Revenue per day" money area labels={r.daily.map((d) => short(d.date))} series={[{ name: 'Revenue', values: r.daily.map((d) => d.revenue) }]} />
            </Panel>
          </div>
          <div className="eye-grid c3">
            <Panel title="Departments" icon={BarChart3}>
              <BarChart ariaLabel="Visits by department" colorByIndex data={r.byDepartment.slice(0, 7).map((d) => ({ label: d.name.replace(' Ophthalmology', '').replace(' & IOL', '').replace('Refractive Surgery (LASIK)', 'LASIK'), value: d.count }))} />
            </Panel>
            <Panel title="Revenue by counter" icon={IndianRupee}>
              <Donut ariaLabel="Revenue by counter" money data={r.revenueByCategory.map((c) => ({ label: c.name, value: c.amount }))} />
            </Panel>
            <Panel title="Surgeries by procedure" icon={Syringe}>
              <div className="eye-list">
                {r.surgeriesByProcedure.map((s) => (
                  <div key={s.name} className="eye-item">
                    <div className="eye-item-main">{s.name}</div>
                    <b className="eye-num">{s.count}</b>
                  </div>
                ))}
                {!r.surgeriesByProcedure.length && <div className="eye-empty">None.</div>}
              </div>
            </Panel>
          </div>
          <div className="eye-grid c2">
            <Panel title="Top diagnoses" icon={Stethoscope}>
              <div className="eye-list">
                {r.topDiagnoses.map((d) => (
                  <div key={d.name} className="eye-funnel-row" style={{ gridTemplateColumns: '1fr 1.2fr 40px' }}>
                    <span>{d.name}</span>
                    <div className="eye-bar">
                      <i style={{ width: `${(d.count / (r.topDiagnoses[0]?.count || 1)) * 100}%`, background: '#9887ef' }} />
                    </div>
                    <span className="eye-num">{d.count}</span>
                  </div>
                ))}
              </div>
            </Panel>
            <Panel title="Patients seen by doctor" icon={Users}>
              <table className="eye-table">
                <thead>
                  <tr>
                    <th>Doctor</th>
                    <th>Visits</th>
                    <th>Share</th>
                  </tr>
                </thead>
                <tbody>
                  {r.byDoctor.map((d) => (
                    <tr key={d.name}>
                      <td>{d.name}</td>
                      <td className="eye-num">{d.count}</td>
                      <td className="eye-num">{r.totals.visits ? Math.round((d.count / r.totals.visits) * 100) : 0}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
};
