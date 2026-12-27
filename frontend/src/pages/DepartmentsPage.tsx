import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, ArrowRight } from 'lucide-react';
import { api, type ApiDepartment } from '../services/api';
import SEOHead from '../components/seo/SEOHead';
import { buildBreadcrumbSchema, buildDepartmentsSchema, buildWebPageSchema } from '../utils/seoSchemas';

// Medical Departments directory (/departments) showcasing all 8 clinical centres,
// core treatments, department heads, and links to filtered doctors or booking.
export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<ApiDepartment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getDepartments()
      .then(setDepartments)
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="bg-slate-50 min-h-screen">
      <SEOHead
        title="Medical Departments | 8 Clinical Centres | CityCare Hospital"
        description="Explore CityCare Hospital's 8 specialized medical departments: Cardiology, Neurology, Orthopaedics, Dermatology, Paediatrics, General Medicine, Gynaecology, and Dentistry."
        canonicalPath="/departments"
        schemas={[
          buildDepartmentsSchema(departments),
          buildWebPageSchema({
            title: 'Medical Departments | CityCare Hospital',
            description: 'Explore our 8 clinical departments, core treatments, and department heads.',
            path: '/departments',
          }),
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Departments', path: '/departments' },
          ]),
        ]}
      />
      <section className="bg-[#0A2540] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            8 Specialized Centres
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold mt-2 mb-3">Medical Departments</h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base">
            Explore our clinical departments, core treatments, and department heads.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {loading ? (
          <div className="text-center py-16 text-sm text-slate-500">Loading departments...</div>
        ) : (
          <div className="grid md:grid-cols-2 gap-8">
            {departments.map((dept) => (
              <motion.div
                key={dept.id}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="bg-white rounded-2xl overflow-hidden border border-slate-200/80 shadow-xs hover:shadow-lg transition-all flex flex-col sm:flex-row"
              >
                <img
                  src={dept.image}
                  alt={dept.name}
                  className="w-full sm:w-48 h-48 sm:h-auto object-cover shrink-0"
                />
                <div className="p-6 flex-1 flex flex-col">
                  <h2 className="text-xl font-bold text-[#0A2540]">{dept.name}</h2>
                  <p className="text-xs font-semibold text-sky-600 mb-2">{dept.tagline}</p>
                  <p className="text-xs text-slate-600 leading-relaxed mb-4">{dept.description}</p>

                  <ul className="space-y-1.5 mb-5">
                    {dept.treatments.map((t) => (
                      <li key={t} className="flex items-center gap-2 text-xs text-slate-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">
                      Head: <strong className="text-[#0A2540]">{dept.head_doctor}</strong>
                    </span>
                    <div className="flex items-center gap-3">
                      <Link
                        to={`/doctors?department=${dept.id}`}
                        className="font-semibold text-[#102D46] hover:text-[#1769AA] transition-colors"
                      >
                        View Doctors
                      </Link>
                      <Link
                        to={`/appointments?department=${dept.id}`}
                        className="inline-flex items-center gap-1 font-semibold text-sky-600 hover:text-sky-700"
                      >
                        Book <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
