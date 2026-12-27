import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  CreditCard,
  FileBarChart2,
  Filter,
  Info,
  LayoutDashboard,
  Lightbulb,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import type { ApiDepartment, ApiDoctor } from '../../../../services/api';
import { analyticsApi, type AnalyticsFilterParams } from '../../../../services/analyticsApi';
import { CHART_COLORS, ChartCard, EmptyChartState, KpiCard } from './AnalyticsCharts';
import AnalyticsReportsCentre from './AnalyticsReportsCentre';

type SectionKey =
  | 'overview'
  | 'appointments'
  | 'patients'
  | 'departments'
  | 'doctors'
  | 'finance'
  | 'insights'
  | 'reports';

const SECTIONS: { key: SectionKey; label: string; icon: any }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'appointments', label: 'Appointments', icon: CalendarDays },
  { key: 'patients', label: 'Patients', icon: Users },
  { key: 'departments', label: 'Departments', icon: Building2 },
  { key: 'doctors', label: 'Doctors', icon: Stethoscope },
  { key: 'finance', label: 'Financials', icon: CreditCard },
  { key: 'insights', label: 'AI Insights', icon: Sparkles },
  { key: 'reports', label: 'Reports Centre', icon: FileBarChart2 },
];

const RANGE_OPTIONS = [
  { key: 'today', label: 'Today' },
  { key: '7d', label: 'Last 7 days' },
  { key: '30d', label: 'Last 30 days' },
  { key: '90d', label: 'Last 90 days' },
  { key: '6m', label: 'Last 6 months' },
  { key: '12m', label: 'Last 12 months' },
  { key: 'all', label: 'All time' },
  { key: 'custom', label: 'Custom range' },
];

