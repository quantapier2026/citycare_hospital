import { Link } from 'react-router-dom';
import { Plus, Phone, Mail, MapPin, Clock, PhoneCall } from 'lucide-react';
import { HOSPITAL_INFO } from '../../data/mockData';

// Global site footer displaying hospital brand summary, 24/7 emergency line,
// quick links, medical departments, and contact/operating hours.
export default function Footer() {
  return (
    <footer className="bg-[#102D46] text-slate-300 mt-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-12">
          {/* Brand */}
          <div className="lg:pr-4">
            <Link to="/" className="flex items-center gap-3 mb-5">
              <div className="w-9 h-9 rounded-md bg-[#1769AA] flex items-center justify-center text-white">
                <Plus className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div className="leading-none">
                <span className="font-editorial text-xl font-semibold text-white block">
                  CityCare
                </span>
                <span className="text-[10px] font-semibold tracking-[0.22em] uppercase text-[#EAF4FA]/80 mt-0.5 block">
                  Hospital
                </span>
              </div>
            </Link>
            <p className="text-sm text-slate-300/90 leading-relaxed mb-5">
              Delivering compassionate, patient-centred healthcare with modern facilities,
              experienced specialists, and seamless appointment scheduling.
            </p>
            <div className="border-l-2 border-[#1769AA] pl-3.5 py-1">
              <p className="text-[11px] uppercase tracking-wider font-semibold text-[#EAF4FA]">
                24/7 Emergency Line
              </p>
              <a
                href={`tel:${HOSPITAL_INFO.emergencyPhone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white hover:text-[#EAF4FA] mt-1 transition-colors"
              >
                <PhoneCall className="w-3.5 h-3.5 text-sky-300" />
                {HOSPITAL_INFO.emergencyPhone}
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h2 className="text-white font-semibold text-xs uppercase tracking-[0.16em] mb-5">
              Quick Links
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/" className="hover:text-white transition-colors">Home</Link></li>
              <li><Link to="/about" className="hover:text-white transition-colors">About Us</Link></li>
              <li><Link to="/doctors" className="hover:text-white transition-colors">Our Doctors</Link></li>
              <li><Link to="/departments" className="hover:text-white transition-colors">Departments</Link></li>
              <li><Link to="/services" className="hover:text-white transition-colors">Services</Link></li>
              <li><Link to="/appointments" className="hover:text-white transition-colors">Book Appointment</Link></li>
              <li><Link to="/contact" className="hover:text-white transition-colors">Contact Us</Link></li>
              <li><Link to="/case-study" className="hover:text-white transition-colors">Portfolio Case Study</Link></li>
            </ul>
          </div>

          {/* Departments */}
          <div>
            <h2 className="text-white font-semibold text-xs uppercase tracking-[0.16em] mb-5">
              Departments
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li><Link to="/departments" className="hover:text-white transition-colors">Cardiology</Link></li>
              <li><Link to="/departments" className="hover:text-white transition-colors">Neurology</Link></li>
              <li><Link to="/departments" className="hover:text-white transition-colors">Orthopaedics</Link></li>
              <li><Link to="/departments" className="hover:text-white transition-colors">Dermatology</Link></li>
              <li><Link to="/departments" className="hover:text-white transition-colors">Paediatrics</Link></li>
              <li><Link to="/departments" className="hover:text-white transition-colors">General Medicine</Link></li>
              <li><Link to="/departments" className="hover:text-white transition-colors">Gynaecology</Link></li>
              <li><Link to="/departments" className="hover:text-white transition-colors">Dentistry</Link></li>
            </ul>
          </div>

          {/* Contact */}
          <div>
            <h2 className="text-white font-semibold text-xs uppercase tracking-[0.16em] mb-5">
              Contact &amp; Hours
            </h2>
            <ul className="space-y-3.5 text-sm">
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-sky-300 shrink-0 mt-1" />
                <span>{HOSPITAL_INFO.address}</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-sky-300 shrink-0" />
                <a href={`tel:${HOSPITAL_INFO.phone.replace(/\s+/g, '')}`} className="hover:text-white transition-colors">
                  {HOSPITAL_INFO.phone}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-sky-300 shrink-0" />
                <a href={`mailto:${HOSPITAL_INFO.email}`} className="hover:text-white transition-colors">
                  {HOSPITAL_INFO.email}
                </a>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-sky-300 shrink-0 mt-1" />
                <span className="text-xs leading-relaxed text-slate-300/90">
                  {HOSPITAL_INFO.hours}
                </span>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/10 mt-12 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-300">
          <p>© {new Date().getFullYear()} CityCare Hospital (Demo Project). All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/about" className="hover:text-white underline-offset-4 hover:underline transition-colors">
              Privacy Policy
            </Link>
            <Link to="/about" className="hover:text-white underline-offset-4 hover:underline transition-colors">
              Terms &amp; Conditions
            </Link>
            <span className="text-slate-300">Fictional demo data</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
