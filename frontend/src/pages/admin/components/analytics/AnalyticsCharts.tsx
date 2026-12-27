import type { ReactNode } from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarX2,
  Percent,
  Stethoscope,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import type { AnalyticsKpi } from '../../../../services/analyticsApi';

export const CHART_COLORS = [
  '#1769AA',
  '#102D46',
  '#0E9F6E',
  '#F59E0B',
  '#DC2626',
  '#6366F1',
  '#06B6D4',
  '#8B5CF6',
];

const KPI_ICON_MAP: Record<string, any> = {
  total_patients: Users,
  new_patients_month: UserPlus,
  total_doctors: Stethoscope,
  total_departments: Building2,
  total_appointments: CalendarDays,
  todays_appointments: Activity,
  completed_appointments: CalendarCheck2,
  pending_appointments: CalendarClock,
  cancelled_appointments: CalendarX2,
  completion_rate: Percent,
  cancellation_rate: Percent,
  avg_daily_appointments: TrendingUp,
};

// Renders a single analytics KPI card with previous-period delta badge (when a baseline exists).
export function KpiCard({ kpi }: { kpi: AnalyticsKpi }) {
  const Icon = KPI_ICON_MAP[kpi.key] || BarChart3;
  const formattedVal =
    kpi.unit === '%'
      ? `${kpi.value}%`
      : Number.isInteger(kpi.value)
        ? kpi.value.toLocaleString('en-IN')
        : kpi.value.toFixed(2);

  const isNegativeGood = kpi.key === 'cancelled_appointments' || kpi.key === 'cancellation_rate';

  let badgeClass = 'bg-slate-100 text-slate-500';
  let TrendIcon = ArrowRight;
  let badgeLabel = 'No prior baseline';

  if (kpi.change_pct !== null && kpi.trend !== 'none') {
    const sign = kpi.change_pct > 0 ? '+' : '';
    badgeLabel = `${sign}${kpi.change_pct}% vs prev`;
    if (kpi.trend === 'up') {
      TrendIcon = ArrowUpRight;
      badgeClass = isNegativeGood ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700';
    } else if (kpi.trend === 'down') {
      TrendIcon = ArrowDownRight;
      badgeClass = isNegativeGood ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700';
    } else {
      TrendIcon = ArrowRight;
      badgeClass = 'bg-slate-100 text-slate-600';
      badgeLabel = '0% vs prev';
    }
  } else if (kpi.previous_value === null) {
    badgeLabel = 'Current total';
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-xs hover:shadow-sm transition-shadow flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 leading-tight">
          {kpi.label}
        </span>
        <div className="w-8 h-8 rounded-xl bg-[#EAF4FA] text-[#1769AA] flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </div>
      </div>
      <div className="space-y-1.5">
        <div className="text-2xl font-bold text-[#102D46] tracking-tight">{formattedVal}</div>
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[10px] font-semibold ${badgeClass}`}>
            {kpi.change_pct !== null && <TrendIcon className="w-3 h-3" />}
            {badgeLabel}
          </span>
          {kpi.previous_value !== null && (
            <span className="text-[10px] text-slate-400">
              prev: {kpi.unit === '%' ? `${kpi.previous_value}%` : kpi.previous_value}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// Shared wrapper card for Recharts visualizations with consistent title, subtitle, and padding.
export function ChartCard({
  title,
  subtitle,
  right,
  children,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#102D46]">{title}</h3>
          {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
        {right}
      </div>
      {children}
    </div>
  );
}

// Honest empty-state placeholder rendered when an analytics chart has no records for the active filters.
export function EmptyChartState({ message = 'No data available for the selected filters.' }: { message?: string }) {
  return (
    <div className="h-[240px] flex flex-col items-center justify-center text-center px-4 rounded-xl bg-[#F7FAFC] border border-dashed border-slate-200">
      <BarChart3 className="w-8 h-8 text-slate-300 mb-2" />
      <p className="text-xs font-medium text-slate-500">{message}</p>
    </div>
  );
}
