import type { Resume } from '../types/resume';

export interface DocumentMeta {
  /** meta.title — also og:title and twitter:title. */
  title: string;
  /** meta.description — also og:description and twitter:description. */
  description: string;
  /** Absolute canonical page URL, e.g. "https://hamied.example/". */
  ogUrl: string;
  /** Absolute social image URL, e.g. "https://hamied.example/og-image.png". */
  ogImage: string;
  /** meta.ogImageAlt. */
  ogImageAlt: string;
  /** profile.name — og:site_name. */
  siteName: string;
  /** meta.locale — the <html lang> value. */
  locale: string;
}

/**
 * Derives every value the static <head> in index.html must contain.
 *
 * Open Graph consumers require absolute URLs for og:image and og:url, so the
 * site-relative `meta.ogImage` is resolved against `meta.siteUrl` here.
 */
export function resolveDocumentMeta(resume: Resume): DocumentMeta {
  const { meta, profile } = resume;
  const origin = meta.siteUrl.replace(/\/+$/, '');
  const base = `${origin}/`;

  return {
    title: meta.title,
    description: meta.description,
    ogUrl: base,
    ogImage: new URL(meta.ogImage, base).href,
    ogImageAlt: meta.ogImageAlt,
    siteName: profile.name,
    locale: meta.locale,
  };
}
