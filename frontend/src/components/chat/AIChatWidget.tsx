import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  MessageSquareHeart,
  X,
  Send,
  ShieldAlert,
  Bot,
  User,
  Sparkles,
  Clock,
  CheckCircle2,
  Calendar,
  RotateCcw,
  CalendarClock,
  XCircle,
  Lock,
  Globe,
  MapPin,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { HOSPITAL_INFO } from '../../data/mockData';
import { api, type ChatResponse } from '../../services/api';
import { useAccessibility } from '../../context/AccessibilityContext';
import { usePatientAuth } from '../../context/PatientAuthContext';

interface Message {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  ui_type?: ChatResponse['ui_type'];
  ui_data?: any;
}

const createWelcomeMessage = (patientName?: string): Message => ({
  id: `welcome-${Date.now()}`,
  sender: 'bot',
  text: patientName
    ? `Welcome back, ${patientName}! I am Maya, your CityCare AI Appointment Assistant. I can find doctors, check real-time availability, and book, reschedule, or cancel your appointments.`
    : 'Hello! Welcome to CityCare Hospital. I am Maya, your AI Appointment Assistant. I can help you find a doctor, check real-time availability, or book, reschedule, and cancel appointments.',
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
});

const PUBLIC_QUICK_ACTIONS = [
  'Book an appointment',
  'Find a doctor',
  'Check appointment availability',
  'Reschedule appointment',
  'Cancel appointment',
];

const PATIENT_QUICK_ACTIONS = [
  'Book an appointment',
  'Find a doctor',
  'My appointments',
  'Reschedule appointment',
  'Cancel appointment',
];

interface AIChatWidgetProps {
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

// Floating AI Appointment Assistant ("Maya") chat widget connected to POST /api/chat.
// Supports live Gemini / Demo Mode responses, authenticated patient workflows (my appointments,
// reschedule, cancel, auto-filled booking summary), interactive doctor/slot/summary cards,
// Escape-to-close focus restoration, and screen-reader live announcements.
export default function AIChatWidget({ isOpen: controlledOpen, onOpenChange }: AIChatWidgetProps = {}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen ?? internalOpen;
  const setIsOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(isOpen) : next;
    if (onOpenChange) {
      onOpenChange(resolved);
    } else {
      setInternalOpen(resolved);
    }
  };

