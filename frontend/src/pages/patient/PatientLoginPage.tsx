import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ShieldCheck,
  Lock,
  Mail,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Eye,
  EyeOff,
} from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { patientApi } from '../../services/api';

type Mode = 'login' | 'forgot' | 'reset';

// Patient Portal authentication page (/portal/login) supporting email/mobile sign-in,
// forgot/reset password flows, and automatic redirect to OTP verification if unverified.
export default function PatientLoginPage() {
  const { patient, login } = usePatientAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState<Mode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (patient) {
    return <Navigate to="/portal/dashboard" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      await login(identifier.trim(), password);
      navigate('/portal/dashboard', { replace: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in';
      if (msg.startsWith('EMAIL_NOT_VERIFIED:')) {
        const pendingEmail = msg.slice('EMAIL_NOT_VERIFIED:'.length).trim();
        navigate(`/portal/verify-email?email=${encodeURIComponent(pendingEmail)}`, {
          state: {
            email: pendingEmail,
            emailSent: false,
            error:
              'Your email address is not verified yet. Enter the 6-digit OTP or click Resend OTP below.',
          },
        });
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    setLoading(true);
    try {
      const res = await patientApi.forgotPassword(forgotEmail.trim());
      if (res.dev_reset_token) {
        setResetToken(res.dev_reset_token);
        setSuccess(
          'Demo mode: A password reset token was generated and pre-filled below. Set your new password to complete the reset.'
        );
        setMode('reset');
      } else {
        setSuccess(res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process request');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await patientApi.resetPassword(resetToken.trim(), newPassword, confirmPassword);
      setSuccess(res.message);
      setMode('login');
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setResetToken('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = () => {
    setIdentifier('ananya.demo@citycare.demo');
    setPassword('PatientDemo@2026');
    setError(null);
    setMode('login');
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#F7FAFC] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-5xl grid lg:grid-cols-12 rounded-2xl overflow-hidden bg-white shadow-[0_20px_60px_rgba(16,45,70,0.10)] border border-slate-200/80">
        {/* Left Editorial Panel */}
        <div className="lg:col-span-5 bg-[#102D46] text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-sky-200 text-xs font-medium mb-6">
              <ShieldCheck className="w-3.5 h-3.5" />
              Secure Patient Access
            </span>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold leading-tight mb-4">
              Your Care, Organized in One Place.
            </h1>
            <p className="text-slate-300 text-sm leading-relaxed">
              Manage appointments, review your visit history, reschedule with live doctor
              availability, and receive timely reminders from CityCare Hospital.
            </p>
          </div>

          <div className="relative z-10 mt-8 pt-6 border-t border-white/15 space-y-3">
            <div className="p-4 rounded-xl bg-white/8 border border-white/10 text-xs">
              <div className="font-semibold text-sky-200 uppercase tracking-wider mb-1">
                Demo Patient Account
              </div>
              <p className="text-slate-200">
                Email: <span className="font-mono">ananya.demo@citycare.demo</span>
              </p>
              <p className="text-slate-200">
                Password: <span className="font-mono">PatientDemo@2026</span>
              </p>
              <button
                type="button"
                onClick={fillDemo}
                className="mt-2.5 text-sky-300 hover:text-white font-semibold underline underline-offset-4 transition-colors"
              >
                Auto-fill demo credentials
              </button>
            </div>
            <p className="text-[11px] text-slate-400">
              Demonstration environment using fictional data only. Do not enter real medical records.
            </p>
          </div>
        </div>

        {/* Right Form Panel */}
        <motion.div
          key={mode}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="lg:col-span-7 p-8 sm:p-10 lg:p-12 flex flex-col justify-center"
        >
          <div className="mb-7">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#1769AA] mb-1">
              CityCare Patient Portal
            </p>
            <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46]">
              {mode === 'login' && 'Sign in to your account'}
              {mode === 'forgot' && 'Forgot your password?'}
              {mode === 'reset' && 'Set a new password'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {mode === 'login' && 'Use your registered email address or 10-digit mobile number.'}
              {mode === 'forgot' && 'Enter your email address to receive a password reset token.'}
              {mode === 'reset' && 'Enter the reset token and choose a strong new password.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div role="status" aria-live="polite" className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{success}</span>
            </div>
          )}

          {mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label htmlFor="portal-login-identifier" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Email Address or Mobile Number
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="portal-login-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="you@example.com or 9876543210"
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="portal-login-password" className="text-xs font-semibold text-[#172B3A]">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError(null);
                      setSuccess(null);
                    }}
                    className="text-xs font-medium text-[#1769AA] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="portal-login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full pl-10 pr-10 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 p-1.5"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {loading ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div>
                <label htmlFor="portal-forgot-email" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Registered Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="portal-forgot-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {loading ? 'Sending...' : 'Request Reset Token'}
              </button>
              <div className="flex items-center justify-between text-xs pt-2">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="text-slate-600 hover:text-[#102D46] font-medium"
                >
                  Back to Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setMode('reset')}
                  className="text-[#1769AA] hover:underline font-medium"
                >
                  Already have a token?
                </button>
              </div>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label htmlFor="portal-reset-token" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Reset Token
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    id="portal-reset-token"
                    type="text"
                    required
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm font-mono min-h-[44px]"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="portal-reset-new-pw" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                    New Password
                  </label>
                  <input
                    id="portal-reset-new-pw"
                    type="password"
                    required
                    autoComplete="new-password"
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 8 chars, letters & numbers"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                  />
                </div>
                <div>
                  <label htmlFor="portal-reset-confirm-pw" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    id="portal-reset-confirm-pw"
                    type="password"
                    required
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full px-5 py-3 rounded-lg bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
              >
                {loading ? 'Updating Password...' : 'Update Password'}
              </button>
              <button
                type="button"
                onClick={() => setMode('login')}
                className="w-full text-center text-xs text-slate-600 hover:text-[#102D46] font-medium pt-1"
              >
                Back to Sign In
              </button>
            </form>
          )}

          <div className="mt-7 pt-6 border-t border-slate-200 text-sm text-slate-600 text-center">
            New to CityCare Hospital?{' '}
            <Link to="/portal/register" className="text-[#1769AA] font-semibold hover:underline">
              Create a Patient Account
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
