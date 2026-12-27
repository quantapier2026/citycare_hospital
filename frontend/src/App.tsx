import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Suspense, lazy, useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { PatientAuthProvider } from './context/PatientAuthContext';
import { AccessibilityProvider, useAccessibility } from './context/AccessibilityContext';
import AccessibilityToolbar from './components/accessibility/AccessibilityToolbar';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import AIChatWidget from './components/chat/AIChatWidget';
import { initGA4, trackPageView } from './utils/analytics';

// Eagerly load HomePage for fastest initial LCP; lazy-load all secondary routes
// so visitors only download JavaScript for the pages they actually visit.
import HomePage from './pages/HomePage';

const AboutPage = lazy(() => import('./pages/AboutPage'));
const DoctorsPage = lazy(() => import('./pages/DoctorsPage'));
const DoctorProfilePage = lazy(() => import('./pages/DoctorProfilePage'));
const DepartmentsPage = lazy(() => import('./pages/DepartmentsPage'));
const ServicesPage = lazy(() => import('./pages/ServicesPage'));
const ContactPage = lazy(() => import('./pages/ContactPage'));
const AppointmentPage = lazy(() => import('./pages/AppointmentPage'));
const CaseStudyPage = lazy(() => import('./pages/CaseStudyPage'));

const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));

const PatientLoginPage = lazy(() => import('./pages/patient/PatientLoginPage'));
const PatientRegisterPage = lazy(() => import('./pages/patient/PatientRegisterPage'));
const PatientVerifyEmailPage = lazy(() => import('./pages/patient/PatientVerifyEmailPage'));
const PatientPortalLayout = lazy(() => import('./pages/patient/PatientPortalLayout'));
const PatientDashboardPage = lazy(() => import('./pages/patient/PatientDashboardPage'));
const PatientBookAppointmentPage = lazy(() => import('./pages/patient/PatientBookAppointmentPage'));
const PatientAppointmentsPage = lazy(() => import('./pages/patient/PatientAppointmentsPage'));
const PatientHistoryPage = lazy(() => import('./pages/patient/PatientHistoryPage'));
const PatientProfilePage = lazy(() => import('./pages/patient/PatientProfilePage'));
const PatientNotificationsPage = lazy(() => import('./pages/patient/PatientNotificationsPage'));

// Lightweight skeleton placeholder shown while a lazy-loaded route chunk is downloading.
function RouteSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading page content"
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-6 animate-pulse"
    >
      <div className="h-8 w-56 rounded-lg bg-slate-200" />
      <div className="h-4 w-96 max-w-full rounded bg-slate-200" />
      <div className="grid md:grid-cols-3 gap-6 pt-4">
        <div className="h-48 rounded-2xl bg-slate-200" />
        <div className="h-48 rounded-2xl bg-slate-200" />
        <div className="h-48 rounded-2xl bg-slate-200" />
      </div>
    </div>
  );
}

// Handles scroll-to-top, optional GA4 page_view tracking, and screen-reader route announcements
// whenever the active URL pathname changes.
function RouteAccessibilityManager() {
  const { pathname } = useLocation();
  const { announce } = useAccessibility();

  useEffect(() => {
    initGA4();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    trackPageView(pathname);
    const timer = window.setTimeout(() => {
      const h1 = document.querySelector('main h1');
      const label = h1?.textContent?.trim() || document.title;
      if (label) {
        announce(`Navigated to ${label}`);
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [pathname, announce]);

  return null;
}

// Main application layout shell wrapping Navbar, <main> routes, Footer,
// floating AccessibilityToolbar, and the Maya AI Receptionist chat widget.
function AppShell() {
  const [chatOpen, setChatOpen] = useState(false);
  const { prefs, t } = useAccessibility();

  return (
    <MotionConfig reducedMotion={prefs.reduceAnimations || prefs.pauseAnimations ? 'always' : 'user'}>
      <PatientAuthProvider>
        <BrowserRouter>
          <RouteAccessibilityManager />
          <a href="#main-content" className="skip-link">
            {t.skipToMain}
          </a>
          <div className="a11y-grayscale-target min-h-screen flex flex-col bg-[#F7FAFC] text-[#172B3A]">
            <Navbar />
            <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
              <Suspense fallback={<RouteSkeleton />}>
                <Routes>
                  <Route path="/" element={<HomePage onOpenChat={() => setChatOpen(true)} />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/doctors" element={<DoctorsPage onOpenChat={() => setChatOpen(true)} />} />
                  <Route path="/doctors/:doctorId" element={<DoctorProfilePage onOpenChat={() => setChatOpen(true)} />} />
                  <Route path="/departments" element={<DepartmentsPage />} />
                  <Route path="/services" element={<ServicesPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/appointments" element={<AppointmentPage />} />
                  <Route path="/admin/login" element={<AdminLoginPage />} />
                  <Route path="/admin" element={<AdminDashboardPage />} />
                  <Route path="/case-study" element={<CaseStudyPage />} />

                  {/* Patient Portal Routes */}
                  <Route path="/portal/login" element={<PatientLoginPage />} />
                  <Route path="/portal/register" element={<PatientRegisterPage />} />
                  <Route path="/portal/verify-email" element={<PatientVerifyEmailPage />} />
                  <Route path="/portal" element={<PatientPortalLayout />}>
                    <Route index element={<Navigate to="/portal/dashboard" replace />} />
                    <Route path="dashboard" element={<PatientDashboardPage />} />
                    <Route path="book" element={<PatientBookAppointmentPage />} />
                    <Route path="appointments" element={<PatientAppointmentsPage />} />
                    <Route path="history" element={<PatientHistoryPage />} />
                    <Route path="profile" element={<PatientProfilePage />} />
                    <Route path="notifications" element={<PatientNotificationsPage />} />
                  </Route>
                </Routes>
              </Suspense>
            </main>
            <Footer />
          </div>
          <AccessibilityToolbar />
          <AIChatWidget isOpen={chatOpen} onOpenChange={setChatOpen} />
        </BrowserRouter>
      </PatientAuthProvider>
    </MotionConfig>
  );
}

// Top-level App component providing global AccessibilityProvider state.
export default function App() {
  return (
    <AccessibilityProvider>
      <AppShell />
    </AccessibilityProvider>
  );
}
