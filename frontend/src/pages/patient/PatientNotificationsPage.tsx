import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Bell,
  CalendarCheck,
  CalendarClock,
  CheckCheck,
  Megaphone,
  ShieldCheck,
  XCircle,
  Clock,
} from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { patientApi, type PatientNotification } from '../../services/api';

function getIcon(type: string) {
  switch (type) {
    case 'booking':
      return { Icon: CalendarCheck, bg: 'bg-emerald-50 text-emerald-700' };
    case 'cancellation':
      return { Icon: XCircle, bg: 'bg-rose-50 text-rose-700' };
    case 'reschedule':
      return { Icon: CalendarClock, bg: 'bg-sky-50 text-[#1769AA]' };
    case 'reminder':
      return { Icon: Clock, bg: 'bg-amber-50 text-amber-700' };
    case 'security':
      return { Icon: ShieldCheck, bg: 'bg-indigo-50 text-indigo-700' };
    default:
      return { Icon: Megaphone, bg: 'bg-[#EAF4FA] text-[#102D46]' };
  }
}

// In-portal notifications centre (/portal/notifications) supporting mark-as-read and mark-all-read.
export default function PatientNotificationsPage() {
  const { token, setUnreadCount } = usePatientAuth();
  const [items, setItems] = useState<PatientNotification[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [unreadTotal, setUnreadTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await patientApi.getNotifications(token, unreadOnly);
      setItems(res.items);
      setUnreadTotal(res.unread_count);
      setUnreadCount(res.unread_count);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [token, unreadOnly, setUnreadCount]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markOneRead = async (id: number) => {
    await patientApi.markNotificationRead(token, id);
    await loadNotifications();
  };

  const markAllRead = async () => {
    await patientApi.markAllNotificationsRead(token);
    await loadNotifications();
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-5"
    >
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46]">
            Notifications
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {unreadTotal > 0
              ? `You have ${unreadTotal} unread notification${unreadTotal > 1 ? 's' : ''}.`
              : 'You are all caught up.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 bg-[#F7FAFC] p-1 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setUnreadOnly(false)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                !unreadOnly ? 'bg-[#102D46] text-white' : 'text-slate-600'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setUnreadOnly(true)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
                unreadOnly ? 'bg-[#102D46] text-white' : 'text-slate-600'
              }`}
            >
              Unread
            </button>
          </div>
          {unreadTotal > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#1769AA]/30 bg-[#EAF4FA] hover:bg-[#1769AA] hover:text-white text-[#102D46] text-xs font-semibold transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-sm text-slate-500">
          Loading notifications...
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <Bell className="w-8 h-8 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-semibold text-[#102D46]">No notifications to display</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((n) => {
            const { Icon, bg } = getIcon(n.notification_type);
            return (
              <div
                key={n.id}
                className={`bg-white rounded-2xl border p-5 flex items-start gap-4 transition-colors ${
                  n.is_read
                    ? 'border-slate-200/80'
                    : 'border-[#1769AA]/35 bg-[#EAF4FA]/30 shadow-[0_2px_10px_rgba(23,105,170,0.06)]'
                }`}
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${bg}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#102D46]">{n.title}</h3>
                    <span className="text-[11px] text-slate-500">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                    {n.message}
                  </p>
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markOneRead(n.id)}
                      className="mt-2.5 text-xs font-semibold text-[#1769AA] hover:underline"
                    >
                      Mark as read
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
