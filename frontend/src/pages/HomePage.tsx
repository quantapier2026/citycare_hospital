import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  CalendarCheck,
  PhoneCall,
  ShieldCheck,
  Clock,
  Award,
  Stethoscope,
  ArrowRight,
  Star,
  HeartPulse,
} from 'lucide-react';
import { DEPARTMENTS, DOCTORS, HOSPITAL_INFO, TESTIMONIALS } from '../data/mockData';

const fadeUp = {
  initial: { opacity: 0, y: 20 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true },
  transition: { duration: 0.45 },
};

export default function HomePage() {
  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-linear-to-br from-[#0A2540] via-[#103457] to-sky-900 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28 grid lg:grid-cols-2 gap-12 items-center">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
          >
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 text-xs font-semibold tracking-wide uppercase mb-6">
              <HeartPulse className="w-3.5 h-3.5 text-sky-300" />
              NABH-Aligned Multi-Speciality Care (Demo)
            </span>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1] mb-6">
              World-Class Care,{' '}
              <span className="text-sky-300">Guided by Compassion.</span>
            </h1>
            <p className="text-slate-200 text-base sm:text-lg leading-relaxed max-w-xl mb-8">
              Welcome to CityCare Hospital. Connect with experienced specialists across 8
              departments, check real-time schedules, and book your appointment in seconds with our
              AI Receptionist.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <Link
                to="/appointments"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold shadow-lg shadow-sky-950/30 transition-all"
              >
                <CalendarCheck className="w-5 h-5" />
                Book Appointment
              </Link>
              <Link
                to="/doctors"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold backdrop-blur-xs transition-all"
              >
                Find a Doctor
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-3 gap-6 mt-12 pt-8 border-t border-white/15">
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white">8+</p>
                <p className="text-xs text-sky-200 mt-0.5">Specialities</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white">24/7</p>
                <p className="text-xs text-sky-200 mt-0.5">Emergency Care</p>
              </div>
              <div>
                <p className="text-2xl sm:text-3xl font-bold text-white">100%</p>
                <p className="text-xs text-sky-200 mt-0.5">Digital Booking</p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55 }}
            className="relative"
          >
            <div className="rounded-3xl overflow-hidden shadow-2xl border border-white/15">
              <img
                src="https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1100&q=80"
                alt="CityCare Hospital modern interior"
                className="w-full h-[380px] sm:h-[450px] object-cover"
              />
            </div>
            <div className="hidden sm:flex items-center gap-3 absolute -bottom-5 -left-5 bg-white text-[#0A2540] p-4 rounded-2xl shadow-xl border border-slate-100">
              <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold">Instant AI Scheduling</p>
                <p className="text-xs text-slate-500">Ask Maya in the bottom-right corner</p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Our Specialities */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div {...fadeUp} className="text-center max-w-2xl mx-auto mb-14">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">
              Centres of Excellence
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold text-[#0A2540] mt-2">
              Our Medical Specialities
            </h2>
            <p className="text-slate-600 mt-3 text-sm sm:text-base">
              Integrated clinical departments equipped with modern diagnostics and experienced
              specialists.
            </p>
          </motion.div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {DEPARTMENTS.map((dept) => (
              <motion.div
                key={dept.id}
                {...fadeUp}
                whileHover={{ y: -4 }}
                className="group bg-slate-50 hover:bg-white rounded-2xl p-6 border border-slate-200/80 hover:border-sky-200 hover:shadow-lg transition-all"
              >
                <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center mb-4 group-hover:bg-sky-600 group-hover:text-white transition-colors">
                  <Stethoscope className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-lg text-[#0A2540] mb-1.5">{dept.name}</h3>
                <p className="text-xs font-medium text-sky-600 mb-2">{dept.tagline}</p>
                <p className="text-sm text-slate-600 line-clamp-2 mb-4">{dept.description}</p>
                <Link
                  to="/departments"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A2540] group-hover:text-sky-600"
                >
                  Explore Department <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Doctors */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-sky-600">
                Medical Leadership
              </span>
              <h2 className="text-3xl sm:text-4xl font-bold text-[#0A2540] mt-2">
                Featured Specialists
              </h2>
            </div>
            <Link
              to="/doctors"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-600 hover:text-sky-700"
            >
              View All 8 Doctors <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {DOCTORS.slice(0, 4).map((doc) => (
              <motion.div
                key={doc.id}
                {...fadeUp}
                whileHover={{ y: -4 }}
                className="bg-white rounded-2xl overflow-hidden border border-slate-200/80 shadow-xs hover:shadow-xl transition-all flex flex-col"
              >
                <img
                  src={doc.image}
                  alt={doc.name}
                  className="w-full h-56 object-cover object-top"
                />
                <div className="p-5 flex-1 flex flex-col">
                  <span className="inline-block w-fit text-[11px] font-semibold px-2.5 py-1 rounded-full bg-sky-50 text-sky-700 mb-2">
                    {doc.departmentName}
                  </span>
                  <h3 className="font-bold text-lg text-[#0A2540]">{doc.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5 mb-3">{doc.qualifications}</p>
                  <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-sm font-bold text-[#0A2540]">₹{doc.consultationFee}</span>
                    <Link
                      to={`/appointments?doctor=${doc.id}`}
                      className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#0A2540] hover:bg-sky-600 text-white transition-colors"
                    >
                      Book Slot
                    </Link>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Why Choose Us */}
      <section className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <motion.div {...fadeUp} className="text-center max-w-2xl mx-auto mb-14">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">
              The CityCare Standard
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold text-[#0A2540] mt-2">
              Why Patients Trust Us
            </h2>
          </motion.div>

          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: Clock,
                title: 'Zero-Wait Digital Booking',
                desc: 'Real-time slot availability and instant Appointment ID confirmation without phone queues.',
              },
              {
                icon: Award,
                title: 'Experienced Specialists',
                desc: 'Senior consultants across 8 core departments collaborating on unified treatment plans.',
              },
              {
                icon: ShieldCheck,
                title: 'Transparent & Safe Care',
                desc: 'Clear consultation fees, NABL-standard diagnostics, and 24/7 emergency readiness.',
              },
            ].map((item) => (
              <motion.div
                key={item.title}
                {...fadeUp}
                className="p-7 rounded-2xl bg-sky-50/60 border border-sky-100"
              >
                <div className="w-12 h-12 rounded-xl bg-sky-600 text-white flex items-center justify-center mb-5">
                  <item.icon className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-lg text-[#0A2540] mb-2">{item.title}</h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Patient Testimonials (Demo) */}
      <section className="py-20 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold uppercase tracking-widest text-sky-600">
              Demo Patient Stories
            </span>
            <h2 className="text-3xl sm:text-4xl font-bold text-[#0A2540] mt-2">
              Patient Experiences
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {TESTIMONIALS.map((t) => (
              <motion.div
                key={t.id}
                {...fadeUp}
                className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-xs"
              >
                <div className="flex gap-1 text-amber-400 mb-4">
                  {Array.from({ length: t.rating }).map((_, idx) => (
                    <Star key={idx} className="w-4 h-4 fill-current" />
                  ))}
                </div>
                <p className="text-sm text-slate-700 leading-relaxed mb-5">“{t.quote}”</p>
                <div className="pt-4 border-t border-slate-100">
                  <p className="font-semibold text-sm text-[#0A2540]">{t.patientName}</p>
                  <p className="text-xs text-sky-600">{t.department}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Emergency Banner */}
      <section className="py-14 bg-linear-to-r from-[#0A2540] to-sky-800 text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold">Need Urgent Medical Attention?</h2>
            <p className="text-sky-200 text-sm sm:text-base mt-1">
              Our Emergency &amp; Trauma Centre is open 24/7 with rapid-response ambulances.
            </p>
          </div>
          <a
            href={`tel:${HOSPITAL_INFO.emergencyPhone}`}
            className="inline-flex items-center gap-2.5 px-6 py-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold shadow-lg transition-colors shrink-0"
          >
            <PhoneCall className="w-5 h-5" />
            Call {HOSPITAL_INFO.emergencyPhone}
          </a>
        </div>
      </section>
    </div>
  );
}
