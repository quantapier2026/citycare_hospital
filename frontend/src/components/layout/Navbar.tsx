import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X, PhoneCall, Plus, UserRound } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { HOSPITAL_INFO } from '../../data/mockData';
import { usePatientAuth } from '../../context/PatientAuthContext';

const navLinks = [
  { to: '/', label: 'Home' },
  { to: '/about', label: 'About Us' },
  { to: '/doctors', label: 'Doctors' },
  { to: '/departments', label: 'Departments' },
  { to: '/services', label: 'Services' },
  { to: '/contact', label: 'Contact' },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const { patient } = usePatientAuth();
  const firstName = patient?.full_name.split(' ')[0];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'bg-white/95 backdrop-blur-md shadow-[0_1px_12px_rgba(16,45,70,0.08)] border-b border-slate-200/80'
          : 'bg-white border-b border-slate-200/70'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4">
        {/* Left: Brand */}
        <Link to="/" className="flex items-center gap-3 shrink-0 group">
          <div className="w-10 h-10 rounded-md bg-[#102D46] flex items-center justify-center text-white transition-colors group-hover:bg-[#1769AA]">
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div className="leading-none">
            <span className="font-editorial text-[21px] font-semibold tracking-tight text-[#102D46] block">
              CityCare
            </span>
            <span className="text-[10px] font-semibold tracking-[0.22em] uppercase text-[#1769AA] mt-0.5 block">
              Hospital
            </span>
          </div>
        </Link>

        {/* Center: Primary Navigation */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
          {navLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/'}
              className={({ isActive }) =>
                `relative px-3.5 py-2 text-[14px] font-medium transition-colors ${
                  isActive
                    ? 'text-[#1769AA]'
                    : 'text-[#172B3A]/80 hover:text-[#102D46]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {link.label}
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-indicator"
                      className="absolute left-3.5 right-3.5 -bottom-[1px] h-[2px] bg-[#1769AA]"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right: Emergency + Patient Portal + CTA */}
        <div className="hidden lg:flex items-center gap-3 shrink-0">
          <a
            href={`tel:${HOSPITAL_INFO.emergencyPhone.replace(/\s+/g, '')}`}
            className="hidden xl:inline-flex items-center gap-1.5 text-[13px] font-medium text-[#172B3A] hover:text-[#1769AA] transition-colors mr-1"
            title="24/7 Emergency Helpline"
          >
            <PhoneCall className="w-4 h-4 text-[#1769AA]" />
            <span>{HOSPITAL_INFO.emergencyPhone}</span>
          </a>
          <Link
            to={patient ? '/portal/dashboard' : '/portal/login'}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md border border-[#102D46]/20 bg-[#EAF4FA]/70 hover:bg-[#EAF4FA] text-[#102D46] text-[13px] font-semibold transition-colors"
          >
            <UserRound className="w-4 h-4 text-[#1769AA]" />
            <span>{patient ? firstName || 'Portal' : 'Patient Portal'}</span>
          </Link>
          <Link
            to="/appointments"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-md bg-[#102D46] hover:bg-[#1769AA] text-white text-[13px] font-semibold tracking-wide transition-colors"
          >
            Book Appointment
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="lg:hidden p-2 rounded-md text-[#102D46] hover:bg-[#EAF4FA] transition-colors"
          aria-label="Toggle navigation menu"
          aria-expanded={mobileOpen}
        >
          {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.22 }}
            className="lg:hidden border-t border-slate-200 bg-white overflow-hidden"
          >
            <nav aria-label="Mobile navigation" className="px-4 py-4 space-y-1">
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/'}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `block px-3.5 py-2.5 rounded-md text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#EAF4FA] text-[#1769AA]'
                        : 'text-[#172B3A] hover:bg-[#F7FAFC]'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              <div className="pt-3 mt-3 border-t border-slate-200 space-y-2.5">
                <a
                  href={`tel:${HOSPITAL_INFO.emergencyPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#102D46]"
                >
                  <PhoneCall className="w-4 h-4 text-[#1769AA]" />
                  <span>24/7 Emergency: {HOSPITAL_INFO.emergencyPhone}</span>
                </a>
                <Link
                  to={patient ? '/portal/dashboard' : '/portal/login'}
                  onClick={() => setMobileOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md border border-[#102D46]/20 bg-[#EAF4FA] text-[#102D46] text-sm font-semibold transition-colors"
                >
                  <UserRound className="w-4 h-4 text-[#1769AA]" />
                  <span>{patient ? `Patient Portal (${firstName})` : 'Patient Portal'}</span>
                </Link>
                <Link
                  to="/appointments"
                  onClick={() => setMobileOpen(false)}
                  className="w-full inline-flex items-center justify-center px-4 py-3 rounded-md bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold transition-colors"
                >
                  Book Appointment
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
