import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Baby,
  Bone,
  Brain,
  Building2,
  CalendarCheck,
  Clock,
  HeartHandshake,
  HeartPulse,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  PhoneCall,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  UserRoundCheck,
} from 'lucide-react';
import { DEPARTMENTS, HOSPITAL_INFO, TESTIMONIALS } from '../data/mockData';
import { api, type ApiDepartment, type ApiDoctor } from '../services/api';
import SEOHead from '../components/seo/SEOHead';
import { buildHospitalSchema, buildWebPageSchema, buildWebSiteSchema } from '../utils/seoSchemas';
import { buildResponsiveUnsplash } from '../utils/imageOptimize';

interface HomePageProps {
  onOpenChat: () => void;
}

const deptIconMap: Record<string, typeof HeartPulse> = {
  Cardiology: HeartPulse,
  Neurology: Brain,
  Orthopaedics: Bone,
  Dermatology: Sparkles,
  Paediatrics: Baby,
  'General Medicine': Stethoscope,
  Gynaecology: HeartHandshake,
  Dentistry: Smile,
};

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.5, ease: 'easeOut' as const },
};

const TRUST_ITEMS = [
  { label: 'Experienced Doctors', icon: UserRoundCheck },
  { label: 'Advanced Facilities', icon: Building2 },
  { label: 'Multiple Specialties', icon: Stethoscope },
  { label: 'Patient-Centred Care', icon: HeartHandshake },
  { label: 'Emergency Services', icon: PhoneCall },
];

const WHY_CHOOSE_ITEMS = [
  {
    title: 'Experienced medical professionals',
    description: 'Consult with qualified specialists working collaboratively across core disciplines.',
  },
  {
    title: 'Modern healthcare facilities',
    description: 'Thoughtfully designed clinical spaces, diagnostic suites, and inpatient environments.',
  },
  {
    title: 'Patient-focused treatment',
    description: 'Clear communication, transparent consultation fees, and care plans tailored to you.',
  },
  {
    title: 'Convenient appointment booking',
    description: 'Check real-time availability online or schedule effortlessly through our AI receptionist.',
  },
  {
    title: 'Dedicated emergency services',
    description: 'Round-the-clock urgent and trauma readiness when immediate medical attention matters.',
  },
];

