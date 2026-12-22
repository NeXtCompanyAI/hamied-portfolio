import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';
import { THEME_STORAGE_KEY } from '../src/theme/useTheme';
import { installMatchMedia } from './helpers/matchMedia';

function currentTheme(): string | undefined {
  return document.documentElement.dataset.theme;
}

beforeEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  installMatchMedia(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('theme toggle', () => {
  it('switches the theme and persists the choice', async () => {
    const user = userEvent.setup();
    render(<App resume={resume} />);

    expect(currentTheme()).toBe('light');
    await user.click(screen.getByRole('button', { name: 'Dark theme' }));

    expect(currentTheme()).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Dark theme' }));
    expect(currentTheme()).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('starts in the stored theme on a fresh render', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    render(<App resume={resume} />);
    expect(currentTheme()).toBe('dark');
  });

  it('follows prefers-color-scheme when nothing is stored', () => {
    installMatchMedia(true);
    render(<App resume={resume} />);
    expect(currentTheme()).toBe('dark');
  });

  it('follows OS changes until an explicit choice is stored', async () => {
    const user = userEvent.setup();
    const media = installMatchMedia(false);
    render(<App resume={resume} />);
    expect(currentTheme()).toBe('light');

    act(() => {
      media.emit(true);
    });
    expect(currentTheme()).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Dark theme' }));
    expect(currentTheme()).toBe('light');

    act(() => {
      media.emit(true);
    });
    expect(currentTheme()).toBe('light');
  });

  it('exposes the pressed state on the toggle button', async () => {
    const user = userEvent.setup();
    render(<App resume={resume} />);
    const toggle = screen.getByRole('button', { name: 'Dark theme' });

    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });
});