  const { announce, t } = useAccessibility();
  const { patient, token } = usePatientAuth();
  const [sessionId, setSessionId] = useState(() => `sess-${Math.random().toString(36).slice(2, 10)}`);
  const [mode, setMode] = useState<'gemini' | 'claude' | 'demo'>('demo');
  const [messages, setMessages] = useState<Message[]>(() => [createWelcomeMessage(patient?.full_name)]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        launcherRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleReset = () => {
    setSessionId(`sess-${Math.random().toString(36).slice(2, 10)}`);
    setMessages([createWelcomeMessage(patient?.full_name)]);
    setInput('');
    announce('Started a new conversation with Maya.', 'polite');
  };

  const handleSend = async (textToSend?: string) => {
    const trimmed = (textToSend ?? input).trim();
    if (!trimmed || isTyping) return;

    const userMsg: Message = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput('');
    setIsTyping(true);
    announce(t.chat.typing, 'polite');

    try {
      const res = await api.sendChatMessage(sessionId, trimmed, token);
      setMode(res.mode);
      const botMsg: Message = {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: res.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        ui_type: res.ui_type,
        ui_data: res.ui_data,
      };
      setMessages((prev) => [...prev, botMsg]);
      announce(`Maya replied: ${res.reply.slice(0, 180)}`, 'polite');
    } catch (err) {
      const errText = `Sorry, I could not reach the hospital server right now. Please try again shortly. (${
        err instanceof Error ? err.message : 'Network error'
      })`;
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'bot',
          text: errText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
      announce(errText, 'assertive');
    } finally {
      setIsTyping(false);
    }
  };

  const quickActions = patient ? PATIENT_QUICK_ACTIONS : PUBLIC_QUICK_ACTIONS;

  return (
    <div className="fixed bottom-5 right-5 z-50">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            id="maya-chat-dialog"
            role="dialog"
            aria-modal="false"
            aria-labelledby="maya-chat-title"
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2 }}
            className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[440px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[640px]"
          >
            {/* Header */}
            <div className="bg-[#102D46] text-white px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5 text-sky-300" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 id="maya-chat-title" className="font-semibold text-sm truncate">
                      {t.chat.title}
                    </h2>
                    {mode === 'demo' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-500/20 text-sky-200">
                        <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                        Smart Mode
                      </span>
                    )}
                    {patient && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-200">
                        Signed In
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-sky-100 truncate">
                    Real-time doctor availability &amp; booking
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleReset}
                  title="New conversation"
                  className="p-2 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
                  aria-label="Reset conversation"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    launcherRef.current?.focus();
                  }}
                  className="p-2 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors min-h-[38px] min-w-[38px] flex items-center justify-center"
                  aria-label={t.chat.close}
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Emergency Notice */}
            <div className="bg-amber-50 border-b border-amber-200 px-3.5 py-2 flex items-start gap-2 text-[11px] text-amber-950">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Not for medical emergencies or diagnoses. For urgent care, call{' '}
                <strong>{HOSPITAL_INFO.emergencyPhone}</strong>.
              </span>
            </div>

            {/* Messages */}
            <div
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              aria-label="Conversation with Maya AI Appointment Assistant"
              className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F7FAFC]"
            >
              {messages.map((msg) => (
                <div key={msg.id} className="space-y-2">
                  <div
                    className={`flex items-end gap-2 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.sender === 'bot' && (
                      <div className="w-6 h-6 rounded-full bg-[#102D46] text-white flex items-center justify-center shrink-0">
                        <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    )}
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                        msg.sender === 'user'
                          ? 'bg-[#1769AA] text-white rounded-br-xs'
                          : 'bg-white text-[#172B3A] border border-slate-200/80 shadow-2xs rounded-bl-xs'
                      }`}
                    >
                      <span className="sr-only">
                        {msg.sender === 'user' ? 'You said: ' : 'Maya said: '}
                      </span>
                      {msg.text}
                      <span
                        className={`block text-[10px] mt-1 ${
                          msg.sender === 'user' ? 'text-sky-100' : 'text-slate-500'
                        }`}
                      >
                        {msg.timestamp}
                      </span>
                    </div>
                    {msg.sender === 'user' && (
                      <div className="w-6 h-6 rounded-full bg-[#EAF4FA] text-[#102D46] flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  {/* Doctor Recommendation Cards */}
                  {msg.ui_type === 'doctors' && Array.isArray(msg.ui_data) && (
                    <div className="pl-8 space-y-2.5">
                      {msg.ui_data.map((doc: any) => (
                        <div
                          key={doc.id}
                          className="w-full p-3 rounded-xl bg-white border border-slate-200 hover:border-[#1769AA] shadow-2xs space-y-2 transition-colors"
                        >
                          <div className="flex items-start gap-2.5">
                            {doc.profile_image ? (
                              <img
                                src={doc.profile_image}
                                alt={doc.name}
                                className="w-11 h-11 rounded-full object-cover border border-slate-200 shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-full bg-[#EAF4FA] text-[#102D46] flex items-center justify-center font-bold text-xs shrink-0">
                                {doc.name?.slice(0, 2) || 'DR'}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#102D46] truncate">{doc.name}</p>
                              <p className="text-[11px] font-medium text-[#1769AA] truncate">
                                {doc.specialty || doc.department_name}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-0.5">
                                ₹{doc.consultation_fee} • {doc.experience_years} yrs exp
                              </p>
                              {Array.isArray(doc.languages) && doc.languages.length > 0 && (
                                <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5 truncate">
                                  <Globe className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                                  {doc.languages.join(', ')}
                                </p>
                              )}
                            </div>
                          </div>
                          {Array.isArray(doc.available_slots_preview) && doc.available_slots_preview.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {doc.available_slots_preview.slice(0, 3).map((slot: string) => (
                                <span
                                  key={slot}
                                  className="text-[10px] px-2 py-0.5 rounded-md bg-[#EAF4FA] text-[#102D46] font-medium"
                                >
                                  {slot}
                                </span>
                              ))}
                            </div>
                          )}
                          <div className="flex items-center gap-1.5">
                            <Link
                              to={doc.profile_url || `/doctors/${doc.id}`}
                              onClick={() => setIsOpen(false)}
                              aria-label={`View profile of ${doc.name}`}
                              className="flex-1 text-center text-[11px] font-semibold px-2 py-1.5 rounded-lg border border-slate-300 text-[#102D46] hover:bg-[#F7FAFC] transition-colors min-h-[34px] flex items-center justify-center"
                            >
                              View Profile
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleSend(`Book appointment with ${doc.name}`)}
                              aria-label={`Check slots and book with ${doc.name}`}
                              className="flex-1 text-[11px] font-semibold px-2 py-1.5 rounded-lg bg-[#1769AA] text-white hover:bg-[#102D46] transition-colors min-h-[34px]"
                            >
                              Book / View Slots
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Real-Time Slot Buttons (Booking or Reschedule) */}
                  {(msg.ui_type === 'slots' || msg.ui_type === 'reschedule_slots') && msg.ui_data && (
                    <div className="ml-8 p-3 rounded-xl bg-white border border-sky-200 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#102D46]">
                        <span className="font-semibold flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" />
                          {msg.ui_data.date || msg.ui_data.appointment_date} (IST)
                        </span>
                        {msg.ui_data.consultation_room && (
                          <span className="text-slate-500 flex items-center gap-0.5 truncate">
                            <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {msg.ui_data.consultation_room}
                          </span>
                        )}
                      </div>
                      {Array.isArray(msg.ui_data.available_slots) && msg.ui_data.available_slots.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Available time slots">
                          {msg.ui_data.available_slots.map((slot: string) => (
                            <button
                              key={slot}
                              type="button"
                              onClick={() => handleSend(slot)}
                              aria-label={`Select time slot ${slot}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#F7FAFC] border border-sky-300 hover:bg-[#1769AA] hover:text-white text-[#102D46] text-[11px] font-semibold transition-colors min-h-[34px]"
                            >
                              <Clock className="w-3 h-3" aria-hidden="true" />
                              {slot}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-amber-800 bg-amber-50 p-2 rounded-lg">
                          {msg.ui_data.reason || 'No available slots on this date.'}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Booking Summary Card */}
                  {msg.ui_type === 'summary' && msg.ui_data && (
                    <div className="ml-8 p-3.5 rounded-xl bg-white border border-sky-300 shadow-xs text-xs space-y-1.5">
                      <p className="font-bold text-[#102D46] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" /> Review Booking Summary
                      </p>
                      <div className="text-[11px] space-y-1 text-slate-700 pt-1 border-t border-slate-100">
                        <p><strong>Doctor:</strong> {msg.ui_data.doctor_name}</p>
                        <p><strong>Department:</strong> {msg.ui_data.department_name}</p>
                        <p><strong>Date &amp; Time:</strong> {msg.ui_data.date} at {msg.ui_data.time} (IST)</p>
                        {msg.ui_data.consultation_fee !== undefined && (
                          <p><strong>Consultation Fee:</strong> ₹{msg.ui_data.consultation_fee}</p>
                        )}
                        <p><strong>Patient:</strong> {msg.ui_data.patient_name} ({msg.ui_data.phone})</p>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => handleSend('No')}
                          className="flex-1 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-[11px]"
                        >
                          Cancel Draft
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSend('Confirm')}
                          className="flex-1 py-2 rounded-lg bg-[#1769AA] hover:bg-[#102D46] text-white font-semibold text-[11px]"
                        >
                          Confirm Booking
                        </button>
                      </div>
                    </div>
                  )}

                  {/* My Appointments Cards (Authenticated) */}
                  {msg.ui_type === 'my_appointments' && Array.isArray(msg.ui_data) && (
                    <div className="pl-8 space-y-2">
                      {msg.ui_data.map((appt: any) => (
                        <div
                          key={appt.id}
                          className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs text-xs space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-[#102D46] truncate">{appt.doctor_name}</p>
                              <p className="text-[11px] text-[#1769AA]">{appt.department_name} • {appt.id}</p>
                              <p className="text-[11px] text-slate-600 mt-0.5">
                                {appt.appointment_date} at {appt.appointment_time} (IST)
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${
                                appt.status === 'confirmed'
                                  ? 'bg-emerald-50 text-emerald-800'
                                  : appt.status === 'cancelled'
                                  ? 'bg-rose-50 text-rose-800'
                                  : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {appt.status}
                            </span>
                          </div>
                          {(appt.can_reschedule || appt.can_cancel) && (
                            <div className="flex gap-1.5">
                              {appt.can_reschedule && (
                                <button
                                  type="button"
                                  onClick={() => handleSend(`Reschedule ${appt.id}`)}
                                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-[#EAF4FA] text-[#102D46] hover:bg-[#1769AA] hover:text-white text-[11px] font-semibold transition-colors"
                                >
                                  <CalendarClock className="w-3 h-3" aria-hidden="true" />
                                  Reschedule
                                </button>
                              )}
                              {appt.can_cancel && (
                                <button
                                  type="button"
                                  onClick={() => handleSend(`Cancel ${appt.id}`)}
                                  className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-[11px] font-semibold transition-colors"
                                >
                                  <XCircle className="w-3 h-3" aria-hidden="true" />
                                  Cancel
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Reschedule Summary Card */}
                  {msg.ui_type === 'reschedule_summary' && msg.ui_data && (
                    <div className="ml-8 p-3.5 rounded-xl bg-white border border-sky-300 shadow-xs text-xs space-y-1.5">
                      <p className="font-bold text-[#102D46] flex items-center gap-1.5">
                        <CalendarClock className="w-4 h-4 text-[#1769AA]" aria-hidden="true" /> Confirm Reschedule
                      </p>
                      <div className="text-[11px] space-y-1 text-slate-700 pt-1 border-t border-slate-100">
                        <p><strong>Ref:</strong> {msg.ui_data.appointment_id}</p>
                        <p><strong>Doctor:</strong> {msg.ui_data.doctor_name}</p>
                        <p className="text-slate-500"><strong>Old:</strong> {msg.ui_data.old_date} at {msg.ui_data.old_time}</p>
                        <p className="text-[#1769AA] font-semibold"><strong>New:</strong> {msg.ui_data.new_date} at {msg.ui_data.new_time} (IST)</p>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => handleSend('Keep current')}
                          className="flex-1 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-[11px]"
                        >
                          Keep Current
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSend('Confirm')}
                          className="flex-1 py-2 rounded-lg bg-[#1769AA] hover:bg-[#102D46] text-white font-semibold text-[11px]"
                        >
                          Confirm Reschedule
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Cancel Confirmation Card */}
                  {msg.ui_type === 'cancel_summary' && msg.ui_data && (
                    <div className="ml-8 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs space-y-1.5">
                      <p className="font-bold text-rose-900 flex items-center gap-1.5">
                        <XCircle className="w-4 h-4 text-rose-700" aria-hidden="true" /> Confirm Cancellation
                      </p>
                      <div className="text-[11px] space-y-1 text-rose-900/90 pt-1 border-t border-rose-200/70">
                        <p><strong>Ref:</strong> {msg.ui_data.id}</p>
                        <p><strong>Doctor:</strong> {msg.ui_data.doctor_name}</p>
                        <p><strong>Date &amp; Time:</strong> {msg.ui_data.appointment_date} at {msg.ui_data.appointment_time} (IST)</p>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => handleSend('Keep appointment')}
                          className="flex-1 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-[11px]"
                        >
                          Keep Appointment
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSend('Confirm')}
                          className="flex-1 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold text-[11px]"
                        >
                          Confirm Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Confirmation / Rescheduled / Cancelled Result Cards */}
                  {(msg.ui_type === 'confirmation' || msg.ui_type === 'rescheduled') && msg.ui_data && (
                    <div
                      role="status"
                      className="ml-8 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1"
                    >
                      <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                        {msg.ui_type === 'rescheduled' ? 'Rescheduled' : 'Confirmed'}: {msg.ui_data.id}
                      </p>
                      <p className="text-emerald-900 text-[11px]">
                        {msg.ui_data.doctor_name} • {msg.ui_data.appointment_date} at {msg.ui_data.appointment_time} (IST)
                      </p>
                    </div>
                  )}

                  {msg.ui_type === 'cancelled' && msg.ui_data && (
                    <div
                      role="status"
                      className="ml-8 p-3 rounded-xl bg-slate-100 border border-slate-300 text-xs space-y-1"
                    >
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <XCircle className="w-4 h-4 text-slate-700" aria-hidden="true" />
                        Cancelled: {msg.ui_data.id}
                      </p>
                      <p className="text-slate-700 text-[11px]">
                        Slot released. You can book a new appointment anytime.
                      </p>
                    </div>
                  )}

                  {/* Auth Required Prompt */}
                  {msg.ui_type === 'auth_required' && (
                    <div className="ml-8 p-3 rounded-xl bg-[#EAF4FA] border border-sky-200 text-xs space-y-2">
                      <p className="font-semibold text-[#102D46] flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" /> Patient Sign-In Required
                      </p>
                      <p className="text-[11px] text-slate-700">
                        Sign in to protect your privacy while viewing, rescheduling, or cancelling appointments.
                      </p>
                      <Link
                        to="/portal/login"
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center justify-center w-full py-2 rounded-lg bg-[#102D46] hover:bg-[#1769AA] text-white font-semibold text-[11px] transition-colors"
                      >
                        Go to Patient Portal Login
                      </Link>
                    </div>
                  )}
                </div>
              ))}

              {isTyping && (
                <div className="flex items-center gap-2 text-xs text-slate-600" role="status">
                  <div className="w-6 h-6 rounded-full bg-[#102D46] text-white flex items-center justify-center">
                    <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <span className="bg-white border border-slate-200 rounded-full px-3 py-1.5">
                    {t.chat.typing}
                  </span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Quick Action Buttons */}
            <div
              className="px-3 py-2 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto"
              role="group"
              aria-label="Quick appointment actions"
            >
              {quickActions.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => handleSend(prompt)}
                  className="shrink-0 text-[11px] font-semibold px-3 py-1.5 rounded-full bg-[#EAF4FA] text-[#102D46] hover:bg-[#1769AA] hover:text-white border border-sky-200 transition-colors min-h-[34px]"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
            >
              <label htmlFor="maya-chat-input" className="sr-only">
                {t.chat.placeholder}
              </label>
              <input
                ref={inputRef}
                id="maya-chat-input"
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask e.g. 'Cardiologist tomorrow'..."
                className="flex-1 text-xs px-3.5 py-2.5 rounded-xl bg-slate-100 focus:bg-white border border-slate-300 focus:border-[#1769AA] min-h-[42px] transition-all"
              />
              <button
                type="submit"
                disabled={!input.trim() || isTyping}
                className="p-2.5 rounded-xl bg-[#1769AA] hover:bg-[#102D46] disabled:opacity-40 text-white transition-colors min-h-[42px] min-w-[42px] flex items-center justify-center"
                aria-label={t.chat.send}
              >
                <Send className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <motion.button
        ref={launcherRef}
        type="button"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.96 }}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="maya-chat-dialog"
        aria-label={isOpen ? t.chat.close : `Open ${t.chat.launcher}`}
        className="ml-auto flex items-center gap-2.5 px-4 py-3.5 rounded-full bg-linear-to-r from-[#102D46] to-[#1769AA] text-white shadow-xl hover:shadow-2xl transition-shadow min-h-[48px]"
      >
        <MessageSquareHeart className="w-5 h-5" aria-hidden="true" />
        <span className="text-sm font-semibold hidden sm:inline">{t.chat.launcher}</span>
      </motion.button>
    </div>
  );
}
