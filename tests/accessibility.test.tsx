import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';
import { requireElement } from './helpers/dom';

describe('accessibility', () => {
  it('has exactly one h1', () => {
    const { container } = render(<App resume={resume} />);
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(container.querySelector('h1')?.textContent).toBe(resume.profile.name);
  });

  it('never skips a heading level', () => {
    const { container } = render(<App resume={resume} />);
    const headings = [...container.querySelectorAll('h1, h2, h3, h4, h5, h6')];
    expect(headings.length).toBeGreaterThan(0);

    let previous = 0;
    for (const heading of headings) {
      const level = Number(heading.tagName.slice(1));
      expect(level - previous).toBeLessThanOrEqual(1);
      previous = level;
    }
  });

  it('uses the semantic landmarks', () => {
    const { container } = render(<App resume={resume} />);
    expect(container.querySelectorAll('header')).toHaveLength(1);
    expect(container.querySelectorAll('nav[aria-label="Sections"]')).toHaveLength(1);
    expect(container.querySelectorAll('main#main')).toHaveLength(1);
    expect(container.querySelectorAll('footer')).toHaveLength(1);
    expect(container.querySelectorAll('section')).toHaveLength(7);
  });

  it('labels every section with its own heading', () => {
    const { container } = render(<App resume={resume} />);
    for (const section of container.querySelectorAll('section')) {
      const labelledBy = section.getAttribute('aria-labelledby');
      expect(labelledBy).not.toBeNull();
      expect(container.querySelector(`#${labelledBy}`)).not.toBeNull();
    }
  });

  it('gives every image an alt attribute', () => {
    const { container } = render(<App resume={resume} />);
    for (const image of container.querySelectorAll('img')) {
      expect(image.hasAttribute('alt')).toBe(true);
    }
  });

  it('uses only real links and buttons as interactive elements', () => {
    const { container } = render(<App resume={resume} />);
    const interactive = [...container.querySelectorAll('a, button, [role="button"], [tabindex]')];
    expect(interactive.length).toBeGreaterThan(0);
    for (const element of interactive) {
      if (element.tagName === 'A') {
        expect(element.hasAttribute('href')).toBe(true);
      } else {
        expect(element.tagName).toBe('BUTTON');
      }
    }
  });

  it('makes the skip link the first focusable element', () => {
    const { container } = render(<App resume={resume} />);
    const focusable = container.querySelectorAll(
      'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    expect(focusable[0]?.className).toContain('skip-link');
    expect(focusable[0]?.getAttribute('href')).toBe('#main');
  });

  it('hides decorative icons from assistive technology', () => {
    const { container } = render(<App resume={resume} />);
    const icons = [...container.querySelectorAll('svg')];
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.getAttribute('aria-hidden')).toBe('true');
      expect(icon.getAttribute('focusable')).toBe('false');
    }
  });

  it('announces that external links open in a new tab', () => {
    const { container } = render(<App resume={resume} />);
    const external = [...container.querySelectorAll('a[target="_blank"]')];
    expect(external.length).toBeGreaterThan(0);
    for (const link of external) {
      expect(link.textContent).toContain('(opens in a new tab)');
    }
  });

  it('renders the placeholder notice as a note while the content is placeholder', () => {
    const { container } = render(<App resume={resume} />);
    const note = requireElement(container, '[role="note"]');
    expect(note.textContent?.toLowerCase()).toContain('placeholder');
  });

  it('removes the placeholder notice once the content is final', () => {
    const finalResume = {
      ...resume,
      meta: { ...resume.meta, contentStatus: 'final' as const },
    };
    const { container } = render(<App resume={finalResume} />);
    expect(container.querySelector('[role="note"]')).toBeNull();
  });
});
