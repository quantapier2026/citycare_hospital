import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Pencil,
  ArrowRight,
  Lock,
} from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { patientApi } from '../../services/api';

interface LocationState {
  email?: string;
  cooldown?: number;
  emailSent?: boolean;
  message?: string;
  error?: string | null;
}

// Email OTP verification page (/portal/verify-email) with 6-digit keyboard/paste OTP input,
// 60-second resend cooldown timer, and password-protected Change Email form.
export default function PatientVerifyEmailPage() {
  const { patient, completeAuthSession } = usePatientAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const navState = (location.state as LocationState | null) || null;
  const initialEmail = navState?.email || searchParams.get('email') || '';

  const [email, setEmail] = useState(initialEmail);
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [cooldown, setCooldown] = useState(navState?.cooldown ?? 0);
  const [emailConfigured, setEmailConfigured] = useState<boolean | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [verifiedSuccess, setVerifiedSuccess] = useState(false);
  const [error, setError] = useState<string | null>(navState?.error || null);
  const [info, setInfo] = useState<string | null>(
    navState?.emailSent ? navState.message || 'Verification code sent to your email.' : null
  );

  // Change Email state
  const [showChangeEmail, setShowChangeEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [changePassword, setChangePassword] = useState('');
  const [changingEmail, setChangingEmail] = useState(false);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Check backend verification status on mount / email change
  useEffect(() => {
    if (!email.trim()) return;
    patientApi
      .getVerificationStatus(email.trim())
      .then((status) => {
        setEmailConfigured(status.email_configured);
        if (status.email_verified) {
          setInfo('Your email is already verified. You can sign in to access your dashboard.');
        } else if (status.cooldown_seconds > 0) {
          setCooldown((prev) => Math.max(prev, status.cooldown_seconds));
        }
      })
      .catch(() => {});
  }, [email]);

  // Countdown timer for resend cooldown
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (patient && patient.email_verified && !verifiedSuccess) {
    return <Navigate to="/portal/dashboard" replace />;
  }

  const otpValue = digits.join('');

  const handleDigitChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, i) => {
        next[i] = c;
      });
      setDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((c, i) => {
      next[i] = c;
    });
    setDigits(next);
    inputRefs.current[Math.min(pasted.length, 5)]?.focus();
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Please enter your registered email address.');
      return;
    }
    if (otpValue.length !== 6) {
      setError('Please enter the complete 6-digit verification code.');
      return;
    }
    setError(null);
    setInfo(null);
    setVerifying(true);
    try {
      const authRes = await patientApi.verifyEmailOtp(email.trim().toLowerCase(), otpValue);
      setVerifiedSuccess(true);
      completeAuthSession(authRes);
      window.setTimeout(() => {
        navigate('/portal/dashboard', { replace: true });
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim() || cooldown > 0) return;
    setError(null);
    setInfo(null);
    setResending(true);
    try {
      const res = await patientApi.sendEmailOtp(email.trim().toLowerCase());
      if (res.already_verified) {
        setInfo(res.message);
        return;
      }
      if (res.email_sent) {
        setDigits(['', '', '', '', '', '']);
        setCooldown(res.resend_cooldown_seconds || 60);
        setInfo(res.message);
        inputRefs.current[0]?.focus();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resend verification code.');
    } finally {
      setResending(false);
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setChangingEmail(true);
    try {
      const res = await patientApi.changeVerificationEmail(
        email.trim().toLowerCase(),
        newEmail.trim().toLowerCase(),
        changePassword
      );
      setEmail(res.email);
      setDigits(['', '', '', '', '', '']);
      setNewEmail('');
      setChangePassword('');
      setShowChangeEmail(false);
      setCooldown(res.resend_cooldown_seconds);
      if (res.email_sent) {
        setInfo(res.message);
      } else {
        setError(res.error || res.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update email address.');
    } finally {
      setChangingEmail(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#F7FAFC] flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-lg">
        <AnimatePresence mode="wait">
          {verifiedSuccess ? (
            <motion.div
              key="success"
              initial={{ opacity: 0, scale: 0.92 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.35 }}
              className="bg-white rounded-2xl border border-emerald-200 shadow-[0_20px_60px_rgba(16,45,70,0.08)] p-10 text-center"
            >
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.1 }}
                className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-5"
              >
                <CheckCircle2 className="w-9 h-9" />
              </motion.div>
              <h1 className="font-editorial text-3xl font-semibold text-[#102D46]">
                Email Verified!
              </h1>
              <p className="text-sm text-slate-600 mt-2">
                Your CityCare Patient Portal account is now active. Redirecting you to your
                dashboard...
              </p>
              <div className="mt-6 flex justify-center">
                <div className="w-6 h-6 rounded-full border-2 border-[#1769AA] border-t-transparent animate-spin" />
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="form"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_20px_60px_rgba(16,45,70,0.08)] overflow-hidden"
            >
              {/* Navy Top Accent */}
              <div className="bg-[#102D46] text-white px-8 py-7 text-center">
                <div className="w-12 h-12 rounded-xl bg-[#1769AA] flex items-center justify-center mx-auto mb-4">
                  <MailCheck className="w-6 h-6" />
                </div>
                <h1 className="font-editorial text-2xl sm:text-3xl font-semibold">
                  Verify Your Email Address
                </h1>
                <p className="text-sm text-slate-300 mt-1.5">
                  Enter the 6-digit verification code sent to
                </p>
                <p className="text-sm font-semibold text-sky-200 mt-1 break-all">
                  {email || 'your registered email'}
                </p>
              </div>

              <div className="p-8 space-y-5">
                {emailConfigured === false && (
                  <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs leading-relaxed">
                    <strong>Resend Email Not Configured:</strong> Real OTP delivery requires
                    setting <code className="font-mono">RESEND_API_KEY</code> and a verified{' '}
                    <code className="font-mono">EMAIL_FROM</code> address in{' '}
                    <code className="font-mono">backend/.env</code>.
                  </div>
                )}

                {error && (
                  <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                {info && (
                  <div role="status" aria-live="polite" className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{info}</span>
                  </div>
                )}

                {!initialEmail && (
                  <div>
                    <label htmlFor="verify-email-input" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
                      Registered Email Address
                    </label>
                    <input
                      id="verify-email-input"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
                    />
                  </div>
                )}

                <form onSubmit={handleVerify} className="space-y-6">
                  <div>
                    <span id="otp-group-label" className="block text-xs font-semibold uppercase tracking-wider text-slate-600 text-center mb-3">
                      6-Digit Verification Code
                    </span>
                    <div
                      role="group"
                      aria-labelledby="otp-group-label"
                      className="flex items-center justify-center gap-2.5 sm:gap-3"
                    >
                      {digits.map((digit, i) => (
                        <input
                          key={i}
                          ref={(el) => {
                            inputRefs.current[i] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete={i === 0 ? 'one-time-code' : 'off'}
                          maxLength={6}
                          value={digit}
                          onChange={(e) => handleDigitChange(i, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(i, e)}
                          onPaste={handlePaste}
                          aria-label={`OTP digit ${i + 1} of 6`}
                          className="w-11 h-14 sm:w-12 sm:h-15 text-center text-xl font-bold font-mono text-[#102D46] rounded-xl border-2 border-slate-300 focus:border-[#1769AA] focus:ring-3 focus:ring-[#1769AA]/15 bg-[#F7FAFC] transition-all"
                        />
                      ))}
                    </div>
                    <p className="text-[11px] text-slate-600 text-center mt-2.5">
                      Code expires in 5 minutes. Maximum 5 attempts per code. Paste full 6-digit code or use arrow keys.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={verifying || otpValue.length !== 6}
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-50 text-white text-sm font-semibold transition-colors"
                  >
                    {verifying ? 'Verifying...' : 'Verify Email'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </form>

                {/* Resend + Change Email Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs">
                  <button
                    type="button"
                    disabled={cooldown > 0 || resending || !email.trim()}
                    onClick={handleResend}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#1769AA] hover:text-[#102D46] disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
                    {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowChangeEmail((prev) => !prev);
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-[#102D46]"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Change email
                  </button>
                </div>

                {/* Inline Change Email Form */}
                <AnimatePresence>
                  {showChangeEmail && (
                    <motion.form
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      onSubmit={handleChangeEmail}
                      className="overflow-hidden"
                    >
                      <div className="p-4 rounded-xl bg-[#F7FAFC] border border-slate-200 space-y-3 mt-1">
                        <div className="text-xs font-semibold text-[#102D46] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#1769AA]" />
                          Update Unverified Email Address
                        </div>
                        <input
                          type="email"
                          required
                          value={newEmail}
                          onChange={(e) => setNewEmail(e.target.value)}
                          placeholder="New email address"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm outline-none"
                        />
                        <input
                          type="password"
                          required
                          value={changePassword}
                          onChange={(e) => setChangePassword(e.target.value)}
                          placeholder="Confirm your account password"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm outline-none"
                        />
                        <button
                          type="submit"
                          disabled={changingEmail}
                          className="px-4 py-2 rounded-lg bg-[#102D46] hover:bg-[#1769AA] text-white text-xs font-semibold disabled:opacity-60"
                        >
                          {changingEmail ? 'Updating...' : 'Update Email & Send OTP'}
                        </button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>

                <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500 pt-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#1769AA]" />
                  <span>Protected by hashed, single-use OTP verification</span>
                </div>

                <p className="text-center text-xs text-slate-600">
                  Already verified?{' '}
                  <Link to="/portal/login" className="text-[#1769AA] font-semibold hover:underline">
                    Back to Sign In
                  </Link>
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
