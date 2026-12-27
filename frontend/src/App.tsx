import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { PatientAuthProvider } from './context/PatientAuthContext';
import { AccessibilityProvider, useAccessibility } from './context/AccessibilityContext';
import AccessibilityToolbar from './components/accessibility/AccessibilityToolbar';
import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import AIChatWidget from './components/chat/AIChatWidget';
import HomePage from './pages/HomePage';
import AboutPage from './pages/AboutPage';
import DoctorsPage from './pages/DoctorsPage';
import DoctorProfilePage from './pages/DoctorProfilePage';
import DepartmentsPage from './pages/DepartmentsPage';
import ServicesPage from './pages/ServicesPage';
import ContactPage from './pages/ContactPage';
import AppointmentPage from './pages/AppointmentPage';
import AdminLoginPage from './pages/admin/AdminLoginPage';
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import CaseStudyPage from './pages/CaseStudyPage';
import PatientLoginPage from './pages/patient/PatientLoginPage';
import PatientRegisterPage from './pages/patient/PatientRegisterPage';
import PatientVerifyEmailPage from './pages/patient/PatientVerifyEmailPage';
import PatientPortalLayout from './pages/patient/PatientPortalLayout';
import PatientDashboardPage from './pages/patient/PatientDashboardPage';
import PatientBookAppointmentPage from './pages/patient/PatientBookAppointmentPage';
import PatientAppointmentsPage from './pages/patient/PatientAppointmentsPage';
import PatientHistoryPage from './pages/patient/PatientHistoryPage';
import PatientProfilePage from './pages/patient/PatientProfilePage';
import PatientNotificationsPage from './pages/patient/PatientNotificationsPage';

function RouteAccessibilityManager() {
  const { pathname } = useLocation();
  const { announce } = useAccessibility();

  useEffect(() => {
    window.scrollTo(0, 0);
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

export default function App() {
  return (
    <AccessibilityProvider>
      <AppShell />
    </AccessibilityProvider>
  );
}
