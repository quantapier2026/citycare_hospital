import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { AlertCircle, ArrowRight, ShieldCheck, UserPlus } from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';

// Patient Portal registration page (/portal/register) creating a pending patient account
// and redirecting to /portal/verify-email for 6-digit Resend Email OTP verification.
export default function PatientRegisterPage() {
  const { patient, register } = usePatientAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (patient) {
    return <Navigate to="/portal/dashboard" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must be at least 8 characters and include both letters and numbers.');
      return;
    }
    setLoading(true);
    try {
      const res = await register({
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        date_of_birth: dateOfBirth,
        gender,
        password,
        confirm_password: confirmPassword,
      });
      navigate(`/portal/verify-email?email=${encodeURIComponent(res.email)}`, {
        replace: true,
        state: {
          email: res.email,
          cooldown: res.resend_cooldown_seconds,
          emailSent: res.email_sent,
          message: res.message,
          error: res.error || null,
        },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#F7FAFC] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-5xl grid lg:grid-cols-12 rounded-2xl overflow-hidden bg-white shadow-[0_20px_60px_rgba(16,45,70,0.10)] border border-slate-200/80">
        {/* Left Info Panel */}
        <div className="lg:col-span-4 bg-[#102D46] text-white p-8 sm:p-10 flex flex-col justify-between">
          <div>
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-sky-200 text-xs font-medium mb-6">
              <UserPlus className="w-3.5 h-3.5" />
              New Patient Registration
            </span>
            <h1 className="font-editorial text-3xl font-semibold leading-tight mb-4">
              Create Your Patient Portal Account
            </h1>
            <ul className="space-y-3 text-sm text-slate-300 mt-6">
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                <span>Book appointments across all 8 departments and 40 specialists.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                <span>Track upcoming visits, reschedule slots, and review full history.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                <span>Encrypted password hashing and session-protected records.</span>
              </li>
            </ul>
          </div>
          <p className="text-[11px] text-slate-400 mt-8 pt-4 border-t border-white/15">
            Demo environment: please register using fictional test details only.
          </p>
        </div>

        {/* Right Form Panel */}
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="lg:col-span-8 p-8 sm:p-10"
        >
          <h2 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46]">
            Register as a Patient
          </h2>
          <p className="text-sm text-slate-600 mt-1 mb-6">
            Complete the details below to set up your secure portal access.
          </p>

          {error && (
            <div className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="reg-full-name" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                Full Name *
              </label>
              <input
                id="reg-full-name"
                type="text"
                required
                autoComplete="name"
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Rohan Deshmukh"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Email Address *
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="reg-phone" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Mobile Number *
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-dob" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Date of Birth *
                </label>
                <input
                  id="reg-dob"
                  type="date"
                  required
                  autoComplete="bday"
                  max={new Date().toISOString().split('T')[0]}
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="reg-gender" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Gender (Optional)
                </label>
                <select
                  id="reg-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm bg-white min-h-[44px]"
                >
                  <option value="">Prefer not to say</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-password" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Password *
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, letters & numbers"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                />
              </div>
              <div>
                <label htmlFor="reg-confirm-password" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                  Confirm Password *
                </label>
                <input
                  id="reg-confirm-password"
                  type="password"
                  required
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 focus:border-[#1769AA] text-sm min-h-[44px]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {loading ? 'Creating account...' : 'Create Account'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 text-sm text-slate-600 text-center">
            Already have a Patient Portal account?{' '}
            <Link to="/portal/login" className="text-[#1769AA] font-semibold hover:underline">
              Sign In
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
