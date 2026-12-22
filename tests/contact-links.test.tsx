import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';
import { attribute, requireById } from './helpers/dom';

describe('contact links', () => {
  it('renders the email link as a mailto: link matching the data', () => {
    const { container } = render(<App resume={resume} />);
    const contact = requireById(container, 'contact');
    const email = resume.contact.find((link) => link.kind === 'email');
    expect(email).toBeDefined();

    const anchor = contact.querySelector('a[href^="mailto:"]');
    expect(anchor).not.toBeNull();
    expect(attribute(anchor as Element, 'href')).toBe(email?.href);
  });

  it('renders the phone link as a tel: link', () => {
    const { container } = render(<App resume={resume} />);
    const contact = requireById(container, 'contact');
    const anchor = contact.querySelector('a[href^="tel:"]');
    expect(anchor).not.toBeNull();
    expect(attribute(anchor as Element, 'href')).toMatch(/^tel:\+?[0-9]+$/);
  });

  it('opens every external link in a new tab with rel="noopener noreferrer"', () => {
    const { container } = render(<App resume={resume} />);
    const externalLinks = [...container.querySelectorAll('a[target="_blank"]')];
    expect(externalLinks.length).toBeGreaterThan(0);
    for (const link of externalLinks) {
      expect(attribute(link, 'rel')).toBe('noopener noreferrer');
      expect(attribute(link, 'href').startsWith('https://')).toBe(true);
    }
  });

  it('renders the CV download link in both the hero and the contact section', () => {
    const { container } = render(<App resume={resume} />);
    const hero = requireById(container, 'hero');
    const contact = requireById(container, 'contact');

    for (const section of [hero, contact]) {
      const download = section.querySelector('a[download]');
      expect(download).not.toBeNull();
      expect(attribute(download as Element, 'href')).toBe(resume.profile.cv.href);
      expect(attribute(download as Element, 'download')).toBe(resume.profile.cv.fileName);
    }
  });

  it('renders one link per contact entry', () => {
    const { container } = render(<App resume={resume} />);
    const contact = requireById(container, 'contact');
    expect(contact.querySelectorAll('.contact-link')).toHaveLength(resume.contact.length);
  });
});
