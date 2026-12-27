import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Plus, AlertCircle, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import SEOHead from '../../components/seo/SEOHead';

// Role-aware HMS staff & admin login page (/admin/login) storing JWT and role in sessionStorage.
export default function AdminLoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res: any = await api.adminLogin(username, password);
      sessionStorage.setItem('citycare_admin_token', res.access_token);
      sessionStorage.setItem('citycare_admin_user', res.username);
      sessionStorage.setItem('citycare_admin_role', res.role || 'super_admin');
      sessionStorage.setItem('citycare_admin_name', res.full_name || res.username);
      navigate('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[82vh] flex items-center justify-center bg-[#F4F7FA] px-4 py-12">
      <SEOHead
        title="Staff &amp; Admin Login | CityCare Hospital"
        description="Restricted administrative login for CityCare Hospital."
        canonicalPath="/admin/login"
        noindex
      />
      <div className="w-full max-w-md bg-white rounded-2xl shadow-[0_20px_60px_rgba(16,45,70,0.08)] border border-slate-200 overflow-hidden">
        <div className="bg-[#102D46] text-white px-8 py-7">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#1769AA] flex items-center justify-center">
              <Plus className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div>
              <h1 className="font-editorial text-xl font-semibold">CityCare HMS Admin</h1>
              <p className="text-xs text-sky-200">Hospital Management &amp; Operations Portal</p>
            </div>
          </div>
        </div>

        <div className="p-8">
          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">Username</label>
              <input
                required
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter staff username"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">Password</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#1769AA] focus:ring-2 focus:ring-[#1769AA]/15"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              <Lock className="w-4 h-4" />
              {loading ? 'Signing in...' : 'Sign In to HMS'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 flex items-center gap-2 text-[11px] text-slate-500">
            <ShieldCheck className="w-4 h-4 text-[#1769AA] shrink-0" />
            <span>Role-based access control enforced on all hospital APIs.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
