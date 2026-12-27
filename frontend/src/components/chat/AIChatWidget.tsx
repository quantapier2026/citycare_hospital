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
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { HOSPITAL_INFO } from '../../data/mockData';
import { api, type ChatResponse } from '../../services/api';
import { useAccessibility } from '../../context/AccessibilityContext';

interface Message {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  ui_type?: ChatResponse['ui_type'];
  ui_data?: any;
}

const INITIAL_MESSAGES: Message[] = [
  {
    id: 'msg-1',
    sender: 'bot',
    text: 'Hello! Welcome to CityCare Hospital. I am Maya, your AI Receptionist. How may I assist you today? I can help you explore departments, find a doctor, check real-time slots, or book/cancel an appointment.',
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  },
];

const QUICK_PROMPTS = [
  'Show departments',
  'I need a cardiologist',
  'Book an appointment',
  'Check / Cancel booking',
];

interface AIChatWidgetProps {
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

// Floating AI Receptionist ("Maya") chat widget connected to POST /api/chat.
// Supports live Gemini / Demo Mode responses, interactive doctor/slot/booking cards,
// Escape-to-close focus restoration, and screen-reader live log announcements.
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
  const [sessionId] = useState(() => `sess-${Math.random().toString(36).slice(2, 10)}`);
  const [mode, setMode] = useState<'gemini' | 'claude' | 'demo'>('demo');
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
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

