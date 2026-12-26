import { Link } from 'react-router-dom';
import { HeartPulse, Phone, Mail, MapPin, ShieldAlert } from 'lucide-react';
import { HOSPITAL_INFO } from '../../data/mockData';

export default function Footer() {
  return (
    <footer className="bg-[#0A2540] text-slate-300 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-2.5 mb-4">
              <div className="w-9 h-9 rounded-xl bg-sky-500 flex items-center justify-center text-white">
                <HeartPulse className="w-5 h-5" />
              </div>
              <span className="font-bold text-lg text-white">CityCare Hospital</span>
            </div>
            <p className="text-sm text-slate-400 leading-relaxed mb-4">
              Delivering compassionate, evidence-based healthcare with modern diagnostics and
              AI-assisted appointment scheduling.
            </p>
            <div className="inline-flex items-start gap-2 text-xs text-amber-200 bg-amber-950/50 border border-amber-800/60 rounded-lg p-2.5">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <span>
                For medical emergencies, call {HOSPITAL_INFO.emergencyPhone} or visit our 24/7
                Emergency Department immediately.
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">
              Quick Links
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/about" className="hover:text-sky-300 transition-colors">About Us</Link></li>
              <li><Link to="/doctors" className="hover:text-sky-300 transition-colors">Our Doctors</Link></li>
              <li><Link to="/departments" className="hover:text-sky-300 transition-colors">Departments</Link></li>
              <li><Link to="/services" className="hover:text-sky-300 transition-colors">Medical Services</Link></li>
              <li><Link to="/appointments" className="hover:text-sky-300 transition-colors">Book Appointment</Link></li>
              <li><Link to="/contact" className="hover:text-sky-300 transition-colors">Contact Us</Link></li>
              <li><Link to="/case-study" className="hover:text-sky-300 transition-colors">Portfolio Case Study</Link></li>
            </ul>
          </div>

          {/* Departments */}
          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">
              Specialities
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/departments" className="hover:text-sky-300 transition-colors">Cardiology</Link></li>
              <li><Link to="/departments" className="hover:text-sky-300 transition-colors">Neurology</Link></li>
              <li><Link to="/departments" className="hover:text-sky-300 transition-colors">Orthopaedics</Link></li>
              <li><Link to="/departments" className="hover:text-sky-300 transition-colors">Paediatrics</Link></li>
              <li><Link to="/departments" className="hover:text-sky-300 transition-colors">Gynaecology</Link></li>
              <li><Link to="/departments" className="hover:text-sky-300 transition-colors">Dermatology &amp; Dentistry</Link></li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h3 className="text-white font-semibold text-sm uppercase tracking-wider mb-4">
              Contact Info
            </h3>
            <ul className="space-y-3 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-1" />
                <span>{HOSPITAL_INFO.address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-sky-400 shrink-0" />
                <span>{HOSPITAL_INFO.phone}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-sky-400 shrink-0" />
                <span>{HOSPITAL_INFO.email}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-800 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} CityCare Hospital (Demo Project). All rights reserved.</p>
          <p>Fictional hospital data for demonstration &amp; learning purposes only.</p>
        </div>
      </div>
    </footer>
  );
}
