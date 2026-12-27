import { useState } from 'react';
import { Plus, Pencil, Trash2, X, Building2 } from 'lucide-react';
import { api, type ApiDepartment, type ApiDoctor } from '../../../services/api';
import { hmsApi } from '../../../services/hmsApi';

interface Props {
  token: string;
  departments: ApiDepartment[];
  doctors: ApiDoctor[];
  reload: () => void;
  notify: (msg: string) => void;
}

// HMS Department CRUD module allowing admins to create, edit, or toggle medical departments.
export default function DepartmentsModule({ token, departments, doctors, reload, notify }: Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: '',
    tagline: '',
    description: '',
    image:
      'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=900&q=80',
    head_doctor: '',
    treatmentsText: '',
    is_active: true,
  });

  const openAdd = () => {
    setEditingId(null);
    setForm({
      name: '',
      tagline: '',
      description: '',
      image:
        'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=900&q=80',
      head_doctor: '',
      treatmentsText: '',
      is_active: true,
    });
    setModalOpen(true);
  };

  const openEdit = (d: ApiDepartment) => {
    setEditingId(d.id);
    setForm({
      name: d.name,
      tagline: d.tagline,
      description: d.description,
      image: d.image,
      head_doctor: d.head_doctor,
      treatmentsText: (d.treatments || []).join(', '),
      is_active: true,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      tagline: form.tagline,
      description: form.description,
      image: form.image,
      head_doctor: form.head_doctor,
      treatments: form.treatmentsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      is_active: form.is_active,
    };
    try {
      if (editingId) {
        await hmsApi.updateDepartment(token, editingId, payload);
        notify(`Updated ${payload.name}`);
      } else {
        await hmsApi.createDepartment(token, payload);
        notify(`Created ${payload.name}`);
      }
      setModalOpen(false);
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save department');
    }
  };

  const handleDelete = async (d: ApiDepartment) => {
    if (!window.confirm(`Delete or deactivate department "${d.name}"?`)) return;
    try {
      const res = await hmsApi.deleteDepartment(token, d.id);
      notify(res.action === 'deactivated' ? `${d.name} deactivated (linked records preserved)` : `${d.name} deleted`);
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const toggle = async (d: ApiDepartment) => {
    try {
      await api.toggleDepartment(token, d.id);
      notify(`Toggled ${d.name}`);
      reload();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Toggle failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between bg-white p-5 rounded-2xl border border-slate-200/80">
        <div>
          <h2 className="font-semibold text-[#102D46]">Hospital Departments ({departments.length})</h2>
          <p className="text-xs text-slate-500">Connected live to public Department pages &amp; Doctor Directory.</p>
        </div>
        <button
          onClick={openAdd}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold"
        >
          <Plus className="w-4 h-4" /> Add Department
        </button>
      </div>

      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-5">
        {departments.map((d) => {
          const docCount = doctors.filter((doc) => doc.department_id === d.id).length;
          return (
            <div key={d.id} className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs">
              <img src={d.image} alt={d.name} className="w-full h-36 object-cover bg-slate-100" />
              <div className="p-5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-[#102D46] flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#1769AA]" /> {d.name}
                  </h3>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#EAF4FA] text-[#1769AA]">
                    {docCount} doctors
                  </span>
                </div>
                <p className="text-xs text-slate-500">{d.tagline}</p>
                <p className="text-xs text-slate-600">Head: <strong>{d.head_doctor}</strong></p>
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => openEdit(d)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-[#EAF4FA] text-xs font-semibold text-[#102D46]"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>
                  <button
                    onClick={() => toggle(d)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                  >
                    Toggle Active
                  </button>
                  <button
                    onClick={() => handleDelete(d)}
                    className="ml-auto p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"
                    title="Delete or Deactivate"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#102D46]/50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex justify-between items-center">
              <h3 className="font-editorial text-xl font-semibold text-[#102D46]">
                {editingId ? 'Edit Department' : 'Add Department'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <input required placeholder="Department Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required placeholder="Tagline" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <textarea required rows={3} placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required placeholder="Head Doctor" value={form.head_doctor} onChange={(e) => setForm({ ...form, head_doctor: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required placeholder="Image URL" value={form.image} onChange={(e) => setForm({ ...form, image: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input placeholder="Treatments (comma-separated)" value={form.treatmentsText} onChange={(e) => setForm({ ...form, treatmentsText: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold">Cancel</button>
              <button type="submit" className="px-5 py-2 rounded-lg bg-[#102D46] text-white text-xs font-semibold">Save Department</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
