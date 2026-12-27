declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let gaInitialized = false;

/**
 * Initializes Google Analytics 4 only when VITE_GA_MEASUREMENT_ID is explicitly provided.
 * Never tracks query parameters or patient PII.
 */
export function initGA4(): void {
  const measurementId = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim();
  if (!measurementId || gaInitialized || typeof document === 'undefined') return;

  gaInitialized = true;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag(...args: unknown[]) {
    window.dataLayer?.push(args);
  };
  window.gtag('js', new Date());
  window.gtag('config', measurementId, {
    send_page_view: false,
    anonymize_ip: true,
  });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
  document.head.appendChild(script);
}

export function trackPageView(pathname: string): void {
  const measurementId = (import.meta.env.VITE_GA_MEASUREMENT_ID as string | undefined)?.trim();
  if (!measurementId || !window.gtag) return;
  // Never track private portal/admin paths or query strings
  if (pathname.startsWith('/portal') || pathname.startsWith('/admin')) return;
  window.gtag('event', 'page_view', {
    page_path: pathname,
  });
}
