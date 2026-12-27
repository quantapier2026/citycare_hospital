import { useCallback, useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  Building2,
  BarChart3,
  Clock,
} from 'lucide-react';
import type { ApiDepartment, ApiDoctor } from '../../../../services/api';
import { analyticsApi, type AnalyticsFilterParams } from '../../../../services/analyticsApi';

const REPORT_CATALOG = [
  { key: 'daily_appointments', label: 'Daily Appointment Report', category: 'Appointments' },
  { key: 'weekly_appointments', label: 'Weekly Appointment Report', category: 'Appointments' },
  { key: 'monthly_appointments', label: 'Monthly Appointment Report', category: 'Appointments' },
  { key: 'patient_registrations', label: 'Patient Registration Report', category: 'Patients' },
  { key: 'department_performance', label: 'Department Performance Report', category: 'Departments' },
  { key: 'doctor_performance', label: 'Doctor Performance Report', category: 'Doctors' },
  { key: 'appointment_cancellations', label: 'Appointment Cancellation Report', category: 'Appointments' },
  { key: 'email_verification', label: 'Email Verification Report', category: 'Patients' },
  { key: 'financial', label: 'Financial Report', category: 'Finance' },
];

// Analytics Reports Centre providing paginated previews and CSV, XLSX, PDF, and Print exports for 9 report types.
export default function AnalyticsReportsCentre({
  token,
  departments,
  doctors,
  filters,
  notify,
}: {
  token: string;
  departments?: ApiDepartment[];
  doctors?: ApiDoctor[];
  filters?: AnalyticsFilterParams;
  notify: (msg: string) => void;
}) {
  const [reportType, setReportType] = useState('daily_appointments');
  const [range, setRange] = useState(filters?.range || '30d');
  const [dateFrom, setDateFrom] = useState(filters?.date_from || '');
  const [dateTo, setDateTo] = useState(filters?.date_to || '');
  const [departmentId, setDepartmentId] = useState(filters?.department_id || 'all');
  const [doctorId, setDoctorId] = useState(filters?.doctor_id || 'all');
  const [status, setStatus] = useState(filters?.status || 'all');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    if (!filters) return;
    if (filters.range) setRange(filters.range);
    setDateFrom(filters.date_from || '');
    setDateTo(filters.date_to || '');
    setDepartmentId(filters.department_id || 'all');
    setDoctorId(filters.doctor_id || 'all');
    setStatus(filters.status || 'all');
    setPage(1);
  }, [filters?.range, filters?.date_from, filters?.date_to, filters?.department_id, filters?.doctor_id, filters?.status]);

  const currentParams: AnalyticsFilterParams = {
    range,
    date_from: range === 'custom' ? dateFrom : '',
    date_to: range === 'custom' ? dateTo : '',
    department_id: departmentId,
    doctor_id: doctorId,
    status,
    page,
    limit: 25,
  };

  const loadReport = useCallback(() => {
    if (range === 'custom' && (!dateFrom || !dateTo)) return;
    setLoading(true);
    setError(null);
    analyticsApi
      .getReport(token, reportType, currentParams)
      .then((res) => setData(res))
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to load report');
        setData(null);
      })
      .finally(() => setLoading(false));
  }, [token, reportType, range, dateFrom, dateTo, departmentId, doctorId, status, page]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = async (format: 'csv' | 'xlsx' | 'pdf') => {
    setExporting(format);
    try {
      await analyticsApi.downloadReport(token, reportType, format, currentParams);
      notify(`Downloaded ${format.toUpperCase()} report successfully.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : `Failed to export ${format.toUpperCase()}`);
    } finally {
      setExporting(null);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      {/* Report Type Selector */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#102D46]">Report Generation Centre</h2>
            <p className="text-xs text-slate-500">
              Generate real-time hospital reports with Asia/Kolkata timestamps and verified exports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleExport('csv')}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-[#EAF4FA] text-xs font-semibold text-[#102D46] disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-[#1769AA]" />
              {exporting === 'csv' ? 'Exporting...' : 'CSV'}
            </button>
            <button
              onClick={() => handleExport('xlsx')}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-[#EAF4FA] text-xs font-semibold text-[#102D46] disabled:opacity-50"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              {exporting === 'xlsx' ? 'Exporting...' : 'Excel (XLSX)'}
            </button>
            <button
              onClick={() => handleExport('pdf')}
              disabled={exporting !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#1769AA] hover:bg-[#102D46] text-xs font-semibold text-white transition-colors disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              {exporting === 'pdf' ? 'Generating...' : 'PDF'}
            </button>
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-xs font-semibold text-white transition-colors"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {REPORT_CATALOG.map((r) => (
            <button
              key={r.key}
              onClick={() => {
                setReportType(r.key);
                setPage(1);
              }}
              className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-all ${
                reportType === r.key
                  ? 'bg-[#102D46] text-white border-[#102D46] shadow-xs'
                  : 'bg-[#F7FAFC] text-slate-700 border-slate-200 hover:bg-[#EAF4FA] hover:border-[#1769AA]/40'
              }`}
            >
              <div className="font-semibold">{r.label}</div>
              <div className={`text-[10px] mt-0.5 ${reportType === r.key ? 'text-blue-200' : 'text-slate-400'}`}>
                {r.category}
              </div>
            </button>
          ))}
        </div>

        {/* Inline Filters */}
        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100 text-xs">
          <select
            value={range}
            onChange={(e) => {
              setRange(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
          >
            <option value="today">Today</option>
            <option value="7d">Last 7 Days</option>
            <option value="30d">Last 30 Days</option>
            <option value="90d">Last 90 Days</option>
            <option value="6m">Last 6 Months</option>
            <option value="12m">Last 12 Months</option>
            <option value="all">All Time</option>
            <option value="custom">Custom Range</option>
          </select>

          {range === 'custom' && (
            <>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-300"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-2 rounded-xl border border-slate-300"
              />
            </>
          )}

          {departments && departments.length > 0 && (
            <select
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          {doctors && doctors.length > 0 && (
            <select
              value={doctorId}
              onChange={(e) => {
                setDoctorId(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white max-w-[200px]"
            >
              <option value="all">All Doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="pending">Pending</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <button
            onClick={() => {
              setRange('30d');
              setDateFrom('');
              setDateTo('');
              setDepartmentId('all');
              setDoctorId('all');
              setStatus('all');
              setPage(1);
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-semibold"
          >
            Reset
          </button>
        </div>
      </div>

      {/* Printable Report Sheet */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
        {data?.meta && (
          <div className="p-5 bg-[#F7FAFC] border-b border-slate-200/80 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#102D46] text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#1769AA]">
                    {data.meta.hospital_name}
                  </div>
                  <h3 className="text-base font-bold text-[#102D46]">{data.meta.title}</h3>
                </div>
              </div>
              <div className="text-right text-[11px] text-slate-500 space-y-0.5">
                <div className="inline-flex items-center gap-1 font-medium text-slate-600">
                  <Clock className="w-3 h-3" /> {data.meta.generated_at_ist}
                </div>
                <div>Range: {data.meta.range_label}</div>
                <div>Filters: {data.meta.filters_label}</div>
              </div>
            </div>

            {data.summary && (
              <div className="flex flex-wrap gap-2 pt-1">
                {Object.entries(data.summary).map(([k, v]) => {
                  if (v === '' || v === null || typeof v === 'boolean') return null;
                  return (
                    <span
                      key={k}
                      className="px-3 py-1 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-700"
                    >
                      <span className="font-semibold text-[#102D46] capitalize">
                        {k.replace(/_/g, ' ')}:
                      </span>{' '}
                      {String(v)}
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="p-6 text-center text-xs text-rose-600 bg-rose-50">{error}</div>
        )}

        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">Loading report data...</div>
        ) : !data || data.rows.length === 0 ? (
          <div className="p-12 text-center text-sm text-slate-500">
            <BarChart3 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="font-medium text-slate-600">
              {data?.summary?.note || 'No records found for this report and selected filters.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wide text-[10px]">
                  <tr>
                    {data.headers.map((h: string) => (
                      <th key={h} className="py-3 px-4 font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.rows.map((row: Record<string, any>, idx: number) => (
                    <tr key={idx} className="hover:bg-[#EAF4FA]/40 transition-colors">
                      {data.headers.map((h: string) => (
                        <td key={h} className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                          {String(row[h] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {data.total_pages > 1 && (
              <div className="px-5 py-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 print:hidden">
                <span>
                  Showing page <strong>{data.page}</strong> of <strong>{data.total_pages}</strong> ({data.total} records)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={page >= data.total_pages}
                    onClick={() => setPage((p) => p + 1)}
                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
