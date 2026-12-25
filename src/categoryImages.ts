import { useEffect, useState } from "react";

// Lazy loader for the category photos: the data module (and its ~220 KB
// of WebP thumbnails) is fetched once, after first paint, and then kept
// in memory for every later view — so browsing between pages never
// downloads or parses it again.
let cache: Record<string, string> | null = null;
let pending: Promise<Record<string, string>> | null = null;

export function loadCategoryImages(): Promise<Record<string, string>> {
  if (cache) return Promise.resolve(cache);
  if (!pending) {
    pending = import("./categoryImagesData")
      .then((m) => {
        cache = m.CATEGORY_IMAGES;
        return cache;
      })
      .catch(() => {
        pending = null;
        return {};
      });
  }
  return pending;
}

export function useCategoryImages(): Record<string, string> | null {
  const [images, setImages] = useState<Record<string, string> | null>(cache);
  useEffect(() => {
    if (images) return;
    let alive = true;
    // Wait for idle time so the photos never compete with first paint,
    // the home data fetch or the story row.
    const start = () => {
      void loadCategoryImages().then((loaded) => {
        if (alive) setImages(loaded);
      });
    };
    const ric = (window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    }).requestIdleCallback;
    const id = ric ? ric(start, { timeout: 1200 }) : window.setTimeout(start, 60);
    return () => {
      alive = false;
      const cic = (window as unknown as {
        cancelIdleCallback?: (id: number) => void;
      }).cancelIdleCallback;
      if (ric && cic) cic(id);
      else window.clearTimeout(id);
    };
  }, [images]);
  return images;
}
