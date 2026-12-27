import { useEffect, useState } from 'react';
import { Save, Mail, CheckCircle2, AlertCircle } from 'lucide-react';
import { hmsApi } from '../../../services/hmsApi';

interface Props {
  token: string;
  role: string;
  notify: (msg: string) => void;
}

// HMS Hospital Settings module for updating contact info, booking rules, and Maya behavior prompts.
export default function SettingsModule({ token, role, notify }: Props) {
  const [form, setForm] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hmsApi.getSettings(token).then(setForm).catch(() => {});
  }, [token]);

  if (!form) return <div className="p-8 text-center text-sm text-slate-500">Loading settings...</div>;

  const isSuperAdmin = role === 'super_admin';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await hmsApi.updateSettings(token, {
        hospital_name: form.hospital_name,
        logo_url: form.logo_url,
        address: form.address,
        phone: form.phone,
        emergency_phone: form.emergency_phone,
        email: form.email,
        operating_hours: form.operating_hours,
        cancellation_hours_notice: Number(form.cancellation_hours_notice),
        max_bookings_per_day: Number(form.max_bookings_per_day),
      });
      notify('Hospital settings updated');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-5">
        <h3 className="font-editorial text-xl font-semibold text-[#102D46]">Hospital Settings</h3>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="block text-xs font-semibold mb-1">Hospital Name</label>
            <input disabled={!isSuperAdmin} value={form.hospital_name} onChange={(e) => setForm({ ...form, hospital_name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Contact Email</label>
            <input disabled={!isSuperAdmin} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Main Phone</label>
            <input disabled={!isSuperAdmin} value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Emergency Helpline</label>
            <input disabled={!isSuperAdmin} value={form.emergency_phone} onChange={(e) => setForm({ ...form, emergency_phone: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-50" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Address</label>
            <input disabled={!isSuperAdmin} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-50" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Operating Hours</label>
            <input disabled={!isSuperAdmin} value={form.operating_hours} onChange={(e) => setForm({ ...form, operating_hours: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Cancellation Notice (hours)</label>
            <input type="number" disabled={!isSuperAdmin} value={form.cancellation_hours_notice} onChange={(e) => setForm({ ...form, cancellation_hours_notice: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Max Bookings Per Day</label>
            <input type="number" disabled={!isSuperAdmin} value={form.max_bookings_per_day} onChange={(e) => setForm({ ...form, max_bookings_per_day: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 disabled:bg-slate-50" />
          </div>
        </div>
        {isSuperAdmin ? (
          <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Settings'}
          </button>
        ) : (
          <p className="text-xs text-slate-500">Only SUPER ADMIN users can modify hospital settings.</p>
        )}
      </form>

      {/* Safe Email Status */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3">
        <h3 className="font-semibold text-[#102D46] flex items-center gap-2">
          <Mail className="w-4 h-4 text-[#1769AA]" /> Email Integration Status (Read-Only)
        </h3>
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border">
            <span className="text-slate-500 block">Email Mode</span>
            <strong className="uppercase">{form.email_status?.email_mode}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border">
            <span className="text-slate-500 block">Resend OTP Service</span>
            {form.email_status?.resend_configured ? (
              <strong className="text-emerald-700 inline-flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> Configured</strong>
            ) : (
              <strong className="text-amber-700 inline-flex items-center gap-1"><AlertCircle className="w-3.5 h-3.5" /> Missing API Key</strong>
            )}
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border">
            <span className="text-slate-500 block">Sender Address</span>
            <strong className="truncate block">{form.email_status?.email_from}</strong>
          </div>
        </div>
        <p className="text-[11px] text-slate-500">Secret API keys remain strictly in backend environment variables and are never exposed here.</p>
      </div>
    </div>
  );
}
