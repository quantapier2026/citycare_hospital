import { useState } from 'react';
import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard,
  CalendarPlus,
  CalendarCheck,
  History,
  UserRound,
  Bell,
  LogOut,
  Menu,
  X,
  ShieldAlert,
} from 'lucide-react';
import { usePatientAuth } from '../../context/PatientAuthContext';
import SEOHead from '../../components/seo/SEOHead';

// Protected layout shell for authenticated Patient Portal routes (/portal/*).
// Renders the responsive navy sidebar / mobile drawer with unread notification count and logout.
export default function PatientPortalLayout() {
  const { patient, loading, unreadCount, logout } = usePatientAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-[#F7FAFC]">
        <div className="text-center space-y-3">
          <div className="w-9 h-9 rounded-full border-3 border-[#1769AA] border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-slate-600">Loading your Patient Portal...</p>
        </div>
      </div>
    );
  }

  if (!patient) {
    return <Navigate to="/portal/login" replace />;
  }

  const navItems = [
    { to: '/portal/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/portal/book', label: 'Book Appointment', icon: CalendarPlus },
    { to: '/portal/appointments', label: 'My Appointments', icon: CalendarCheck },
    { to: '/portal/history', label: 'Appointment History', icon: History },
    { to: '/portal/profile', label: 'My Profile', icon: UserRound },
    { to: '/portal/notifications', label: 'Notifications', icon: Bell, badge: unreadCount },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/portal/login', { replace: true });
  };

  const initials = patient.full_name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return (
    <div className="min-h-[calc(100vh-5rem)] bg-[#F7FAFC]">
      <SEOHead
        title="Patient Portal | CityCare Hospital"
        description="Private patient portal for CityCare Hospital."
        canonicalPath="/portal"
        noindex
      />
      {/* Mobile Portal Header */}
      <div className="lg:hidden sticky top-20 z-30 bg-[#102D46] text-white px-4 py-3 flex items-center justify-between border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#1769AA] flex items-center justify-center text-xs font-bold shrink-0">
            {initials || 'P'}
          </div>
          <div className="truncate">
            <div className="text-sm font-semibold truncate">{patient.full_name}</div>
            <div className="text-[11px] text-sky-200">Patient Portal</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="p-2 rounded-lg bg-white/10 hover:bg-white/20 transition-colors"
          aria-label="Toggle portal menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden bg-[#102D46] text-white overflow-hidden border-b border-white/15"
          >
            <nav className="px-3 py-3 space-y-1">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#1769AA] text-white'
                        : 'text-slate-200 hover:bg-white/10'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <item.icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-bold">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              ))}
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-rose-200 hover:bg-rose-500/20 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
        <div className="grid lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Desktop Sidebar */}
          <aside className="hidden lg:flex lg:col-span-3 xl:col-span-3 flex-col bg-[#102D46] text-white rounded-2xl p-5 shadow-md sticky top-28">
            <div className="flex items-center gap-3 pb-5 mb-4 border-b border-white/15">
              <div className="w-11 h-11 rounded-full bg-[#1769AA] flex items-center justify-center text-sm font-bold shrink-0">
                {initials || 'P'}
              </div>
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">{patient.full_name}</div>
                <div className="text-[11px] text-sky-200 font-mono truncate">{patient.id}</div>
              </div>
            </div>

            <nav aria-label="Patient portal navigation" className="space-y-1.5">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#1769AA] text-white shadow-sm'
                        : 'text-slate-200 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <item.icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.badge ? (
                    <span className="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[11px] font-bold">
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              ))}
            </nav>

            <div className="mt-6 pt-4 border-t border-white/15">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-rose-200 hover:bg-rose-500/20 hover:text-white transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>

            <div className="mt-4 p-3 rounded-xl bg-white/8 text-[11px] text-slate-300 flex items-start gap-2">
              <ShieldAlert className="w-3.5 h-3.5 text-sky-300 shrink-0 mt-0.5" />
              <span>Demo portal using fictional data only. Not for real clinical records.</span>
            </div>
          </aside>

          {/* Main Content Area */}
          <div className="lg:col-span-9 xl:col-span-9 min-w-0">
            <Outlet />
          </div>
        </div>
      </div>
    </div>
  );
}
