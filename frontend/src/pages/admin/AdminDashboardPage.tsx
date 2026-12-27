import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Stethoscope,
  CalendarDays,
  Building2,
  UserCog,
  CreditCard,
  Bot,
  Bell,
  BarChart3,
  TrendingUp,
  ShieldCheck,
  Settings,
  LogOut,
  Search,
  Menu,
  X,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  ChevronRight,
} from 'lucide-react';
import {
  api,
  type ApiAppointment,
  type ApiDepartment,
  type ApiDoctor,
  type DoctorUpsertPayload,
} from '../../services/api';
import { hmsApi } from '../../services/hmsApi';
import OverviewModule from './components/OverviewModule';
import PatientsModule from './components/PatientsModule';
import AppointmentsCalendarModule from './components/AppointmentsCalendarModule';
import DepartmentsModule from './components/DepartmentsModule';
import StaffModule from './components/StaffModule';
import FinancialsModule from './components/FinancialsModule';
import ChatbotModule from './components/ChatbotModule';
import NotificationsModule from './components/NotificationsModule';
import AnalyticsDashboardModule from './components/analytics/AnalyticsDashboardModule';
import AuditLogsModule from './components/AuditLogsModule';
import SettingsModule from './components/SettingsModule';

type Tab =
  | 'overview'
  | 'analytics'
  | 'patients'
  | 'doctors'
  | 'appointments'
  | 'departments'
  | 'staff'
  | 'financials'
  | 'chatbot'
  | 'notifications'
  | 'reports'
  | 'audit'
  | 'settings';

const NAV_ITEMS: { key: Tab; label: string; icon: any; roles: string[] }[] = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard, roles: ['super_admin', 'hospital_admin', 'receptionist', 'doctor'] },
  { key: 'analytics', label: 'Analytics', icon: TrendingUp, roles: ['super_admin', 'hospital_admin'] },
  { key: 'patients', label: 'Patients', icon: Users, roles: ['super_admin', 'hospital_admin', 'receptionist'] },
  { key: 'doctors', label: 'Doctors & Leave', icon: Stethoscope, roles: ['super_admin', 'hospital_admin'] },
  { key: 'appointments', label: 'Appointments', icon: CalendarDays, roles: ['super_admin', 'hospital_admin', 'receptionist', 'doctor'] },
  { key: 'departments', label: 'Departments', icon: Building2, roles: ['super_admin', 'hospital_admin'] },
  { key: 'staff', label: 'Staff & Roles', icon: UserCog, roles: ['super_admin'] },
  { key: 'financials', label: 'Financials', icon: CreditCard, roles: ['super_admin', 'hospital_admin'] },
  { key: 'chatbot', label: 'AI Receptionist', icon: Bot, roles: ['super_admin', 'hospital_admin'] },
  { key: 'notifications', label: 'Notifications', icon: Bell, roles: ['super_admin', 'hospital_admin'] },
  { key: 'reports', label: 'Reports', icon: BarChart3, roles: ['super_admin', 'hospital_admin'] },
  { key: 'audit', label: 'Audit Trail', icon: ShieldCheck, roles: ['super_admin', 'hospital_admin'] },
  { key: 'settings', label: 'Settings', icon: Settings, roles: ['super_admin', 'hospital_admin'] },
];

