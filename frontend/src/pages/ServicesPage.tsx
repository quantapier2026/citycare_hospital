import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Siren, FlaskConical, ScanLine, Pill, Video, CheckCircle2, Clock } from 'lucide-react';
import { SERVICES } from '../data/mockData';
import SEOHead from '../components/seo/SEOHead';
import { buildBreadcrumbSchema, buildWebPageSchema } from '../utils/seoSchemas';

const iconMap: Record<string, typeof Siren> = {
  Siren,
  FlaskConical,
  ScanLine,
  Pill,
  Video,
};

// Hospital Services page (/services) detailing 24/7 emergency care, labs, imaging, pharmacy, and tele-consults.
export default function ServicesPage() {
  return (
    <div className="bg-slate-50 min-h-screen">
      <SEOHead
        title="Hospital Services &amp; 24/7 Emergency Care | CityCare Hospital"
        description="Explore 24/7 emergency trauma care, NABL-standard pathology laboratories, diagnostic imaging, pharmacy, and tele-consultation services at CityCare Hospital."
        canonicalPath="/services"
        schemas={[
          buildWebPageSchema({
            title: 'Hospital Services | CityCare Hospital',
            description: '24/7 emergency care, diagnostics, pharmacy, and clinical support facilities.',
            path: '/services',
          }),
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Services', path: '/services' },
          ]),
        ]}
      />
      <section className="bg-[#0A2540] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            Support &amp; Clinical Facilities
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold mt-2 mb-3">Hospital Services</h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base">
            From 24/7 emergency trauma care to NABL-standard laboratories and digital consultations.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {SERVICES.map((srv) => {
          const Icon = iconMap[srv.iconName] || Siren;
          return (
            <motion.div
              key={srv.id}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              className="bg-white rounded-2xl p-7 border border-slate-200/80 shadow-xs hover:shadow-lg transition-all flex flex-col"
            >
              <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center mb-5">
                <Icon className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold text-[#0A2540]">{srv.title}</h2>
              <p className="text-xs font-semibold text-sky-600 mb-3">{srv.subtitle}</p>
              <p className="text-sm text-slate-600 leading-relaxed mb-5">{srv.description}</p>

              <ul className="space-y-2 mb-6">
                {srv.highlights.map((h) => (
                  <li key={h} className="flex items-center gap-2 text-xs text-slate-700">
                    <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 text-slate-500 font-medium">
                  <Clock className="w-3.5 h-3.5 text-sky-600" />
                  {srv.availability}
                </span>
                <Link to="/appointments" className="font-semibold text-sky-600 hover:text-sky-700">
                  Book →
                </Link>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
