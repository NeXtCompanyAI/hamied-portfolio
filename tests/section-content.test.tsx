import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { formatPeriod } from '../src/data/format';
import { resume } from '../src/data/resume';
import { requireById } from './helpers/dom';

/**
 * The six sections that carry a heading of their own. The hero is checked
 * separately because its heading is the profile name from the data file.
 */
const REQUIRED_SECTIONS = [
  { id: 'about', heading: 'About' },
  { id: 'experience', heading: 'Experience' },
  { id: 'skills', heading: 'Skills' },
  { id: 'projects', heading: 'Projects' },
  { id: 'education', heading: 'Education & Certifications' },
  { id: 'contact', heading: 'Contact' },
] as const;

describe('required sections', () => {
  it('renders the hero heading from the profile name', () => {
    const { container } = render(<App resume={resume} />);
    const hero = requireById(container, 'hero');
    expect(hero.querySelector('h1')?.textContent).toBe(resume.profile.name);
  });

  it('renders every required section with its own heading', () => {
    const { container } = render(<App resume={resume} />);
    for (const { id, heading } of REQUIRED_SECTIONS) {
      const section = requireById(container, id);
      expect(section.querySelector('h2')?.textContent, `#${id} heading`).toBe(heading);
    }
  });

  it('renders every contact entry from the resume data', () => {
    const { container } = render(<App resume={resume} />);
    const contact = requireById(container, 'contact');
    expect(resume.contact.length).toBeGreaterThan(0);

    for (const link of resume.contact) {
      const anchor = contact.querySelector(`a[href="${link.href}"]`);
      expect(anchor, `contact link ${link.href}`).not.toBeNull();
      expect(anchor?.textContent, `contact link ${link.href}`).toContain(link.label);
      expect(anchor?.textContent, `contact link ${link.href}`).toContain(link.value);
    }
  });

  it('gives every experience entry a complete period', () => {
    expect(resume.experience.length).toBeGreaterThan(0);
    for (const item of resume.experience) {
      if (item.end !== null) {
        expect(item.end, `${item.id} end`).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
        // ISO months sort chronologically as strings.
        expect(item.end >= item.start, `${item.id} end must not precede its start`).toBe(true);
      }
    }
  });

  it('renders the period of every experience entry', () => {
    const { container } = render(<App resume={resume} />);
    const experience = requireById(container, 'experience');
    for (const item of resume.experience) {
      expect(experience.textContent, `${item.id} period`).toContain(
        formatPeriod(item.start, item.end),
      );
    }
  });
});
