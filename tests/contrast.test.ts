import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './helpers/contrast';

const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8');

const THEMES = ['light', 'dark'] as const;
type Theme = (typeof THEMES)[number];

const REQUIRED_TOKENS = [
  '--color-bg',
  '--color-surface',
  '--color-text',
  '--color-text-muted',
  '--color-accent',
  '--color-accent-contrast',
  '--color-border',
  '--color-border-strong',
  '--color-focus',
];

const REQUIRED_PAIRS: Array<{ foreground: string; background: string; minimum: number }> = [
  { foreground: '--color-text', background: '--color-bg', minimum: 4.5 },
  { foreground: '--color-text', background: '--color-surface', minimum: 4.5 },
  { foreground: '--color-text-muted', background: '--color-bg', minimum: 4.5 },
  { foreground: '--color-text-muted', background: '--color-surface', minimum: 4.5 },
  { foreground: '--color-accent', background: '--color-bg', minimum: 4.5 },
  { foreground: '--color-accent', background: '--color-surface', minimum: 4.5 },
  { foreground: '--color-accent-contrast', background: '--color-accent', minimum: 4.5 },
  { foreground: '--color-border-strong', background: '--color-bg', minimum: 3 },
  { foreground: '--color-border-strong', background: '--color-surface', minimum: 3 },
  { foreground: '--color-focus', background: '--color-bg', minimum: 3 },
  { foreground: '--color-focus', background: '--color-surface', minimum: 3 },
];

function parseTheme(theme: Theme): Map<string, string> {
  const pattern = new RegExp(`:root\\[data-theme='${theme}'\\]\\s*\\{([^}]*)\\}`, 'g');
  const matches = [...css.matchAll(pattern)];
  expect(matches, `expected exactly one :root[data-theme='${theme}'] block`).toHaveLength(1);

  const block = matches[0];
  if (block === undefined) {
    throw new Error(`No :root[data-theme='${theme}'] block found in tokens.css`);
  }

  const tokens = new Map<string, string>();
  for (const rawLine of block[1].split('\n')) {
    const line = rawLine.trim();
    if (!line.startsWith('--color-')) {
      continue;
    }
    const match = /^(--color-[a-z0-9-]+)\s*:\s*([^;]+);$/.exec(line);
    if (match === null) {
      throw new Error(`Malformed colour token declaration in tokens.css: ${line}`);
    }
    tokens.set(match[1], match[2].trim());
  }
  return tokens;
}

for (const theme of THEMES) {
  describe(`colour tokens (${theme} theme)`, () => {
    const tokens = parseTheme(theme);

    it('declares every required colour token as a #rrggbb literal', () => {
      for (const name of REQUIRED_TOKENS) {
        const value = tokens.get(name);
        expect(value, `${name} is missing from the ${theme} theme`).toBeDefined();
        expect(value, `${name} must be a #rrggbb literal`).toMatch(/^#[0-9a-fA-F]{6}$/);
      }
    });

    it('meets the WCAG 2.1 AA contrast minimum for every required pair', () => {
      for (const pair of REQUIRED_PAIRS) {
        const foreground = tokens.get(pair.foreground);
        const background = tokens.get(pair.background);
        if (foreground === undefined || background === undefined) {
          throw new Error(`Missing token for pair ${pair.foreground} on ${pair.background}`);
        }
        const ratio = contrastRatio(foreground, background);
        expect(
          ratio,
          `${pair.foreground} (${foreground}) on ${pair.background} (${background}) in the ${theme} theme`,
        ).toBeGreaterThanOrEqual(pair.minimum);
      }
    });
  });
}
