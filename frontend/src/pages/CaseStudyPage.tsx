import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bot,
  CalendarCheck,
  ShieldCheck,
  Mail,
  Layers,
  CheckCircle2,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import SEOHead from '../components/seo/SEOHead';
import { buildBreadcrumbSchema } from '../utils/seoSchemas';

// Portfolio Case Study page (/case-study) summarizing the full-stack architecture of CityCare Hospital.
export default function CaseStudyPage() {
  return (
    <div className="bg-slate-50 min-h-screen">
      <SEOHead
        title="Case Study: AI-Powered Hospital Architecture | CityCare Hospital"
        description="Technical architecture overview of CityCare Hospital's full-stack appointment scheduling, AI receptionist, and patient portal."
        canonicalPath="/case-study"
        schemas={[
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Case Study', path: '/case-study' },
          ]),
        ]}
      />
      {/* Hero */}
      <section className="bg-linear-to-br from-[#0A2540] via-[#103457] to-sky-900 text-white py-16 lg:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/30 text-sky-200 text-xs font-semibold uppercase tracking-wider mb-5">
            <Sparkles className="w-3.5 h-3.5" /> Portfolio Case Study
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mb-5">
            CityCare Hospital: AI-Powered Appointment &amp; Reception System
          </h1>
          <p className="text-slate-200 max-w-3xl text-base sm:text-lg leading-relaxed mb-8">
            A full-stack healthcare web application combining a modern multi-speciality hospital
            portal, an AI receptionist powered by Anthropic Claude tool-calling, real-time
            double-booking prevention, an admin operations dashboard, and automated email
            notifications.
          </p>
          <div className="flex flex-wrap gap-4">
            <Link
              to="/appointments"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold transition-colors"
            >
              <CalendarCheck className="w-4 h-4" /> Try Live Booking
            </Link>
            <Link
              to="/doctors"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-sm font-semibold transition-colors"
            >
              Browse Doctors <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-16">
        {/* Problem & Solution */}
        <section className="grid md:grid-cols-2 gap-8">
          <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-2xs">
            <h2 className="text-xl font-bold text-[#0A2540] mb-3">The Problem</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Many clinics and mid-sized hospitals rely on manual phone desks for appointment
              scheduling. Patients face busy phone lines, unclear doctor availability, and no
              automated reminders, while front-desk staff spend hours answering repetitive queries
              about departments, fees, and timings.
            </p>
          </div>
          <div className="bg-white p-8 rounded-2xl border border-slate-200 shadow-2xs">
            <h2 className="text-xl font-bold text-[#0A2540] mb-3">The Solution</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              CityCare Hospital provides a 24/7 digital front desk. Patients can browse
              departments and doctors directly or chat with Maya, an AI Receptionist that queries
              real-time database availability, collects patient details, requires explicit
              confirmation, and prevents double-booking at the database level.
            </p>
          </div>
        </section>

        {/* Core Capabilities */}
        <section>
          <h2 className="text-2xl font-bold text-[#0A2540] mb-8 text-center">
            Implemented System Capabilities
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                icon: Bot,
                title: 'AI Receptionist',
                desc: 'Claude API tool-calling + deterministic Demo Mode fallback. Never invents slots or fees.',
              },
              {
                icon: CalendarCheck,
                title: 'Atomic Booking Engine',
                desc: 'SQLite partial unique index & Asia/Kolkata validation prevent simultaneous double-booking.',
              },
              {
                icon: ShieldCheck,
                title: 'Admin Operations',
                desc: 'JWT-protected dashboard for stats, filtering, CSV export, doctor/dept toggles & slot blocking.',
              },
              {
                icon: Mail,
                title: 'Email & Reminders',
                desc: 'Responsive HTML confirmations, cancellations, and 24h/2h reminders with retry support.',
              },
            ].map((item) => (
              <motion.div
                key={item.title}
                whileHover={{ y: -3 }}
                className="bg-white p-6 rounded-2xl border border-slate-200 shadow-2xs"
              >
                <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center mb-4">
                  <item.icon className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-[#0A2540] mb-2">{item.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </motion.div>
            ))}
          </div>
        </section>

        {/* Technical Architecture */}
        <section className="bg-white p-8 rounded-2xl border border-slate-200 shadow-2xs">
          <div className="flex items-center gap-2.5 mb-4">
            <Layers className="w-5 h-5 text-sky-600" />
            <h2 className="text-xl font-bold text-[#0A2540]">Technical Stack &amp; Architecture</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs text-slate-700">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <strong className="block text-[#0A2540] mb-1">Frontend</strong>
              React, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide Icons (Vercel-ready)
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <strong className="block text-[#0A2540] mb-1">Backend &amp; Database</strong>
              Python, FastAPI, SQLAlchemy, Pydantic, SQLite (WAL) / PostgreSQL-ready (Render-ready)
            </div>
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
              <strong className="block text-[#0A2540] mb-1">AI &amp; Notifications</strong>
              Anthropic Claude API (Tool Use) + Demo Mode fallback, SMTP / Dev-Preview HTML Emails
            </div>
          </div>
        </section>

        {/* Business Benefits */}
        <section className="bg-[#0A2540] text-white p-8 sm:p-10 rounded-3xl">
          <h2 className="text-2xl font-bold mb-6">Potential Benefits for Clinics &amp; Hospitals</h2>
          <div className="grid sm:grid-cols-2 gap-4 text-sm text-sky-100">
            {[
              'Reduced manual appointment handling at the front desk',
              '24/7 initial appointment assistance and department guidance',
              'Faster doctor discovery with transparent consultation fees',
              'Automated booking confirmations and 24h / 2h reminders',
              'Centralized appointment, schedule, and audit management',
              'Demo-safe architecture ready for custom branding',
            ].map((b) => (
              <div key={b} className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-sky-400 shrink-0 mt-1" />
                <span>{b}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-sky-300/80 mt-6">
            Demo Disclaimer: CityCare Hospital uses fictional doctors, schedules, and test patient
            data for demonstration purposes only.
          </p>
        </section>
      </div>
    </div>
  );
}
