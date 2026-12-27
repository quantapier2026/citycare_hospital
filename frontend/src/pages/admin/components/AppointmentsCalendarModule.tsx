import { useState } from 'react';
import {
  Download,
  Search,
  Calendar as CalendarIcon,
  List,
  CalendarClock,
  X,
} from 'lucide-react';
import { api, type ApiAppointment, type ApiDepartment, type ApiDoctor } from '../../../services/api';
import { hmsApi } from '../../../services/hmsApi';

interface Props {
  token: string;
  appointments: ApiAppointment[];
  doctors: ApiDoctor[];
  departments: ApiDepartment[];
  search: string;
  setSearch: (v: string) => void;
  statusFilter: string;
  setStatusFilter: (v: string) => void;
  deptFilter: string;
  setDeptFilter: (v: string) => void;
  reload: () => void;
  notify: (msg: string) => void;
}

const STATUS_BADGE: Record<string, string> = {
  confirmed: 'bg-sky-50 text-[#1769AA] border-sky-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  cancelled: 'bg-rose-50 text-rose-700 border-rose-200',
};

// HMS Appointments Table & Day/Week/Month Calendar module with rescheduling and CSV export.
export default function AppointmentsCalendarModule({
  token,
  appointments,
  doctors,
  departments,
  search,
  setSearch,
  statusFilter,
  setStatusFilter,
  deptFilter,
  setDeptFilter,
  reload,
  notify,
}: Props) {
  const [view, setView] = useState<'table' | 'calendar'>('table');
  const [calMode, setCalMode] = useState<'day' | 'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [reschedTarget, setReschedTarget] = useState<ApiAppointment | null>(null);
  const [newDate, setNewDate] = useState('');
  const [newSlot, setNewSlot] = useState('');
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);

  const updateStatus = async (id: string, status: string) => {
    try {
      await api.updateAppointmentStatus(token, id, status);
      notify(`Appointment ${id} marked ${status}`);
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const openReschedule = (a: ApiAppointment) => {
    setReschedTarget(a);
    setNewDate(a.appointment_date);
    setNewSlot('');
    api
      .getAvailableSlots(a.doctor_id, a.appointment_date)
      .then((r) => setAvailableSlots(r.available_slots))
      .catch(() => setAvailableSlots([]));
  };

  const handleDateChange = (d: string) => {
    setNewDate(d);
    setNewSlot('');
    if (!reschedTarget) return;
    api
      .getAvailableSlots(reschedTarget.doctor_id, d)
      .then((r) => setAvailableSlots(r.available_slots))
      .catch(() => setAvailableSlots([]));
  };

  const submitReschedule = async () => {
    if (!reschedTarget || !newDate || !newSlot) return;
    try {
      await hmsApi.rescheduleAppointment(token, reschedTarget.id, newDate, newSlot);
      notify(`Rescheduled ${reschedTarget.id} to ${newDate} ${newSlot}`);
      setReschedTarget(null);
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reschedule failed');
    }
  };

  // Calendar grouping
  const calendarDates: string[] = [];
  const base = new Date(`${anchorDate}T00:00:00`);
  if (calMode === 'day') {
    calendarDates.push(anchorDate);
  } else if (calMode === 'week') {
    for (let i = 0; i < 7; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      calendarDates.push(d.toISOString().split('T')[0]);
    }
  } else {
    const year = base.getFullYear();
    const month = base.getMonth();
    const days = new Date(year, month + 1, 0).getDate();
    for (let i = 1; i <= days; i++) {
      const d = new Date(year, month, i);
      calendarDates.push(d.toISOString().split('T')[0]);
    }
  }

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, patient, email, phone..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs outline-none focus:border-[#1769AA]"
          />
        </div>
        <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
          <option value="all">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-300 text-xs bg-white">
          <option value="all">All Statuses</option>
          <option value="confirmed">Confirmed</option>
          <option value="pending">Pending</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <div className="flex items-center bg-slate-100 p-1 rounded-xl">
          <button onClick={() => setView('table')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${view === 'table' ? 'bg-white shadow-xs text-[#102D46]' : 'text-slate-600'}`}>
            <List className="w-3.5 h-3.5" /> Table
          </button>
          <button onClick={() => setView('calendar')} className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 ${view === 'calendar' ? 'bg-white shadow-xs text-[#102D46]' : 'text-slate-600'}`}>
            <CalendarIcon className="w-3.5 h-3.5" /> Calendar
          </button>
        </div>
        <button
          onClick={() => api.exportAppointmentsCsv(token).catch(() => notify('Export failed'))}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold"
        >
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
      </div>

      {view === 'table' ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b text-slate-500 uppercase">
              <tr>
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Doctor &amp; Dept</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {appointments.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-semibold text-[#102D46]">{a.id}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#172B3A]">{a.patient_name}</div>
                    <div className="text-slate-500">{a.phone}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#102D46]">{a.doctor_name}</div>
                    <div className="text-slate-500">{a.department_name}</div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    {a.appointment_date} • {a.appointment_time}
                  </td>
                  <td className="py-3 px-4 uppercase text-[10px] font-semibold text-slate-500">
                    {a.booking_source || 'website'}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${STATUS_BADGE[a.status] || 'bg-slate-100'}`}>
                      {a.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                    {a.status !== 'cancelled' && (
                      <button onClick={() => openReschedule(a)} className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 hover:bg-[#EAF4FA] text-[11px] font-semibold">
                        <CalendarClock className="w-3 h-3" /> Reschedule
                      </button>
                    )}
                    <select
                      value={a.status}
                      onChange={(e) => updateStatus(a.id, e.target.value)}
                      className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] bg-white"
                    >
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {appointments.length === 0 && (
            <div className="p-10 text-center text-sm text-slate-500">No appointments found.</div>
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {(['day', 'week', 'month'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setCalMode(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${calMode === m ? 'bg-[#102D46] text-white' : 'bg-slate-100 text-slate-600'}`}
                >
                  {m}
                </button>
              ))}
            </div>
            <input type="date" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs" />
          </div>

          <div className={`grid gap-3 ${calMode === 'day' ? 'grid-cols-1' : calMode === 'week' ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7' : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-7'}`}>
            {calendarDates.map((d) => {
              const dayAppts = appointments.filter((a) => a.appointment_date === d);
              return (
                <div key={d} className="rounded-xl border border-slate-200 bg-slate-50/50 p-2.5 min-h-[110px]">
                  <div className="text-[11px] font-bold text-[#102D46] mb-2 flex justify-between">
                    <span>{d.slice(5)}</span>
                    {dayAppts.length > 0 && <span className="text-[#1769AA]">{dayAppts.length}</span>}
                  </div>
                  <div className="space-y-1.5">
                    {dayAppts.map((a) => (
                      <div key={a.id} className={`p-1.5 rounded-lg border text-[10px] ${STATUS_BADGE[a.status] || 'bg-white'}`}>
                        <div className="font-bold truncate">{a.appointment_time}</div>
                        <div className="truncate">{a.patient_name}</div>
                        <div className="truncate opacity-75">{doctors.find((doc) => doc.id === a.doctor_id)?.name || ''}</div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {reschedTarget && (
        <div className="fixed inset-0 z-50 bg-[#102D46]/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-editorial text-xl font-semibold text-[#102D46]">Reschedule Appointment</h3>
                <p className="text-xs text-slate-500">{reschedTarget.id} • {reschedTarget.patient_name}</p>
              </div>
              <button onClick={() => setReschedTarget(null)}><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">New Date</label>
              <input type="date" value={newDate} onChange={(e) => handleDateChange(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">Available Slots</label>
              {availableSlots.length === 0 ? (
                <p className="text-xs text-amber-700 bg-amber-50 p-2.5 rounded-lg">No slots open on this date.</p>
              ) : (
                <div className="grid grid-cols-3 gap-2">
                  {availableSlots.map((s) => (
                    <button
                      key={s}
                      onClick={() => setNewSlot(s)}
                      className={`py-2 rounded-lg text-xs font-semibold border ${newSlot === s ? 'bg-[#102D46] text-white border-[#102D46]' : 'border-slate-300'}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setReschedTarget(null)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
              <button disabled={!newSlot} onClick={submitReschedule} className="px-4 py-2 rounded-lg bg-[#102D46] disabled:opacity-40 text-white text-xs font-semibold">Confirm</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
