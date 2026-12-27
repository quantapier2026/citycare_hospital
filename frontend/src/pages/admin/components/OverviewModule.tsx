import { useEffect, useState } from 'react';
import {
  Users,
  Stethoscope,
  CalendarDays,
  Clock,
  CheckCircle2,
  XCircle,
  Building2,
  UserPlus,
  IndianRupee,
  TrendingUp,
} from 'lucide-react';
import { hmsApi } from '../../../services/hmsApi';

const RANGES = [
  { key: 'all', label: 'All Time' },
  { key: 'today', label: 'Today' },
  { key: '7d', label: '7 Days' },
  { key: '30d', label: '30 Days' },
  { key: '90d', label: '90 Days' },
  { key: 'custom', label: 'Custom' },
];

// HMS Overview module displaying live database KPI cards, date-range filters,
// appointment volume chart (with sr-only data table), and registration growth.
export default function OverviewModule({ token }: { token: string }) {
  const [range, setRange] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (range === 'custom' && (!dateFrom || !dateTo)) return;
    setLoading(true);
    hmsApi
      .getStats(token, {
        range,
        date_from: range === 'custom' ? dateFrom : undefined,
        date_to: range === 'custom' ? dateTo : undefined,
      })
      .then(setStats)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token, range, dateFrom, dateTo]);

  if (loading && !stats) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 animate-pulse">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="h-24 rounded-2xl bg-slate-200" />
        ))}
      </div>
    );
  }

  if (!stats) return null;

  const kpis = [
    { label: 'Total Patients', value: stats.total_patients, icon: Users, color: 'bg-[#EAF4FA] text-[#1769AA]' },
    { label: 'Total Doctors', value: stats.total_doctors, icon: Stethoscope, color: 'bg-indigo-50 text-indigo-700' },
    { label: 'Total Appointments', value: stats.total_appointments, icon: CalendarDays, color: 'bg-slate-100 text-[#102D46]' },
    { label: "Today's Visits", value: stats.today_appointments, icon: Clock, color: 'bg-sky-50 text-sky-700' },
    { label: 'Pending', value: stats.pending_appointments, icon: Clock, color: 'bg-amber-50 text-amber-700' },
    { label: 'Completed', value: stats.completed_appointments, icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-700' },
    { label: 'Cancelled', value: stats.cancelled_appointments, icon: XCircle, color: 'bg-rose-50 text-rose-700' },
    { label: 'Active Departments', value: stats.active_departments, icon: Building2, color: 'bg-teal-50 text-teal-700' },
    { label: 'New Patients (Month)', value: stats.registered_patients_this_month, icon: UserPlus, color: 'bg-blue-50 text-blue-700' },
    {
      label: 'Monthly Revenue',
      value: stats.has_payment_records ? `₹${(stats.monthly_revenue || 0).toLocaleString()}` : 'Not Configured',
      icon: IndianRupee,
      color: 'bg-slate-100 text-slate-600',
    },
  ];

  const maxDept = Math.max(1, ...(stats.by_department || []).map((d: any) => d.count));
  const maxDoc = Math.max(1, ...(stats.by_doctor || []).map((d: any) => d.count));
  const maxOverTime = Math.max(1, ...(stats.over_time || []).map((d: any) => d.count));
  const maxReg = Math.max(1, ...(stats.registration_growth || []).map((d: any) => d.count));
  const totalStatus = Math.max(1, stats.total_appointments || 1);

  const statusColors: Record<string, string> = {
    confirmed: 'bg-[#1769AA]',
    completed: 'bg-emerald-500',
    pending: 'bg-amber-500',
    cancelled: 'bg-rose-500',
  };

  return (
    <div className="space-y-6">
      {/* Date Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() => setRange(r.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                range === r.key
                  ? 'bg-[#102D46] text-white'
                  : 'text-slate-600 hover:bg-[#EAF4FA]'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
        {range === 'custom' && (
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="overview-date-from" className="sr-only">Start date</label>
            <input
              id="overview-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Filter start date"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 min-h-[36px]"
            />
            <span className="text-slate-500">to</span>
            <label htmlFor="overview-date-to" className="sr-only">End date</label>
            <input
              id="overview-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Filter end date"
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 min-h-[36px]"
            />
          </div>
        )}
      </div>

      {/* Real Database KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-[0_2px_10px_rgba(16,45,70,0.03)]"
          >
            <div className="flex items-center justify-between mb-2">
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${k.color}`}>
                <k.icon className="w-4 h-4" />
              </div>
              <span className="text-xl font-bold text-[#102D46] truncate">{k.value}</span>
            </div>
            <p className="text-xs font-medium text-slate-500">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* Appointments Over Time */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-[#102D46] text-sm">Appointments Over Time</h3>
            <TrendingUp className="w-4 h-4 text-[#1769AA]" />
          </div>
          {stats.over_time.length === 0 ? (
            <p className="text-xs text-slate-500 py-12 text-center">No appointment records in selected range.</p>
          ) : (
            <>
              <div className="flex items-end gap-2 h-44 pt-4" aria-hidden="true">
                {stats.over_time.map((d: any) => (
                  <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-bold text-[#102D46]">{d.count}</span>
                    <div
                      className="w-full rounded-t-md bg-[#1769AA] hover:bg-[#102D46] transition-colors min-h-[6px]"
                      style={{ height: `${Math.max(8, (d.count / maxOverTime) * 120)}px` }}
                      title={`${d.date}: ${d.count}`}
                    />
                    <span className="text-[9px] text-slate-500 truncate w-full text-center">
                      {d.date.slice(5)}
                    </span>
                  </div>
                ))}
              </div>
              <table className="sr-only">
                <caption>Appointments Over Time Data Summary</caption>
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Appointments</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.over_time.map((d: any) => (
                    <tr key={d.date}>
                      <td>{d.date}</td>
                      <td>{d.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>

        {/* Patient Registration Growth */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6">
          <h3 className="font-semibold text-[#102D46] text-sm mb-4">Patient Registration Growth</h3>
          {stats.registration_growth.length === 0 ? (
            <p className="text-xs text-slate-500 py-12 text-center">No registered patients yet.</p>
          ) : (
            <div className="flex items-end gap-2 h-44 pt-4">
              {stats.registration_growth.map((d: any) => (
                <div key={d.date} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                  <span className="text-[10px] font-bold text-emerald-700">{d.count}</span>
                  <div
                    className="w-full rounded-t-md bg-emerald-500 hover:bg-emerald-600 transition-colors min-h-[6px]"
                    style={{ height: `${Math.max(8, (d.count / maxReg) * 120)}px` }}
                    title={`${d.date}: ${d.count}`}
                  />
                  <span className="text-[9px] text-slate-500 truncate w-full text-center">
                    {d.date.slice(5)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Department-wise */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3">
          <h3 className="font-semibold text-[#102D46] text-sm">Department-wise Appointments</h3>
          {stats.by_department.map((d: any) => (
            <div key={d.name} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-700 font-medium">{d.name}</span>
                <span className="font-bold text-[#102D46]">{d.count}</span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1769AA]"
                  style={{ width: `${(d.count / maxDept) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Status Distribution */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
          <h3 className="font-semibold text-[#102D46] text-sm">Status Distribution</h3>
          <div className="space-y-3">
            {stats.by_status.map((s: any) => {
              const pct = Math.round((s.count / totalStatus) * 100);
              return (
                <div key={s.status} className="space-y-1">
                  <div className="flex justify-between text-xs capitalize">
                    <span className="font-medium text-slate-700">{s.status}</span>
                    <span className="font-bold text-[#102D46]">
                      {s.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${statusColors[s.status] || 'bg-slate-400'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          {!stats.has_payment_records && (
            <div className="mt-4 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
              <strong>Revenue Analytics:</strong> Connect a payment gateway to track live monthly
              revenue trends. No fake revenue figures are displayed.
            </div>
          )}
        </div>

        {/* Top Doctors */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3">
          <h3 className="font-semibold text-[#102D46] text-sm">Doctor-wise Appointments</h3>
          {stats.by_doctor.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No doctor booking data yet.</p>
          ) : (
            stats.by_doctor.map((d: any) => (
              <div key={d.name} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-700 font-medium truncate pr-2">{d.name}</span>
                  <span className="font-bold text-[#102D46]">{d.count}</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#102D46]"
                    style={{ width: `${(d.count / maxDoc) * 100}%` }}
                  />
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
