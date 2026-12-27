import { motion } from 'framer-motion';
import { Building2, Target, Eye, ShieldCheck, Cpu, BedDouble } from 'lucide-react';
import SEOHead from '../components/seo/SEOHead';
import { buildBreadcrumbSchema, buildHospitalSchema, buildWebPageSchema } from '../utils/seoSchemas';

// About CityCare Hospital page (/about) presenting hospital mission, clinical pillars, and facilities.
export default function AboutPage() {
  return (
    <div className="bg-white">
      <SEOHead
        title="About CityCare Hospital | Clinical Excellence &amp; Patient-First Care"
        description="Learn about CityCare Hospital's mission, 8 medical departments, NABL-aligned diagnostics, and accessible digital patient services in Bengaluru."
        canonicalPath="/about"
        schemas={[
          buildHospitalSchema(),
          buildWebPageSchema({
            title: 'About CityCare Hospital',
            description: 'Modern healthcare built around people in Indiranagar, Bengaluru.',
            path: '/about',
          }),
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'About Us', path: '/about' },
          ]),
        ]}
      />
      {/* Header */}
      <section className="bg-[#0A2540] text-white py-16 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            About CityCare Hospital
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold mt-2 mb-4">
            Modern Healthcare Built Around People
          </h1>
          <p className="text-slate-300 max-w-2xl text-base sm:text-lg">
            CityCare Hospital is a fictional multi-speciality demonstration hospital combining
            international clinical standards with intelligent digital patient services.
          </p>
        </div>
      </section>

      {/* Intro + Image */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-12 items-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
        >
          <h2 className="text-2xl sm:text-3xl font-bold text-[#0A2540] mb-4">
            Clinical Excellence &amp; Seamless Access
          </h2>
          <p className="text-slate-600 leading-relaxed mb-4">
            Founded as a model for patient-first hospital design, CityCare brings together 8 core
            medical departments, 24/7 emergency care, and NABL-aligned diagnostics under one roof.
          </p>
          <p className="text-slate-600 leading-relaxed">
            Our AI-assisted reception and booking workflow eliminates long phone queues, helping
            patients find the right specialist and confirm appointments effortlessly.
          </p>
        </motion.div>
        <div className="rounded-2xl overflow-hidden shadow-lg border border-slate-200">
          <img
            src="https://images.unsplash.com/photo-1586773860418-d37222d8fce3?auto=format&fit=crop&w=1000&q=80"
            alt="CityCare Hospital building"
            className="w-full h-80 object-cover"
          />
        </div>
      </section>

      {/* Mission & Vision */}
      <section className="py-16 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-2 gap-8">
          <div className="bg-white p-8 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center mb-4">
              <Target className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-[#0A2540] mb-2">Our Mission</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              To deliver accessible, ethical, and evidence-based medical care supported by
              transparent pricing and frictionless digital scheduling.
            </p>
          </div>
          <div className="bg-white p-8 rounded-2xl border border-slate-200/80 shadow-xs">
            <div className="w-11 h-11 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center mb-4">
              <Eye className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-[#0A2540] mb-2">Our Vision</h3>
            <p className="text-slate-600 text-sm leading-relaxed">
              To set the benchmark for smart, compassionate community hospitals where technology
              empowers both clinicians and patients.
            </p>
          </div>
        </div>
      </section>

      {/* Infrastructure & Facilities */}
      <section className="py-16 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-2xl sm:text-3xl font-bold text-[#0A2540] mb-10 text-center">
          Hospital Infrastructure &amp; Facilities
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            { icon: BedDouble, title: '250+ Inpatient Beds', desc: 'Private suites, ICU, NICU & recovery wards.' },
            { icon: Cpu, title: '3T MRI & 128-Slice CT', desc: 'High-precision digital imaging suites.' },
            { icon: ShieldCheck, title: 'Modular OTs', desc: 'HEPA-filtered laminar airflow theatres.' },
            { icon: Building2, title: '24/7 Pharmacy & Lab', desc: 'Round-the-clock diagnostic & medication support.' },
          ].map((item) => (
            <div
              key={item.title}
              className="p-6 rounded-2xl bg-slate-50 border border-slate-200/80 text-center"
            >
              <div className="w-11 h-11 rounded-xl bg-[#0A2540] text-white flex items-center justify-center mx-auto mb-4">
                <item.icon className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-[#0A2540] mb-1">{item.title}</h3>
              <p className="text-xs text-slate-600">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
