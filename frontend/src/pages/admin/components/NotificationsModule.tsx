import { useCallback, useEffect, useState } from 'react';
import { Bell, RefreshCw, Send, Megaphone } from 'lucide-react';
import { hmsApi } from '../../../services/hmsApi';

// HMS Notifications & Broadcast module for email delivery logs, retries, reminder triggers, and portal broadcasts.
export default function NotificationsModule({ token, notify }: { token: string; notify: (m: string) => void }) {
  const [rows, setRows] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    hmsApi.getNotifications(token).then(setRows).catch(() => {});
    hmsApi.getNotificationSettings(token).then(setSettings).catch(() => {});
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const sendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await hmsApi.broadcastAnnouncement(token, title, message);
      notify(`Announcement sent in-portal to ${res.sent_in_portal} active patient(s)`);
      setTitle('');
      setMessage('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Broadcast failed');
    } finally {
      setSending(false);
    }
  };

  const retry = async (id: number) => {
    try {
      const res = await hmsApi.retryNotification(token, id);
      notify(`Retry status: ${res.status}`);
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Retry failed');
    }
  };

  const triggerReminders = async () => {
    try {
      const res = await hmsApi.runReminders(token);
      notify(`Reminders processed: ${res.sent} sent`);
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to run reminders');
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    await hmsApi.updateNotificationSettings(token, settings);
    notify('Notification preferences saved');
  };

  return (
    <div className="space-y-6">
      {/* Broadcast Announcement */}
      <form onSubmit={sendBroadcast} className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3">
        <h3 className="font-semibold text-[#102D46] flex items-center gap-2">
          <Megaphone className="w-5 h-5 text-[#1769AA]" /> Broadcast Hospital Announcement
        </h3>
        <input required placeholder="Announcement title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm" />
        <textarea required rows={2} placeholder="Message delivered to active patients inside the Patient Portal..." value={message} onChange={(e) => setMessage(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm" />
        <button type="submit" disabled={sending} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold">
          <Send className="w-3.5 h-3.5" /> {sending ? 'Sending...' : 'Send Announcement'}
        </button>
      </form>

      {/* Notification Settings */}
      {settings && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-[#102D46] flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#1769AA]" /> Email Notification Preferences
            </h3>
            <button onClick={triggerReminders} className="px-3.5 py-1.5 rounded-lg bg-[#EAF4FA] text-[#102D46] text-xs font-semibold hover:bg-[#1769AA] hover:text-white transition-colors">
              Run Due Reminders Now
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 text-xs">
            <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 border">
              <input type="checkbox" checked={settings.confirmations_enabled} onChange={(e) => setSettings({ ...settings, confirmations_enabled: e.target.checked })} />
              Booking confirmations
            </label>
            <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 border">
              <input type="checkbox" checked={settings.cancellations_enabled} onChange={(e) => setSettings({ ...settings, cancellations_enabled: e.target.checked })} />
              Cancellation emails
            </label>
            <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 border">
              <input type="checkbox" checked={settings.reminders_enabled} onChange={(e) => setSettings({ ...settings, reminders_enabled: e.target.checked })} />
              Automated reminders
            </label>
          </div>
          <button onClick={saveSettings} className="px-4 py-2 rounded-xl bg-[#102D46] text-white text-xs font-semibold">
            Save Preferences
          </button>
        </div>
      )}

      {/* Delivery History */}
      <div className="bg-white rounded-2xl border border-slate-200/80 overflow-x-auto">
        <div className="p-4 border-b border-slate-200">
          <h3 className="font-semibold text-sm text-[#102D46]">Email Delivery History ({rows.length})</h3>
        </div>
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b text-slate-500 uppercase">
            <tr>
              <th className="py-2.5 px-4">Type</th>
              <th className="py-2.5 px-4">Recipient</th>
              <th className="py-2.5 px-4">Subject</th>
              <th className="py-2.5 px-4">Status</th>
              <th className="py-2.5 px-4">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="py-2.5 px-4 font-semibold uppercase">{r.notification_type}</td>
                <td className="py-2.5 px-4">{r.recipient_email}</td>
                <td className="py-2.5 px-4 max-w-xs truncate">{r.subject}</td>
                <td className="py-2.5 px-4">
                  <span className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${r.status === 'failed' ? 'bg-rose-50 text-rose-700' : r.status === 'sent' ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'}`}>
                    {r.status}
                  </span>
                </td>
                <td className="py-2.5 px-4">
                  {r.status === 'failed' && (
                    <button onClick={() => retry(r.id)} className="inline-flex items-center gap-1 text-[#1769AA] font-semibold hover:underline">
                      <RefreshCw className="w-3 h-3" /> Retry
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