// Public CityCare Hospital homepage featuring the editorial hero, trust highlights,
// about overview, medical departments grid, featured doctors, AI receptionist CTA, and testimonials.
export default function HomePage({ onOpenChat }: HomePageProps) {
  const [departments, setDepartments] = useState<ApiDepartment[]>(
    DEPARTMENTS.map((d) => ({
      id: d.id,
      name: d.name,
      tagline: d.tagline,
      description: d.description,
      image: d.image,
      head_doctor: d.headDoctor,
      treatments: d.treatments,
    }))
  );
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [doctorsLoading, setDoctorsLoading] = useState(true);
  const [doctorsError, setDoctorsError] = useState(false);

  useEffect(() => {
    let active = true;

    api
      .getDepartments()
      .then((data) => {
        if (active && data.length > 0) setDepartments(data);
      })
      .catch(() => {
        // Retain static department definitions if backend is temporarily unreachable
      });

    api
      .getDoctors()
      .then((data) => {
        if (active) {
          setDoctors(data);
          setDoctorsError(false);
        }
      })
      .catch(() => {
        if (active) setDoctorsError(true);
      })
      .finally(() => {
        if (active) setDoctorsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    HOSPITAL_INFO.address
  )}`;

  return (
    <div className="bg-[#FFFFFF] text-[#172B3A]">
      <SEOHead
        title="CityCare Hospital | Compassionate Care & Advanced Medicine in Bengaluru"
        description="Discover expert doctors across 8 medical specialties, 24/7 emergency care, and real-time online appointment booking at CityCare Hospital in Indiranagar, Bengaluru."
        canonicalPath="/"
        ogImage="https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&fm=webp&w=1200&q=75"
        schemas={[
          buildHospitalSchema(),
          buildWebSiteSchema(),
          buildWebPageSchema({
            title: 'CityCare Hospital | Compassionate Care & Advanced Medicine',
            description:
              'Multi-speciality hospital in Bengaluru offering 8 clinical departments, 40 specialists, and online appointment scheduling.',
            path: '/',
          }),
        ]}
      />
      {/* 1. HERO SECTION */}
      <section className="bg-[#F7FAFC] border-b border-slate-200/80 overflow-hidden">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-12 min-h-[600px] lg:min-h-[640px]">
          {/* Left Content */}
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="lg:col-span-6 px-4 sm:px-6 lg:px-8 xl:pr-14 py-14 sm:py-20 lg:py-24 flex flex-col justify-center"
          >
            <p className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.18em] uppercase text-[#1769AA] mb-5">
              <span className="w-6 h-[1.5px] bg-[#1769AA]" />
              CityCare Hospital
            </p>

            <h1 className="font-editorial text-4xl sm:text-5xl xl:text-[56px] font-semibold text-[#102D46] leading-[1.12] tracking-tight mb-6">
              Compassionate Care.
              <br />
              Advanced Medicine.
              <br />
              <span className="text-[#1769AA] italic font-medium">Better Lives.</span>
            </h1>

            <p className="text-[16px] sm:text-[17px] text-[#172B3A]/80 leading-relaxed max-w-xl mb-9">
              Your health deserves exceptional care. Discover expert doctors, advanced medical
              facilities and personalized treatment at CityCare Hospital.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 mb-12">
              <Link
                to="/appointments"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-md bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold tracking-wide transition-colors"
              >
                <CalendarCheck className="w-4 h-4" />
                Book an Appointment
              </Link>
              <Link
                to="/doctors"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-md bg-white hover:bg-[#EAF4FA] text-[#102D46] border border-[#102D46]/20 text-sm font-semibold tracking-wide transition-colors"
              >
                Explore Our Doctors
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid sm:grid-cols-3 gap-4 pt-7 border-t border-slate-200/90 text-xs text-[#172B3A]">
              <div className="flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-[#1769AA] shrink-0" />
                <span className="font-medium">24/7 Emergency Care</span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#1769AA] shrink-0" />
                <span className="font-medium">Experienced Medical Professionals</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-[#1769AA] shrink-0" />
                <span className="font-medium">Advanced Healthcare Facilities</span>
              </div>
            </div>
          </motion.div>

          {/* Right Photograph */}
          <div className="lg:col-span-6 relative min-h-[340px] sm:min-h-[420px] lg:min-h-full bg-[#EAF4FA]">
            <img
              {...buildResponsiveUnsplash(
                'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=960&q=75',
                960
              )}
              sizes="(max-width: 1024px) 100vw, 50vw"
              alt="Modern bright corridor and atrium at CityCare Hospital"
              className="absolute inset-0 w-full h-full object-cover"
              fetchPriority="high"
              loading="eager"
              decoding="async"
            />
            <div className="absolute inset-0 bg-[#102D46]/10 pointer-events-none" />
          </div>
        </div>
      </section>

      {/* 2. TRUST AND CREDIBILITY STRIP */}
      <section aria-label="Hospital highlights" className="bg-white border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-y-5 gap-x-6 items-center">
            {TRUST_ITEMS.map(({ label, icon: Icon }) => (
              <div
                key={label}
                className="flex items-center gap-3 text-sm font-medium text-[#102D46]"
              >
                <span className="w-9 h-9 rounded-md bg-[#EAF4FA] text-[#1769AA] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="leading-snug">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. ABOUT CITYCARE SECTION */}
      <section className="py-20 lg:py-28 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <motion.div {...fadeUp} className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-md bg-[#EAF4FA] aspect-[4/3]">
              <img
                src="https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=1200&q=85"
                alt="CityCare Hospital exterior and welcoming entrance"
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
          </motion.div>

          <motion.div {...fadeUp} className="lg:col-span-6 lg:pl-4">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1769AA] mb-3">
              About CityCare
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102D46] leading-tight mb-6">
              Healthcare Built Around You.
            </h2>
            <p className="text-[16px] text-[#172B3A]/80 leading-relaxed mb-8">
              At CityCare Hospital, we believe exceptional healthcare begins with compassion, trust
              and innovation. Our dedicated medical professionals work together to provide
              personalized care in a welcoming and advanced healthcare environment.
            </p>
            <Link
              to="/about"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#102D46] hover:text-[#1769AA] border-b border-[#102D46] hover:border-[#1769AA] pb-1 transition-colors"
            >
              Learn More About CityCare
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>
        </div>
      </section>

      {/* 4. DEPARTMENTS SECTION */}
      <section className="py-20 lg:py-28 bg-[#F7FAFC] border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp}
            className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14"
          >
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1769AA] mb-3">
                Our Departments
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102D46] leading-tight">
                Comprehensive Care Across Specialties.
              </h2>
            </div>
            <Link
              to="/departments"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#1769AA] hover:text-[#102D46] transition-colors shrink-0"
            >
              View All Departments
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {departments.map((dept, idx) => {
              const Icon = deptIconMap[dept.name] || Stethoscope;
              return (
                <motion.article
                  key={dept.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, delay: idx * 0.04 }}
                  className="group bg-white border border-slate-200/80 hover:border-[#1769AA]/40 rounded-md p-6 flex flex-col transition-all duration-300 hover:shadow-[0_10px_28px_rgba(16,45,70,0.06)]"
                >
                  <div className="w-11 h-11 rounded-md bg-[#EAF4FA] text-[#1769AA] flex items-center justify-center mb-5 transition-colors group-hover:bg-[#102D46] group-hover:text-white">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="font-editorial text-xl font-semibold text-[#102D46] mb-1.5">
                    {dept.name}
                  </h3>
                  <p className="text-xs font-medium text-[#1769AA] mb-3">{dept.tagline}</p>
                  <p className="text-sm text-[#172B3A]/75 leading-relaxed line-clamp-3 mb-6">
                    {dept.description}
                  </p>
                  <Link
                    to={`/appointments?department=${encodeURIComponent(dept.id)}`}
                    className="mt-auto inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[#102D46] group-hover:text-[#1769AA] transition-colors"
                  >
                    Explore Department
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. FEATURED DOCTORS SECTION */}
      <section className="py-20 lg:py-28 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div
            {...fadeUp}
            className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14"
          >
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1769AA] mb-3">
                Medical Team
              </p>
              <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102D46] leading-tight">
                Meet Our Medical Experts.
              </h2>
            </div>
            <Link
              to="/doctors"
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#1769AA] hover:text-[#102D46] transition-colors shrink-0"
            >
              View All Doctors
              <ArrowRight className="w-4 h-4" />
            </Link>
          </motion.div>

          {doctorsLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-[#F7FAFC] border border-slate-200/80 rounded-md overflow-hidden animate-pulse"
                >
                  <div className="aspect-[4/4.3] bg-slate-200/70" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-20 bg-slate-200 rounded" />
                    <div className="h-5 w-40 bg-slate-200 rounded" />
                    <div className="h-3 w-32 bg-slate-200 rounded" />
                    <div className="h-9 w-full bg-slate-200 rounded mt-4" />
                  </div>
                </div>
              ))}
            </div>
          ) : doctorsError || doctors.length === 0 ? (
            <div className="border border-slate-200 bg-[#F7FAFC] rounded-md p-10 text-center">
              <p className="text-sm text-[#172B3A]/80 mb-4">
                Live doctor profiles are currently unavailable. Please visit our doctors directory
                or try again shortly.
              </p>
              <Link
                to="/doctors"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md bg-[#102D46] text-white text-sm font-semibold"
              >
                Open Doctors Directory
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {doctors.slice(0, 4).map((doc, idx) => (
                <motion.article
                  key={doc.id}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, delay: idx * 0.05 }}
                  className="group bg-white border border-slate-200/80 hover:border-[#1769AA]/40 rounded-md overflow-hidden flex flex-col transition-all duration-300 hover:shadow-[0_12px_30px_rgba(16,45,70,0.07)]"
                >
                  <div className="aspect-[4/4.2] overflow-hidden bg-[#EAF4FA]">
                    <img
                      src={doc.profile_image}
                      alt={doc.name}
                      loading="lazy"
                      className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1769AA] mb-1.5">
                      {doc.department_name}
                    </p>
                    <h3 className="font-editorial text-xl font-semibold text-[#102D46] leading-snug">
                      {doc.name}
                    </h3>
                    <p className="text-xs text-[#172B3A]/75 mt-1">{doc.specialty}</p>

                    <div className="flex items-center justify-between text-xs text-[#172B3A]/75 mt-4 pt-3 border-t border-slate-100">
                      <span>{doc.experience_years} yrs experience</span>
                      <span className="font-semibold text-[#102D46]">₹{doc.consultation_fee}</span>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      <Link
                        to="/doctors"
                        className="inline-flex items-center justify-center py-2.5 rounded-md border border-slate-300 hover:border-[#102D46] text-[#102D46] text-xs font-semibold transition-colors"
                      >
                        View Profile
                      </Link>
                      <Link
                        to={`/appointments?doctor=${encodeURIComponent(doc.id)}`}
                        className="inline-flex items-center justify-center py-2.5 rounded-md bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold transition-colors"
                      >
                        Book
                      </Link>
                    </div>
                  </div>
                </motion.article>
              ))}
            </div>
          )}

          <div className="mt-10 text-center">
            <Link
              to="/doctors"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-md border border-[#102D46]/20 hover:bg-[#EAF4FA] text-[#102D46] text-sm font-semibold transition-colors"
            >
              View All Doctors
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* 6. WHY CHOOSE CITYCARE */}
      <section className="py-20 lg:py-28 bg-[#F7FAFC] border-y border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <motion.div {...fadeUp} className="lg:col-span-6 order-2 lg:order-1">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1769AA] mb-3">
              Why Choose CityCare
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102D46] leading-tight mb-8">
              Your Wellbeing Is Our Priority.
            </h2>

            <ol className="divide-y divide-slate-200/90 border-t border-b border-slate-200/90">
              {WHY_CHOOSE_ITEMS.map((item, idx) => (
                <li key={item.title} className="py-4 flex gap-4">
                  <span className="text-xs font-semibold text-[#1769AA] tabular-nums pt-1">
                    0{idx + 1}
                  </span>
                  <div>
                    <h3 className="text-[15px] font-semibold text-[#102D46]">{item.title}</h3>
                    <p className="text-sm text-[#172B3A]/75 mt-1 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </motion.div>

          <motion.div {...fadeUp} className="lg:col-span-6 order-1 lg:order-2">
            <div className="overflow-hidden rounded-md bg-[#EAF4FA] aspect-[4/4.3]">
              <img
                src="https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1200&q=85"
                alt="Physician consulting calmly with patient at CityCare Hospital"
                loading="lazy"
                className="w-full h-full object-cover"
              />
            </div>
          </motion.div>
        </div>
      </section>

      {/* 7. AI RECEPTIONIST SECTION */}
      <section className="py-20 lg:py-28 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <motion.div {...fadeUp} className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1769AA] mb-3">
              Virtual Reception
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102D46] leading-tight mb-5">
              Healthcare Assistance, Anytime.
            </h2>
            <p className="text-[16px] text-[#172B3A]/80 leading-relaxed mb-8">
              Our intelligent virtual assistant helps you explore departments, discover doctors and
              schedule appointments with ease.
            </p>
            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onOpenChat}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-md bg-[#1769AA] hover:bg-[#12558B] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                Start Chat
              </button>
              <Link
                to="/appointments"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-md border border-[#102D46]/20 hover:bg-[#EAF4FA] text-[#102D46] text-sm font-semibold transition-colors"
              >
                Book Appointment
              </Link>
            </div>
            <p className="text-xs text-[#172B3A]/60 mt-5">
              Note: Maya assists with scheduling and information only — not medical diagnoses or
              emergencies.
            </p>
          </motion.div>

          {/* Chatbot Preview */}
          <motion.div {...fadeUp} className="lg:col-span-7">
            <div className="bg-[#F7FAFC] border border-slate-200/90 rounded-md overflow-hidden shadow-[0_14px_40px_rgba(16,45,70,0.06)]">
              <div className="bg-[#102D46] text-white px-5 py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="text-sm font-semibold">Maya • CityCare Receptionist</span>
                </div>
                <span className="text-[11px] uppercase tracking-wider text-[#EAF4FA]/80">
                  Preview
                </span>
              </div>

              <div className="p-6 space-y-4 text-sm">
                <div className="max-w-[85%] bg-white border border-slate-200/80 rounded-md px-4 py-3 text-[#172B3A] leading-relaxed">
                  Hello, welcome to CityCare Hospital. I can help you find the right department,
                  explore our doctors, or check available appointment slots. How may I assist you?
                </div>

                <div className="ml-auto max-w-[78%] bg-[#1769AA] text-white rounded-md px-4 py-3 leading-relaxed">
                  I would like to book a Cardiology consultation.
                </div>

                <div className="max-w-[88%] bg-white border border-slate-200/80 rounded-md px-4 py-3 text-[#172B3A] leading-relaxed">
                  Certainly. I can show you our Cardiology specialists and check real-time slot
                  availability from our schedule. Would you like to proceed?
                </div>

                <div className="pt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="px-3.5 py-1.5 rounded-md bg-[#EAF4FA] hover:bg-[#1769AA] hover:text-white text-[#102D46] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Ask about departments
                  </button>
                  <button
                    type="button"
                    onClick={onOpenChat}
                    className="px-3.5 py-1.5 rounded-md bg-[#EAF4FA] hover:bg-[#1769AA] hover:text-white text-[#102D46] text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Check available slots
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* 8. APPOINTMENT CTA SECTION */}
      <section className="py-20 bg-[#102D46] text-white">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <motion.div {...fadeUp}>
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#EAF4FA]/80 mb-4">
              Schedule Your Visit
            </p>
            <h2 className="font-editorial text-3xl sm:text-5xl font-semibold leading-tight mb-5">
              Your Journey to Better Health Starts Here.
            </h2>
            <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto mb-9 leading-relaxed">
              Find the right specialist and schedule your visit with CityCare Hospital.
            </p>
            <Link
              to="/appointments"
              className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-md bg-white hover:bg-[#EAF4FA] text-[#102D46] text-sm font-semibold tracking-wide transition-colors"
            >
              <CalendarCheck className="w-4 h-4" />
              Book Your Appointment
            </Link>
          </motion.div>
        </div>
      </section>

      {/* 9. TESTIMONIALS SECTION (Clearly Labelled Fictional Demo) */}
      <section className="py-20 lg:py-24 bg-[#F7FAFC] border-b border-slate-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div {...fadeUp} className="max-w-2xl mb-12">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1769AA] mb-2">
              Fictional Demo Testimonials
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102D46]">
              Patient Stories
            </h2>
            <p className="text-xs text-[#172B3A]/65 mt-2">
              Sample fictional entries shown for demonstration purposes only — not real patient
              reviews.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((item) => (
              <motion.blockquote
                key={item.id}
                {...fadeUp}
                className="bg-white border border-slate-200/80 rounded-md p-7 flex flex-col justify-between"
              >
                <p className="text-[15px] text-[#172B3A]/85 leading-relaxed mb-6">
                  “{item.quote}”
                </p>
                <footer className="pt-4 border-t border-slate-100">
                  <p className="text-sm font-semibold text-[#102D46]">{item.patientName}</p>
                  <p className="text-xs text-[#1769AA] mt-0.5">{item.department}</p>
                </footer>
              </motion.blockquote>
            ))}
          </div>
        </div>
      </section>

      {/* 10. CONTACT & LOCATION SECTION */}
      <section className="py-20 lg:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-12 items-start">
          <motion.div {...fadeUp} className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-[0.18em] uppercase text-[#1769AA] mb-3">
              Visit CityCare
            </p>
            <h2 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#102D46] mb-6">
              Contact &amp; Location
            </h2>

            <ul className="space-y-4 text-sm text-[#172B3A]/85 mb-8">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#1769AA] shrink-0 mt-1" />
                <span>{HOSPITAL_INFO.address}</span>
              </li>
              <li className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-[#1769AA] shrink-0" />
                <a
                  href={`tel:${HOSPITAL_INFO.phone.replace(/\s+/g, '')}`}
                  className="hover:text-[#1769AA] transition-colors"
                >
                  {HOSPITAL_INFO.phone}
                </a>
              </li>
              <li className="flex items-center gap-3">
                <Mail className="w-4 h-4 text-[#1769AA] shrink-0" />
                <a
                  href={`mailto:${HOSPITAL_INFO.email}`}
                  className="hover:text-[#1769AA] transition-colors"
                >
                  {HOSPITAL_INFO.email}
                </a>
              </li>
              <li className="flex items-start gap-3">
                <Clock className="w-4 h-4 text-[#1769AA] shrink-0 mt-1" />
                <span>{HOSPITAL_INFO.hours}</span>
              </li>
              <li className="flex items-center gap-3 pt-2">
                <PhoneCall className="w-4 h-4 text-[#102D46] shrink-0" />
                <span className="font-semibold text-[#102D46]">
                  24/7 Emergency: {HOSPITAL_INFO.emergencyPhone}
                </span>
              </li>
            </ul>

            <div className="flex flex-wrap gap-3">
              <a
                href={mapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-md bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold transition-colors"
              >
                <MapPin className="w-4 h-4" />
                Get Directions
              </a>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-md border border-[#102D46]/20 hover:bg-[#EAF4FA] text-[#102D46] text-sm font-semibold transition-colors"
              >
                Contact Us
              </Link>
            </div>
          </motion.div>

          <motion.div {...fadeUp} className="lg:col-span-7">
            <div className="border border-slate-200/80 rounded-md overflow-hidden bg-[#EAF4FA] min-h-[300px] sm:min-h-[340px] flex flex-col items-center justify-center p-10 text-center">
              <MapPin className="w-9 h-9 text-[#1769AA] mb-3" />
              <p className="font-editorial text-2xl font-semibold text-[#102D46] mb-2">
                CityCare Hospital Campus
              </p>
              <p className="text-sm text-[#172B3A]/75 max-w-md mb-5">
                {HOSPITAL_INFO.address}
              </p>
              <span className="text-[11px] uppercase tracking-[0.16em] text-[#1769AA] font-semibold">
                Demo Location Configuration
              </span>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
