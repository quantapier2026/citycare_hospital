import { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  Contrast,
  Eye,
  Heading,
  Languages,
  Link2,
  Minus,
  Moon,
  MousePointer,
  PauseCircle,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Type,
  X,
  AlignJustify,
  Space,
} from 'lucide-react';
import { useAccessibility } from '../../context/AccessibilityContext';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Floating accessibility button and modal settings panel (WCAG 2.2 AA).
// Lets users adjust text size, contrast/theme modes, typography spacing, motion, cursor, and language.
export default function AccessibilityToolbar() {
  const {
    prefs,
    activeCount,
    increaseTextSize,
    decreaseTextSize,
    resetTextSize,
    setContrastMode,
    toggleGrayscale,
    toggleHighlightLinks,
    toggleHighlightHeadings,
    cycleLineSpacing,
    cycleLetterSpacing,
    toggleDyslexiaFont,
    toggleReduceAnimations,
    togglePauseAnimations,
    toggleLargeCursor,
    setLanguage,
    resetAll,
    announce,
    t,
  } = useAccessibility();

  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      const closeBtn = panelRef.current?.querySelector<HTMLElement>('[data-a11y-close]');
      closeBtn?.focus();
    }, 10);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  const closePanel = () => {
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  return (
    <div className="fixed bottom-5 left-5 z-50">
      {/* Floating Accessibility Trigger Button */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls="citycare-a11y-panel"
        aria-label={`${t.a11y.buttonLabel}${activeCount > 0 ? ` (${activeCount} ${t.a11y.activeSettings})` : ''}`}
        className="flex items-center gap-2 px-4 py-3 rounded-full bg-[#102D46] hover:bg-[#1769AA] text-white shadow-xl border border-white/20 transition-colors min-h-[44px]"
      >
        <Accessibility className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
        <span className="text-xs sm:text-sm font-semibold hidden sm:inline">
          {t.a11y.buttonLabel}
        </span>
        {activeCount > 0 && (
          <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#1769AA] text-white text-[11px] font-bold">
            {activeCount}
          </span>
        )}
      </button>

      {/* Accessibility Panel */}
      {isOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-end sm:items-center justify-start sm:p-6"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closePanel();
          }}
        >
          <div
            ref={panelRef}
            id="citycare-a11y-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="citycare-a11y-title"
            aria-describedby="citycare-a11y-desc"
            className="w-full sm:w-[440px] max-h-[88vh] bg-white text-[#172B3A] rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
          >
            {/* Header */}
            <div className="bg-[#102D46] text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#1769AA] flex items-center justify-center shrink-0 mt-0.5">
                  <Accessibility className="w-5 h-5 text-white" aria-hidden="true" />
                </div>
                <div>
                  <h2 id="citycare-a11y-title" className="font-editorial text-lg font-semibold">
                    {t.a11y.panelTitle}
                  </h2>
                  <p id="citycare-a11y-desc" className="text-xs text-sky-100/90 mt-0.5">
                    {t.a11y.panelSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-a11y-close
                onClick={closePanel}
                aria-label={t.a11y.closePanel}
                className="p-2 rounded-lg text-slate-200 hover:text-white hover:bg-white/10 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-6">
              {/* 1. Text Size Controls */}
              <section aria-labelledby="a11y-sec-text">
                <div className="flex items-center justify-between mb-2.5">
                  <h3
                    id="a11y-sec-text"
                    className="text-xs font-bold uppercase tracking-wider text-[#102D46]"
                  >
                    {t.a11y.textSize}
                  </h3>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#EAF4FA] text-[#102D46]">
                    {prefs.textScale}%
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      decreaseTextSize();
                      announce('Decreased text size.');
                    }}
                    disabled={prefs.textScale <= 85}
                    className="flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#EAF4FA] hover:border-[#1769AA] disabled:opacity-45 text-xs font-semibold min-h-[56px] transition-colors"
                  >
                    <Minus className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                    <span>{t.a11y.decreaseText}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      resetTextSize();
                      announce('Reset text size to 100%.');
                    }}
                    className="flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#EAF4FA] hover:border-[#1769AA] text-xs font-semibold min-h-[56px] transition-colors"
                  >
                    <RotateCcw className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                    <span>{t.a11y.resetText}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      increaseTextSize();
                      announce('Increased text size.');
                    }}
                    disabled={prefs.textScale >= 135}
                    className="flex flex-col items-center justify-center gap-1 p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-[#EAF4FA] hover:border-[#1769AA] disabled:opacity-45 text-xs font-semibold min-h-[56px] transition-colors"
                  >
                    <Plus className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                    <span>{t.a11y.increaseText}</span>
                  </button>
                </div>
              </section>

              {/* 2. Contrast & Color Modes */}
              <section aria-labelledby="a11y-sec-contrast">
                <h3
                  id="a11y-sec-contrast"
                  className="text-xs font-bold uppercase tracking-wider text-[#102D46] mb-2.5"
                >
                  {t.a11y.displayModes}
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <ToggleTile
                    active={prefs.contrastMode === 'high-contrast'}
                    onClick={() => {
                      setContrastMode('high-contrast');
                      announce('Toggled high contrast mode.');
                    }}
                    icon={<Contrast className="w-4 h-4" aria-hidden="true" />}
                    label={t.a11y.highContrast}
                  />
                  <ToggleTile
                    active={prefs.contrastMode === 'dark'}
                    onClick={() => {
                      setContrastMode('dark');
                      announce('Toggled dark mode.');
                    }}
                    icon={<Moon className="w-4 h-4" aria-hidden="true" />}
                    label={t.a11y.darkMode}
                  />
                  <ToggleTile
                    active={prefs.contrastMode === 'light'}
                    onClick={() => {
                      setContrastMode('light');
                      announce('Toggled light mode.');
                    }}
                    icon={<Sun className="w-4 h-4" aria-hidden="true" />}
                    label={t.a11y.lightMode}
                  />
                  <ToggleTile
                    active={prefs.grayscale}
                    onClick={() => {
                      toggleGrayscale();
                      announce('Toggled grayscale mode.');
                    }}
                    icon={<Eye className="w-4 h-4" aria-hidden="true" />}
                    label={t.a11y.grayscale}
                  />
                </div>
              </section>

              {/* 3. Reading & Typography */}
              <section aria-labelledby="a11y-sec-reading">
                <h3
                  id="a11y-sec-reading"
                  className="text-xs font-bold uppercase tracking-wider text-[#102D46] mb-2.5"
                >
                  {t.a11y.readingAndSpacing}
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <ToggleTile
                    active={prefs.highlightLinks}
                    onClick={() => {
                      toggleHighlightLinks();
                      announce('Toggled highlight links.');
                    }}
                    icon={<Link2 className="w-4 h-4" aria-hidden="true" />}
                    label={t.a11y.highlightLinks}
                  />
                  <ToggleTile
                    active={prefs.highlightHeadings}
                    onClick={() => {
                      toggleHighlightHeadings();
                      announce('Toggled highlight headings.');
                    }}
                    icon={<Heading className="w-4 h-4" aria-hidden="true" />}
                    label={t.a11y.highlightHeadings}
                  />
                  <ToggleTile
                    active={prefs.lineSpacing !== 'default'}
                    onClick={() => {
                      cycleLineSpacing();
                      announce('Changed line spacing.');
                    }}
                    icon={<AlignJustify className="w-4 h-4" aria-hidden="true" />}
                    label={`${t.a11y.lineSpacing}: ${prefs.lineSpacing}`}
                    isCycle
                  />
                  <ToggleTile
                    active={prefs.letterSpacing !== 'default'}
                    onClick={() => {
                      cycleLetterSpacing();
                      announce('Changed letter spacing.');
                    }}
                    icon={<Space className="w-4 h-4" aria-hidden="true" />}
                    label={`${t.a11y.letterSpacing}: ${prefs.letterSpacing}`}
                    isCycle
                  />
                  <div className="col-span-2">
                    <ToggleTile
                      active={prefs.dyslexiaFont}
                      onClick={() => {
                        toggleDyslexiaFont();
                        announce('Toggled dyslexia-friendly font.');
                      }}
                      icon={<Type className="w-4 h-4" aria-hidden="true" />}
                      label={t.a11y.dyslexiaFont}
                    />
                  </div>
                </div>
              </section>

              {/* 4. Motion & Pointer */}
              <section aria-labelledby="a11y-sec-motion">
                <h3
                  id="a11y-sec-motion"
                  className="text-xs font-bold uppercase tracking-wider text-[#102D46] mb-2.5"
                >
                  {t.a11y.motionAndPointer}
                </h3>
                <div className="grid grid-cols-2 gap-2.5">
                  <ToggleTile
                    active={prefs.reduceAnimations}
                    onClick={() => {
                      toggleReduceAnimations();
                      announce('Toggled reduce animations.');
                    }}
                    icon={<Sparkles className="w-4 h-4" aria-hidden="true" />}
                    label={t.a11y.reduceAnimations}
                  />
                  <ToggleTile
                    active={prefs.pauseAnimations}
                    onClick={() => {
                      togglePauseAnimations();
                      announce('Toggled pause animations.');
                    }}
                    icon={<PauseCircle className="w-4 h-4" aria-hidden="true" />}
                    label={t.a11y.pauseAnimations}
                  />
                  <div className="col-span-2">
                    <ToggleTile
                      active={prefs.largeCursor}
                      onClick={() => {
                        toggleLargeCursor();
                        announce('Toggled large cursor.');
                      }}
                      icon={<MousePointer className="w-4 h-4" aria-hidden="true" />}
                      label={t.a11y.largeCursor}
                    />
                  </div>
                </div>
              </section>

              {/* 5. Language */}
              <section aria-labelledby="a11y-sec-lang">
                <h3
                  id="a11y-sec-lang"
                  className="text-xs font-bold uppercase tracking-wider text-[#102D46] mb-2.5 flex items-center gap-1.5"
                >
                  <Languages className="w-4 h-4 text-[#1769AA]" aria-hidden="true" />
                  <span>{t.a11y.languageSection}</span>
                </h3>
                <div className="grid grid-cols-2 gap-2.5" role="group" aria-label={t.a11y.languageSection}>
                  <button
                    type="button"
                    aria-pressed={prefs.language === 'en'}
                    onClick={() => setLanguage('en')}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold min-h-[44px] transition-colors ${
                      prefs.language === 'en'
                        ? 'bg-[#102D46] text-white border-[#102D46]'
                        : 'bg-slate-50 text-[#172B3A] border-slate-200 hover:bg-[#EAF4FA]'
                    }`}
                  >
                    English (EN)
                  </button>
                  <button
                    type="button"
                    aria-pressed={prefs.language === 'hi'}
                    onClick={() => setLanguage('hi')}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-semibold min-h-[44px] transition-colors ${
                      prefs.language === 'hi'
                        ? 'bg-[#102D46] text-white border-[#102D46]'
                        : 'bg-slate-50 text-[#172B3A] border-slate-200 hover:bg-[#EAF4FA]'
                    }`}
                  >
                    हिन्दी (HI)
                  </button>
                </div>
                <p className="mt-2 text-[11px] text-slate-600 leading-relaxed">
                  {t.a11y.clinicalNotice}
                </p>
              </section>
            </div>

            {/* Footer Reset */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 shrink-0">
              <button
                type="button"
                onClick={resetAll}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#102D46] text-xs font-bold min-h-[44px] transition-colors"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{t.a11y.resetAll}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Reusable toggle tile button inside the AccessibilityToolbar panel with ON/OFF state.
function ToggleTile({
  active,
  onClick,
  icon,
  label,
  isCycle = false,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  isCycle?: boolean;
}) {
  return (
    <button
      type="button"
      aria-pressed={isCycle ? undefined : active}
      onClick={onClick}
      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs font-semibold min-h-[48px] transition-colors ${
        active
          ? 'bg-[#102D46] text-white border-[#102D46]'
          : 'bg-slate-50 text-[#172B3A] border-slate-200 hover:bg-[#EAF4FA] hover:border-[#1769AA]'
      }`}
    >
      <span className="flex items-center gap-2 min-w-0">
        <span className={active ? 'text-sky-300' : 'text-[#1769AA]'}>{icon}</span>
        <span className="truncate capitalize">{label}</span>
      </span>
      <span
        className={`text-[10px] px-1.5 py-0.5 rounded font-bold shrink-0 ${
          active ? 'bg-[#1769AA] text-white' : 'bg-slate-200 text-slate-700'
        }`}
      >
        {active ? 'ON' : 'OFF'}
      </span>
    </button>
  );
}
