import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calendar, Clock, GraduationCap, Search } from 'lucide-react';
import { api, type ApiDepartment, type ApiDoctor } from '../services/api';

export default function DoctorsPage() {
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [departments, setDepartments] = useState<ApiDepartment[]>([]);
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.getDoctors(), api.getDepartments()])
      .then(([docs, depts]) => {
        setDoctors(docs);
        setDepartments(depts);
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredDoctors = doctors.filter((doc) => {
    const matchesDept = selectedDept === 'all' || doc.department_id === selectedDept;
    const matchesSearch =
      doc.name.toLowerCase().includes(search.toLowerCase()) ||
      doc.specialty.toLowerCase().includes(search.toLowerCase()) ||
      doc.department_name.toLowerCase().includes(search.toLowerCase());
    return matchesDept && matchesSearch;
  });

  return (
    <div className="bg-slate-50 min-h-screen">
      <section className="bg-[#0A2540] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            Fictional Demo Specialists
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold mt-2 mb-3">Our Doctors</h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base">
            Browse our team of specialists, check their consultation fees and available slots, and
            book an appointment directly.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col md:flex-row gap-4 justify-between items-stretch md:items-center mb-8">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search doctor name or speciality..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setSelectedDept('all')}
              className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                selectedDept === 'all'
                  ? 'bg-[#0A2540] text-white'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              All Departments
            </button>
            {departments.map((dept) => (
              <button
                key={dept.id}
                onClick={() => setSelectedDept(dept.id)}
                className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  selectedDept === dept.id
                    ? 'bg-sky-600 text-white'
                    : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                {dept.name}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="text-center py-16 text-sm text-slate-500">Loading doctors...</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredDoctors.map((doc) => (
              <motion.div
                key={doc.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ y: -4 }}
                className="bg-white rounded-2xl overflow-hidden border border-slate-200/80 shadow-xs hover:shadow-xl transition-all flex flex-col"
              >
                <div className="relative">
                  <img
                    src={doc.profile_image}
                    alt={doc.name}
                    className="w-full h-60 object-cover object-top"
                  />
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-xs font-semibold bg-white/95 text-[#0A2540] shadow-xs">
                    {doc.department_name}
                  </span>
                </div>

                <div className="p-6 flex-1 flex flex-col">
                  <h2 className="text-xl font-bold text-[#0A2540]">{doc.name}</h2>
                  <p className="text-sm font-medium text-sky-600 mb-2">{doc.specialty}</p>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-3">
                    <GraduationCap className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>{doc.qualification}</span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed mb-4">{doc.bio}</p>

                  <div className="space-y-2 text-xs text-slate-600 mb-5">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-sky-600" />
                      <span>Days: {doc.available_days.join(', ')}</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <Clock className="w-3.5 h-3.5 text-sky-600 shrink-0 mt-0.5" />
                      <div className="flex flex-wrap gap-1">
                        {doc.available_slots.slice(0, 3).map((slot) => (
                          <span
                            key={slot}
                            className="px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 font-medium"
                          >
                            {slot}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] text-slate-400 block">Consultation Fee</span>
                      <span className="text-lg font-bold text-[#0A2540]">₹{doc.consultation_fee}</span>
                    </div>
                    <Link
                      to={`/appointments?doctor=${doc.id}`}
                      className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors"
                    >
                      Book Appointment
                    </Link>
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
