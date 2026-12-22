import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';
import { HERO_ID, SECTIONS } from '../src/sections';
import { attribute, requireElement } from './helpers/dom';

describe('navigation anchors', () => {
  it('points every nav link at a real section id', () => {
    const { container } = render(<App resume={resume} />);
    const nav = requireElement(container, 'nav[aria-label="Sections"]');
    const links = [...nav.querySelectorAll('a')];

    expect(links).toHaveLength(SECTIONS.length);
    for (const link of links) {
      const href = attribute(link, 'href');
      expect(href.startsWith('#')).toBe(true);
      expect(container.querySelector(`#${href.slice(1)}`)).not.toBeNull();
    }
  });

  it('labels every nav link with the matching SECTIONS label', () => {
    const { container } = render(<App resume={resume} />);
    const nav = requireElement(container, 'nav[aria-label="Sections"]');
    const labels = [...nav.querySelectorAll('a')].map((link) => link.textContent);
    expect(labels).toEqual(SECTIONS.map((section) => section.label));
  });

  it('renders exactly the hero plus the linked sections, with no dangling anchor', () => {
    const { container } = render(<App resume={resume} />);
    const sectionIds = [...container.querySelectorAll('section[id]')].map((section) => section.id);
    expect(new Set(sectionIds)).toEqual(new Set([HERO_ID, ...SECTIONS.map((s) => s.id)]));
  });

  it('links the brand back to the hero', () => {
    const { container } = render(<App resume={resume} />);
    const brand = requireElement(container, 'header a.brand');
    expect(attribute(brand, 'href')).toBe(`#${HERO_ID}`);
  });
});
