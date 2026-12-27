import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Calendar,
  ChevronRight,
  Clock,
  GraduationCap,
  Languages,
  MapPin,
  MessageSquareHeart,
  PhoneCall,
} from 'lucide-react';
import { HOSPITAL_INFO } from '../data/mockData';
import { api, type ApiDoctor } from '../services/api';
import SEOHead from '../components/seo/SEOHead';
import { buildBreadcrumbSchema, buildPhysicianSchema, buildWebPageSchema } from '../utils/seoSchemas';

interface DoctorProfilePageProps {
  onOpenChat?: () => void;
}

function getTomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}

// Individual doctor profile page (/doctors/:doctorId) displaying biography, qualifications,
// spoken languages, consultation room, weekly schedule, and a live backend slot checker.
export default function DoctorProfilePage({ onOpenChat }: DoctorProfilePageProps) {
  const { doctorId } = useParams<{ doctorId: string }>();

  const [doctor, setDoctor] = useState<ApiDoctor | null>(null);
  const [otherDoctors, setOtherDoctors] = useState<ApiDoctor[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [previewDate, setPreviewDate] = useState<string>(getTomorrowIso);
  const [liveSlots, setLiveSlots] = useState<string[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  useEffect(() => {
    if (!doctorId) return;
    let active = true;
    setLoading(true);
    setErrorMsg(null);

    Promise.all([api.getDoctor(doctorId), api.getDoctors()])
      .then(([doc, allDocs]) => {
        if (!active) return;
        setDoctor(doc);
        setOtherDoctors(allDocs.filter((d) => d.id !== doc.id).slice(0, 3));
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(err instanceof Error ? err.message : 'Doctor profile not found.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [doctorId]);

  // Fetch real available slots from backend for the selected preview date
  useEffect(() => {
    if (!doctor || !previewDate) return;
    let active = true;
    setSlotsLoading(true);
    api
      .getAvailableSlots(doctor.id, previewDate)
      .then((res) => {
        if (active) setLiveSlots(res.available_slots);
      })
      .catch(() => {
        if (active) setLiveSlots([]);
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [doctor, previewDate]);

  // SEO metadata per doctor
  useEffect(() => {
    if (!doctor) return;
    const prevTitle = document.title;
    document.title = `${doctor.name} — ${doctor.department_name} | CityCare Hospital`;
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        `Book a consultation with ${doctor.name}, ${doctor.specialty} at CityCare Hospital. ${doctor.experience_years} years of experience. Consultation fee ₹${doctor.consultation_fee}.`
      );
    }
    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc) metaDesc.setAttribute('content', prevDesc);
    };
  }, [doctor]);

  if (loading) {
    return (
      <div className="bg-white min-h-screen max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="animate-pulse grid lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5 aspect-[4/5] rounded-2xl bg-slate-100" />
          <div className="lg:col-span-7 space-y-5">
            <div className="h-4 w-32 bg-slate-100 rounded" />
            <div className="h-10 w-3/4 bg-slate-100 rounded" />
            <div className="h-5 w-1/2 bg-slate-100 rounded" />
            <div className="h-28 w-full bg-slate-100 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg || !doctor) {
    return (
      <div className="bg-white min-h-[70vh] flex items-center justify-center px-4 py-20">
        <div className="text-center max-w-md space-y-4">
          <h1 className="font-editorial text-3xl font-semibold text-[#102D46]">
            Doctor Profile Not Found
          </h1>
          <p className="text-sm text-[#172B3A]/75">
            {errorMsg || 'The requested doctor profile could not be loaded.'}
          </p>
          <Link
            to="/doctors"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Doctor Directory
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white min-h-screen text-[#172B3A]">
      <SEOHead
        title={`${doctor.name} — ${doctor.department_name} | CityCare Hospital`}
        description={`Book a consultation with ${doctor.name}, ${doctor.specialty} (${doctor.qualification}) at CityCare Hospital. ${doctor.experience_years} years of experience. Consultation fee ₹${doctor.consultation_fee}.`}
        canonicalPath={`/doctors/${doctor.id}`}
        ogType="profile"
        ogImage={doctor.profile_image}
        schemas={[
          buildPhysicianSchema(doctor),
          buildWebPageSchema({
            title: `${doctor.name} — ${doctor.department_name} | CityCare Hospital`,
            description: `${doctor.specialty} specialist at CityCare Hospital with ${doctor.experience_years} years of experience.`,
            path: `/doctors/${doctor.id}`,
          }),
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Doctors', path: '/doctors' },
            { name: doctor.name, path: `/doctors/${doctor.id}` },
          ]),
        ]}
      />
      {/* Breadcrumb Bar */}
      <div className="bg-[#F7FAFC] border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-[#172B3A]/65">
            <Link to="/" className="hover:text-[#1769AA] transition-colors">
              Home
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link to="/doctors" className="hover:text-[#1769AA] transition-colors">
              Doctors
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <Link
              to={`/doctors?department=${doctor.department_id}`}
              className="hover:text-[#1769AA] transition-colors"
            >
              {doctor.department_name}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-medium text-[#102D46]">{doctor.name}</span>
          </nav>
        </div>
      </div>

      {/* Main Two-Column Profile Layout */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
        <div className="grid lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Left Column: Portrait + Location Card */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="lg:col-span-5 space-y-6 lg:sticky lg:top-28"
          >
            <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-[#EAF4FA] aspect-[4/5]">
              <img
                src={doctor.profile_image}
                alt={`${doctor.name}, ${doctor.specialty}`}
                className="w-full h-full object-cover object-top"
              />
              <span
                className={`absolute top-4 left-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-white/95 shadow-xs ${
                  doctor.is_available ? 'text-emerald-700' : 'text-slate-600'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    doctor.is_available ? 'bg-emerald-500' : 'bg-slate-400'
                  }`}
                />
                {doctor.is_available ? 'Accepting Appointments' : 'Currently Unavailable'}
              </span>
            </div>

            <div className="p-6 rounded-xl bg-[#F7FAFC] border border-slate-200/80 space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#1769AA]">
                Hospital Location
              </h2>
              <div className="flex items-start gap-3 text-sm text-[#172B3A]">
                <MapPin className="w-4 h-4 text-[#1769AA] shrink-0 mt-1" />
                <div>
                  <p className="font-semibold text-[#102D46]">{HOSPITAL_INFO.name}</p>
                  <p className="text-xs font-medium text-[#1769AA] mt-0.5">
                    {doctor.consultation_room}
                  </p>
                  <p className="text-xs text-[#172B3A]/75 mt-0.5 leading-relaxed">
                    {HOSPITAL_INFO.address}
                  </p>
                </div>
              </div>
              {doctor.languages && doctor.languages.length > 0 && (
                <div className="flex items-center gap-3 text-xs text-[#172B3A]/80">
                  <Languages className="w-4 h-4 text-[#1769AA] shrink-0" />
                  <span>
                    <strong className="text-[#102D46]">Languages:</strong>{' '}
                    {doctor.languages.join(', ')}
                  </span>
                </div>
              )}
              <div className="flex items-center gap-3 text-xs text-[#172B3A]/75">
                <PhoneCall className="w-4 h-4 text-[#1769AA] shrink-0" />
                <span>OPD Desk: {HOSPITAL_INFO.phone}</span>
              </div>
            </div>
          </motion.div>

          {/* Right Column: Full Details + Live Schedule */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.06 }}
            className="lg:col-span-7 space-y-9"
          >
            {/* Header Info */}
            <div className="space-y-3 border-b border-slate-200 pb-8">
              <Link
                to={`/doctors?department=${doctor.department_id}`}
                className="inline-block px-3 py-1 rounded-full bg-[#EAF4FA] text-[#1769AA] text-xs font-semibold hover:bg-[#1769AA] hover:text-white transition-colors"
              >
                Department of {doctor.department_name}
              </Link>
              <h1 className="font-editorial text-4xl sm:text-5xl font-semibold text-[#102D46] leading-tight">
                {doctor.name}
              </h1>
              <p className="text-lg font-medium text-[#1769AA]">{doctor.specialty}</p>

              <div className="grid sm:grid-cols-3 gap-4 pt-5">
                <div className="p-4 rounded-xl bg-[#F7FAFC] border border-slate-200/80">
                  <div className="flex items-center gap-2 text-xs text-[#172B3A]/65 mb-1">
                    <Award className="w-4 h-4 text-[#1769AA]" />
                    Experience
                  </div>
                  <p className="text-xl font-bold text-[#102D46]">
                    {doctor.experience_years} Years
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7FAFC] border border-slate-200/80">
                  <div className="flex items-center gap-2 text-xs text-[#172B3A]/65 mb-1">
                    <GraduationCap className="w-4 h-4 text-[#1769AA]" />
                    Consultation Fee
                  </div>
                  <p className="text-xl font-bold text-[#102D46]">₹{doctor.consultation_fee}</p>
                </div>
                <div className="p-4 rounded-xl bg-[#F7FAFC] border border-slate-200/80">
                  <div className="flex items-center gap-2 text-xs text-[#172B3A]/65 mb-1">
                    <Calendar className="w-4 h-4 text-[#1769AA]" />
                    OPD Days
                  </div>
                  <p className="text-sm font-semibold text-[#102D46] mt-1">
                    {doctor.available_days.join(', ')}
                  </p>
                </div>
              </div>
            </div>

            {/* Qualifications & Biography */}
            <div className="space-y-6">
              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#102D46] mb-2">
                  Qualifications
                </h2>
                <p className="text-sm text-[#172B3A]/85 leading-relaxed">{doctor.qualification}</p>
              </div>

              <div>
                <h2 className="font-editorial text-2xl font-semibold text-[#102D46] mb-2">
                  Professional Biography
                </h2>
                <p className="text-sm sm:text-base text-[#172B3A]/80 leading-relaxed">
                  {doctor.bio}
                </p>
              </div>
            </div>

            {/* Standard Weekly Schedule */}
            <div className="space-y-4">
              <h2 className="font-editorial text-2xl font-semibold text-[#102D46]">
                Available Consultation Schedule
              </h2>
              <div className="flex flex-wrap gap-2">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => {
                  const isActive = doctor.available_days.includes(day);
                  return (
                    <span
                      key={day}
                      aria-label={`${day}: ${isActive ? 'Available' : 'Unavailable'}`}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold border ${
                        isActive
                          ? 'bg-[#EAF4FA] text-[#102D46] border-[#1769AA]/35'
                          : 'bg-slate-50 text-slate-500 border-slate-200 line-through'
                      }`}
                    >
                      {day} {isActive ? '✓' : '—'}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Real-Time Slot Checker (Backend-powered) */}
            <div className="p-6 sm:p-7 rounded-2xl bg-[#F7FAFC] border border-slate-200 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-editorial text-xl font-semibold text-[#102D46]">
                    Check Live Available Slots
                  </h2>
                  <p className="text-xs text-[#172B3A]/65 mt-0.5">
                    Real-time availability fetched directly from our scheduling system (IST).
                  </p>
                </div>
                <input
                  id="profile-slot-date"
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={previewDate}
                  onChange={(e) => setPreviewDate(e.target.value)}
                  aria-label="Select date to check available slots"
                  className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#102D46] focus:border-[#1769AA] min-h-[40px]"
                />
              </div>

              <div aria-live="polite">
              {slotsLoading ? (
                <p className="text-xs text-[#172B3A]/75 py-2">Loading live slots...</p>
              ) : liveSlots.length === 0 ? (
                <p className="text-xs text-[#172B3A]/80 py-2">
                  No open slots available on {previewDate}. Please choose another date.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {liveSlots.map((slot) => (
                    <Link
                      key={slot}
                      to={`/appointments?doctor=${doctor.id}&date=${encodeURIComponent(
                        previewDate
                      )}&slot=${encodeURIComponent(slot)}`}
                      aria-label={`Book slot ${slot} on ${previewDate}`}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-300 hover:border-[#1769AA] hover:bg-[#1769AA] hover:text-white text-xs font-semibold text-[#102D46] min-h-[40px] transition-colors"
                    >
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {slot}
                    </Link>
                  ))}
                </div>
              )}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  to={`/appointments?doctor=${doctor.id}`}
                  className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-lg bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold transition-colors"
                >
                  Book Appointment
                  <ArrowRight className="w-4 h-4" />
                </Link>
                {onOpenChat && (
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg border border-slate-300 bg-white hover:border-[#1769AA] text-[#102D46] text-sm font-semibold transition-colors"
                  >
                    <MessageSquareHeart className="w-4 h-4 text-[#1769AA]" />
                    Ask Maya About This Doctor
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Other Specialists */}
      {otherDoctors.length > 0 && (
        <section className="bg-[#F7FAFC] border-t border-slate-200/80 py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4 mb-8">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#1769AA] mb-1">
                  Explore More
                </p>
                <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46]">
                  Other Specialists at CityCare
                </h2>
              </div>
              <Link
                to="/doctors"
                className="text-xs font-semibold text-[#1769AA] hover:text-[#102D46] inline-flex items-center gap-1"
              >
                View All Doctors <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {otherDoctors.map((doc) => (
                <Link
                  key={doc.id}
                  to={`/doctors/${doc.id}`}
                  className="group bg-white rounded-xl overflow-hidden border border-slate-200 hover:border-[#1769AA]/40 hover:shadow-md transition-all flex items-center gap-4 p-4"
                >
                  <img
                    src={doc.profile_image}
                    alt={doc.name}
                    loading="lazy"
                    className="w-20 h-20 rounded-lg object-cover object-top shrink-0 bg-[#EAF4FA]"
                  />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#1769AA]">
                      {doc.department_name}
                    </p>
                    <h3 className="font-editorial text-lg font-semibold text-[#102D46] group-hover:text-[#1769AA] truncate">
                      {doc.name}
                    </h3>
                    <p className="text-xs text-[#172B3A]/70 truncate">{doc.specialty}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
