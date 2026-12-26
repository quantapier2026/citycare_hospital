import { useState } from 'react';
import { MapPin, Phone, Mail, Clock, Send, CheckCircle2 } from 'lucide-react';
import { HOSPITAL_INFO } from '../data/mockData';

export default function ContactPage() {
  const [submitted, setSubmitted] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', message: '' });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <div className="bg-slate-50 min-h-screen">
      <section className="bg-[#0A2540] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <span className="text-xs font-bold uppercase tracking-widest text-sky-300">
            Get in Touch
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold mt-2 mb-3">Contact CityCare Hospital</h1>
          <p className="text-slate-300 max-w-2xl text-sm sm:text-base">
            Have a general inquiry or feedback? Reach out to our front desk team.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid lg:grid-cols-2 gap-10">
        {/* Info + Map Placeholder */}
        <div className="space-y-6">
          <div className="bg-white p-7 rounded-2xl border border-slate-200/80 shadow-xs space-y-5">
            <h2 className="text-xl font-bold text-[#0A2540]">Hospital Information (Fictional)</h2>
            <div className="flex items-start gap-3 text-sm text-slate-600">
              <MapPin className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0A2540]">Address</p>
                <p>{HOSPITAL_INFO.address}</p>
              </div>
            </div>
            <div className="flex items-start gap-3 text-sm text-slate-600">
              <Phone className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0A2540]">Phone &amp; Emergency</p>
                <p>Reception: {HOSPITAL_INFO.phone}</p>
                <p className="text-rose-600 font-medium">24/7 Emergency: {HOSPITAL_INFO.emergencyPhone}</p>
              </div>
            </div>
            <div className="flex items-start gap-3 text-sm text-slate-600">
              <Mail className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0A2540]">Email</p>
                <p>{HOSPITAL_INFO.email}</p>
              </div>
            </div>
            <div className="flex items-start gap-3 text-sm text-slate-600">
              <Clock className="w-5 h-5 text-sky-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold text-[#0A2540]">Hours</p>
                <p>{HOSPITAL_INFO.hours}</p>
              </div>
            </div>
          </div>

          {/* Map Placeholder */}
          <div className="bg-sky-100/70 border border-sky-200 rounded-2xl h-64 flex flex-col items-center justify-center text-center p-6">
            <MapPin className="w-10 h-10 text-sky-600 mb-2" />
            <p className="font-bold text-[#0A2540]">Interactive Map Placeholder</p>
            <p className="text-xs text-slate-600 max-w-xs mt-1">
              42 Healthcare Boulevard, Indiranagar, Bengaluru 560038 (Demo Location)
            </p>
          </div>
        </div>

        {/* Contact Form */}
        <div className="bg-white p-8 rounded-2xl border border-slate-200/80 shadow-xs">
          <h2 className="text-xl font-bold text-[#0A2540] mb-2">Send Us a Message</h2>
          <p className="text-xs text-slate-500 mb-6">
            Do not submit real medical records or urgent emergency requests here.
          </p>

          {submitted ? (
            <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
              <h3 className="font-bold text-emerald-900">Message Received (Demo)</h3>
              <p className="text-xs text-emerald-700 mt-1 mb-4">
                Thank you, {form.name}. Our demo front-desk team will review your inquiry.
              </p>
              <button
                onClick={() => {
                  setSubmitted(false);
                  setForm({ name: '', email: '', phone: '', message: '' });
                }}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                Send Another Message
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
                <input
                  required
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Aarav Sharma"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="aarav@example.com"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone</label>
                  <input
                    required
                    type="tel"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Message</label>
                <textarea
                  required
                  rows={4}
                  value={form.message}
                  onChange={(e) => setForm({ ...form, message: e.target.value })}
                  placeholder="How can we help you?"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-sky-500"
                />
              </div>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition-colors"
              >
                <Send className="w-4 h-4" />
                Submit Inquiry
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
