import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

function read(path: string): string {
  return readFileSync(resolve(process.cwd(), path), 'utf8');
}

describe('the standard test command', () => {
  const script = read('scripts/test');

  it('runs the unit tests together with lint, typecheck and the production build', () => {
    expect(script).toContain('npm run lint');
    expect(script).toContain('npm run typecheck');
    expect(script).toContain('npm run test:unit');
    expect(script).toContain('npm run build');
  });

  it('verifies the built social preview image after the build', () => {
    expect(script).toContain('npm run verify:og');
    expect(script.indexOf('npm run verify:og')).toBeGreaterThan(script.indexOf('npm run build'));
  });

  it('stops at the first failing step', () => {
    expect(script).toContain('set -euo pipefail');
  });

  it('is the command CI runs', () => {
    const ci = read('.github/workflows/ci.yml');
    expect(ci).toContain('bash scripts/test');
  });

  it('collects every test under tests/', () => {
    const config = read('vite.config.ts');
    expect(config).toContain('tests/**/*.test.{ts,tsx}');
  });
});
