import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Search, History, Filter } from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { api, patientApi, type ApiDepartment, type PatientAppointment } from '../../services/api';

const STATUS_STYLE: Record<string, string> = {
  confirmed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-sky-50 text-sky-700 border-sky-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

// Searchable past and completed visit history page (/portal/history) for logged-in patients.
export default function PatientHistoryPage() {
  const { token } = usePatientAuth();
  const [departments, setDepartments] = useState<ApiDepartment[]>([]);
  const [items, setItems] = useState<PatientAppointment[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getDepartments().then(setDepartments).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    patientApi
      .getAppointments(token, {
        bucket: 'all',
        search,
        status: statusFilter,
        department_id: departmentFilter,
      })
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [token, search, statusFilter, departmentFilter]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-5"
    >
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6">
        <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46]">
          Appointment History
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Search and filter all your past, upcoming, and cancelled consultations.
        </p>

        <div className="mt-5 grid sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by booking ID, doctor, or department..."
              className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:border-[#1769AA] outline-none"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:border-[#1769AA] outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="confirmed">Confirmed</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading history...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <History className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#102D46]">No matching appointments found</p>
            <p className="text-xs text-slate-500 mt-1 inline-flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Try adjusting your search or filter criteria.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#F7FAFC] border-b border-slate-200">
                <tr className="text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Booking ID</th>
                  <th className="py-3.5 px-5">Doctor</th>
                  <th className="py-3.5 px-5">Department</th>
                  <th className="py-3.5 px-5">Date</th>
                  <th className="py-3.5 px-5">Time</th>
                  <th className="py-3.5 px-5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((appt) => (
                  <tr key={appt.id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#102D46]">
                      {appt.id}
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <img
                          src={appt.doctor_image}
                          alt={appt.doctor_name}
                          className="w-9 h-9 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                        <div>
                          <div className="font-semibold text-[#102D46]">{appt.doctor_name}</div>
                          <div className="text-xs text-slate-500">{appt.doctor_specialty}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-5 text-slate-700">{appt.department_name}</td>
                    <td className="py-3.5 px-5 text-slate-700 whitespace-nowrap">
                      {appt.appointment_date}
                    </td>
                    <td className="py-3.5 px-5 text-slate-700 whitespace-nowrap">
                      {appt.appointment_time}
                    </td>
                    <td className="py-3.5 px-5">
                      <span
                        className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                          STATUS_STYLE[appt.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {appt.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </motion.div>
  );
}
