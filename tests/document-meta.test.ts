import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveDocumentMeta } from '../src/data/meta';
import { resume } from '../src/data/resume';

const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
const document = new DOMParser().parseFromString(html, 'text/html');
const meta = resolveDocumentMeta(resume);

function content(selector: string): string | null {
  return document.querySelector(selector)?.getAttribute('content') ?? null;
}

describe('document metadata', () => {
  it('derives absolute Open Graph URLs from meta.siteUrl', () => {
    expect(meta.ogUrl).toBe('https://hamied.example/');
    expect(meta.ogImage).toBe('https://hamied.example/og-image.png');
    expect(meta.ogUrl.startsWith('https://')).toBe(true);
    expect(meta.ogImage.startsWith('https://')).toBe(true);
  });

  it('has a title and a meta description matching the resume', () => {
    expect(document.title).toBe(meta.title);
    expect(document.title.length).toBeGreaterThan(0);
    expect(content('meta[name="description"]')).toBe(meta.description);
  });

  it('has Open Graph tags matching the resume', () => {
    expect(content('meta[property="og:type"]')).toBe('website');
    expect(content('meta[property="og:site_name"]')).toBe(meta.siteName);
    expect(content('meta[property="og:title"]')).toBe(meta.title);
    expect(content('meta[property="og:description"]')).toBe(meta.description);
    expect(content('meta[property="og:url"]')).toBe(meta.ogUrl);
    expect(content('meta[property="og:image"]')).toBe(meta.ogImage);
    expect(content('meta[property="og:image:alt"]')).toBe(meta.ogImageAlt);
    expect(content('meta[property="og:image:width"]')).toBe('1200');
    expect(content('meta[property="og:image:height"]')).toBe('630');
  });

  it('has Twitter card tags matching the resume', () => {
    expect(content('meta[name="twitter:card"]')).toBe('summary_large_image');
    expect(content('meta[name="twitter:title"]')).toBe(meta.title);
    expect(content('meta[name="twitter:description"]')).toBe(meta.description);
    expect(content('meta[name="twitter:image"]')).toBe(meta.ogImage);
    expect(content('meta[name="twitter:image:alt"]')).toBe(meta.ogImageAlt);
  });

  it('has an absolute canonical link', () => {
    const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
    expect(canonical).toBe(meta.ogUrl);
    expect(canonical?.startsWith('https://')).toBe(true);
  });

  it('declares the document language matching meta.locale', () => {
    expect(document.documentElement.getAttribute('lang')).toBe(meta.locale);
  });

  it('bootstraps the theme before first paint', () => {
    const scripts = [...document.querySelectorAll('head script')].map((s) => s.textContent ?? '');
    const bootstrap = scripts.find((text) => text.includes('hamied-portfolio:theme'));
    expect(bootstrap).toBeDefined();
    expect(bootstrap).toContain('prefers-color-scheme: dark');
    expect(bootstrap).toContain('documentElement.dataset.theme');
  });
});
