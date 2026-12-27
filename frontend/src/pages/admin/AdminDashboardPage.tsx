import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  CalendarDays,
  Stethoscope,
  Building2,
  Clock,
  ShieldCheck,
  LogOut,
  Download,
  Search,
  CheckCircle2,
  XCircle,
  Trash2,
  Plus,
  Pencil,
  X,
} from 'lucide-react';
import {
  api,
  type ApiAppointment,
  type ApiDepartment,
  type ApiDoctor,
  type DoctorUpsertPayload,
} from '../../services/api';

type Tab = 'overview' | 'appointments' | 'doctors' | 'departments' | 'availability' | 'audit';

export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const token = sessionStorage.getItem('citycare_admin_token') || '';
  const adminUser = sessionStorage.getItem('citycare_admin_user') || 'admin';

  const [tab, setTab] = useState<Tab>('overview');
  const [stats, setStats] = useState<any>(null);
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [departments, setDepartments] = useState<ApiDepartment[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');

  // Availability blocking
  const [blockDoctorId, setBlockDoctorId] = useState('');
  const [blockDate, setBlockDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [blockTime, setBlockTime] = useState('');
  const [blocks, setBlocks] = useState<any[]>([]);

  // Doctor management state
  const [docSearch, setDocSearch] = useState('');
  const [docDeptFilter, setDocDeptFilter] = useState('all');
  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [docForm, setDocForm] = useState<DoctorUpsertPayload>({
    name: '',
    department_id: 'dept-cardiology',
    specialty: '',
    qualification: 'MBBS, MD (Demo)',
    experience_years: 8,
    consultation_fee: 700,
    profile_image:
      'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80',
    bio: '',
    languages: ['English', 'Hindi'],
    consultation_room: 'Main OPD Block',
    is_available: true,
    available_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    available_slots: ['09:30 AM', '10:30 AM', '11:30 AM', '04:00 PM'],
  });
  const [docLanguagesText, setDocLanguagesText] = useState('English, Hindi');
  const [docDaysText, setDocDaysText] = useState('Mon, Tue, Wed, Thu, Fri');
  const [docSlotsText, setDocSlotsText] = useState('09:30 AM, 10:30 AM, 11:30 AM, 04:00 PM');

  const openAddDoctor = () => {
    setEditingDoctorId(null);
    setDocForm({
      name: '',
      department_id: departments[0]?.id || 'dept-cardiology',
      specialty: '',
      qualification: 'MBBS, MD (Demo)',
      experience_years: 8,
      consultation_fee: 700,
      profile_image:
        'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=600&q=80',
      bio: '',
      languages: ['English', 'Hindi'],
      consultation_room: 'Main OPD Block',
      is_available: true,
      available_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      available_slots: ['09:30 AM', '10:30 AM', '11:30 AM', '04:00 PM'],
    });
    setDocLanguagesText('English, Hindi');
    setDocDaysText('Mon, Tue, Wed, Thu, Fri');
    setDocSlotsText('09:30 AM, 10:30 AM, 11:30 AM, 04:00 PM');
    setDoctorModalOpen(true);
  };

  const openEditDoctor = (doc: ApiDoctor) => {
    setEditingDoctorId(doc.id);
    setDocForm({
      name: doc.name,
      department_id: doc.department_id,
      specialty: doc.specialty,
      qualification: doc.qualification,
      experience_years: doc.experience_years,
      consultation_fee: doc.consultation_fee,
      profile_image: doc.profile_image,
      bio: doc.bio,
      languages: doc.languages || ['English', 'Hindi'],
      consultation_room: doc.consultation_room || 'Main OPD Block',
      is_available: doc.is_available,
      available_days: doc.available_days,
      available_slots: doc.available_slots,
    });
    setDocLanguagesText((doc.languages || ['English', 'Hindi']).join(', '));
    setDocDaysText(doc.available_days.join(', '));
    setDocSlotsText(doc.available_slots.join(', '));
    setDoctorModalOpen(true);
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: DoctorUpsertPayload = {
      ...docForm,
      experience_years: Number(docForm.experience_years),
      consultation_fee: Number(docForm.consultation_fee),
      languages: docLanguagesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      available_days: docDaysText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      available_slots: docSlotsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    };
    try {
      if (editingDoctorId) {
        await api.updateDoctor(token, editingDoctorId, payload);
        notify(`Updated ${payload.name}`);
      } else {
        await api.createDoctor(token, payload);
        notify(`Added ${payload.name}`);
      }
      setDoctorModalOpen(false);
      loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save doctor');
    }
  };

  const handleDeleteDoctor = async (doc: ApiDoctor) => {
    try {
      const res = await api.deleteDoctor(token, doc.id);
      notify(
        res.action === 'deactivated'
          ? `${doc.name} deactivated (existing appointments preserved)`
          : `${doc.name} deleted`
      );
      loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to remove doctor');
    }
  };

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = async () => {
    if (!token) {
      navigate('/admin/login');
      return;
    }
    try {
      const [s, a, docs, depts, logs] = await Promise.all([
        api.getAdminStats(token),
        api.getAdminAppointments(token, {
          search,
          status: statusFilter,
          department_id: deptFilter,
        }),
        api.getDoctors(),
        api.getDepartments(),
        api.getAuditLogs(token),
      ]);
      setStats(s);
      setAppointments(a);
      setDoctors(docs);
      setDepartments(depts);
      setAuditLogs(logs);
      if (!blockDoctorId && docs.length > 0) setBlockDoctorId(docs[0].id);
    } catch {
      sessionStorage.removeItem('citycare_admin_token');
      navigate('/admin/login');
    }
  };

  useEffect(() => {
    loadAll();
  }, [tab, statusFilter, deptFilter]);

  useEffect(() => {
    if (token && blockDoctorId) {
      api.getDoctorBlocks(token, blockDoctorId).then(setBlocks).catch(() => {});
    }
  }, [blockDoctorId, token]);

  const handleLogout = async () => {
    if (token) {
      await api.adminLogout(token).catch(() => {});
    }
    sessionStorage.removeItem('citycare_admin_token');
    sessionStorage.removeItem('citycare_admin_user');
    navigate('/admin/login');
  };

  const handleStatusChange = async (id: string, status: string) => {
    await api.updateAppointmentStatus(token, id, status);
    notify(`Appointment ${id} marked as ${status}`);
    loadAll();
  };

  const handleBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.blockDoctorSlot(token, blockDoctorId, {
        blocked_date: blockDate,
        blocked_time: blockTime || null,
        reason: 'Admin schedule block',
      });
      notify('Availability blocked');
      api.getDoctorBlocks(token, blockDoctorId).then(setBlocks);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to block');
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 bg-[#0A2540] text-white p-5 flex flex-col shrink-0">
        <div className="mb-8">
          <h2 className="text-lg font-bold">CityCare Admin</h2>
          <p className="text-xs text-sky-300">Signed in as {adminUser}</p>
        </div>

        <nav className="space-y-1 flex-1">
          {[
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'appointments', label: 'Appointments', icon: CalendarDays },
            { id: 'doctors', label: 'Doctors', icon: Stethoscope },
            { id: 'departments', label: 'Departments', icon: Building2 },
            { id: 'availability', label: 'Availability', icon: Clock },
            { id: 'audit', label: 'Audit Logs', icon: ShieldCheck },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as Tab)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                tab === item.id ? 'bg-sky-600 text-white' : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </button>
          ))}
        </nav>

        <button
          onClick={handleLogout}
          className="mt-6 flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-300 hover:bg-rose-950/50 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Logout
        </button>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-6 lg:p-8 overflow-x-auto">
        {toast && (
          <div className="mb-4 px-4 py-3 rounded-xl bg-sky-600 text-white text-xs font-semibold shadow-md">
            {toast}
          </div>
        )}

        {/* OVERVIEW */}
        {tab === 'overview' && stats && (
          <div className="space-y-6">
            <h1 className="text-2xl font-bold text-[#0A2540]">Dashboard Overview</h1>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Appointments', val: stats.total_appointments },
                { label: "Today's Appointments", val: stats.today_appointments },
                { label: 'Confirmed', val: stats.confirmed_appointments },
                { label: 'Cancelled', val: stats.cancelled_appointments },
                { label: 'Pending', val: stats.pending_appointments },
                { label: 'Completed', val: stats.completed_appointments },
                { label: 'Total Doctors', val: stats.total_doctors },
                { label: 'Departments', val: stats.total_departments },
              ].map((c) => (
                <div key={c.label} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs">
                  <p className="text-xs text-slate-500 font-medium">{c.label}</p>
                  <p className="text-2xl font-bold text-[#0A2540] mt-1">{c.val}</p>
                </div>
              ))}
            </div>

            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-2xl border border-slate-200">
                <h3 className="font-bold text-sm text-[#0A2540] mb-4">Appointments by Department</h3>
                <div className="space-y-3">
                  {stats.by_department.map((d: any) => (
                    <div key={d.name}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-medium text-slate-700">{d.name}</span>
                        <span className="font-bold text-[#0A2540]">{d.count}</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-sky-600 rounded-full"
                          style={{
                            width: `${stats.total_appointments ? Math.max(4, (d.count / stats.total_appointments) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-6 rounded-2xl border border-slate-200">
                <h3 className="font-bold text-sm text-[#0A2540] mb-4">Status Distribution</h3>
                <div className="space-y-3">
                  {stats.by_status.map((s: any) => (
                    <div key={s.status} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50">
                      <span className="uppercase font-semibold text-slate-700">{s.status}</span>
                      <span className="font-bold text-[#0A2540]">{s.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* APPOINTMENTS */}
        {tab === 'appointments' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h1 className="text-2xl font-bold text-[#0A2540]">Appointments</h1>
              <button
                onClick={() => api.exportAppointmentsCsv(token)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0A2540] text-white text-xs font-semibold"
              >
                <Download className="w-4 h-4" /> Export CSV
              </button>
            </div>

            <div className="flex flex-wrap gap-3 bg-white p-4 rounded-2xl border border-slate-200">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadAll()}
                  placeholder="Search ID, name, phone, email..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="all">All Statuses</option>
                <option value="confirmed">Confirmed</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
              <button
                onClick={loadAll}
                className="px-4 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold"
              >
                Apply
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="p-3.5">ID</th>
                    <th className="p-3.5">Patient</th>
                    <th className="p-3.5">Doctor</th>
                    <th className="p-3.5">Date &amp; Time</th>
                    <th className="p-3.5">Source</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {appointments.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/70">
                      <td className="p-3.5 font-mono font-semibold text-[#0A2540]">{a.id}</td>
                      <td className="p-3.5">
                        <p className="font-semibold text-slate-800">{a.patient_name}</p>
                        <p className="text-slate-500">{a.phone}</p>
                      </td>
                      <td className="p-3.5">
                        <p className="font-medium">{a.doctor_name}</p>
                        <p className="text-slate-500">{a.department_name}</p>
                      </td>
                      <td className="p-3.5">{a.appointment_date} • {a.appointment_time}</td>
                      <td className="p-3.5 uppercase text-[10px] font-bold text-sky-700">{a.booking_source}</td>
                      <td className="p-3.5 uppercase font-bold">{a.status}</td>
                      <td className="p-3.5 flex gap-1.5">
                        <button
                          onClick={() => handleStatusChange(a.id, 'completed')}
                          title="Mark Completed"
                          className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleStatusChange(a.id, 'cancelled')}
                          title="Cancel"
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {appointments.length === 0 && (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-400">
                        No appointments found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* DOCTORS */}
        {tab === 'doctors' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-[#0A2540]">
                  Manage Doctors ({doctors.length})
                </h1>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add, edit, update consultation fees/schedules, toggle availability, or deactivate doctors.
                </p>
              </div>
              <button
                onClick={openAddDoctor}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0A2540] hover:bg-sky-700 text-white text-xs font-semibold transition-colors"
              >
                <Plus className="w-4 h-4" /> Add Doctor
              </button>
            </div>

            <div className="flex flex-wrap gap-3 bg-white p-4 rounded-2xl border border-slate-200">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Search doctors by name or specialization..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>
              <select
                value={docDeptFilter}
                onChange={(e) => setDocDeptFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs bg-white"
              >
                <option value="all">All Departments ({doctors.length})</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({doctors.filter((doc) => doc.department_id === d.id).length})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {doctors
                .filter((d) => {
                  const matchesDept =
                    docDeptFilter === 'all' || d.department_id === docDeptFilter;
                  const q = docSearch.trim().toLowerCase();
                  const matchesSearch =
                    !q ||
                    d.name.toLowerCase().includes(q) ||
                    d.specialty.toLowerCase().includes(q) ||
                    d.department_name.toLowerCase().includes(q);
                  return matchesDept && matchesSearch;
                })
                .map((d) => (
                  <div
                    key={d.id}
                    className="bg-white p-5 rounded-2xl border border-slate-200 flex flex-col gap-3"
                  >
                    <div className="flex items-start gap-3">
                      <img
                        src={d.profile_image}
                        alt={d.name}
                        loading="lazy"
                        className="w-12 h-12 rounded-xl object-cover object-top shrink-0 bg-slate-100"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="font-bold text-sm text-[#0A2540] truncate">{d.name}</p>
                        <p className="text-xs text-sky-600 truncate">{d.department_name}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {d.specialty} • {d.experience_years} yrs • ₹{d.consultation_fee}
                        </p>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500">
                      <p className="truncate">{d.consultation_room}</p>
                      <p className="truncate">{d.available_days.join(', ')}</p>
                    </div>

                    <div className="mt-auto pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                      <button
                        onClick={async () => {
                          await api.toggleDoctor(token, d.id);
                          notify(`Toggled ${d.name}`);
                          loadAll();
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold ${
                          d.is_available
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {d.is_available ? 'Available' : 'Unavailable'}
                      </button>

                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => openEditDoctor(d)}
                          title="Edit Doctor"
                          className="p-1.5 rounded-lg bg-sky-50 text-sky-700 hover:bg-sky-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteDoctor(d)}
                          title="Delete / Deactivate Doctor"
                          className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-100"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>

            {/* Add / Edit Doctor Modal */}
            {doctorModalOpen && (
              <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
                <form
                  onSubmit={handleSaveDoctor}
                  className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4"
                >
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <h2 className="text-lg font-bold text-[#0A2540]">
                      {editingDoctorId ? 'Edit Doctor Profile' : 'Add New Doctor'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setDoctorModalOpen(false)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4 text-xs">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                      <input
                        required
                        type="text"
                        value={docForm.name}
                        onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                        placeholder="Dr. Aarav Kapoor"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Department</label>
                      <select
                        value={docForm.department_id}
                        onChange={(e) => setDocForm({ ...docForm, department_id: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white"
                      >
                        {departments.map((dept) => (
                          <option key={dept.id} value={dept.id}>
                            {dept.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Specialization
                      </label>
                      <input
                        required
                        type="text"
                        value={docForm.specialty}
                        onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })}
                        placeholder="Senior Cardiologist"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Qualifications
                      </label>
                      <input
                        required
                        type="text"
                        value={docForm.qualification}
                        onChange={(e) => setDocForm({ ...docForm, qualification: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Experience (Years)
                      </label>
                      <input
                        required
                        type="number"
                        min={0}
                        max={70}
                        value={docForm.experience_years}
                        onChange={(e) =>
                          setDocForm({ ...docForm, experience_years: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Consultation Fee (₹)
                      </label>
                      <input
                        required
                        type="number"
                        min={0}
                        max={50000}
                        value={docForm.consultation_fee}
                        onChange={(e) =>
                          setDocForm({ ...docForm, consultation_fee: Number(e.target.value) })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Consultation Room
                      </label>
                      <input
                        type="text"
                        value={docForm.consultation_room}
                        onChange={(e) =>
                          setDocForm({ ...docForm, consultation_room: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Languages (comma-separated)
                      </label>
                      <input
                        type="text"
                        value={docLanguagesText}
                        onChange={(e) => setDocLanguagesText(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Profile Photo URL
                      </label>
                      <input
                        required
                        type="url"
                        value={docForm.profile_image}
                        onChange={(e) => setDocForm({ ...docForm, profile_image: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Available Days (comma-separated)
                      </label>
                      <input
                        required
                        type="text"
                        value={docDaysText}
                        onChange={(e) => setDocDaysText(e.target.value)}
                        placeholder="Mon, Tue, Wed, Thu, Fri"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Available Time Slots (comma-separated)
                      </label>
                      <input
                        required
                        type="text"
                        value={docSlotsText}
                        onChange={(e) => setDocSlotsText(e.target.value)}
                        placeholder="09:30 AM, 10:30 AM, 04:00 PM"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Short Biography
                      </label>
                      <textarea
                        rows={3}
                        value={docForm.bio}
                        onChange={(e) => setDocForm({ ...docForm, bio: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200"
                      />
                    </div>
                    <label className="sm:col-span-2 flex items-center gap-2 font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={docForm.is_available}
                        onChange={(e) =>
                          setDocForm({ ...docForm, is_available: e.target.checked })
                        }
                      />
                      Available for booking
                    </label>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setDoctorModalOpen(false)}
                      className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-[#0A2540] hover:bg-sky-700 text-white text-xs font-semibold"
                    >
                      {editingDoctorId ? 'Save Changes' : 'Create Doctor'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* DEPARTMENTS */}
        {tab === 'departments' && (
          <div className="space-y-5">
            <h1 className="text-2xl font-bold text-[#0A2540]">Manage Departments</h1>
            <div className="grid sm:grid-cols-2 gap-4">
              {departments.map((d) => (
                <div key={d.id} className="bg-white p-5 rounded-2xl border border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm text-[#0A2540]">{d.name}</p>
                    <p className="text-xs text-slate-500">Head: {d.head_doctor}</p>
                  </div>
                  <button
                    onClick={async () => {
                      await api.toggleDepartment(token, d.id);
                      notify(`Toggled ${d.name}`);
                      loadAll();
                    }}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-sky-50 text-sky-700"
                  >
                    Toggle Active
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AVAILABILITY */}
        {tab === 'availability' && (
          <div className="space-y-6 max-w-2xl">
            <h1 className="text-2xl font-bold text-[#0A2540]">Availability Management</h1>
            <form onSubmit={handleBlock} className="bg-white p-6 rounded-2xl border border-slate-200 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Doctor</label>
                <select
                  value={blockDoctorId}
                  onChange={(e) => setBlockDoctorId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date to Block</label>
                  <input
                    type="date"
                    value={blockDate}
                    onChange={(e) => setBlockDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Time Slot (optional, blank = whole day)</label>
                  <input
                    type="text"
                    value={blockTime}
                    onChange={(e) => setBlockTime(e.target.value)}
                    placeholder="e.g. 09:30 AM"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#0A2540] text-white text-xs font-semibold">
                Block Availability
              </button>
            </form>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-2">
              <h3 className="font-bold text-sm text-[#0A2540]">Blocked Dates / Slots</h3>
              {blocks.length === 0 ? (
                <p className="text-xs text-slate-400">No blocks for this doctor.</p>
              ) : (
                blocks.map((b) => (
                  <div key={b.id} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50">
                    <span>{b.blocked_date} • {b.blocked_time || 'ALL DAY'}</span>
                    <button
                      onClick={async () => {
                        await api.unblockSlot(token, b.id);
                        api.getDoctorBlocks(token, blockDoctorId).then(setBlocks);
                      }}
                      className="text-rose-600 hover:text-rose-800"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* AUDIT LOGS */}
        {tab === 'audit' && (
          <div className="space-y-4">
            <h1 className="text-2xl font-bold text-[#0A2540]">Admin Audit Logs</h1>
            <div className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
              {auditLogs.map((l) => (
                <div key={l.id} className="p-4 text-xs flex justify-between gap-4">
                  <div>
                    <span className="font-bold text-[#0A2540]">{l.action}</span>{' '}
                    <span className="text-slate-500">({l.target_type}: {l.target_id})</span>
                    {l.details && <p className="text-slate-600 mt-0.5">{l.details}</p>}
                  </div>
                  <span className="text-slate-400 shrink-0">{l.admin_username}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