// Main HMS Admin Dashboard shell (/admin) with role-gated sidebar navigation,
// global search bar, doctor CRUD & leave/slot blocking, and modular HMS panels.
export default function AdminDashboardPage() {
  const navigate = useNavigate();
  const token = sessionStorage.getItem('citycare_admin_token') || '';
  const [adminUser, setAdminUser] = useState(sessionStorage.getItem('citycare_admin_user') || 'admin');
  const [role, setRole] = useState(sessionStorage.getItem('citycare_admin_role') || 'super_admin');
  const [fullName, setFullName] = useState(sessionStorage.getItem('citycare_admin_name') || adminUser);

  const [tab, setTab] = useState<Tab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Core data
  const [appointments, setAppointments] = useState<ApiAppointment[]>([]);
  const [doctors, setDoctors] = useState<ApiDoctor[]>([]);
  const [departments, setDepartments] = useState<ApiDepartment[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  // Appointment Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');

  // Global Search
  const [globalQ, setGlobalQ] = useState('');
  const [globalRes, setGlobalRes] = useState<any>(null);

  // Doctor CRUD & Availability state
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

  // Availability blocking
  const [blockDoctorId, setBlockDoctorId] = useState('');
  const [blockDate, setBlockDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [blockTime, setBlockTime] = useState('');
  const [blocks, setBlocks] = useState<any[]>([]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3500);
  }, []);

  const loadAll = useCallback(() => {
    if (!token) return;
    hmsApi
      .getMe(token)
      .then((me) => {
        setAdminUser(me.username);
        setRole(me.role);
        setFullName(me.full_name || me.username);
        sessionStorage.setItem('citycare_admin_role', me.role);
      })
      .catch(() => navigate('/admin/login'));

    api
      .getAdminAppointments(token, { search, status: statusFilter, department_id: deptFilter })
      .then(setAppointments)
      .catch(() => {});
    api.getDoctors().then((docs) => {
      setDoctors(docs);
      if (!blockDoctorId && docs.length > 0) setBlockDoctorId(docs[0].id);
    });
    api.getDepartments().then(setDepartments);
    api.getAuditLogs(token).then(setAuditLogs).catch(() => {});
  }, [token, search, statusFilter, deptFilter, blockDoctorId, navigate]);

  useEffect(() => {
    if (!token) {
      navigate('/admin/login');
      return;
    }
    loadAll();
  }, [token, navigate, loadAll]);

  useEffect(() => {
    if (!token || !blockDoctorId) return;
    api.getDoctorBlocks(token, blockDoctorId).then(setBlocks).catch(() => {});
  }, [token, blockDoctorId]);

  useEffect(() => {
    if (!token || globalQ.trim().length < 2) {
      setGlobalRes(null);
      return;
    }
    const timer = window.setTimeout(() => {
      hmsApi.globalSearch(token, globalQ.trim()).then(setGlobalRes).catch(() => setGlobalRes(null));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [token, globalQ]);

  const handleLogout = async () => {
    try {
      await api.adminLogout(token);
    } catch {
      // ignore
    }
    sessionStorage.removeItem('citycare_admin_token');
    sessionStorage.removeItem('citycare_admin_user');
    sessionStorage.removeItem('citycare_admin_role');
    sessionStorage.removeItem('citycare_admin_name');
    navigate('/admin/login');
  };

  // Doctor CRUD handlers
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
      languages: docLanguagesText.split(',').map((s) => s.trim()).filter(Boolean),
      available_days: docDaysText.split(',').map((s) => s.trim()).filter(Boolean),
      available_slots: docSlotsText.split(',').map((s) => s.trim()).filter(Boolean),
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
    if (!window.confirm(`Delete or deactivate ${doc.name}?`)) return;
    try {
      const res = await api.deleteDoctor(token, doc.id);
      notify(res.action === 'deactivated' ? `${doc.name} deactivated` : `${doc.name} deleted`);
      loadAll();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleAddBlock = async () => {
    if (!blockDoctorId || !blockDate) return;
    try {
      await api.blockDoctorSlot(token, blockDoctorId, {
        blocked_date: blockDate,
        blocked_time: blockTime || null,
        reason: 'Admin blocked / Leave',
      });
      notify('Availability blocked');
      api.getDoctorBlocks(token, blockDoctorId).then(setBlocks);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cannot block slot');
    }
  };

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(role));
  const activeNav = visibleNav.find((n) => n.key === tab) || visibleNav[0];
  const filteredDoctors = doctors.filter((d) => {
    const matchesDept = docDeptFilter === 'all' || d.department_id === docDeptFilter;
    const q = docSearch.trim().toLowerCase();
    const matchesQ = !q || d.name.toLowerCase().includes(q) || d.specialty.toLowerCase().includes(q);
    return matchesDept && matchesQ;
  });

  return (
    <div className="min-h-screen bg-[#F4F7FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 bg-[#102D46] text-white flex-col sticky top-0 h-screen">
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-[#1769AA] flex items-center justify-center">
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="font-editorial text-lg font-semibold leading-none">CityCare HMS</div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-sky-300 mt-1">
              Admin Console
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNav.map((item) => (
            <button
              key={item.key}
              onClick={() => setTab(item.key)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                tab === item.key
                  ? 'bg-[#1769AA] text-white shadow-sm'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="px-2">
            <div className="text-xs font-semibold truncate">{fullName}</div>
            <div className="text-[10px] uppercase tracking-wider text-sky-300">
              {role.replace('_', ' ')}
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-200 hover:bg-rose-500/20 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
          onKeyDown={(e) => {
            if (e.key === 'Escape') setMobileMenuOpen(false);
          }}
        >
          <div className="w-64 bg-[#102D46] text-white flex flex-col p-4 space-y-2 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <span className="font-editorial text-lg font-semibold">CityCare HMS</span>
              <button
                type="button"
                aria-label="Close admin menu"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1">
              {visibleNav.map((item) => (
                <button
                  key={item.key}
                  onClick={() => {
                    setTab(item.key);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                    tab === item.key ? 'bg-[#1769AA] text-white' : 'text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <item.icon className="w-4 h-4" /> {item.label}
                </button>
              ))}
            </div>
            <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-rose-200">
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open admin navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg hover:bg-slate-100 text-[#102D46] min-h-[40px] min-w-[40px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <span className="hidden sm:inline">HMS</span>
              <ChevronRight className="w-3.5 h-3.5 hidden sm:inline" />
              <span className="font-semibold text-[#102D46] text-sm">{activeNav?.label}</span>
            </div>
          </div>

          {/* Global Search */}
          <div className="relative flex-1 max-w-md hidden sm:block">
            <label htmlFor="hms-global-search" className="sr-only">
              Global search for patients, doctors, and appointment IDs
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="hms-global-search"
              type="text"
              value={globalQ}
              onChange={(e) => setGlobalQ(e.target.value)}
              placeholder="Global search: patients, doctors, IDs..."
              aria-label="Global search: patients, doctors, IDs"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-100 border border-slate-200 focus:border-[#1769AA] focus:bg-white text-xs transition-all min-h-[38px]"
            />
            {globalRes && globalQ.trim().length >= 2 && (
              <div className="absolute left-0 right-0 top-10 bg-white rounded-xl border border-slate-200 shadow-xl p-3 max-h-80 overflow-y-auto z-50 text-xs space-y-2.5">
                {globalRes.patients?.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Patients</p>
                    {globalRes.patients.map((p: any) => (
                      <button
                        key={p.id}
                        onClick={() => { setTab('patients'); setGlobalQ(''); setGlobalRes(null); }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-50 flex justify-between"
                      >
                        <span className="font-medium text-[#102D46]">{p.full_name}</span>
                        <span className="font-mono text-slate-400">{p.id}</span>
                      </button>
                    ))}
                  </div>
                )}
                {globalRes.doctors?.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Doctors</p>
                    {globalRes.doctors.map((d: any) => (
                      <button
                        key={d.id}
                        onClick={() => { setTab('doctors'); setGlobalQ(''); setGlobalRes(null); }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-50 flex justify-between"
                      >
                        <span className="font-medium text-[#102D46]">{d.name}</span>
                        <span className="text-slate-400">{d.specialty}</span>
                      </button>
                    ))}
                  </div>
                )}
                {globalRes.appointments?.length > 0 && (
                  <div>
                    <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Appointments</p>
                    {globalRes.appointments.map((a: any) => (
                      <button
                        key={a.id}
                        onClick={() => { setTab('appointments'); setSearch(a.id); setGlobalQ(''); setGlobalRes(null); }}
                        className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-slate-50 flex justify-between"
                      >
                        <span className="font-medium text-[#102D46]">{a.patient_name}</span>
                        <span className="font-mono text-[#1769AA]">{a.id}</span>
                      </button>
                    ))}
                  </div>
                )}
                {!globalRes.patients?.length && !globalRes.doctors?.length && !globalRes.appointments?.length && !globalRes.departments?.length && (
                  <p className="text-slate-400 text-center py-2">No matching records.</p>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => setTab('notifications')}
              className="p-2 rounded-lg hover:bg-slate-100 text-slate-600"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
            </button>
            <span className="hidden md:inline-block px-2.5 py-1 rounded-full bg-[#EAF4FA] text-[#1769AA] text-[10px] font-bold uppercase">
              {role.replace('_', ' ')}
            </span>
          </div>
        </header>

        {/* Toast */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 bg-[#102D46] text-white px-4 py-3 rounded-xl shadow-lg text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            {toast}
          </div>
        )}

        {/* Active Module Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1600px] w-full mx-auto">
          {tab === 'overview' && <OverviewModule token={token} />}
          {tab === 'analytics' && (
            <AnalyticsDashboardModule
              token={token}
              departments={departments}
              doctors={doctors}
              notify={notify}
            />
          )}
          {tab === 'patients' && <PatientsModule token={token} role={role} notify={notify} />}
          {tab === 'appointments' && (
            <AppointmentsCalendarModule
              token={token}
              appointments={appointments}
              doctors={doctors}
              departments={departments}
              search={search}
              setSearch={setSearch}
              statusFilter={statusFilter}
              setStatusFilter={setStatusFilter}
              deptFilter={deptFilter}
              setDeptFilter={setDeptFilter}
              reload={loadAll}
              notify={notify}
            />
          )}
          {tab === 'departments' && (
            <DepartmentsModule
              token={token}
              departments={departments}
              doctors={doctors}
              reload={loadAll}
              notify={notify}
            />
          )}
          {tab === 'staff' && <StaffModule token={token} role={role} notify={notify} />}
          {tab === 'financials' && <FinancialsModule token={token} />}
          {tab === 'chatbot' && <ChatbotModule token={token} notify={notify} />}
          {tab === 'notifications' && <NotificationsModule token={token} notify={notify} />}
          {tab === 'reports' && (
            <AnalyticsDashboardModule
              token={token}
              departments={departments}
              doctors={doctors}
              initialSection="reports"
              notify={notify}
            />
          )}
          {tab === 'audit' && <AuditLogsModule logs={auditLogs} />}
          {tab === 'settings' && <SettingsModule token={token} role={role} notify={notify} />}

          {/* Doctors & Leave Management Tab */}
          {tab === 'doctors' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-wrap items-center gap-3 justify-between">
                <div className="flex flex-wrap gap-3 flex-1">
                  <div className="relative min-w-[220px] flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={docSearch}
                      onChange={(e) => setDocSearch(e.target.value)}
                      placeholder="Search doctors..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs outline-none"
                    />
                  </div>
                  <select
                    value={docDeptFilter}
                    onChange={(e) => setDocDeptFilter(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white"
                  >
                    <option value="all">All Departments ({doctors.length})</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({doctors.filter((doc) => doc.department_id === d.id).length})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  onClick={openAddDoctor}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold"
                >
                  <Plus className="w-4 h-4" /> Add Doctor
                </button>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b text-slate-500 uppercase">
                    <tr>
                      <th className="py-3 px-4">Doctor</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">Experience</th>
                      <th className="py-3 px-4">Fee</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDoctors.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 flex items-center gap-3">
                          <img src={doc.profile_image} alt={doc.name} className="w-9 h-9 rounded-lg object-cover border" />
                          <div>
                            <div className="font-semibold text-[#102D46]">{doc.name}</div>
                            <div className="text-slate-500">{doc.specialty}</div>
                          </div>
                        </td>
                        <td className="py-3 px-4">{doc.department_name}</td>
                        <td className="py-3 px-4">{doc.experience_years} yrs</td>
                        <td className="py-3 px-4 font-semibold">₹{doc.consultation_fee}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${doc.is_available ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                            {doc.is_available ? 'Available' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button onClick={() => openEditDoctor(doc)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border hover:bg-[#EAF4FA] font-semibold">
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button onClick={() => api.toggleDoctor(token, doc.id).then(() => { notify('Status toggled'); loadAll(); })} className="px-2.5 py-1 rounded-lg border hover:bg-slate-100">
                            Toggle
                          </button>
                          <button onClick={() => handleDeleteDoctor(doc)} className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Leave / Slot Blocking */}
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
                <h3 className="font-semibold text-[#102D46] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#1769AA]" /> Manage Doctor Leave &amp; Blocked Slots
                </h3>
                <div className="flex flex-wrap gap-3">
                  <select value={blockDoctorId} onChange={(e) => setBlockDoctorId(e.target.value)} className="px-3 py-2 rounded-lg border text-xs bg-white">
                    {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                  <input type="date" value={blockDate} onChange={(e) => setBlockDate(e.target.value)} className="px-3 py-2 rounded-lg border text-xs" />
                  <input placeholder="Slot (blank = full day)" value={blockTime} onChange={(e) => setBlockTime(e.target.value)} className="px-3 py-2 rounded-lg border text-xs w-44" />
                  <button onClick={handleAddBlock} className="px-4 py-2 rounded-lg bg-[#102D46] text-white text-xs font-semibold">Block Slot</button>
                </div>
                <div className="space-y-2">
                  {blocks.map((b) => (
                    <div key={b.id} className="p-2.5 rounded-lg bg-slate-50 border flex justify-between items-center text-xs">
                      <span><strong>{b.blocked_date}</strong> • {b.blocked_time || 'ALL DAY'} — {b.reason}</span>
                      <button onClick={() => api.unblockSlot(token, b.id).then(() => api.getDoctorBlocks(token, blockDoctorId).then(setBlocks))} className="text-rose-600 font-semibold">Unblock</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Doctor Modal */}
      {doctorModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#102D46]/50 flex items-center justify-center p-4">
          <form onSubmit={handleSaveDoctor} className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="font-editorial text-xl font-semibold text-[#102D46]">
                {editingDoctorId ? 'Edit Doctor' : 'Add New Doctor'}
              </h3>
              <button type="button" onClick={() => setDoctorModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <input required placeholder="Full Name" value={docForm.name} onChange={(e) => setDocForm({ ...docForm, name: e.target.value })} className="px-3 py-2 rounded-lg border" />
              <select value={docForm.department_id} onChange={(e) => setDocForm({ ...docForm, department_id: e.target.value })} className="px-3 py-2 rounded-lg border bg-white">
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <input required placeholder="Specialty" value={docForm.specialty} onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })} className="px-3 py-2 rounded-lg border" />
              <input required placeholder="Qualification" value={docForm.qualification} onChange={(e) => setDocForm({ ...docForm, qualification: e.target.value })} className="px-3 py-2 rounded-lg border" />
              <input required type="number" placeholder="Experience Years" value={docForm.experience_years} onChange={(e) => setDocForm({ ...docForm, experience_years: Number(e.target.value) })} className="px-3 py-2 rounded-lg border" />
              <input required type="number" placeholder="Consultation Fee" value={docForm.consultation_fee} onChange={(e) => setDocForm({ ...docForm, consultation_fee: Number(e.target.value) })} className="px-3 py-2 rounded-lg border" />
              <input required placeholder="Consultation Room" value={docForm.consultation_room} onChange={(e) => setDocForm({ ...docForm, consultation_room: e.target.value })} className="px-3 py-2 rounded-lg border" />
              <input required placeholder="Photo URL" value={docForm.profile_image} onChange={(e) => setDocForm({ ...docForm, profile_image: e.target.value })} className="px-3 py-2 rounded-lg border" />
              <input placeholder="Languages (comma-sep)" value={docLanguagesText} onChange={(e) => setDocLanguagesText(e.target.value)} className="px-3 py-2 rounded-lg border" />
              <input placeholder="OPD Days (comma-sep)" value={docDaysText} onChange={(e) => setDocDaysText(e.target.value)} className="px-3 py-2 rounded-lg border" />
              <input placeholder="Slots (comma-sep)" value={docSlotsText} onChange={(e) => setDocSlotsText(e.target.value)} className="sm:col-span-2 px-3 py-2 rounded-lg border" />
              <textarea rows={3} placeholder="Biography" value={docForm.bio} onChange={(e) => setDocForm({ ...docForm, bio: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-lg border" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setDoctorModalOpen(false)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#102D46] text-white text-xs font-semibold">Save Doctor</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
