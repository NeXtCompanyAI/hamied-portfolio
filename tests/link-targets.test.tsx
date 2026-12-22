import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';
import { CONTACT_KIND_META } from '../src/types/resume';
import { attribute, requireById } from './helpers/dom';

/** Every outbound URL the resume data declares, wherever it is rendered. */
function externalUrls(): string[] {
  const urls: string[] = [];

  for (const link of resume.contact) {
    if (link.external) urls.push(link.href);
  }
  for (const item of resume.experience) {
    if (item.companyUrl) urls.push(item.companyUrl);
  }
  for (const project of resume.projects) {
    if (project.url) urls.push(project.url);
    if (project.repoUrl) urls.push(project.repoUrl);
  }
  for (const certification of resume.certifications) {
    if (certification.url) urls.push(certification.url);
  }

  return urls;
}

describe('link targets', () => {
  it('uses the scheme mapped to each contact kind', () => {
    const { container } = render(<App resume={resume} />);
    const contact = requireById(container, 'contact');

    for (const link of resume.contact) {
      const anchor = contact.querySelector(`a[href="${link.href}"]`);
      expect(anchor, `contact link ${link.href}`).not.toBeNull();
      const scheme = CONTACT_KIND_META[link.kind].scheme;
      expect(attribute(anchor as Element, 'href').startsWith(scheme), `${link.kind} scheme`).toBe(
        true,
      );
    }
  });

  it('renders every external URL from the data as a new-tab link with rel="noopener noreferrer"', () => {
    const { container } = render(<App resume={resume} />);
    const urls = externalUrls();
    expect(urls.length).toBeGreaterThan(0);

    for (const url of urls) {
      const anchor = container.querySelector(`a[href="${url}"]`);
      expect(anchor, `external link ${url}`).not.toBeNull();
      expect(attribute(anchor as Element, 'target'), `${url} target`).toBe('_blank');
      expect(attribute(anchor as Element, 'rel'), `${url} rel`).toBe('noopener noreferrer');
    }
  });

  it('keeps mailto: and tel: links in the same tab', () => {
    const { container } = render(<App resume={resume} />);
    const contact = requireById(container, 'contact');
    const internal = resume.contact.filter((link) => !link.external);
    expect(internal.length).toBeGreaterThan(0);

    for (const link of internal) {
      const anchor = contact.querySelector(`a[href="${link.href}"]`);
      expect(anchor, `contact link ${link.href}`).not.toBeNull();
      expect(anchor?.hasAttribute('target'), `${link.href} target`).toBe(false);
      expect(anchor?.hasAttribute('rel'), `${link.href} rel`).toBe(false);
    }
  });
});