  // Sends a user message (or quick prompt/slot button click) to the backend AI receptionist
  // and appends Maya's reply plus any structured doctor/slot/confirmation cards.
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
      const res = await api.sendChatMessage(sessionId, trimmed);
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
      const errText = `Sorry, I could not reach the hospital server. (${err instanceof Error ? err.message : 'Network error'})`;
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
            className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[410px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[580px]"
          >
            {/* Header */}
            <div className="bg-[#0A2540] text-white px-4 py-3.5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-sky-500/20 border border-sky-400/40 flex items-center justify-center">
                  <Bot className="w-5 h-5 text-sky-300" aria-hidden="true" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <h2 id="maya-chat-title" className="font-semibold text-sm">
                      {t.chat.title}
                    </h2>
                    {mode === 'demo' && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-500/20 text-sky-200">
                        <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                        Demo Mode
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-sky-100">{t.chat.textAlternativeNote}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  launcherRef.current?.focus();
                }}
                className="p-2 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
                aria-label={t.chat.close}
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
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
              aria-label="Conversation with Maya AI Receptionist"
              className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70"
            >
              {messages.map((msg) => (
                <div key={msg.id} className="space-y-2">
                  <div
                    className={`flex items-end gap-2 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    {msg.sender === 'bot' && (
                      <div className="w-6 h-6 rounded-full bg-[#0A2540] text-white flex items-center justify-center shrink-0">
                        <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    )}
                    <div
                      className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                        msg.sender === 'user'
                          ? 'bg-[#12558B] text-white rounded-br-xs'
                          : 'bg-white text-slate-800 border border-slate-200/80 shadow-2xs rounded-bl-xs'
                      }`}
                    >
                      <span className="sr-only">
                        {msg.sender === 'user' ? 'You said: ' : 'Maya said: '}
                      </span>
                      {msg.text}
                      <span
                        className={`block text-[10px] mt-1 ${
                          msg.sender === 'user' ? 'text-sky-100' : 'text-slate-600'
                        }`}
                      >
                        {msg.timestamp}
                      </span>
                    </div>
                    {msg.sender === 'user' && (
                      <div className="w-6 h-6 rounded-full bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
                        <User className="w-3.5 h-3.5" aria-hidden="true" />
                      </div>
                    )}
                  </div>

                  {/* Interactive Doctor Cards */}
                  {msg.ui_type === 'doctors' && Array.isArray(msg.ui_data) && (
                    <div className="pl-8 space-y-2">
                      {msg.ui_data.map((doc: any) => (
                        <div
                          key={doc.id}
                          className="w-full p-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#1769AA] shadow-2xs space-y-2 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#102D46] truncate">{doc.name}</p>
                              <p className="text-[11px] text-[#12558B] truncate">
                                {doc.department_name} • ₹{doc.consultation_fee}
                                {doc.experience_years ? ` • ${doc.experience_years} yrs` : ''}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Link
                              to={doc.profile_url || `/doctors/${doc.id}`}
                              onClick={() => setIsOpen(false)}
                              aria-label={`View profile of ${doc.name}`}
                              className="flex-1 text-center text-[11px] font-semibold px-2 py-2 rounded-lg border border-slate-300 text-[#102D46] hover:bg-[#F7FAFC] transition-colors min-h-[36px] flex items-center justify-center"
                            >
                              View Profile
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleSend(`Check slots for ${doc.name}`)}
                              aria-label={`Check available slots for ${doc.name}`}
                              className="flex-1 text-[11px] font-semibold px-2 py-2 rounded-lg bg-[#EAF4FA] text-[#102D46] hover:bg-[#1769AA] hover:text-white transition-colors min-h-[36px]"
                            >
                              View Slots
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Interactive Slot Buttons */}
                  {msg.ui_type === 'slots' && msg.ui_data?.available_slots && (
                    <div className="pl-8 flex flex-wrap gap-1.5" role="group" aria-label="Available time slots">
                      {msg.ui_data.available_slots.map((slot: string) => (
                        <button
                          key={slot}
                          type="button"
                          onClick={() => handleSend(slot)}
                          aria-label={`Select time slot ${slot}`}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-white border border-sky-300 hover:bg-[#1769AA] hover:text-white text-[#102D46] text-[11px] font-semibold transition-colors min-h-[36px]"
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          {slot}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Booking Summary Card */}
                  {msg.ui_type === 'summary' && msg.ui_data && (
                    <div className="ml-8 p-3 rounded-xl bg-white border border-sky-200 shadow-xs text-xs space-y-1.5">
                      <p className="font-bold text-[#0A2540] flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#1769AA]" aria-hidden="true" /> Booking Summary
                      </p>
                      <p><strong>Doctor:</strong> {msg.ui_data.doctor_name} ({msg.ui_data.department_name})</p>
                      <p><strong>Date &amp; Time:</strong> {msg.ui_data.date} at {msg.ui_data.time} (IST)</p>
                      <p><strong>Patient:</strong> {msg.ui_data.patient_name} ({msg.ui_data.phone})</p>
                      <button
                        type="button"
                        onClick={() => handleSend('Confirm')}
                        className="mt-2 w-full py-2.5 rounded-lg bg-[#12558B] hover:bg-[#102D46] text-white font-semibold text-xs transition-colors min-h-[40px]"
                      >
                        Confirm Booking
                      </button>
                    </div>
                  )}

                  {/* Confirmation Card */}
                  {msg.ui_type === 'confirmation' && msg.ui_data && (
                    <div
                      role="status"
                      className="ml-8 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1"
                    >
                      <p className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" aria-hidden="true" /> Confirmed: {msg.ui_data.id}
                      </p>
                      <p className="text-emerald-900">
                        {msg.ui_data.doctor_name} • {msg.ui_data.appointment_date} at {msg.ui_data.appointment_time}
                      </p>
                    </div>
                  )}
                </div>
              ))}

              {isTyping && (
                <div className="flex items-center gap-2 text-xs text-slate-600" role="status">
                  <div className="w-6 h-6 rounded-full bg-[#0A2540] text-white flex items-center justify-center">
                    <Bot className="w-3.5 h-3.5" aria-hidden="true" />
                  </div>
                  <span className="bg-white border border-slate-200 rounded-full px-3 py-1.5">
                    {t.chat.typing}
                  </span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Quick Prompts */}
            <div
              className="px-3 py-2 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto"
              role="group"
              aria-label="Quick chat prompts"
            >
              {QUICK_PROMPTS.map((prompt) => (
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
                placeholder={t.chat.placeholder}
                className="flex-1 text-xs px-3.5 py-2.5 rounded-xl bg-slate-100 focus:bg-white border border-slate-300 focus:border-[#1769AA] min-h-[42px] transition-all"
              />
              <button
                type="submit"
                disabled={!input.trim() || isTyping}
                className="p-2.5 rounded-xl bg-[#12558B] hover:bg-[#102D46] disabled:opacity-40 text-white transition-colors min-h-[42px] min-w-[42px] flex items-center justify-center"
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
        className="ml-auto flex items-center gap-2.5 px-4 py-3.5 rounded-full bg-linear-to-r from-[#0A2540] to-[#1769AA] text-white shadow-xl hover:shadow-2xl transition-shadow min-h-[48px]"
      >
        <MessageSquareHeart className="w-5 h-5" aria-hidden="true" />
        <span className="text-sm font-semibold hidden sm:inline">{t.chat.launcher}</span>
      </motion.button>
    </div>
  );
}
