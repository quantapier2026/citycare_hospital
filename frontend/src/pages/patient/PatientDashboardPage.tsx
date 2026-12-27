import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CalendarCheck,
  CalendarPlus,
  CheckCircle2,
  XCircle,
  Clock,
  Bell,
  ArrowRight,
  Stethoscope,
  MapPin,
  AlertCircle,
} from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { patientApi, type PatientDashboardData } from '../../services/api';

const STATUS_BADGE: Record<string, string> = {
  confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-sky-50 text-sky-700 border-sky-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

// Patient Portal overview dashboard (/portal/dashboard) displaying summary KPIs,
// next upcoming appointment card, recent notifications, and quick booking shortcuts.
export default function PatientDashboardPage() {
  const { token, setUnreadCount } = usePatientAuth();
  const [data, setData] = useState<PatientDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    patientApi
      .getDashboard(token)
      .then((res) => {
        setData(res);
        setUnreadCount(res.unread_notifications_count);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [token, setUnreadCount]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-36 rounded-2xl bg-slate-200" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((k) => (
            <div key={k} className="h-28 rounded-2xl bg-slate-200" />
          ))}
        </div>
        <div className="h-64 rounded-2xl bg-slate-200" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-3 text-sm">
        <AlertCircle className="w-5 h-5 shrink-0" />
        <span>{error || 'Unable to load dashboard data.'}</span>
      </div>
    );
  }

  const statCards = [
    {
      label: 'Upcoming Visits',
      value: data.stats.upcoming,
      icon: Clock,
      color: 'text-[#1769AA] bg-[#EAF4FA]',
    },
    {
      label: 'Total Booked',
      value: data.stats.total,
      icon: CalendarCheck,
      color: 'text-[#102D46] bg-slate-100',
    },
    {
      label: 'Completed',
      value: data.stats.completed,
      icon: CheckCircle2,
      color: 'text-emerald-700 bg-emerald-50',
    },
    {
      label: 'Cancelled',
      value: data.stats.cancelled,
      icon: XCircle,
      color: 'text-rose-700 bg-rose-50',
    },
  ];

  const firstName = data.patient.full_name.split(' ')[0];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="space-y-6"
    >
      {/* Welcome Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#102D46] via-[#153A5B] to-[#1769AA] text-white p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-200 mb-1.5">
            Patient Dashboard
          </p>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-slate-200 mt-1.5 max-w-xl">
            Manage your consultations, check live doctor schedules, and stay updated with reminders.
          </p>
        </div>
        <Link
          to="/portal/book"
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white text-[#102D46] hover:bg-[#EAF4FA] text-sm font-semibold shadow-sm transition-colors shrink-0"
        >
          <CalendarPlus className="w-4 h-4 text-[#1769AA]" />
          Quick Book Appointment
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)]"
          >
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${card.color}`}>
                <card.icon className="w-5 h-5" />
              </div>
              <span className="text-2xl sm:text-3xl font-bold text-[#102D46]">{card.value}</span>
            </div>
            <div className="text-xs sm:text-sm font-medium text-slate-600">{card.label}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Upcoming Appointments */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-editorial text-xl font-semibold text-[#102D46]">
              Upcoming Appointments
            </h2>
            <Link
              to="/portal/appointments"
              className="text-xs font-semibold text-[#1769AA] hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {data.upcoming_appointments.length === 0 ? (
            <div className="text-center py-10 px-4 bg-[#F7FAFC] rounded-xl border border-dashed border-slate-300">
              <Stethoscope className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-[#102D46]">No upcoming appointments</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">
                Schedule a consultation with one of our 40 specialists.
              </p>
              <Link
                to="/portal/book"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#102D46] text-white text-xs font-semibold hover:bg-[#1769AA] transition-colors"
              >
                Book Now
              </Link>
            </div>
          ) : (
            <div className="space-y-3.5">
              {data.upcoming_appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="p-4 rounded-xl border border-slate-200/80 hover:border-[#1769AA]/40 bg-[#F7FAFC]/60 transition-colors flex items-start gap-3.5"
                >
                  <img
                    src={appt.doctor_image}
                    alt={appt.doctor_name}
                    className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[#102D46] truncate">
                        {appt.doctor_name}
                      </h3>
                      <span
                        className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                          STATUS_BADGE[appt.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {appt.status}
                      </span>
                    </div>
                    <p className="text-xs text-[#1769AA] font-medium">{appt.department_name}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {appt.appointment_date} • {appt.appointment_time}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />
                        {appt.consultation_room}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Notifications & Reminders */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-editorial text-xl font-semibold text-[#102D46] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#1769AA]" />
              Notifications
            </h2>
            <Link
              to="/portal/notifications"
              className="text-xs font-semibold text-[#1769AA] hover:underline inline-flex items-center gap-1"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {data.recent_notifications.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">No notifications yet.</p>
          ) : (
            <div className="space-y-3">
              {data.recent_notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 rounded-xl border text-xs ${
                    n.is_read
                      ? 'bg-white border-slate-200/80'
                      : 'bg-[#EAF4FA]/70 border-[#1769AA]/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="font-semibold text-[#102D46]">{n.title}</span>
                    {!n.is_read && (
                      <span className="w-2 h-2 rounded-full bg-[#1769AA] shrink-0" />
                    )}
                  </div>
                  <p className="text-slate-600 leading-relaxed">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Appointment Activity */}
      <section className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-editorial text-xl font-semibold text-[#102D46]">
            Recent Appointment Activity
          </h2>
          <Link
            to="/portal/history"
            className="text-xs font-semibold text-[#1769AA] hover:underline inline-flex items-center gap-1"
          >
            Full history <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {data.recent_activity.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">No appointment activity recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="text-xs uppercase tracking-wider text-slate-500 border-b border-slate-200">
                  <th className="py-2.5 pr-4">Booking ID</th>
                  <th className="py-2.5 pr-4">Doctor</th>
                  <th className="py-2.5 pr-4">Department</th>
                  <th className="py-2.5 pr-4">Date &amp; Time</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recent_activity.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono text-xs font-semibold text-[#102D46]">
                      {item.id}
                    </td>
                    <td className="py-3 pr-4 font-medium text-[#172B3A]">{item.doctor_name}</td>
                    <td className="py-3 pr-4 text-slate-600">{item.department_name}</td>
                    <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">
                      {item.appointment_date} • {item.appointment_time}
                    </td>
                    <td className="py-3">
                      <span
                        className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                          STATUS_BADGE[item.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </motion.div>
  );
}
