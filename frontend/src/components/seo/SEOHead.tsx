import { useEffect } from 'react';
import { getSiteUrl } from '../../utils/seoSchemas';

interface SEOHeadProps {
  title: string;
  description: string;
  canonicalPath?: string;
  noindex?: boolean;
  ogType?: 'website' | 'profile' | 'article';
  ogImage?: string;
  schemas?: Array<Record<string, unknown>>;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string) {
  let el = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

// Dynamically updates <title>, meta description, robots, canonical URL, Open Graph,
// Twitter Card tags, and JSON-LD structured data scripts for the active page.
export default function SEOHead({
  title,
  description,
  canonicalPath = '/',
  noindex = false,
  ogType = 'website',
  ogImage,
  schemas = [],
}: SEOHeadProps) {
  useEffect(() => {
    const siteUrl = getSiteUrl();
    const cleanPath = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`;
    const canonicalUrl = `${siteUrl}${cleanPath}`;

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow');

    // Canonical URL
    let canonicalEl = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.setAttribute('href', canonicalUrl);

    // Open Graph
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:site_name', 'CityCare Hospital');
    if (ogImage) {
      upsertMeta('property', 'og:image', ogImage);
    }

    // Twitter Card
    upsertMeta('name', 'twitter:card', ogImage ? 'summary_large_image' : 'summary');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    if (ogImage) {
      upsertMeta('name', 'twitter:image', ogImage);
    }

    // Optional Google Search Console verification via env var (never hardcoded)
    const gscToken = import.meta.env.VITE_GOOGLE_SITE_VERIFICATION as string | undefined;
    if (gscToken && gscToken.trim()) {
      upsertMeta('name', 'google-site-verification', gscToken.trim());
    }

    // Inject JSON-LD Structured Data
    const injectedScripts: HTMLScriptElement[] = [];
    schemas.forEach((schema) => {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.setAttribute('data-seo-schema', 'true');
      script.textContent = JSON.stringify(schema);
      document.head.appendChild(script);
      injectedScripts.push(script);
    });

    return () => {
      injectedScripts.forEach((s) => s.remove());
    };
  }, [title, description, canonicalPath, noindex, ogType, ogImage, schemas]);

  return null;
}
