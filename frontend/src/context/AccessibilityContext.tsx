import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { translations, type LanguageCode, type TranslationKeys } from '../i18n/translations';

export type ContrastMode = 'default' | 'high-contrast' | 'dark' | 'light';
export type LineSpacingMode = 'default' | 'relaxed' | 'loose';
export type LetterSpacingMode = 'default' | 'wide' | 'wider';

export interface AccessibilityPreferences {
  textScale: number; // 85 to 135 (percentage)
  contrastMode: ContrastMode;
  grayscale: boolean;
  highlightLinks: boolean;
  highlightHeadings: boolean;
  lineSpacing: LineSpacingMode;
  letterSpacing: LetterSpacingMode;
  dyslexiaFont: boolean;
  reduceAnimations: boolean;
  pauseAnimations: boolean;
  largeCursor: boolean;
  language: LanguageCode;
}

export const DEFAULT_A11Y_PREFERENCES: AccessibilityPreferences = {
  textScale: 100,
  contrastMode: 'default',
  grayscale: false,
  highlightLinks: false,
  highlightHeadings: false,
  lineSpacing: 'default',
  letterSpacing: 'default',
  dyslexiaFont: false,
  reduceAnimations: false,
  pauseAnimations: false,
  largeCursor: false,
  language: 'en',
};

const STORAGE_KEY = 'citycare_a11y_prefs_v1';

interface VisualAlert {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
}

interface AccessibilityContextValue {
  prefs: AccessibilityPreferences;
  activeCount: number;
  increaseTextSize: () => void;
  decreaseTextSize: () => void;
  resetTextSize: () => void;
  setContrastMode: (mode: ContrastMode) => void;
  toggleGrayscale: () => void;
  toggleHighlightLinks: () => void;
  toggleHighlightHeadings: () => void;
  cycleLineSpacing: () => void;
  setLineSpacing: (mode: LineSpacingMode) => void;
  cycleLetterSpacing: () => void;
  setLetterSpacing: (mode: LetterSpacingMode) => void;
  toggleDyslexiaFont: () => void;
  toggleReduceAnimations: () => void;
  togglePauseAnimations: () => void;
  toggleLargeCursor: () => void;
  setLanguage: (lang: LanguageCode) => void;
  resetAll: () => void;
  announce: (message: string, priority?: 'polite' | 'assertive') => void;
  showVisualAlert: (message: string, tone?: VisualAlert['tone']) => void;
  t: TranslationKeys;
}

const AccessibilityContext = createContext<AccessibilityContextValue | undefined>(undefined);

const TEXT_SCALE_STEPS = [85, 92, 100, 108, 115, 125, 135];

function loadSavedPreferences(): AccessibilityPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_A11Y_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AccessibilityPreferences>;
    return {
      ...DEFAULT_A11Y_PREFERENCES,
      ...parsed,
      textScale:
        typeof parsed.textScale === 'number' &&
        parsed.textScale >= 85 &&
        parsed.textScale <= 135
          ? parsed.textScale
          : 100,
      language: parsed.language === 'hi' ? 'hi' : 'en',
    };
  } catch {
    return DEFAULT_A11Y_PREFERENCES;
  }
}

