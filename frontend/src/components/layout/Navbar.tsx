import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Menu, X, PhoneCall, Plus, UserRound, Languages } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { HOSPITAL_INFO } from '../../data/mockData';
import { usePatientAuth } from '../../context/PatientAuthContext';
import { useAccessibility } from '../../context/AccessibilityContext';

// Primary responsive site header with brand logo, navigation links, 24/7 emergency link,
// EN/HI language switcher, Patient Portal shortcut, and mobile drawer menu.
export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const { patient } = usePatientAuth();
  const { prefs, setLanguage, t } = useAccessibility();
  const firstName = patient?.full_name.split(' ')[0];

  const navLinks = [
    { to: '/', label: t.nav.home },
    { to: '/about', label: t.nav.about },
    { to: '/doctors', label: t.nav.doctors },
    { to: '/departments', label: t.nav.departments },
    { to: '/services', label: t.nav.services },
    { to: '/contact', label: t.nav.contact },
  ];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        mobileToggleRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const toggleLanguage = () => {
    setLanguage(prefs.language === 'en' ? 'hi' : 'en');
  };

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
        <Link to="/" className="flex items-center gap-3 shrink-0 group rounded-md py-1">
          <div className="w-10 h-10 rounded-md bg-[#102D46] flex items-center justify-center text-white transition-colors group-hover:bg-[#1769AA]">
            <Plus className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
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
                `relative px-3.5 py-2.5 text-[14px] font-medium transition-colors rounded-md ${
                  isActive
                    ? 'text-[#1769AA] font-semibold'
                    : 'text-[#172B3A]/85 hover:text-[#102D46]'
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

        {/* Right: Emergency + Language + Patient Portal + CTA */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          <a
            href={`tel:${HOSPITAL_INFO.emergencyPhone.replace(/\s+/g, '')}`}
            className="hidden xl:inline-flex items-center gap-1.5 text-[13px] font-medium text-[#172B3A] hover:text-[#1769AA] transition-colors mr-1 py-2 px-2 rounded-md"
            aria-label={`${t.nav.emergencyHelpline}: ${HOSPITAL_INFO.emergencyPhone}`}
            title="24/7 Emergency Helpline"
          >
            <PhoneCall className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
            <span>{HOSPITAL_INFO.emergencyPhone}</span>
          </a>

          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={`${t.nav.languageLabel}: ${prefs.language === 'en' ? 'Switch to Hindi' : 'Switch to English'}`}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-slate-300 bg-white hover:bg-[#EAF4FA] text-[#102D46] text-xs font-semibold min-h-[40px] transition-colors"
          >
            <Languages className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
            <span>{prefs.language === 'en' ? 'EN' : 'हिं'}</span>
          </button>

          <Link
            to={patient ? '/portal/dashboard' : '/portal/login'}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-md border border-[#102D46]/25 bg-[#EAF4FA]/70 hover:bg-[#EAF4FA] text-[#102D46] text-[13px] font-semibold min-h-[40px] transition-colors"
          >
            <UserRound className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
            <span>{patient ? firstName || 'Portal' : t.nav.patientPortal}</span>
          </Link>
          <Link
            to="/appointments"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-md bg-[#102D46] hover:bg-[#1769AA] text-white text-[13px] font-semibold tracking-wide min-h-[40px] transition-colors"
          >
            {t.nav.bookAppointment}
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          ref={mobileToggleRef}
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="lg:hidden p-2.5 rounded-md text-[#102D46] hover:bg-[#EAF4FA] transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
        >
          {mobileOpen ? (
            <X className="w-6 h-6" aria-hidden="true" />
          ) : (
            <Menu className="w-6 h-6" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-nav-drawer"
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
                    `block px-3.5 py-3 rounded-md text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#EAF4FA] text-[#1769AA] font-semibold'
                        : 'text-[#172B3A] hover:bg-[#F7FAFC]'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              <div className="pt-3 mt-3 border-t border-slate-200 space-y-2.5">
                <button
                  type="button"
                  onClick={toggleLanguage}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-md border border-slate-200 text-sm font-semibold text-[#102D46] hover:bg-[#EAF4FA] min-h-[44px]"
                >
                  <span className="flex items-center gap-2">
                    <Languages className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                    <span>{t.nav.languageLabel}</span>
                  </span>
                  <span>{prefs.language === 'en' ? 'English (EN)' : 'हिन्दी (HI)'}</span>
                </button>
                <a
                  href={`tel:${HOSPITAL_INFO.emergencyPhone.replace(/\s+/g, '')}`}
                  className="flex items-center gap-2 px-3.5 py-2.5 text-sm font-medium text-[#102D46] min-h-[44px]"
                >
                  <PhoneCall className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                  <span>
                    {t.nav.emergencyHelpline}: {HOSPITAL_INFO.emergencyPhone}
                  </span>
                </a>
                <Link
                  to={patient ? '/portal/dashboard' : '/portal/login'}
                  onClick={() => setMobileOpen(false)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-md border border-[#102D46]/25 bg-[#EAF4FA] text-[#102D46] text-sm font-semibold transition-colors min-h-[44px]"
                >
                  <UserRound className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                  <span>{patient ? `${t.nav.patientPortal} (${firstName})` : t.nav.patientPortal}</span>
                </Link>
                <Link
                  to="/appointments"
                  onClick={() => setMobileOpen(false)}
                  className="w-full inline-flex items-center justify-center px-4 py-3 rounded-md bg-[#102D46] hover:bg-[#1769AA] text-white text-sm font-semibold transition-colors min-h-[44px]"
                >
                  {t.nav.bookAppointment}
                </Link>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
