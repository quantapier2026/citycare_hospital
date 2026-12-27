import { useEffect, useState } from 'react';
import { Download, BarChart3 } from 'lucide-react';
import { hmsApi } from '../../../services/hmsApi';

const REPORT_TYPES = [
  { key: 'appointments', label: 'Appointments' },
  { key: 'patients', label: 'Patient Registrations' },
  { key: 'doctors', label: 'Doctor Performance' },
  { key: 'departments', label: 'Department Performance' },
  { key: 'cancellations', label: 'Cancellations' },
];

// HMS Operational Reports module supporting JSON previews and CSV exports.
export default function ReportsModule({ token, notify }: { token: string; notify: (m: string) => void }) {
  const [reportType, setReportType] = useState('appointments');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [data, setData] = useState<{ headers: string[]; rows: any[]; total: number } | null>(null);

  useEffect(() => {
    hmsApi.getReport(token, reportType, dateFrom, dateTo).then(setData).catch(() => setData(null));
  }, [token, reportType, dateFrom, dateTo]);

  const exportCsv = async () => {
    try {
      await hmsApi.downloadReportCsv(token, reportType, dateFrom, dateTo);
      notify(`Exported ${reportType} report CSV`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Export failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {REPORT_TYPES.map((r) => (
            <button
              key={r.key}
              onClick={() => setReportType(r.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                reportType === r.key ? 'bg-[#102D46] text-white' : 'bg-slate-100 text-slate-700 hover:bg-[#EAF4FA]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300" />
          <span className="text-slate-400">to</span>
          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300" />
          <button onClick={exportCsv} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1769AA] text-white font-semibold">
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto">
        {!data || data.rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <BarChart3 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            No records found for this report &amp; date range.
          </div>
        ) : (
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b text-slate-500 uppercase">
              <tr>
                {data.headers.map((h) => (
                  <th key={h} className="py-3 px-4">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.rows.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50/70">
                  {data.headers.map((h) => (
                    <td key={h} className="py-2.5 px-4">{String(row[h] ?? '')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
