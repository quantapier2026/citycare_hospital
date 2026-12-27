import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  Clock,
  MapPin,
  X,
  XCircle,
} from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { api, patientApi, type PatientAppointment } from '../../services/api';

type Bucket = 'upcoming' | 'past' | 'cancelled';

const STATUS_STYLE: Record<string, string> = {
  confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-sky-50 text-sky-700 border-sky-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

// Patient Portal appointments manager (/portal/appointments) with Upcoming/Past/Cancelled tabs,
// accessible cancel confirmation dialog, and live-availability reschedule modal.
export default function PatientAppointmentsPage() {
  const { token, refreshUnreadCount } = usePatientAuth();
  const [bucket, setBucket] = useState<Bucket>('upcoming');
  const [items, setItems] = useState<PatientAppointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Cancel confirmation dialog
  const [cancelTarget, setCancelTarget] = useState<PatientAppointment | null>(null);
  const [cancelling, setCancelling] = useState(false);

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<PatientAppointment | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newSlot, setNewSlot] = useState('');
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [rescheduling, setRescheduling] = useState(false);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const list = await patientApi.getAppointments(token, { bucket });
      setItems(list);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to fetch appointments',
      });
    } finally {
      setLoading(false);
    }
  }, [token, bucket]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments]);

  // Fetch live slots whenever reschedule date changes
  useEffect(() => {
    if (!rescheduleTarget || !newDate) return;
    setLoadingSlots(true);
    api
      .getAvailableSlots(rescheduleTarget.doctor_id, newDate)
      .then((res) => {
        setAvailableSlots(res.available_slots);
        setNewSlot((prev) => (prev && res.available_slots.includes(prev) ? prev : ''));
      })
      .catch(() => {
        setAvailableSlots([]);
        setNewSlot('');
      })
      .finally(() => setLoadingSlots(false));
  }, [rescheduleTarget, newDate]);

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setFeedback(null);
    try {
      await patientApi.cancelAppointment(token, cancelTarget.id);
      setFeedback({
        type: 'success',
        text: `Appointment ${cancelTarget.id} has been cancelled.`,
      });
      setCancelTarget(null);
      await loadAppointments();
      refreshUnreadCount();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Cancellation failed',
      });
    } finally {
      setCancelling(false);
    }
  };

  const openReschedule = (appt: PatientAppointment) => {
    setRescheduleTarget(appt);
    setNewDate(appt.appointment_date);
    setNewSlot('');
    setFeedback(null);
  };

  const submitReschedule = async () => {
    if (!rescheduleTarget || !newDate || !newSlot) return;
    setRescheduling(true);
    setFeedback(null);
    try {
      const updated = await patientApi.rescheduleAppointment(
        token,
        rescheduleTarget.id,
        newDate,
        newSlot
      );
      setFeedback({
        type: 'success',
        text: `Appointment ${updated.id} rescheduled to ${updated.appointment_date} at ${updated.appointment_time}.`,
      });
      setRescheduleTarget(null);
      await loadAppointments();
      refreshUnreadCount();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Reschedule failed',
      });
    } finally {
      setRescheduling(false);
    }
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
            My Appointments
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            View, reschedule, or cancel your consultations with real-time slot verification.
          </p>
        </div>
        <Link
          to="/portal/book"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold transition-colors shrink-0"
        >
          <CalendarPlus className="w-4 h-4" />
          Book Appointment
        </Link>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 bg-white p-1.5 rounded-xl border border-slate-200/80 w-fit">
        {(['upcoming', 'past', 'cancelled'] as Bucket[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setBucket(tab)}
            className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold capitalize transition-colors ${
              bucket === tab
                ? 'bg-[#102D46] text-white'
                : 'text-slate-600 hover:bg-[#EAF4FA] hover:text-[#102D46]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Appointment List */}
      {loading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((k) => (
            <div key={k} className="h-32 rounded-2xl bg-slate-200" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-12 text-center">
          <p className="text-base font-semibold text-[#102D46]">No {bucket} appointments</p>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            {bucket === 'upcoming'
              ? 'Book a consultation with any specialist to get started.'
              : `You currently have no ${bucket} appointments on record.`}
          </p>
          {bucket === 'upcoming' && (
            <Link
              to="/portal/book"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#102D46] text-white text-xs font-semibold hover:bg-[#1769AA] transition-colors"
            >
              Book Now
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((appt) => (
            <div
              key={appt.id}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-5 sm:p-6 flex flex-col md:flex-row md:items-center gap-5"
            >
              <img
                src={appt.doctor_image}
                alt={appt.doctor_name}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0 border border-slate-200"
              />
              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-semibold text-base text-[#102D46]">{appt.doctor_name}</h3>
                  <span
                    className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                      STATUS_STYLE[appt.status] || 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {appt.status}
                  </span>
                </div>
                <p className="text-xs font-medium text-[#1769AA]">
                  {appt.department_name} • {appt.doctor_specialty}
                </p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 pt-1">
                  <span className="inline-flex items-center gap-1.5 font-medium text-[#172B3A]">
                    <Clock className="w-3.5 h-3.5 text-[#1769AA]" />
                    {appt.appointment_date} at {appt.appointment_time} (IST)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {appt.consultation_room}
                  </span>
                  <span className="font-mono font-semibold text-slate-700">ID: {appt.id}</span>
                </div>
              </div>

              {(appt.can_reschedule || appt.can_cancel) && (
                <div className="flex flex-row md:flex-col gap-2 shrink-0">
                  {appt.can_reschedule && (
                    <button
                      type="button"
                      onClick={() => openReschedule(appt)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-[#1769AA]/30 bg-[#EAF4FA] hover:bg-[#1769AA] hover:text-white text-[#102D46] text-xs font-semibold transition-colors"
                    >
                      <CalendarClock className="w-3.5 h-3.5" />
                      Reschedule
                    </button>
                  )}
                  {appt.can_cancel && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(appt)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 text-xs font-semibold transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      <AnimatePresence>
        {cancelTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setCancelTarget(null);
            }}
            className="fixed inset-0 z-50 bg-[#102D46]/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="portal-cancel-modal-title"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200"
            >
              <div className="flex items-start justify-between gap-3 mb-4">
                <h3 id="portal-cancel-modal-title" className="font-editorial text-xl font-semibold text-[#102D46]">
                  Cancel Appointment?
                </h3>
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  aria-label="Close cancel appointment dialog"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 min-h-[36px] min-w-[36px] flex items-center justify-center"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
              <p className="text-sm text-slate-600 mb-4">
                Are you sure you want to cancel your appointment{' '}
                <strong className="font-mono text-[#102D46]">{cancelTarget.id}</strong> with{' '}
                <strong>{cancelTarget.doctor_name}</strong> on{' '}
                <strong>{cancelTarget.appointment_date}</strong> at{' '}
                <strong>{cancelTarget.appointment_time}</strong>?
              </p>
              <div className="flex justify-end gap-2.5">
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={() => setCancelTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Keep Appointment
                </button>
                <button
                  type="button"
                  disabled={cancelling}
                  onClick={confirmCancel}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold"
                >
                  {cancelling ? 'Cancelling...' : 'Yes, Cancel'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Reschedule Modal */}
      <AnimatePresence>
        {rescheduleTarget && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setRescheduleTarget(null);
            }}
            className="fixed inset-0 z-50 bg-[#102D46]/50 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="portal-reschedule-modal-title"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 id="portal-reschedule-modal-title" className="font-editorial text-xl font-semibold text-[#102D46]">
                    Reschedule Appointment
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {rescheduleTarget.doctor_name} • Current: {rescheduleTarget.appointment_date}{' '}
                    {rescheduleTarget.appointment_time}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  aria-label="Close reschedule appointment dialog"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 min-h-[36px] min-w-[36px] flex items-center justify-center"
                >
                  <X className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>

              <div>
                <label htmlFor="portal-reschedule-date" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  New Date (IST)
                </label>
                <input
                  id="portal-reschedule-date"
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
                />
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#172B3A] mb-2">
                  Available Time Slots
                </span>
                {loadingSlots ? (
                  <p role="status" className="text-xs text-slate-600">Checking doctor availability...</p>
                ) : availableSlots.length === 0 ? (
                  <p role="status" className="text-xs text-amber-900 bg-amber-50 p-3 rounded-lg border border-amber-200">
                    No open slots on this date. Please pick another date.
                  </p>
                ) : (
                  <div role="group" aria-label="Available time slots" className="grid grid-cols-3 gap-2">
                    {availableSlots.map((s) => (
                      <button
                        key={s}
                        type="button"
                        aria-pressed={newSlot === s}
                        onClick={() => setNewSlot(s)}
                        className={`px-2.5 py-2.5 rounded-lg text-xs font-semibold border min-h-[40px] transition-colors ${
                          newSlot === s
                            ? 'bg-[#102D46] text-white border-[#102D46]'
                            : 'bg-white text-[#172B3A] border-slate-300 hover:border-[#1769AA]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={rescheduling}
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!newDate || !newSlot || rescheduling}
                  onClick={submitReschedule}
                  className="px-5 py-2 rounded-lg bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-45 text-white text-sm font-semibold"
                >
                  {rescheduling ? 'Saving...' : 'Confirm Reschedule'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
