import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { PatientAuthProvider } from './context/PatientAuthContext';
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

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  const [chatOpen, setChatOpen] = useState(false);

  return (
    <MotionConfig reducedMotion="user">
      <PatientAuthProvider>
        <BrowserRouter>
          <ScrollToTop />
          <div className="min-h-screen flex flex-col bg-[#F7FAFC] text-[#172B3A]">
            <Navbar />
            <main className="flex-1">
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
            <AIChatWidget isOpen={chatOpen} onOpenChange={setChatOpen} />
          </div>
        </BrowserRouter>
      </PatientAuthProvider>
    </MotionConfig>
  );
}
