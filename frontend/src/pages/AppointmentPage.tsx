import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, ShieldAlert, AlertCircle } from 'lucide-react';
import { HOSPITAL_INFO } from '../data/mockData';
import { api, type ApiAppointment, type ApiDepartment, type ApiDoctor } from '../services/api';
import { useAccessibility } from '../context/AccessibilityContext';
import AccessibleCalendar from '../components/accessibility/AccessibleCalendar';
import AccessibleModal from '../components/accessibility/AccessibleModal';
import SEOHead from '../components/seo/SEOHead';
import { buildBreadcrumbSchema } from '../utils/seoSchemas';

// Public Appointment Booking & Check/Cancel page (/appointments).
// Supports URL preselection, AccessibleCalendar slot picking, a 2-step Review Summary
// confirmation flow, and verified appointment status lookup/cancellation.
export default function AppointmentPage() {
  const [searchParams] = useSearchParams();
  const { showVisualAlert, announce } = useAccessibility();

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
  const [slotsLoading, setSlotsLoading] = useState(false);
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
  const [cancelModalOpen, setCancelModalOpen] = useState(false);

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
    setSlotsLoading(true);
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
      })
      .finally(() => setSlotsLoading(false));
  }, [activeDoctor?.id, date]);

  // Advances from Step 1 (details form) to Step 2 (Review Booking Summary) after validation.
  const handleReviewSummary = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDoctor || !slot || !consent) {
      setErrorMsg('Please select a doctor, date, time slot, and accept the privacy notice.');
      announce('Please select a doctor, date, time slot, and accept the privacy notice.', 'assertive');
      return;
    }
    setErrorMsg(null);
    setReviewingSummary(true);
    announce('Reviewing booking summary. Please confirm your details.');
  };

  // Submits the confirmed appointment to POST /api/appointments and shows the booking ID.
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
      showVisualAlert(`Appointment ${created.id} confirmed for ${created.appointment_date} at ${created.appointment_time}.`, 'success');
    } catch (err) {
      setReviewingSummary(false);
      const msg = err instanceof Error ? err.message : 'Booking failed';
      setErrorMsg(msg);
      showVisualAlert(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    setLookupMsg(null);
    try {
      const res = await api.cancelAppointment(lookupId, lookupVer);
      setLookupResult(res);
      setLookupMsg('Appointment cancelled successfully.');
      setCancelModalOpen(false);
      showVisualAlert(`Appointment ${res.id} has been cancelled.`, 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Cancellation failed';
      setLookupMsg(msg);
      setCancelModalOpen(false);
      showVisualAlert(msg, 'error');
    }
  };

  return (
    <div className="bg-slate-50 min-h-screen">
      <SEOHead
        title="Book an Appointment | CityCare Hospital"
        description="Schedule an outpatient consultation with a CityCare Hospital specialist using real-time slot availability."
        canonicalPath="/appointments"
        noindex
        schemas={[
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Book Appointment', path: '/appointments' },
          ]),
        ]}
      />
      <section className="bg-[#0A2540] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            Live Backend Scheduling (Asia/Kolkata)
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold mt-2 mb-3">Book an Appointment</h1>
          <p className="text-slate-200 max-w-2xl text-sm sm:text-base">
            Select your department, preferred specialist, date, and real-time available time slot.
          </p>
        </div>
      </section>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div
          role="note"
          aria-label="Emergency medical notice"
          className="mb-6 p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-950"
        >
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <strong>Emergency Notice:</strong> If you are experiencing severe chest pain, breathing
            difficulty, or any life-threatening symptoms, do not book an outpatient slot. Call{' '}
            <strong>{HOSPITAL_INFO.emergencyPhone}</strong> immediately.
          </div>
        </div>

        {confirmedAppt ? (
          <div
            role="status"
            aria-live="polite"
            className="bg-white p-8 rounded-2xl border border-emerald-200 shadow-sm text-center"
          >
            <CheckCircle2 className="w-12 h-12 text-emerald-700 mx-auto mb-4" aria-hidden="true" />
            <h2 className="text-2xl font-bold text-[#0A2540] mb-1">
              Appointment Confirmed!
            </h2>
            <p className="text-sm text-slate-700 mb-6">
              Your appointment has been saved in our database. Save your Appointment ID below:
            </p>
            <div className="inline-block px-5 py-2.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 font-mono font-bold text-lg mb-6">
              {confirmedAppt.id}
            </div>
            <div className="text-left bg-slate-50 rounded-xl p-5 text-sm space-y-2 mb-6 border border-slate-200/80">
              <p><strong>Patient:</strong> {confirmedAppt.patient_name}</p>
              <p><strong>Doctor:</strong> {confirmedAppt.doctor_name} ({confirmedAppt.department_name})</p>
              <p><strong>Date &amp; Time:</strong> {confirmedAppt.appointment_date} at {confirmedAppt.appointment_time} (IST)</p>
              <p><strong>Status:</strong> <span className="uppercase font-semibold text-emerald-800">{confirmedAppt.status}</span></p>
            </div>
            <button
              type="button"
              onClick={() => {
                setConfirmedAppt(null);
                setSlot('');
                if (activeDoctor) {
                  api.getAvailableSlots(activeDoctor.id, date).then((r) => setAvailableSlots(r.available_slots));
                }
              }}
              className="px-6 py-3 rounded-xl bg-[#0A2540] hover:bg-[#1769AA] text-white text-sm font-semibold min-h-[44px]"
            >
              Book Another Appointment
            </button>
          </div>
        ) : reviewingSummary && activeDoctor ? (
          <div
            role="region"
            aria-labelledby="review-summary-heading"
            className="bg-white p-7 sm:p-9 rounded-2xl border border-[#1769AA]/30 shadow-sm space-y-6"
          >
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#12558B]">
                Step 2 of 2 • Explicit Confirmation
              </p>
              <h2 id="review-summary-heading" className="font-editorial text-2xl font-semibold text-[#102D46] mt-1">
                Review Booking Summary
              </h2>
              <p className="text-xs text-slate-700 mt-1">
                Please verify your appointment details below before submitting to the hospital scheduling system.
              </p>
            </div>

            <div className="bg-[#F7FAFC] rounded-xl p-5 border border-slate-200 text-sm space-y-2.5">
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Doctor</span>
                <strong className="text-[#102D46] text-right">{activeDoctor.name}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Department</span>
                <strong className="text-[#102D46] text-right">{activeDoctor.department_name}</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Date &amp; Time</span>
                <strong className="text-[#102D46] text-right">
                  {date} at {slot} (IST)
                </strong>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Consultation Fee</span>
                <strong className="text-[#102D46] text-right">₹{activeDoctor.consultation_fee}</strong>
              </div>
              <hr className="border-slate-200 my-2" />
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Patient Name</span>
                <span className="font-medium text-[#102D46] text-right">{patientName}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Phone</span>
                <span className="font-medium text-[#102D46] text-right">{phone}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-600">Email</span>
                <span className="font-medium text-[#102D46] text-right">{email}</span>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setReviewingSummary(false)}
                className="px-5 py-3 rounded-xl border border-slate-300 text-[#102D46] hover:bg-slate-50 font-semibold text-sm min-h-[44px] transition-colors"
              >
                Edit Details
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmBooking}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-50 text-white font-semibold text-sm min-h-[44px] transition-colors"
              >
                <CalendarCheck className="w-5 h-5" aria-hidden="true" />
                {submitting ? 'Confirming...' : 'Confirm & Book Appointment'}
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleReviewSummary}
            className="bg-white p-7 sm:p-9 rounded-2xl border border-slate-200/80 shadow-xs space-y-6"
          >
            <p className="text-xs text-slate-600">
              Step 1 of 2: Choose your department, specialist, date, and time slot, then enter your contact information.
            </p>

            {errorMsg && (
              <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="appt-department" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Department <span aria-hidden="true">*</span>
                </label>
                <select
                  id="appt-department"
                  value={departmentId}
                  onChange={(e) => {
                    setDepartmentId(e.target.value);
                    setDoctorId('');
                    setSlot('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:border-[#1769AA] min-h-[44px]"
                >
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="appt-doctor" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Doctor <span aria-hidden="true">*</span>
                </label>
                <select
                  id="appt-doctor"
                  value={activeDoctor?.id || ''}
                  onChange={(e) => {
                    setDoctorId(e.target.value);
                    setSlot('');
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:border-[#1769AA] min-h-[44px]"
                >
                  {deptDoctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} (₹{doc.consultation_fee})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Accessible Calendar + List View + Slots */}
            <AccessibleCalendar
              selectedDate={date}
              onSelectDate={setDate}
              availableSlots={availableSlots}
              selectedSlot={slot}
              onSelectSlot={setSlot}
              loadingSlots={slotsLoading}
              doctorName={activeDoctor?.name}
            />

            <hr className="border-slate-100" />

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="appt-patient-name" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Patient Name (Demo) <span aria-hidden="true">*</span>
                </label>
                <input
                  id="appt-patient-name"
                  required
                  type="text"
                  autoComplete="name"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  placeholder="e.g. Rohan Verma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="appt-phone" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Phone Number <span aria-hidden="true">*</span>
                </label>
                <input
                  id="appt-phone"
                  required
                  type="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 00000"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="appt-email" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Email Address <span aria-hidden="true">*</span>
                </label>
                <input
                  id="appt-email"
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="rohan@example.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
                />
              </div>
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
              <input
                id="appt-consent"
                type="checkbox"
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded border-slate-400 text-[#1769AA]"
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
              className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#12558B] hover:bg-[#102D46] disabled:opacity-45 text-white font-semibold text-sm min-h-[48px] transition-colors"
            >
              <CalendarCheck className="w-5 h-5" aria-hidden="true" />
              Review Booking Summary
            </button>
          </form>
        )}

        {/* Check / Cancel Appointment Section */}
        <section
          aria-labelledby="check-cancel-heading"
          className="mt-10 bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs space-y-4"
        >
          <h2 id="check-cancel-heading" className="text-lg font-bold text-[#0A2540]">
            Check or Cancel an Existing Appointment
          </h2>
          <p className="text-xs text-slate-600">
            Enter your Appointment ID (e.g. CC-20261227-XXXX) and your registered phone number or email.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="lookup-id" className="block text-xs font-semibold text-slate-800 mb-1">
                Appointment ID
              </label>
              <input
                id="lookup-id"
                type="text"
                value={lookupId}
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="Appointment ID (CC-...)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm min-h-[44px]"
              />
            </div>
            <div>
              <label htmlFor="lookup-ver" className="block text-xs font-semibold text-slate-800 mb-1">
                Registered Phone or Email
              </label>
              <input
                id="lookup-ver"
                type="text"
                value={lookupVer}
                onChange={(e) => setLookupVer(e.target.value)}
                placeholder="Registered Phone or Email"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm min-h-[44px]"
              />
            </div>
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
                  announce(`Found appointment ${res.id}, status ${res.status}`);
                } catch (err) {
                  const msg = err instanceof Error ? err.message : 'Not found';
                  setLookupMsg(msg);
                  announce(msg, 'assertive');
                }
              }}
              className="px-4 py-2.5 rounded-xl bg-[#0A2540] hover:bg-[#1769AA] text-white text-xs font-semibold min-h-[44px]"
            >
              Check Status
            </button>
            <button
              type="button"
              disabled={!lookupId.trim() || !lookupVer.trim()}
              onClick={() => setCancelModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 disabled:opacity-45 text-white text-xs font-semibold min-h-[44px]"
            >
              Cancel Appointment
            </button>
          </div>
          {lookupMsg && (
            <p role="status" aria-live="polite" className="text-xs font-semibold text-[#12558B]">
              {lookupMsg}
            </p>
          )}
          {lookupResult && (
            <div role="status" className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
              <p>
                <strong>ID:</strong> {lookupResult.id} • <strong>Status:</strong>{' '}
                <span className="uppercase font-bold">{lookupResult.status}</span>
              </p>
              <p>
                <strong>Doctor:</strong> {lookupResult.doctor_name} ({lookupResult.department_name})
              </p>
              <p>
                <strong>Date &amp; Time:</strong> {lookupResult.appointment_date} at{' '}
                {lookupResult.appointment_time} (IST)
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Confirmation Dialog before Cancellation (Cognitive & Error Prevention) */}
      <AccessibleModal
        isOpen={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Confirm Appointment Cancellation"
        subtitle="This action will release your reserved consultation slot."
      >
        <div className="space-y-4 text-sm text-slate-700">
          <p>
            Are you sure you want to cancel appointment <strong>{lookupId || 'selected'}</strong>?
          </p>
          <div className="flex flex-wrap justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => setCancelModalOpen(false)}
              className="px-4 py-2.5 rounded-xl border border-slate-300 text-[#102D46] font-semibold text-xs min-h-[44px]"
            >
              Keep Appointment
            </button>
            <button
              type="button"
              onClick={handleConfirmCancel}
              className="px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white font-semibold text-xs min-h-[44px]"
            >
              Yes, Cancel Appointment
            </button>
          </div>
        </div>
      </AccessibleModal>
    </div>
  );
}
