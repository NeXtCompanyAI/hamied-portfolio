import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const layout = readFileSync(resolve(process.cwd(), 'src/styles/layout.css'), 'utf8');
const base = readFileSync(resolve(process.cwd(), 'src/styles/base.css'), 'utf8');

describe('responsive CSS', () => {
  it('declares the 768px breakpoint', () => {
    expect(layout).toMatch(/@media\s*\(\s*min-width:\s*768px\s*\)/);
  });

  it('centres the content in a 72rem container', () => {
    expect(layout).toMatch(/max-width:\s*72rem/);
    expect(layout).toMatch(/margin-inline:\s*auto/);
  });

  it('wraps long words and URLs instead of overflowing', () => {
    expect(layout).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it('never sets a fixed pixel width on a text container', () => {
    expect(layout).not.toMatch(/(?<![\w-])width:\s*\d+px/);
  });

  it('uses a two-column grid at the 768px breakpoint', () => {
    const breakpoint = layout.slice(layout.indexOf('@media (min-width: 768px)'));
    expect(breakpoint).toMatch(/grid-template-columns:\s*repeat\(2,/);
  });

  it('respects prefers-reduced-motion', () => {
    expect(base).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
    expect(base).toMatch(/animation-duration:\s*0\.01ms/);
    expect(base).toMatch(/transition-duration:\s*0\.01ms/);
    expect(base).toMatch(/scroll-behavior:\s*auto/);
  });

  it('keeps a visible focus ring on both themes', () => {
    expect(base).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--color-focus\)/);
    expect(base).toMatch(/outline-offset:\s*2px/);
  });
});
