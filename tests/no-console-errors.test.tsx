import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';
import { installMatchMedia } from './helpers/matchMedia';

const xhrCalls: string[] = [];

class StubXMLHttpRequest {
  open(method: string, url: string): void {
    xhrCalls.push(`${method} ${url}`);
  }

  send(): void {
    xhrCalls.push('send');
  }

  setRequestHeader(): void {
    // no-op
  }

  addEventListener(): void {
    // no-op
  }

  removeEventListener(): void {
    // no-op
  }
}

let errorSpy: ReturnType<typeof vi.spyOn>;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  xhrCalls.length = 0;
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
  installMatchMedia(false);

  errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  fetchMock = vi.fn(() => Promise.reject(new Error('network access is disabled in tests')));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('XMLHttpRequest', StubXMLHttpRequest);
});

afterEach(() => {
  vi.unstubAllGlobals();
  errorSpy.mockRestore();
});

describe('runtime behaviour', () => {
  it('renders and interacts without console errors or network requests', async () => {
    const user = userEvent.setup();
    const { container } = render(<App resume={resume} />);

    await user.click(screen.getByRole('button', { name: 'Dark theme' }));
    await user.click(screen.getByRole('link', { name: 'Experience' }));

    expect(errorSpy).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(xhrCalls).toEqual([]);

    // Every site-relative asset referenced by the page must exist under public/.
    const referenced = [...container.querySelectorAll('[src], [href]')];
    for (const node of referenced) {
      const value = node.getAttribute('src') ?? node.getAttribute('href') ?? '';
      if (value.startsWith('/') && !value.startsWith('//')) {
        const filePath = resolve(process.cwd(), 'public', value.slice(1));
        expect(existsSync(filePath), `${value} must exist under public/`).toBe(true);
      }
    }
  });

  it('references only assets that exist under public/', () => {
    for (const asset of ['/favicon.svg', '/og-image.png', '/cv/hamied-cv.pdf']) {
      expect(existsSync(resolve(process.cwd(), 'public', asset.slice(1))), asset).toBe(true);
    }
  });
});
