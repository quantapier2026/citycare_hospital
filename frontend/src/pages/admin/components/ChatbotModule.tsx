import { useCallback, useEffect, useState } from 'react';
import { Bot, Plus, Trash2, Save } from 'lucide-react';
import { hmsApi } from '../../../services/hmsApi';

// HMS AI Receptionist (Maya) management module for toggling chatbot availability, viewing stats, and FAQ CRUD.
export default function ChatbotModule({ token, notify }: { token: string; notify: (m: string) => void }) {
  const [stats, setStats] = useState<any>(null);
  const [config, setConfig] = useState({
    chatbot_enabled: true,
    chatbot_welcome_message: '',
    chatbot_behavior_note: '',
  });
  const [faqs, setFaqs] = useState<any[]>([]);
  const [faqForm, setFaqForm] = useState({ question: '', answer: '', category: 'General' });

  const load = useCallback(() => {
    hmsApi.getChatbotStats(token).then(setStats).catch(() => {});
    hmsApi.getChatbotConfig(token).then(setConfig).catch(() => {});
    hmsApi.getFaqs(token).then(setFaqs).catch(() => {});
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const saveConfig = async () => {
    try {
      await hmsApi.updateChatbotConfig(token, config);
      notify('AI Receptionist settings saved');
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const addFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await hmsApi.createFaq(token, { ...faqForm, is_active: true });
      setFaqForm({ question: '', answer: '', category: 'General' });
      notify('FAQ added');
      load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add FAQ');
    }
  };

  const removeFaq = async (id: number) => {
    await hmsApi.deleteFaq(token, id);
    notify('FAQ deleted');
    load();
  };

  return (
    <div className="space-y-6">
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Total Conversations</p>
            <p className="text-2xl font-bold text-[#102D46] mt-1">{stats.total_conversations}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Total Messages</p>
            <p className="text-2xl font-bold text-[#1769AA] mt-1">{stats.total_messages}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Chatbot Bookings</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">{stats.chatbot_bookings}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <p className="text-xs text-slate-500">Unresolved Queries</p>
            <p className="text-2xl font-bold text-amber-700 mt-1">{stats.unresolved_count}</p>
          </div>
        </div>
      )}

      {/* Config */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-[#102D46] flex items-center gap-2">
            <Bot className="w-5 h-5 text-[#1769AA]" /> Maya AI Receptionist Configuration
          </h3>
          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={config.chatbot_enabled}
              onChange={(e) => setConfig({ ...config, chatbot_enabled: e.target.checked })}
              className="w-4 h-4 rounded"
            />
            {config.chatbot_enabled ? 'Enabled' : 'Disabled'}
          </label>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Welcome Message</label>
          <textarea rows={2} value={config.chatbot_welcome_message} onChange={(e) => setConfig({ ...config, chatbot_welcome_message: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Behaviour Guardrail</label>
          <textarea rows={2} value={config.chatbot_behavior_note} onChange={(e) => setConfig({ ...config, chatbot_behavior_note: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
        </div>
        <button onClick={saveConfig} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#102D46] text-white text-xs font-semibold">
          <Save className="w-4 h-4" /> Save Configuration
        </button>
      </div>

      {/* FAQs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 space-y-4">
        <h3 className="font-semibold text-[#102D46]">Hospital FAQs ({faqs.length})</h3>
        <form onSubmit={addFaq} className="grid sm:grid-cols-12 gap-2.5">
          <input required placeholder="Question" value={faqForm.question} onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })} className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input required placeholder="Answer" value={faqForm.answer} onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })} className="sm:col-span-5 px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <input placeholder="Category" value={faqForm.category} onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs" />
          <button type="submit" className="sm:col-span-1 inline-flex items-center justify-center rounded-lg bg-[#1769AA] text-white p-2">
            <Plus className="w-4 h-4" />
          </button>
        </form>
        <div className="space-y-2.5">
          {faqs.map((f) => (
            <div key={f.id} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex justify-between gap-3 text-xs">
              <div>
                <span className="font-bold text-[#102D46]">{f.question}</span>
                <p className="text-slate-600 mt-0.5">{f.answer}</p>
              </div>
              <button onClick={() => removeFaq(f.id)} className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg h-fit">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
