import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Lock,
  LogOut,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { patientApi } from '../../services/api';

// Patient profile & settings page (/portal/profile) with password-verified email/mobile edits,
// password change form, and notification preference toggles.
export default function PatientProfilePage() {
  const { token, patient, setPatient, logout } = usePatientAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(patient?.full_name || '');
  const [email, setEmail] = useState(patient?.email || '');
  const [phone, setPhone] = useState(patient?.phone || '');
  const [dateOfBirth, setDateOfBirth] = useState(patient?.date_of_birth || '');
  const [gender, setGender] = useState(patient?.gender || '');
  const [verifyPassword, setVerifyPassword] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [emailReminders, setEmailReminders] = useState(patient?.email_reminders_enabled ?? true);
  const [inAppNotifs, setInAppNotifs] = useState(patient?.in_app_notifications_enabled ?? true);
  const [marketingUpdates, setMarketingUpdates] = useState(patient?.marketing_updates_enabled ?? false);
  const [prefSaving, setPrefSaving] = useState(false);
  const [prefMsg, setPrefMsg] = useState<string | null>(null);

  if (!patient) return null;

  const sensitiveChanged =
    email.trim().toLowerCase() !== patient.email.toLowerCase() ||
    phone.trim() !== patient.phone.trim();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg(null);
    if (sensitiveChanged && !verifyPassword) {
      setProfileMsg({
        type: 'error',
        text: 'Please enter your current password to verify changes to your email or mobile number.',
      });
      return;
    }
    setProfileSaving(true);
    try {
      const updated = await patientApi.updateMe(token, {
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        date_of_birth: dateOfBirth,
        gender,
        current_password: sensitiveChanged ? verifyPassword : undefined,
      });
      setPatient(updated);
      setVerifyPassword('');
      setProfileMsg({ type: 'success', text: 'Your profile details have been updated.' });
    } catch (err) {
      setProfileMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update profile',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword !== confirmPassword) {
      setPwMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setPwSaving(true);
    try {
      await patientApi.changePassword(token, currentPassword, newPassword, confirmPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ type: 'success', text: 'Password updated successfully.' });
    } catch (err) {
      setPwMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to change password',
      });
    } finally {
      setPwSaving(false);
    }
  };

  const handleSavePrefs = async () => {
    setPrefSaving(true);
    setPrefMsg(null);
    try {
      const updated = await patientApi.updateNotificationPrefs(token, {
        email_reminders_enabled: emailReminders,
        in_app_notifications_enabled: inAppNotifs,
        marketing_updates_enabled: marketingUpdates,
      });
      setPatient(updated);
      setPrefMsg('Notification preferences saved.');
    } catch {
      setPrefMsg('Could not save preferences.');
    } finally {
      setPrefSaving(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/portal/login', { replace: true });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#102D46]">
            My Profile
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Patient ID: <span className="font-mono font-semibold text-[#102D46]">{patient.id}</span>
            {' • '}
            <span className={patient.email_verified ? 'text-emerald-700' : 'text-amber-700'}>
              {patient.email_verified ? 'Email Verified' : 'Email Pending Verification'}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-600 hover:text-white text-rose-700 text-sm font-semibold transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Log Out
        </button>
      </div>

      {/* Personal Details */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6 space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <UserRound className="w-5 h-5 text-[#1769AA]" />
          <h2 className="font-editorial text-xl font-semibold text-[#102D46]">
            Personal Information
          </h2>
        </div>

        {profileMsg && (
          <div
            className={`p-3.5 rounded-xl border text-sm flex items-center gap-2 ${
              profileMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {profileMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{profileMsg.text}</span>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="profile-full-name" className="block text-xs font-semibold text-[#172B3A] mb-1.5">Full Name</label>
            <input
              id="profile-full-name"
              type="text"
              required
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
            />
          </div>
          <div>
            <label htmlFor="profile-email" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Email Address
            </label>
            <input
              id="profile-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
            />
          </div>
          <div>
            <label htmlFor="profile-phone" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Mobile Number
            </label>
            <input
              id="profile-phone"
              type="tel"
              required
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
            />
          </div>
          <div>
            <label htmlFor="profile-dob" className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Date of Birth
            </label>
            <input
              id="profile-dob"
              type="date"
              required
              autoComplete="bday"
              max={new Date().toISOString().split('T')[0]}
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
            />
          </div>
          <div>
            <label htmlFor="profile-gender" className="block text-xs font-semibold text-[#172B3A] mb-1.5">Gender</label>
            <select
              id="profile-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:border-[#1769AA] min-h-[44px]"
            >
              <option value="">Prefer not to say</option>
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Non-binary">Non-binary</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {sensitiveChanged && (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
              <ShieldCheck className="w-4 h-4" />
              Security Verification Required
            </div>
            <p className="text-xs text-amber-800">
              You are changing your email address or mobile number. Enter your current password to
              confirm.
            </p>
            <input
              type="password"
              required
              value={verifyPassword}
              onChange={(e) => setVerifyPassword(e.target.value)}
              placeholder="Current password"
              className="w-full sm:w-80 px-3.5 py-2 rounded-lg border border-amber-300 bg-white text-sm outline-none"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={profileSaving}
          className="px-5 py-2.5 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
        >
          {profileSaving ? 'Saving...' : 'Save Personal Details'}
        </button>
      </form>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6 space-y-5"
      >
        <div className="flex items-center gap-2.5">
          <Lock className="w-5 h-5 text-[#1769AA]" />
          <h2 className="font-editorial text-xl font-semibold text-[#102D46]">Change Password</h2>
        </div>

        {pwMsg && (
          <div
            className={`p-3.5 rounded-xl border text-sm flex items-center gap-2 ${
              pwMsg.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-rose-50 border-rose-200 text-rose-800'
            }`}
          >
            {pwMsg.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{pwMsg.text}</span>
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B3A] mb-1.5">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1769AA] outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={pwSaving}
          className="px-5 py-2.5 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
        >
          {pwSaving ? 'Updating...' : 'Update Password'}
        </button>
      </form>

      {/* Notification Preferences */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_12px_rgba(16,45,70,0.04)] p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Bell className="w-5 h-5 text-[#1769AA]" />
          <h2 className="font-editorial text-xl font-semibold text-[#102D46]">
            Notification Preferences
          </h2>
        </div>

        <div className="space-y-3 text-sm">
          <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#F7FAFC] border border-slate-200 cursor-pointer">
            <span>
              <strong className="text-[#102D46] block">Email Appointment Reminders</strong>
              <span className="text-xs text-slate-500">
                Receive confirmations, reschedules, and reminders via email.
              </span>
            </span>
            <input
              type="checkbox"
              checked={emailReminders}
              onChange={(e) => setEmailReminders(e.target.checked)}
              className="w-4 h-4 rounded text-[#1769AA]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#F7FAFC] border border-slate-200 cursor-pointer">
            <span>
              <strong className="text-[#102D46] block">In-Portal Notifications</strong>
              <span className="text-xs text-slate-500">
                Show appointment alerts and hospital announcements inside the portal.
              </span>
            </span>
            <input
              type="checkbox"
              checked={inAppNotifs}
              onChange={(e) => setInAppNotifs(e.target.checked)}
              className="w-4 h-4 rounded text-[#1769AA]"
            />
          </label>
          <label className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#F7FAFC] border border-slate-200 cursor-pointer">
            <span>
              <strong className="text-[#102D46] block">Hospital Health Updates</strong>
              <span className="text-xs text-slate-500">
                Optional preventive care camps and clinic announcements.
              </span>
            </span>
            <input
              type="checkbox"
              checked={marketingUpdates}
              onChange={(e) => setMarketingUpdates(e.target.checked)}
              className="w-4 h-4 rounded text-[#1769AA]"
            />
          </label>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled={prefSaving}
            onClick={handleSavePrefs}
            className="px-5 py-2.5 rounded-xl bg-[#102D46] hover:bg-[#1769AA] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
          >
            {prefSaving ? 'Saving...' : 'Save Preferences'}
          </button>
          {prefMsg && <span className="text-xs font-medium text-emerald-700">{prefMsg}</span>}
        </div>
      </div>
    </motion.div>
  );
}
