import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, ShieldAlert, Clock, AlertCircle } from 'lucide-react';
import { HOSPITAL_INFO } from '../data/mockData';
import { api, type ApiAppointment, type ApiDepartment, type ApiDoctor } from '../services/api';

export default function AppointmentPage() {
  const [searchParams] = useSearchParams();
  const initialDoctorId = searchParams.get('doctor') || '';
  const initialDeptId = searchParams.get('department') || '';
  const initialDate = searchParams.get('date') || '';
  const initialSlot = searchParams.get('slot') || '';

  const [departments, setDepartments] = useState<ApiDepartment[]>([]);
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [departmentId, setDepartmentId] = useState(initialDeptId);
  const [doctorId, setDoctorId] = useState(initialDoctorId);
  const [date, setDate] = useState(() => initialDate || new Date().toISOString().split('T')[0]);
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [slot, setSlot] = useState(initialSlot);
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [reviewingSummary, setReviewingSummary] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedAppt, setConfirmedAppt] = useState<ApiAppointment | null>(null);

  // Check / Cancel state
  const [lookupId, setLookupId] = useState('');
  const [lookupVer, setLookupVer] = useState('');
  const [lookupResult, setLookupResult] = useState<ApiAppointment | null>(null);
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getDepartments(), api.getDoctors()]).then(([depts, docs]) => {
      setDepartments(depts);
      setDoctors(docs);

      const matchedDoc = docs.find((d) => d.id === initialDoctorId);
      if (matchedDoc) {
        setDepartmentId(matchedDoc.department_id);
        setDoctorId(matchedDoc.id);
      } else if (initialDeptId) {
        setDepartmentId(initialDeptId);
      } else if (depts.length > 0) {
        setDepartmentId(depts[0].id);
      }
    });
  }, [initialDoctorId, initialDeptId]);

  const deptDoctors = useMemo(
    () => doctors.filter((d) => d.department_id === departmentId),
    [doctors, departmentId]
  );

  const activeDoctor =
    deptDoctors.find((d) => d.id === doctorId) || deptDoctors[0] || null;

  useEffect(() => {
    if (!activeDoctor || !date) return;
    api
      .getAvailableSlots(activeDoctor.id, date)
      .then((res) => {
        setAvailableSlots(res.available_slots);
        setSlot((prev) =>
          prev && res.available_slots.includes(prev) ? prev : ''
        );
      })
      .catch(() => {
        setAvailableSlots([]);
        setSlot('');
      });
  }, [activeDoctor?.id, date]);

  const handleReviewSummary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoctor || !slot || !consent) return;
    setErrorMsg(null);
    setReviewingSummary(true);
  };

  const handleConfirmBooking = async () => {
    if (!activeDoctor || !slot || !consent) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const created = await api.createAppointment({
        patient_name: patientName,
        phone,
        email,
        doctor_id: activeDoctor.id,
        department_id: activeDoctor.department_id,
        appointment_date: date,
        appointment_time: slot,
        consent_given: consent,
      });
      setReviewingSummary(false);
      setConfirmedAppt(created);
    } catch (err) {
      setReviewingSummary(false);
      setErrorMsg(err instanceof Error ? err.message : 'Booking failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen">
      <section className="bg-[#0A2540] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            Live Backend Scheduling (Asia/Kolkata)
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold mt-2 mb-3">Book an Appointment</h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base">
            Select your department, preferred specialist, date, and real-time available time slot.
          </p>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <strong>Emergency Notice:</strong> If you are experiencing severe chest pain, breathing
            difficulty, or any life-threatening symptoms, do not book an outpatient slot. Call{' '}
            <strong>{HOSPITAL_INFO.emergencyPhone}</strong> immediately.
          </div>
        </div>

        {confirmedAppt ? (
          <div className="bg-white p-8 rounded-2xl border border-emerald-200 shadow-sm text-center">
            <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-[#0A2540] mb-1">
              Appointment Confirmed!
            </h2>
            <p className="text-sm text-slate-600 mb-6">
              Your appointment has been saved in our database. Save your Appointment ID below:
            </p>
            <div className="inline-block px-5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 font-mono font-bold text-lg mb-6">
              {confirmedAppt.id}
            </div>
            <div className="text-left bg-slate-50 rounded-xl p-5 text-sm space-y-2 mb-6 border border-slate-200/80">
              <p><strong>Patient:</strong> {confirmedAppt.patient_name}</p>
              <p><strong>Doctor:</strong> {confirmedAppt.doctor_name} ({confirmedAppt.department_name})</p>
              <p><strong>Date &amp; Time:</strong> {confirmedAppt.appointment_date} at {confirmedAppt.appointment_time} (IST)</p>
              <p><strong>Status:</strong> <span className="uppercase font-semibold text-emerald-700">{confirmedAppt.status}</span></p>
            </div>
            <button
              onClick={() => {
                setConfirmedAppt(null);
                setSlot('');
                if (activeDoctor) {
                  api.getAvailableSlots(activeDoctor.id, date).then((r) => setAvailableSlots(r.available_slots));
                }
              }}
              className="px-6 py-3 rounded-xl bg-[#0A2540] text-white text-sm font-semibold"
            >
              Book Another Appointment
            </button>
          </div>
        ) : reviewingSummary && activeDoctor ? (
          <div className="bg-white p-7 sm:p-9 rounded-2xl border border-[#1769AA]/30 shadow-sm space-y-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1769AA]">
                Step 2 of 2 • Explicit Confirmation
              </p>
              <h2 className="font-editorial text-2xl font-semibold text-[#102D46] mt-1">
                Review Booking Summary
              </h2>
              <p className="text-xs text-slate-600 mt-1">
                Please verify your appointment details below before submitting to the hospital scheduling system.
              </p>
            </div>

            <div className="bg-[#F7FAFC] rounded-xl p-5 border border-slate-200 text-sm space-y-2.5">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Doctor</span>
                <strong className="text-[#102D46] text-right">{activeDoctor.name}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Department</span>
                <strong className="text-[#102D46] text-right">{activeDoctor.department_name}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Date &amp; Time</span>
                <strong className="text-[#102D46] text-right">
                  {date} at {slot} (IST)
                </strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Consultation Fee</span>
                <strong className="text-[#102D46] text-right">₹{activeDoctor.consultation_fee}</strong>
              </div>
              <hr className="border-slate-200 my-2" />
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Patient Name</span>
                <span className="font-medium text-[#102D46] text-right">{patientName}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Phone</span>
                <span className="font-medium text-[#102D46] text-right">{phone}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Email</span>
                <span className="font-medium text-[#102D46] text-right">{email}</span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReviewingSummary(false)}
                className="px-5 py-3 rounded-xl border border-slate-300 text-[#102D46] hover:bg-slate-50 font-semibold text-sm transition-colors"
              >
                Edit Details
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmBooking}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-50 text-white font-semibold text-sm transition-colors"
              >
                <CalendarCheck className="w-5 h-5" />
                {submitting ? 'Confirming...' : 'Confirm & Book Appointment'}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleReviewSummary}
            className="bg-white p-7 sm:p-9 rounded-2xl border border-slate-200/80 shadow-xs space-y-6"
          >
            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Department
                </label>
                <select
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    setDoctorId('');
                    setSlot('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-sky-500"
                >
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Doctor
                </label>
                <select
                  value={activeDoctor?.id || ''}
                  onChange={(e) => {
                    setDoctorId(e.target.value);
                    setSlot('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:border-sky-500"
                >
                  {deptDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} (₹{doc.consultation_fee})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Preferred Date
                </label>
                <input
                  required
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Available Time Slots (IST)
                </label>
                {availableSlots.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">No slots available for this date.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {availableSlots.map((s) => (
                      <button
                        type="button"
                        key={s}
                        onClick={() => setSlot(s)}
                        className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                          slot === s
                            ? 'bg-sky-600 text-white border-sky-600'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-sky-400'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <hr className="border-slate-100" />

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Patient Name (Demo)
                </label>
                <input
                  required
                  type="text"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="e.g. Rohan Verma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Phone Number
                </label>
                <input
                  required
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 00000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rohan@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <span>
                <strong>Privacy Notice &amp; Consent:</strong> I understand this is a demonstration
                portal using fictional hospital data, and I consent to storing these demo details
                for appointment scheduling.
              </span>
            </label>

            <button
              type="submit"
              disabled={!slot || !consent || submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-45 text-white font-semibold text-sm transition-colors"
            >
              <CalendarCheck className="w-5 h-5" />
              Review Booking Summary
            </button>
          </form>
        )}

        {/* Check / Cancel Appointment Section */}
        <div className="mt-10 bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-lg font-bold text-[#0A2540]">Check or Cancel an Existing Appointment</h2>
          <p className="text-xs text-slate-500">
            Enter your Appointment ID (e.g. CC-20261227-XXXX) and your registered phone number or email.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Appointment ID (CC-...)"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="text"
              value={lookupVer}
              onChange={(e) => setLookupVer(e.target.value)}
              placeholder="Registered Phone or Email"
              className="px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={async () => {
                setLookupMsg(null);
                setLookupResult(null);
                try {
                  const res = await api.getAppointment(lookupId);
                  setLookupResult(res);
                } catch (err) {
                  setLookupMsg(err instanceof Error ? err.message : 'Not found');
                }
              }}
              className="px-4 py-2 rounded-xl bg-[#0A2540] text-white text-xs font-semibold"
            >
              Check Status
            </button>
            <button
              type="button"
              onClick={async () => {
                setLookupMsg(null);
                try {
                  const res = await api.cancelAppointment(lookupId, lookupVer);
                  setLookupResult(res);
                  setLookupMsg('Appointment cancelled successfully.');
                } catch (err) {
                  setLookupMsg(err instanceof Error ? err.message : 'Cancellation failed');
                }
              }}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
            >
              Cancel Appointment
            </button>
          </div>
          {lookupMsg && <p className="text-xs font-medium text-sky-700">{lookupMsg}</p>}
          {lookupResult && (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p><strong>ID:</strong> {lookupResult.id} • <strong>Status:</strong> <span className="uppercase font-bold">{lookupResult.status}</span></p>
              <p><strong>Doctor:</strong> {lookupResult.doctor_name} ({lookupResult.department_name})</p>
              <p><strong>Date &amp; Time:</strong> {lookupResult.appointment_date} at {lookupResult.appointment_time} (IST)</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
