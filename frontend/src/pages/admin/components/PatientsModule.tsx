import { useCallback, useEffect, useState } from 'react';
import {
  Search,
  CheckCircle2,
  XCircle,
  Eye,
  X,
  UserCheck,
  UserX,
} from 'lucide-react';
import { hmsApi } from '../../../services/hmsApi';

interface Props {
  token: string;
  role: string;
  notify: (msg: string) => void;
}

// HMS Patient Management module with search, status filtering, detail drawer, and account toggle.
export default function PatientsModule({ token, role, notify }: Props) {
  const [patients, setPatients] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verifiedFilter, setVerifiedFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any>(null);

  const load = useCallback(() => {
    setLoading(true);
    hmsApi
      .getPatients(token, { search, status: statusFilter, verified: verifiedFilter, page, limit: 15 })
      .then((res) => {
        setPatients(res.items || []);
        setTotal(res.total || 0);
      })
      .catch(() => setPatients([]))
      .finally(() => setLoading(false));
  }, [token, search, statusFilter, verifiedFilter, page]);

  useEffect(() => {
    load();
  }, [load]);

  const openProfile = async (id: string) => {
    try {
      const detail = await hmsApi.getPatientDetail(token, id);
      setSelected(detail);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load patient profile');
    }
  };

  const toggleActive = async (p: any) => {
    try {
      await hmsApi.setPatientStatus(token, p.id, !p.is_active);
      notify(`${p.full_name} ${!p.is_active ? 'activated' : 'deactivated'}`);
      load();
      if (selected?.id === p.id) openProfile(p.id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Permission denied');
    }
  };

  const canManageStatus = role === 'super_admin' || role === 'hospital_admin';
  const totalPages = Math.max(1, Math.ceil(total / 15));

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-wrap gap-3 items-center justify-between">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by name, email, phone, or Patient ID..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:border-[#1769AA] outline-none"
          />
        </div>
        <select
          value={verifiedFilter}
          onChange={(e) => {
            setVerifiedFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-white"
        >
          <option value="all">All Verification</option>
          <option value="verified">Email Verified</option>
          <option value="unverified">Unverified</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium bg-white"
        >
          <option value="all">All Accounts</option>
          <option value="active">Active</option>
          <option value="inactive">Deactivated</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden">
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Loading patients...</div>
        ) : patients.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">No patients match your filter.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3 px-4">Patient ID</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Email Verified</th>
                  <th className="py-3 px-4">Visits</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-[#102D46]">{p.id}</td>
                    <td className="py-3 px-4 font-medium text-[#172B3A]">{p.full_name}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{p.email}</div>
                      <div className="text-slate-400">{p.phone}</div>
                    </td>
                    <td className="py-3 px-4">
                      {p.email_verified ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                          <XCircle className="w-3 h-3" /> Pending
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs font-semibold text-[#102D46]">{p.appointment_count}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                          p.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {p.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openProfile(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-[#EAF4FA] text-xs font-semibold text-[#102D46]"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                      {canManageStatus && (
                        <button
                          type="button"
                          onClick={() => toggleActive(p)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
                            p.is_active
                              ? 'border-rose-200 text-rose-700 hover:bg-rose-50'
                              : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                          }`}
                        >
                          {p.is_active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                          {p.is_active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span>Total: {total} patients</span>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage((x) => x - 1)}
              className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40"
            >
              Prev
            </button>
            <span>
              Page {page} of {totalPages}
            </span>
            <button
              disabled={page >= totalPages}
              onClick={() => setPage((x) => x + 1)}
              className="px-3 py-1 rounded-lg border border-slate-300 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Patient Profile Drawer */}
      {selected && (
        <div className="fixed inset-0 z-50 bg-[#102D46]/45 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full overflow-y-auto p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="text-[11px] font-mono text-[#1769AA]">{selected.id}</p>
                <h2 className="font-editorial text-2xl font-semibold text-[#102D46]">
                  {selected.full_name}
                </h2>
              </div>
              <button onClick={() => setSelected(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-4 rounded-xl border border-slate-200">
              <div>
                <span className="text-slate-500 block">Email</span>
                <strong className="text-[#102D46]">{selected.email}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Mobile</span>
                <strong className="text-[#102D46]">{selected.phone}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Registered</span>
                <strong className="text-[#102D46]">{String(selected.created_at).slice(0, 10)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Verification</span>
                <strong className={selected.email_verified ? 'text-emerald-700' : 'text-amber-700'}>
                  {selected.email_verified ? 'Email Verified' : 'Email Pending'}
                </strong>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-sm text-[#102D46] mb-3">
                Appointment History ({selected.appointments?.length || 0})
              </h3>
              {(!selected.appointments || selected.appointments.length === 0) ? (
                <p className="text-xs text-slate-500">No appointments linked to this patient yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {selected.appointments.map((a: any) => (
                    <div key={a.id} className="p-3 rounded-xl border border-slate-200 text-xs flex justify-between gap-3">
                      <div>
                        <div className="font-semibold text-[#102D46]">{a.doctor_name}</div>
                        <div className="text-slate-500">{a.department_name}</div>
                        <div className="text-slate-600 mt-1">
                          {a.appointment_date} • {a.appointment_time}
                        </div>
                      </div>
                      <span className="uppercase text-[10px] font-bold h-fit px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                        {a.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