// Recharts-powered 8-tab Analytics & Reports Dashboard with global date/department/doctor filters.
export default function AnalyticsDashboardModule({
  token,
  departments,
  doctors,
  initialSection = 'overview',
  notify,
}: {
  token: string;
  departments: ApiDepartment[];
  doctors: ApiDoctor[];
  initialSection?: SectionKey;
  notify: (msg: string) => void;
}) {
  const [section, setSection] = useState<SectionKey>(initialSection);

  // Global filters
  const [range, setRange] = useState('30d');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [compareFrom, setCompareFrom] = useState('');
  const [compareTo, setCompareTo] = useState('');
  const [departmentId, setDepartmentId] = useState('all');
  const [doctorId, setDoctorId] = useState('all');
  const [status, setStatus] = useState('all');
  const [paymentStatus, setPaymentStatus] = useState('all');
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overview, setOverview] = useState<any>(null);
  const [appointments, setAppointments] = useState<any>(null);
  const [patients, setPatients] = useState<any>(null);
  const [deptData, setDeptData] = useState<any>(null);
  const [doctorData, setDoctorData] = useState<any>(null);
  const [finance, setFinance] = useState<any>(null);
  const [insights, setInsights] = useState<any>(null);

  const filteredDoctors = useMemo(
    () =>
      departmentId === 'all'
        ? doctors
        : doctors.filter((d) => d.department_id === departmentId),
    [doctors, departmentId]
  );

  const filterParams: AnalyticsFilterParams = useMemo(
    () => ({
      range,
      date_from: range === 'custom' ? dateFrom : '',
      date_to: range === 'custom' ? dateTo : '',
      compare_from: compareEnabled ? compareFrom : '',
      compare_to: compareEnabled ? compareTo : '',
      department_id: departmentId,
      doctor_id: doctorId,
      status,
      payment_status: paymentStatus,
    }),
    [range, dateFrom, dateTo, compareEnabled, compareFrom, compareTo, departmentId, doctorId, status, paymentStatus]
  );

  const fetchActive = useCallback(() => {
    if (!token || section === 'reports') return;
    if (range === 'custom' && (!dateFrom || !dateTo)) return;
    setLoading(true);
    setError(null);

    let promise: Promise<any>;
    if (section === 'overview') {
      promise = Promise.all([
        analyticsApi.getOverview(token, filterParams),
        analyticsApi.getAppointments(token, filterParams),
      ]).then(([ov, ap]) => {
        setOverview(ov);
        setAppointments(ap);
      });
    } else if (section === 'appointments') {
      promise = analyticsApi.getAppointments(token, filterParams).then(setAppointments);
    } else if (section === 'patients') {
      promise = analyticsApi.getPatients(token, filterParams).then(setPatients);
    } else if (section === 'departments') {
      promise = analyticsApi.getDepartments(token, filterParams).then(setDeptData);
    } else if (section === 'doctors') {
      promise = analyticsApi.getDoctors(token, filterParams).then(setDoctorData);
    } else if (section === 'finance') {
      promise = analyticsApi.getFinance(token, filterParams).then(setFinance);
    } else {
      promise = analyticsApi.getInsights(token, filterParams).then(setInsights);
    }

    promise
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load analytics'))
      .finally(() => setLoading(false));
  }, [token, section, filterParams, range, dateFrom, dateTo]);

  useEffect(() => {
    fetchActive();
  }, [fetchActive]);

  const resetFilters = () => {
    setRange('30d');
    setDateFrom('');
    setDateTo('');
    setCompareEnabled(false);
    setCompareFrom('');
    setCompareTo('');
    setDepartmentId('all');
    setDoctorId('all');
    setStatus('all');
    setPaymentStatus('all');
  };

  const activeSeries =
    granularity === 'daily'
      ? appointments?.daily || []
      : granularity === 'weekly'
        ? appointments?.weekly || []
        : appointments?.monthly || [];
  const xKey = granularity === 'daily' ? 'date' : granularity === 'weekly' ? 'week' : 'month';

  return (
    <div className="space-y-5">
      {/* Sub-navigation Tabs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-2 flex flex-wrap gap-1.5 shadow-xs print:hidden">
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          const active = section === s.key;
          return (
            <button
              key={s.key}
              onClick={() => setSection(s.key)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                active
                  ? 'bg-[#102D46] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-[#EAF4FA] hover:text-[#102D46]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Global Filter Bar (hidden in Reports Centre which has its own inline filters synced) */}
      {section !== 'reports' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs space-y-3 print:hidden">
          <div className="flex flex-wrap items-center gap-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#102D46] mr-1">
              <Filter className="w-3.5 h-3.5 text-[#1769AA]" /> Filters:
            </span>

            <select
              value={range}
              onChange={(e) => setRange(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-medium"
            >
              {RANGE_OPTIONS.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>

            {range === 'custom' && (
              <>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-300"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl border border-slate-300"
                />
              </>
            )}

            <select
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setDoctorId('all');
              }}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white max-w-[190px]"
            >
              <option value="all">All Doctors</option>
              {filteredDoctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>

            {section === 'finance' && (
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white"
              >
                <option value="all">All Payment Statuses</option>
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
                <option value="refunded">Refunded</option>
              </select>
            )}

            {section === 'appointments' && (
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-[#F7FAFC] cursor-pointer text-slate-700 font-medium">
                <input
                  type="checkbox"
                  checked={compareEnabled}
                  onChange={(e) => setCompareEnabled(e.target.checked)}
                  className="accent-[#1769AA]"
                />
                Compare range
              </label>
            )}

            <button
              onClick={resetFilters}
              className="ml-auto inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-semibold"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          </div>

          {section === 'appointments' && compareEnabled && (
            <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t border-slate-100">
              <span className="font-semibold text-[#1769AA]">Comparison Period:</span>
              <input
                type="date"
                value={compareFrom}
                onChange={(e) => setCompareFrom(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={compareTo}
                onChange={(e) => setCompareTo(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl border border-slate-300"
              />
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && section !== 'reports' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-xs text-slate-500">
          Loading live hospital analytics...
        </div>
      )}

      {/* 1. OVERVIEW */}
      {!loading && section === 'overview' && overview && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
            <span>
              Showing <strong className="text-[#102D46]">{overview.range?.label}</strong>
              {overview.range?.prev_from && (
                <> (compared with {overview.range.prev_from} to {overview.range.prev_to})</>
              )}
            </span>
            <span>Timezone: Asia/Kolkata</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {(overview.kpis || []).map((kpi: any) => (
              <KpiCard key={kpi.key} kpi={kpi} />
            ))}
          </div>

          <div className="grid lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2">
              <ChartCard
                title="Appointment Trend"
                subtitle="Total, completed, and cancelled appointments from live database records"
              >
                {!appointments?.daily?.length ? (
                  <EmptyChartState />
                ) : (
                  <div className="h-[260px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={appointments.daily}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                        <Tooltip />
                        <Legend />
                        <Area type="monotone" dataKey="total" name="Total" stroke="#1769AA" fill="#EAF4FA" strokeWidth={2} />
                        <Area type="monotone" dataKey="completed" name="Completed" stroke="#0E9F6E" fill="#D1FAE5" strokeWidth={2} />
                        <Area type="monotone" dataKey="cancelled" name="Cancelled" stroke="#DC2626" fill="#FEE2E2" strokeWidth={2} />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </ChartCard>
            </div>

            <ChartCard title="Status Distribution" subtitle="Breakdown of appointments in selected period">
              {!appointments?.total ? (
                <EmptyChartState />
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={appointments.status_distribution.filter((s: any) => s.count > 0)}
                        dataKey="count"
                        nameKey="status"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={84}
                        paddingAngle={3}
                      >
                        {appointments.status_distribution
                          .filter((s: any) => s.count > 0)
                          .map((_: any, i: number) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                          ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>
        </div>
      )}

      {/* 2. APPOINTMENTS */}
      {!loading && section === 'appointments' && appointments && (
        <div className="space-y-5">
          {appointments.comparison && (
            <div className="bg-[#EAF4FA] border border-[#1769AA]/20 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <span className="font-semibold text-[#102D46]">Period Comparison:</span>{' '}
                Primary ({appointments.range_label}) has <strong>{appointments.total}</strong> appointments vs{' '}
                Comparison ({appointments.comparison.date_from} to {appointments.comparison.date_to}) with{' '}
                <strong>{appointments.comparison.total}</strong> appointments.
              </div>
              {appointments.comparison.delta_pct !== null ? (
                <span className="px-3 py-1 rounded-full bg-white text-[#102D46] font-bold">
                  {appointments.comparison.delta_pct > 0 ? '+' : ''}
                  {appointments.comparison.delta_pct}% change
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full bg-white text-slate-500 font-medium">
                  No baseline data in comparison period
                </span>
              )}
            </div>
          )}

          <ChartCard
            title="Appointments Volume"
            subtitle="Switch between daily, weekly, and monthly views"
            right={
              <div className="inline-flex rounded-xl bg-slate-100 p-0.5 text-[11px] font-semibold">
                {(['daily', 'weekly', 'monthly'] as const).map((g) => (
                  <button
                    key={g}
                    onClick={() => setGranularity(g)}
                    className={`px-3 py-1 rounded-lg capitalize ${
                      granularity === g ? 'bg-white text-[#102D46] shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            }
          >
            {activeSeries.length === 0 ? (
              <EmptyChartState />
            ) : (
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={activeSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey={xKey} tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="total" name="Total" fill="#1769AA" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="completed" name="Completed" fill="#0E9F6E" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cancelled" name="Cancelled" fill="#DC2626" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartCard>

          <div className="grid lg:grid-cols-2 gap-5">
            <ChartCard title="Cumulative Appointment Growth" subtitle="Running total across selected range">
              {!appointments.growth?.length ? (
                <EmptyChartState />
              ) : (
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={appointments.growth}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Line type="monotone" dataKey="cumulative" name="Cumulative" stroke="#102D46" strokeWidth={2.5} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard title="Completed vs Cancelled" subtitle="Outcome balance for the selected filters">
              {appointments.total === 0 ? (
                <EmptyChartState />
              ) : (
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={appointments.completed_vs_cancelled}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Appointments" radius={[6, 6, 0, 0]}>
                        <Cell fill="#0E9F6E" />
                        <Cell fill="#DC2626" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard title="Peak Appointment Days" subtitle="Distribution by day of week">
              {appointments.total === 0 ? (
                <EmptyChartState />
              ) : (
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={appointments.peak_days}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Bookings" fill="#1769AA" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard title="Peak Appointment Hours" subtitle="Distribution by scheduled time slot">
              {!appointments.peak_hours?.length ? (
                <EmptyChartState />
              ) : (
                <div className="h-[240px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={appointments.peak_hours}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="count" name="Bookings" fill="#102D46" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>
        </div>
      )}

      {/* 3. PATIENTS */}
      {!loading && section === 'patients' && patients && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Total Registered Patients</div>
              <div className="text-2xl font-bold text-[#102D46] mt-1">{patients.total_registered_patients}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-500">New Registrations</div>
              <div className="text-2xl font-bold text-[#1769AA] mt-1">{patients.new_registrations}</div>
              <div className="text-[10px] text-slate-400 mt-0.5">
                {patients.registration_growth_pct !== null
                  ? `${patients.registration_growth_pct > 0 ? '+' : ''}${patients.registration_growth_pct}% vs previous period`
                  : 'No prior baseline'}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Returning Patients (2+ visits)</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">{patients.returning_patients}</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
              <div className="text-[11px] font-semibold uppercase text-slate-500">Email Verification Rate</div>
              <div className="text-2xl font-bold text-[#102D46] mt-1">{patients.email_verification_rate}%</div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {patients.email_verified} verified / {patients.email_unverified} unverified
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <ChartCard title="New Patient Registrations Over Time" subtitle="Daily and cumulative signups (Asia/Kolkata)">
              {!patients.registration_trend?.length ? (
                <EmptyChartState message="No patient registrations in the selected period." />
              ) : (
                <div className="h-[250px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={patients.registration_trend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Area type="monotone" dataKey="registrations" name="Daily New" stroke="#1769AA" fill="#EAF4FA" />
                      <Line type="monotone" dataKey="cumulative" name="Cumulative" stroke="#102D46" strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard title="New vs Returning Patients" subtitle="Based on linked portal appointment records">
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={patients.new_vs_returning.filter((x: any) => x.count > 0)} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={50} outerRadius={84}>
                      {patients.new_vs_returning.map((_: any, i: number) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Email Verification Distribution" subtitle="Verified vs unverified portal accounts">
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={patients.email_verification_distribution} dataKey="count" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={82}>
                      <Cell fill="#0E9F6E" />
                      <Cell fill="#F59E0B" />
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Mobile Verification Status" subtitle="Honest schema capability reporting">
              <div className="h-[240px] flex flex-col items-center justify-center text-center px-6 rounded-xl bg-[#F7FAFC] border border-dashed border-slate-200">
                <Info className="w-7 h-7 text-[#1769AA] mb-2" />
                <p className="text-xs font-semibold text-[#102D46]">Mobile Verification Not Tracked</p>
                <p className="text-[11px] text-slate-500 mt-1 max-w-sm">
                  {patients.mobile_verification_note}
                </p>
              </div>
            </ChartCard>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            {patients.privacy_note}
          </div>
        </div>
      )}

      {/* 4. DEPARTMENTS */}
      {!loading && section === 'departments' && deptData && (
        <div className="space-y-5">
          <div className="grid lg:grid-cols-2 gap-5">
            <ChartCard title="Department Comparison" subtitle="Completed, pending, and cancelled bookings by department">
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={deptData.departments}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="department_name" tick={{ fontSize: 10 }} interval={0} angle={-18} textAnchor="end" height={55} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="completed_appointments" name="Completed" stackId="a" fill="#0E9F6E" />
                    <Bar dataKey="pending_appointments" name="Pending" stackId="a" fill="#1769AA" />
                    <Bar dataKey="cancelled_appointments" name="Cancelled" stackId="a" fill="#DC2626" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </ChartCard>

            <ChartCard title="Department Appointment Distribution" subtitle="Share of appointments in selected period">
              {!deptData.distribution?.length ? (
                <EmptyChartState message="No department appointments found for these filters." />
              ) : (
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={deptData.distribution} dataKey="count" nameKey="name" cx="50%" cy="50%" outerRadius={90}>
                        {deptData.distribution.map((_: any, i: number) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>

          <ChartCard title="Department Appointment Trend" subtitle={departmentId === 'all' ? 'Combined trend across all departments' : 'Filtered department trend'}>
            {!deptData.trends?.length ? (
              <EmptyChartState />
            ) : (
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={deptData.trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area type="monotone" dataKey="total" name="Appointments" stroke="#1769AA" fill="#EAF4FA" strokeWidth={2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </ChartCard>

          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto shadow-xs">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-right">Doctors</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Completed</th>
                  <th className="py-3 px-4 text-right">Pending</th>
                  <th className="py-3 px-4 text-right">Cancelled</th>
                  <th className="py-3 px-4 text-right">Avg / Doctor</th>
                  <th className="py-3 px-4 text-right">Completion %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deptData.departments.map((d: any) => (
                  <tr
                    key={d.department_id}
                    onClick={() => setDepartmentId(departmentId === d.department_id ? 'all' : d.department_id)}
                    className={`cursor-pointer hover:bg-[#EAF4FA]/50 transition-colors ${
                      departmentId === d.department_id ? 'bg-[#EAF4FA]/70' : ''
                    }`}
                  >
                    <td className="py-3 px-4 font-semibold text-[#102D46]">{d.department_name}</td>
                    <td className="py-3 px-4 text-right">{d.assigned_doctors}</td>
                    <td className="py-3 px-4 text-right font-semibold">{d.total_appointments}</td>
                    <td className="py-3 px-4 text-right text-emerald-700">{d.completed_appointments}</td>
                    <td className="py-3 px-4 text-right text-[#1769AA]">{d.pending_appointments}</td>
                    <td className="py-3 px-4 text-right text-rose-600">{d.cancelled_appointments}</td>
                    <td className="py-3 px-4 text-right">{d.avg_appointments_per_doctor}</td>
                    <td className="py-3 px-4 text-right font-semibold">{d.completion_rate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 5. DOCTORS */}
      {!loading && section === 'doctors' && doctorData && (
        <div className="space-y-5">
          <div className="p-3.5 rounded-xl bg-[#EAF4FA] border border-[#1769AA]/20 text-xs text-[#102D46] flex items-center gap-2">
            <Info className="w-4 h-4 text-[#1769AA] shrink-0" />
            <span>{doctorData.disclaimer}</span>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <ChartCard title="Top Doctors by Appointment Volume" subtitle="Scheduling workload comparison">
              {!doctorData.top_doctors?.length ? (
                <EmptyChartState message="No doctor appointments recorded in this range." />
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={doctorData.top_doctors} layout="vertical" margin={{ left: 20 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                      <YAxis dataKey="doctor_name" type="category" width={135} tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="total_appointments" name="Appointments" fill="#1769AA" radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>

            <ChartCard title="Department-Wise Doctor Workload" subtitle="Aggregated appointments per department">
              {!doctorData.department_workload?.length ? (
                <EmptyChartState />
              ) : (
                <div className="h-[260px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={doctorData.department_workload}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="department" tick={{ fontSize: 10 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="appointments" name="Appointments" fill="#102D46" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </ChartCard>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto shadow-xs">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Doctor</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Completed</th>
                  <th className="py-3 px-4 text-right">Cancelled</th>
                  <th className="py-3 px-4 text-right">Upcoming</th>
                  <th className="py-3 px-4 text-right">Completion %</th>
                  <th className="py-3 px-4 text-right">Avg / Day</th>
                  <th className="py-3 px-4 text-right">Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {doctorData.doctors.map((doc: any) => (
                  <tr key={doc.doctor_id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-semibold text-[#102D46]">{doc.doctor_name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{doc.department_name}</td>
                    <td className="py-2.5 px-4 text-right font-semibold">{doc.total_appointments}</td>
                    <td className="py-2.5 px-4 text-right text-emerald-700">{doc.completed_appointments}</td>
                    <td className="py-2.5 px-4 text-right text-rose-600">{doc.cancelled_appointments}</td>
                    <td className="py-2.5 px-4 text-right text-[#1769AA]">{doc.upcoming_appointments}</td>
                    <td className="py-2.5 px-4 text-right">{doc.completion_rate}%</td>
                    <td className="py-2.5 px-4 text-right">{doc.avg_appointments_per_day}</td>
                    <td className="py-2.5 px-4 text-right font-medium">₹{doc.consultation_fee}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 6. FINANCIALS */}
      {!loading && section === 'finance' && finance && (
        <div className="space-y-5">
          {!finance.configured ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center space-y-3 shadow-xs">
              <div className="w-12 h-12 rounded-2xl bg-[#EAF4FA] text-[#1769AA] flex items-center justify-center mx-auto">
                <CreditCard className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-semibold text-[#102D46]">{finance.message}</h3>
              <p className="text-xs text-slate-500 max-w-lg mx-auto">{finance.note}</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border p-4">
                  <div className="text-[11px] uppercase font-semibold text-slate-500">Collected Revenue</div>
                  <div className="text-2xl font-bold text-[#102D46] mt-1">
                    ₹{finance.summary.total_collected_revenue.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border p-4">
                  <div className="text-[11px] uppercase font-semibold text-slate-500">Monthly Revenue</div>
                  <div className="text-2xl font-bold text-[#1769AA] mt-1">
                    ₹{finance.summary.monthly_revenue.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border p-4">
                  <div className="text-[11px] uppercase font-semibold text-slate-500">Successful / Pending</div>
                  <div className="text-2xl font-bold text-emerald-700 mt-1">
                    {finance.summary.successful_payments} / {finance.summary.pending_payments}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border p-4">
                  <div className="text-[11px] uppercase font-semibold text-slate-500">Avg Transaction Value</div>
                  <div className="text-2xl font-bold text-[#102D46] mt-1">
                    ₹{finance.summary.average_transaction_value.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div className="grid lg:grid-cols-2 gap-5">
                <ChartCard title="Revenue Over Time">
                  {!finance.daily_revenue?.length ? (
                    <EmptyChartState />
                  ) : (
                    <div className="h-[240px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={finance.daily_revenue}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Area type="monotone" dataKey="revenue" stroke="#0E9F6E" fill="#D1FAE5" />
                        </AreaChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </ChartCard>

                <ChartCard title="Payment Status Distribution">
                  <div className="h-[240px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={finance.payment_status_distribution.filter((x: any) => x.count > 0)} dataKey="count" nameKey="status" cx="50%" cy="50%" outerRadius={80}>
                          {finance.payment_status_distribution.map((_: any, i: number) => (
                            <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </ChartCard>
              </div>
            </>
          )}
        </div>
      )}

      {/* 7. AI INSIGHTS */}
      {!loading && section === 'insights' && insights && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#102D46] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#1769AA]" /> Operational Business Insights
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">{insights.mode_label}</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-[#EAF4FA] text-[#1769AA] text-[11px] font-semibold">
              {insights.range_label}
            </span>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {(insights.insights || []).map((item: any) => {
              const badgeColor =
                item.severity === 'positive'
                  ? 'bg-emerald-50 text-emerald-700'
                  : item.severity === 'warning'
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-[#EAF4FA] text-[#1769AA]';
              return (
                <div key={item.id} className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${badgeColor}`}>
                      {item.category}
                    </span>
                    <span className="text-[10px] text-slate-400">{item.date_range}</span>
                  </div>
                  <h3 className="text-sm font-semibold text-[#102D46]">{item.title}</h3>
                  <div className="space-y-2 text-xs">
                    <div className="p-3 rounded-xl bg-[#F7FAFC] border border-slate-100">
                      <span className="font-semibold text-[#102D46]">Observed Data: </span>
                      <span className="text-slate-600">{item.observation}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-[#EAF4FA]/50 border border-[#1769AA]/10 flex gap-2">
                      <Lightbulb className="w-4 h-4 text-[#1769AA] shrink-0 mt-0.5" />
                      <div>
                        <span className="font-semibold text-[#102D46]">Suggestion: </span>
                        <span className="text-slate-700">{item.suggestion}</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-4 text-[11px] text-slate-500 px-1">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> {insights.privacy_note}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#1769AA]" /> {insights.disclaimer}
            </span>
          </div>
        </div>
      )}

      {/* 8. REPORTS CENTRE */}
      {section === 'reports' && (
        <AnalyticsReportsCentre
          token={token}
          departments={departments}
          doctors={doctors}
          filters={filterParams}
          notify={notify}
        />
      )}
    </div>
  );
}