// Global WCAG 2.2 AA accessibility state provider.
// Persists user preferences (text scale, contrast/theme, typography, motion, cursor, language)
// in localStorage, syncs them to <html> attributes, and provides screen-reader live announcements.
export function AccessibilityProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<AccessibilityPreferences>(loadSavedPreferences);
  const [politeMsg, setPoliteMsg] = useState('');
  const [assertiveMsg, setAssertiveMsg] = useState('');
  const [visualAlert, setVisualAlert] = useState<VisualAlert | null>(null);
  const announceTimerRef = useRef<number | null>(null);
  const alertTimerRef = useRef<number | null>(null);

  // Sync preferences to <html> attributes and localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage quota issues
    }

    const root = document.documentElement;
    root.lang = prefs.language;
    root.style.fontSize = `${prefs.textScale}%`;
    root.setAttribute('data-a11y-contrast', prefs.contrastMode);
    root.setAttribute('data-a11y-grayscale', String(prefs.grayscale));
    root.setAttribute('data-a11y-highlight-links', String(prefs.highlightLinks));
    root.setAttribute('data-a11y-highlight-headings', String(prefs.highlightHeadings));
    root.setAttribute('data-a11y-line-spacing', prefs.lineSpacing);
    root.setAttribute('data-a11y-letter-spacing', prefs.letterSpacing);
    root.setAttribute('data-a11y-dyslexia', String(prefs.dyslexiaFont));
    root.setAttribute('data-a11y-reduce-motion', String(prefs.reduceAnimations));
    root.setAttribute('data-a11y-pause-animations', String(prefs.pauseAnimations));
    root.setAttribute('data-a11y-large-cursor', String(prefs.largeCursor));
  }, [prefs]);

  const announce = useCallback((message: string, priority: 'polite' | 'assertive' = 'polite') => {
    if (!message.trim()) return;
    if (announceTimerRef.current) window.clearTimeout(announceTimerRef.current);

    if (priority === 'assertive') {
      setAssertiveMsg('');
      announceTimerRef.current = window.setTimeout(() => setAssertiveMsg(message), 40);
    } else {
      setPoliteMsg('');
      announceTimerRef.current = window.setTimeout(() => setPoliteMsg(message), 40);
    }
  }, []);

  const showVisualAlert = useCallback(
    (message: string, tone: VisualAlert['tone'] = 'info') => {
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
      setVisualAlert({ id: Date.now(), message, tone });
      announce(message, tone === 'error' ? 'assertive' : 'polite');
      alertTimerRef.current = window.setTimeout(() => setVisualAlert(null), 5000);
    },
    [announce]
  );

  const increaseTextSize = useCallback(() => {
    setPrefs((prev) => {
      const next = TEXT_SCALE_STEPS.find((s) => s > prev.textScale) ?? 135;
      return { ...prev, textScale: next };
    });
  }, []);

  const decreaseTextSize = useCallback(() => {
    setPrefs((prev) => {
      const reversed = [...TEXT_SCALE_STEPS].reverse();
      const next = reversed.find((s) => s < prev.textScale) ?? 85;
      return { ...prev, textScale: next };
    });
  }, []);

  const resetTextSize = useCallback(() => {
    setPrefs((prev) => ({ ...prev, textScale: 100 }));
  }, []);

  const setContrastMode = useCallback((mode: ContrastMode) => {
    setPrefs((prev) => ({
      ...prev,
      contrastMode: prev.contrastMode === mode ? 'default' : mode,
    }));
  }, []);

  const toggleGrayscale = useCallback(() => {
    setPrefs((prev) => ({ ...prev, grayscale: !prev.grayscale }));
  }, []);

  const toggleHighlightLinks = useCallback(() => {
    setPrefs((prev) => ({ ...prev, highlightLinks: !prev.highlightLinks }));
  }, []);

  const toggleHighlightHeadings = useCallback(() => {
    setPrefs((prev) => ({ ...prev, highlightHeadings: !prev.highlightHeadings }));
  }, []);

  const cycleLineSpacing = useCallback(() => {
    setPrefs((prev) => {
      const order: LineSpacingMode[] = ['default', 'relaxed', 'loose'];
      const next = order[(order.indexOf(prev.lineSpacing) + 1) % order.length];
      return { ...prev, lineSpacing: next };
    });
  }, []);

  const setLineSpacing = useCallback((mode: LineSpacingMode) => {
    setPrefs((prev) => ({ ...prev, lineSpacing: mode }));
  }, []);

  const cycleLetterSpacing = useCallback(() => {
    setPrefs((prev) => {
      const order: LetterSpacingMode[] = ['default', 'wide', 'wider'];
      const next = order[(order.indexOf(prev.letterSpacing) + 1) % order.length];
      return { ...prev, letterSpacing: next };
    });
  }, []);

  const setLetterSpacing = useCallback((mode: LetterSpacingMode) => {
    setPrefs((prev) => ({ ...prev, letterSpacing: mode }));
  }, []);

  const toggleDyslexiaFont = useCallback(() => {
    setPrefs((prev) => ({ ...prev, dyslexiaFont: !prev.dyslexiaFont }));
  }, []);

  const toggleReduceAnimations = useCallback(() => {
    setPrefs((prev) => ({ ...prev, reduceAnimations: !prev.reduceAnimations }));
  }, []);

  const togglePauseAnimations = useCallback(() => {
    setPrefs((prev) => ({ ...prev, pauseAnimations: !prev.pauseAnimations }));
  }, []);

  const toggleLargeCursor = useCallback(() => {
    setPrefs((prev) => ({ ...prev, largeCursor: !prev.largeCursor }));
  }, []);

  const setLanguage = useCallback(
    (language: LanguageCode) => {
      setPrefs((prev) => ({ ...prev, language }));
      announce(
        language === 'hi'
          ? 'भाषा हिन्दी में बदली गई। महत्वपूर्ण चिकित्सीय जानकारी अंग्रेज़ी में बनी रहेगी।'
          : 'Language switched to English.'
      );
    },
    [announce]
  );

  const resetAll = useCallback(() => {
    setPrefs(DEFAULT_A11Y_PREFERENCES);
    announce('All accessibility settings have been reset to default.');
  }, [announce]);

  const activeCount = useMemo(() => {
    let count = 0;
    if (prefs.textScale !== 100) count++;
    if (prefs.contrastMode !== 'default') count++;
    if (prefs.grayscale) count++;
    if (prefs.highlightLinks) count++;
    if (prefs.highlightHeadings) count++;
    if (prefs.lineSpacing !== 'default') count++;
    if (prefs.letterSpacing !== 'default') count++;
    if (prefs.dyslexiaFont) count++;
    if (prefs.reduceAnimations) count++;
    if (prefs.pauseAnimations) count++;
    if (prefs.largeCursor) count++;
    return count;
  }, [prefs]);

  const value = useMemo<AccessibilityContextValue>(
    () => ({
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
      setLineSpacing,
      cycleLetterSpacing,
      setLetterSpacing,
      toggleDyslexiaFont,
      toggleReduceAnimations,
      togglePauseAnimations,
      toggleLargeCursor,
      setLanguage,
      resetAll,
      announce,
      showVisualAlert,
      t: translations[prefs.language],
    }),
    [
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
      setLineSpacing,
      cycleLetterSpacing,
      setLetterSpacing,
      toggleDyslexiaFont,
      toggleReduceAnimations,
      togglePauseAnimations,
      toggleLargeCursor,
      setLanguage,
      resetAll,
      announce,
      showVisualAlert,
    ]
  );

  return (
    <AccessibilityContext.Provider value={value}>
      {children}

      {/* Screen Reader Live Regions */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {politeMsg}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true">
        {assertiveMsg}
      </div>

      {/* Visual Alert Banner (Hearing Accessibility companion for audio/status alerts) */}
      {visualAlert && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-24 right-4 z-[60] max-w-sm rounded-xl border px-4 py-3 shadow-lg text-xs font-medium flex items-start justify-between gap-3 ${
            visualAlert.tone === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : visualAlert.tone === 'success'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : visualAlert.tone === 'warning'
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-[#EAF4FA] border-[#1769AA]/40 text-[#102D46]'
          }`}
        >
          <span>{visualAlert.message}</span>
          <button
            type="button"
            onClick={() => setVisualAlert(null)}
            className="underline font-semibold shrink-0"
            aria-label="Dismiss alert"
          >
            Dismiss
          </button>
        </div>
      )}
    </AccessibilityContext.Provider>
  );
}

// Hook to read and update accessibility preferences, translations (`t`), and `announce`/`showVisualAlert`.
export function useAccessibility() {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibility must be used within AccessibilityProvider');
  }
  return ctx;
}
