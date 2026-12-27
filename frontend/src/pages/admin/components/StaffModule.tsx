import { useCallback, useEffect, useState } from 'react';
import { Plus, KeyRound, Shield, X } from 'lucide-react';
import { hmsApi } from '../../../services/hmsApi';

interface Props {
  token: string;
  role: string;
  notify: (msg: string) => void;
}

// HMS Staff & Roles management module (super_admin only) for creating staff accounts and resetting passwords.
export default function StaffModule({ token, role, notify }: Props) {
  const [staff, setStaff] = useState<any[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [resetTarget, setResetTarget] = useState<any>(null);
  const [newPassword, setNewPassword] = useState('');
  const [form, setForm] = useState({
    username: '',
    full_name: '',
    email: '',
    role: 'receptionist',
    password: '',
  });

  const load = useCallback(() => {
    if (role !== 'super_admin') return;
    hmsApi.getStaff(token).then(setStaff).catch(() => setStaff([]));
  }, [token, role]);

  useEffect(() => {
    load();
  }, [load]);

  if (role !== 'super_admin') {
    return (
      <div className="bg-white rounded-2xl border border-amber-200 p-8 text-center">
        <Shield className="w-8 h-8 text-amber-600 mx-auto mb-2" />
        <p className="font-semibold text-[#102D46]">Super Admin Access Required</p>
        <p className="text-xs text-slate-500 mt-1">
          Only SUPER ADMIN accounts can manage staff users, roles, and permissions.
        </p>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await hmsApi.createStaff(token, form);
      notify(`Created staff account ${form.username}`);
      setModalOpen(false);
      setForm({ username: '', full_name: '', email: '', role: 'receptionist', password: '' });
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create staff');
    }
  };

  const toggleActive = async (s: any) => {
    try {
      await hmsApi.updateStaff(token, s.id, {
        full_name: s.full_name,
        email: s.email,
        role: s.role,
        doctor_id: s.doctor_id,
        is_active: !s.is_active,
      });
      notify(`Updated ${s.username}`);
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const submitReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await hmsApi.resetStaffPassword(token, resetTarget.id, newPassword);
      notify(`Password reset for ${resetTarget.username}`);
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-[#102D46]">Staff &amp; Admin Accounts</h2>
          <p className="text-xs text-slate-500">RBAC roles enforced server-side on every endpoint.</p>
        </div>
        <button
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" /> Add Staff
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              <th className="py-3 px-4">Username</th>
              <th className="py-3 px-4">Full Name</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="py-3 px-4 font-mono text-xs font-semibold">{s.username}</td>
                <td className="py-3 px-4">{s.full_name}</td>
                <td className="py-3 px-4">
                  <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-[#EAF4FA] text-[#1769AA]">
                    {s.role.replace('_', ' ')}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${s.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                    {s.is_active ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="py-3 px-4 text-right space-x-2">
                  <button onClick={() => setResetTarget(s)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold">
                    <KeyRound className="w-3 h-3" /> Reset PW
                  </button>
                  <button onClick={() => toggleActive(s)} className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold">
                    {s.is_active ? 'Deactivate' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#102D46]/50 flex items-center justify-center p-4">
          <form onSubmit={handleCreate} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-editorial text-xl font-semibold text-[#102D46]">Add Staff Account</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-5 h-5" /></button>
            </div>
            <input required placeholder="Username" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input type="email" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
              <option value="receptionist">Receptionist</option>
              <option value="hospital_admin">Hospital Admin</option>
              <option value="doctor">Doctor</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <input required minLength={8} type="password" placeholder="Temporary password (min 8 chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#102D46] text-white text-xs font-semibold">Create</button>
            </div>
          </form>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-[#102D46]/50 flex items-center justify-center p-4">
          <form onSubmit={submitReset} className="bg-white rounded-2xl max-w-sm w-full p-6 space-y-4">
            <h3 className="font-semibold text-[#102D46]">Reset Password: {resetTarget.username}</h3>
            <input required minLength={8} type="password" placeholder="New password (min 8 chars)" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetTarget(null)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#102D46] text-white text-xs font-semibold">Reset</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
