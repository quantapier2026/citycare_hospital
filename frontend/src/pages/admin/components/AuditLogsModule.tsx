import { useState } from 'react';
import { ShieldCheck, Search } from 'lucide-react';

// HMS Append-Only Audit Trail viewer displaying timestamped staff actions and roles.
export default function AuditLogsModule({ logs }: { logs: any[] }) {
  const [filter, setFilter] = useState('');
  const filtered = logs.filter(
    (l) =>
      !filter.trim() ||
      l.action?.toLowerCase().includes(filter.toLowerCase()) ||
      l.admin_username?.toLowerCase().includes(filter.toLowerCase()) ||
      l.target_type?.toLowerCase().includes(filter.toLowerCase()) ||
      l.details?.toLowerCase().includes(filter.toLowerCase())
  );

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <ShieldCheck className="w-4 h-4 text-[#1769AA]" />
          <span>Append-only audit trail — records cannot be modified or deleted by administrators.</span>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter logs..."
            className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs outline-none"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b text-slate-500 uppercase">
            <tr>
              <th className="py-3 px-4">Timestamp</th>
              <th className="py-3 px-4">User</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Target</th>
              <th className="py-3 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">
                  {new Date(l.created_at).toLocaleString()}
                </td>
                <td className="py-2.5 px-4 font-semibold text-[#102D46]">{l.admin_username}</td>
                <td className="py-2.5 px-4 uppercase text-[10px] font-bold text-[#1769AA]">
                  {l.user_role || 'admin'}
                </td>
                <td className="py-2.5 px-4 font-mono font-semibold">{l.action}</td>
                <td className="py-2.5 px-4">
                  {l.target_type}:{l.target_id}
                </td>
                <td className="py-2.5 px-4 text-slate-600">{l.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
