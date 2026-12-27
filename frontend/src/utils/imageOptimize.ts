/**
 * Appends WebP format & responsive width parameters to Unsplash URLs
 * without altering non-Unsplash URLs.
 */
export function buildResponsiveUnsplash(url: string, defaultWidth = 800) {
  if (!url || !url.includes('images.unsplash.com')) {
    return { src: url, srcSet: undefined };
  }

  const withParams = (w: number) => {
    const parsed = new URL(url);
    parsed.searchParams.set('auto', 'format');
    parsed.searchParams.set('fit', 'crop');
    parsed.searchParams.set('fm', 'webp');
    parsed.searchParams.set('q', '75');
    parsed.searchParams.set('w', String(w));
    return parsed.toString();
  };

  return {
    src: withParams(defaultWidth),
    srcSet: `${withParams(400)} 400w, ${withParams(640)} 640w, ${withParams(960)} 960w`,
  };
}
