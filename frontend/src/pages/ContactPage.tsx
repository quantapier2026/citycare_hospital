import { useState } from 'react';
import { MapPin, Phone, Mail, Clock, Send, CheckCircle2, AlertCircle } from 'lucide-react';
import { HOSPITAL_INFO } from '../data/mockData';
import { useAccessibility } from '../context/AccessibilityContext';
import SEOHead from '../components/seo/SEOHead';
import { buildBreadcrumbSchema, buildHospitalSchema, buildWebPageSchema } from '../utils/seoSchemas';

// Contact page (/contact) displaying hospital address, emergency helpline, operating hours,
// and an accessible inquiry form with inline validation and visual/screen-reader alerts.
export default function ContactPage() {
  const { showVisualAlert } = useAccessibility();
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = () => {
    const next: Record<string, string> = {};
    if (!form.name.trim()) next.name = 'Please enter your full name.';
    if (!form.email.trim() || !form.email.includes('@'))
      next.email = 'Please enter a valid email address.';
    if (!form.phone.trim() || form.phone.trim().length < 7)
      next.phone = 'Please enter a valid phone number.';
    if (!form.message.trim() || form.message.trim().length < 5)
      next.message = 'Please enter a brief message (at least 5 characters).';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) {
      showVisualAlert('Please correct the highlighted fields before submitting.', 'error');
      return;
    }
    setSubmitted(true);
    showVisualAlert('Your inquiry has been received (Demo).', 'success');
  };

  return (
    <div className="bg-slate-50 min-h-screen">
      <SEOHead
        title="Contact CityCare Hospital | Address, Emergency Helpline &amp; Hours"
        description="Contact CityCare Hospital at 42 Healthcare Boulevard, Indiranagar, Bengaluru 560038. View reception hours, 24/7 emergency helpline, and send a general inquiry."
        canonicalPath="/contact"
        schemas={[
          buildHospitalSchema(),
          buildWebPageSchema({
            title: 'Contact CityCare Hospital',
            description: 'Address, phone numbers, opening hours, and inquiry form for CityCare Hospital.',
            path: '/contact',
          }),
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Contact', path: '/contact' },
          ]),
        ]}
      />
      <section className="bg-[#0A2540] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            Get in Touch
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold mt-2 mb-3">Contact CityCare Hospital</h1>
          <p className="text-slate-200 max-w-2xl text-sm sm:text-base">
            Have a general inquiry or feedback? Reach out to our front desk team.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid lg:grid-cols-2 gap-10">
        {/* Info + Map Placeholder */}
        <div className="space-y-6">
          <div className="bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-xl font-bold text-[#0A2540]">Hospital Information (Fictional)</h2>
            <div className="flex items-start gap-3 text-sm text-slate-700">
              <MapPin className="w-5 h-5 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#0A2540]">Address</p>
                <p>{HOSPITAL_INFO.address}</p>
              </div>
            </div>
            <div className="flex items-start gap-3 text-sm text-slate-700">
              <Phone className="w-5 h-5 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#0A2540]">Phone &amp; Emergency</p>
                <p>
                  Reception:{' '}
                  <a
                    href={`tel:${HOSPITAL_INFO.phone.replace(/\s+/g, '')}`}
                    className="text-[#12558B] underline hover:text-[#102D46]"
                  >
                    {HOSPITAL_INFO.phone}
                  </a>
                </p>
                <p className="text-rose-700 font-semibold">
                  24/7 Emergency:{' '}
                  <a
                    href={`tel:${HOSPITAL_INFO.emergencyPhone.replace(/\s+/g, '')}`}
                    className="underline"
                  >
                    {HOSPITAL_INFO.emergencyPhone}
                  </a>
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 text-sm text-slate-700">
              <Mail className="w-5 h-5 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#0A2540]">Email</p>
                <a
                  href={`mailto:${HOSPITAL_INFO.email}`}
                  className="text-[#12558B] underline hover:text-[#102D46]"
                >
                  {HOSPITAL_INFO.email}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-3 text-sm text-slate-700">
              <Clock className="w-5 h-5 text-[#1769AA] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold text-[#0A2540]">Hours</p>
                <p>{HOSPITAL_INFO.hours}</p>
              </div>
            </div>
          </div>

          {/* Map Placeholder */}
          <div
            role="region"
            aria-label="Hospital location summary"
            className="bg-sky-50 border border-sky-200 rounded-2xl h-64 flex flex-col items-center justify-center text-center p-6"
          >
            <MapPin className="w-10 h-10 text-[#1769AA] mb-2" aria-hidden="true" />
            <p className="font-bold text-[#0A2540]">Interactive Map Location</p>
            <p className="text-xs text-slate-700 max-w-xs mt-1">
              42 Healthcare Boulevard, Indiranagar, Bengaluru 560038 (Demo Location)
            </p>
          </div>
        </div>

        {/* Contact Form */}
        <div className="bg-white p-8 rounded-2xl border border-slate-200/80 shadow-xs">
          <h2 className="text-xl font-bold text-[#0A2540] mb-2">Send Us a Message</h2>
          <p id="contact-form-note" className="text-xs text-slate-600 mb-6">
            Do not submit real medical records or urgent emergency requests here. All fields marked
            with an asterisk (*) are required.
          </p>

          {submitted ? (
            <div
              role="status"
              aria-live="polite"
              className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center"
            >
              <CheckCircle2 className="w-10 h-10 text-emerald-700 mx-auto mb-3" aria-hidden="true" />
              <h3 className="font-bold text-emerald-900">Message Received (Demo)</h3>
              <p className="text-xs text-emerald-800 mt-1 mb-4">
                Thank you, {form.name}. Our demo front-desk team will review your inquiry.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setForm({ name: '', email: '', phone: '', message: '' });
                  setErrors({});
                }}
                className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold min-h-[44px]"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} noValidate aria-describedby="contact-form-note" className="space-y-4">
              {Object.keys(errors).length > 0 && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Please fix {Object.keys(errors).length} error(s) in the form below.</span>
                </div>
              )}

              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Full Name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="contact-name"
                  required
                  type="text"
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
                  }}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'contact-name-err' : undefined}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
                />
                {errors.name && (
                  <p id="contact-name-err" role="alert" className="text-xs text-rose-700 mt-1 font-medium">
                    {errors.name}
                  </p>
                )}
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="contact-email" className="block text-xs font-semibold text-slate-800 mb-1.5">
                    Email <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="contact-email"
                    required
                    type="email"
                    autoComplete="email"
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      if (errors.email) setErrors((prev) => ({ ...prev, email: '' }));
                    }}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'contact-email-err' : undefined}
                    placeholder="aarav@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
                  />
                  {errors.email && (
                    <p id="contact-email-err" role="alert" className="text-xs text-rose-700 mt-1 font-medium">
                      {errors.email}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="contact-phone" className="block text-xs font-semibold text-slate-800 mb-1.5">
                    Phone <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="contact-phone"
                    required
                    type="tel"
                    autoComplete="tel"
                    value={form.phone}
                    onChange={(e) => {
                      setForm({ ...form, phone: e.target.value });
                      if (errors.phone) setErrors((prev) => ({ ...prev, phone: '' }));
                    }}
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? 'contact-phone-err' : undefined}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#1769AA] min-h-[44px]"
                  />
                  {errors.phone && (
                    <p id="contact-phone-err" role="alert" className="text-xs text-rose-700 mt-1 font-medium">
                      {errors.phone}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-semibold text-slate-800 mb-1.5">
                  Message <span aria-hidden="true">*</span>
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={4}
                  value={form.message}
                  onChange={(e) => {
                    setForm({ ...form, message: e.target.value });
                    if (errors.message) setErrors((prev) => ({ ...prev, message: '' }));
                  }}
                  aria-invalid={Boolean(errors.message)}
                  aria-describedby={errors.message ? 'contact-msg-err' : undefined}
                  placeholder="How can we help you?"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:border-[#1769AA]"
                />
                {errors.message && (
                  <p id="contact-msg-err" role="alert" className="text-xs text-rose-700 mt-1 font-medium">
                    {errors.message}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#12558B] hover:bg-[#102D46] text-white text-sm font-semibold min-h-[44px] transition-colors"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                Submit Inquiry
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
