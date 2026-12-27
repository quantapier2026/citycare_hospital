import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  CalendarCheck,
  CheckCircle2,
  Clock,
  MapPin,
  ArrowLeft,
  ArrowRight,
} from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import {
  api,
  patientApi,
  type ApiDepartment,
  type ApiDoctor,
  type PatientAppointment,
} from '../../services/api';

// Authenticated Patient Portal booking page (/portal/book) pre-filling the patient's
// profile and linking new appointments directly to their portal account.
export default function PatientBookAppointmentPage() {
  const { token, patient, refreshUnreadCount } = usePatientAuth();
  const [departments, setDepartments] = useState<ApiDepartment[]>([]);
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [departmentId, setDepartmentId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slot, setSlot] = useState('');
  const [consent, setConsent] = useState(true);
  const [step, setStep] = useState<'select' | 'review' | 'confirmed'>('select');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState<PatientAppointment | null>(null);

  useEffect(() => {
    Promise.all([api.getDepartments(), api.getDoctors()]).then(([depts, docs]) => {
      setDepartments(depts);
      setDoctors(docs);
      if (depts.length > 0) setDepartmentId(depts[0].id);
    });
  }, []);

  const deptDoctors = useMemo(
    () => doctors.filter((d) => d.department_id === departmentId),
    [doctors, departmentId]
  );

  const activeDoctor =
    deptDoctors.find((d) => d.id === doctorId) || deptDoctors[0] || null;

  useEffect(() => {
    if (!activeDoctor || !date) return;
    setLoadingSlots(true);
    api
      .getAvailableSlots(activeDoctor.id, date)
      .then((res) => {
        setAvailableSlots(res.available_slots);
        setSlot((prev) => (prev && res.available_slots.includes(prev) ? prev : ''));
      })
      .catch(() => {
        setAvailableSlots([]);
        setSlot('');
      })
      .finally(() => setLoadingSlots(false));
  }, [activeDoctor?.id, date]);

  const handleConfirm = async () => {
    if (!activeDoctor || !slot || !consent) return;
    setError(null);
    setSubmitting(true);
    try {
      const appt = await patientApi.bookAppointment(token, {
        doctor_id: activeDoctor.id,
        department_id: activeDoctor.department_id,
        appointment_date: date,
        appointment_time: slot,
        consent_given: consent,
      });
      setConfirmed(appt);
      setStep('confirmed');
      refreshUnreadCount();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Booking failed');
      setStep('select');
    } finally {
      setSubmitting(false);
    }
  };

  if (step === 'confirmed' && confirmed) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-white rounded-2xl border border-emerald-200 shadow-sm p-8 sm:p-10 text-center"
      >
        <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto mb-4" />
        <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46]">
          Appointment Confirmed
        </h1>
        <p className="text-sm text-slate-600 mt-1.5 mb-5">
          Your visit is linked directly to your Patient Portal account.
        </p>
        <div className="inline-block px-5 py-2.5 rounded-xl bg-[#EAF4FA] border border-[#1769AA]/30 font-mono font-bold text-lg text-[#102D46] mb-6">
          {confirmed.id}
        </div>

        <div className="max-w-lg mx-auto text-left bg-[#F7FAFC] rounded-xl p-5 border border-slate-200 text-sm space-y-2.5 mb-7">
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Doctor</span>
            <strong className="text-[#102D46] text-right">{confirmed.doctor_name}</strong>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Department</span>
            <span className="font-medium text-[#102D46]">{confirmed.department_name}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Date &amp; Time</span>
            <strong className="text-[#102D46]">
              {confirmed.appointment_date} • {confirmed.appointment_time} (IST)
            </strong>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Room</span>
            <span className="font-medium text-[#102D46]">{confirmed.consultation_room}</span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-slate-500">Fee</span>
            <span className="font-semibold text-[#102D46]">₹{confirmed.consultation_fee}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/portal/appointments"
            className="px-5 py-2.5 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold transition-colors"
          >
            View My Appointments
          </Link>
          <button
            type="button"
            onClick={() => {
              setConfirmed(null);
              setSlot('');
              setStep('select');
            }}
            className="px-5 py-2.5 rounded-xl border border-slate-300 text-[#102D46] hover:bg-slate-50 text-sm font-semibold transition-colors"
          >
            Book Another
          </button>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6 sm:p-8 space-y-6"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#1769AA]">
          Integrated Hospital Scheduling
        </p>
        <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46] mt-1">
          Book an Appointment
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Booking as <strong>{patient?.full_name}</strong> ({patient?.email}). Appointments are
          automatically saved to your portal account.
        </p>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {step === 'select' && (
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                1. Department
              </label>
              <select
                value={departmentId}
                onChange={(e) => {
                  setDepartmentId(e.target.value);
                  setDoctorId('');
                  setSlot('');
                }}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/15 outline-none text-sm"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                2. Doctor
              </label>
              <select
                value={activeDoctor?.id || ''}
                onChange={(e) => {
                  setDoctorId(e.target.value);
                  setSlot('');
                }}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/15 outline-none text-sm"
              >
                {deptDoctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} — ₹{doc.consultation_fee}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {activeDoctor && (
            <div className="p-4 rounded-xl bg-[#F7FAFC] border border-slate-200 flex items-center gap-4">
              <img
                src={activeDoctor.profile_image}
                alt={activeDoctor.name}
                className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200"
              />
              <div className="min-w-0 flex-1">
                <h3 className="font-semibold text-[#102D46]">{activeDoctor.name}</h3>
                <p className="text-xs text-[#1769AA] font-medium">{activeDoctor.specialty}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {activeDoctor.consultation_room}
                  </span>
                  <span>{activeDoctor.experience_years} yrs exp</span>
                  <span className="font-semibold text-[#102D46]">
                    ₹{activeDoctor.consultation_fee}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              3. Preferred Date (Asia/Kolkata)
            </label>
            <input
              type="date"
              min={new Date().toISOString().split('T')[0]}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full sm:w-72 px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/15 outline-none text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-2">
              4. Available Time Slots
            </label>
            {loadingSlots ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
                <Clock className="w-4 h-4 animate-spin" />
                Checking live doctor availability...
              </div>
            ) : availableSlots.length === 0 ? (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                No available slots for this date. Please choose another date or doctor.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {availableSlots.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSlot(s)}
                    className={`px-3 py-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                      slot === s
                        ? 'bg-[#102D46] text-white border-[#102D46]'
                        : 'bg-white text-[#172B3A] border-slate-300 hover:border-[#1769AA] hover:bg-[#EAF4FA]'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#1769AA] focus:ring-[#1769AA]"
            />
            <span>
              I confirm that I am booking a demonstration outpatient appointment and agree to the
              hospital privacy notice.
            </span>
          </label>

          <button
            type="button"
            disabled={!activeDoctor || !slot || !consent}
            onClick={() => {
              setError(null);
              setStep('review');
            }}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-45 text-white text-sm font-semibold transition-colors"
          >
            Review Appointment
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {step === 'review' && activeDoctor && (
        <div className="space-y-5">
          <div className="bg-[#F7FAFC] rounded-xl p-5 border border-slate-200 text-sm space-y-2.5">
            <h2 className="font-semibold text-[#102D46] mb-3">5. Review Appointment Details</h2>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Patient</span>
              <strong className="text-[#102D46]">{patient?.full_name}</strong>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Contact</span>
              <span className="text-[#172B3A]">
                {patient?.phone} • {patient?.email}
              </span>
            </div>
            <hr className="border-slate-200 my-2" />
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Doctor</span>
              <strong className="text-[#102D46]">{activeDoctor.name}</strong>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Department</span>
              <span className="text-[#172B3A]">{activeDoctor.department_name}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Room</span>
              <span className="text-[#172B3A]">{activeDoctor.consultation_room}</span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Date &amp; Time</span>
              <strong className="text-[#1769AA]">
                {date} at {slot} (IST)
              </strong>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Consultation Fee</span>
              <strong className="text-[#102D46]">₹{activeDoctor.consultation_fee}</strong>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setStep('select')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-[#102D46] hover:bg-slate-50 text-sm font-semibold transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Edit
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={handleConfirm}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              <CalendarCheck className="w-4 h-4" />
              {submitting ? 'Confirming Booking...' : 'Confirm Booking'}
            </button>
          </div>
        </div>
      )}
    </motion.div>
  );
}
