import { describe, expect, it } from 'vitest';
import { resume } from '../src/data/resume';
import { validateResume } from '../src/data/validate';
import { HERO_ID, SECTIONS } from '../src/sections';

describe('resume data', () => {
  it('is structurally valid', () => {
    expect(validateResume(resume)).toEqual([]);
  });

  it('declares the required section order', () => {
    expect(HERO_ID).toBe('hero');
    expect(SECTIONS.map((section) => section.id)).toEqual([
      'about',
      'experience',
      'skills',
      'projects',
      'education',
      'contact',
    ]);
  });

  it('gives every experience entry a role, a company and at least one achievement', () => {
    expect(resume.experience.length).toBeGreaterThan(0);
    for (const item of resume.experience) {
      expect(item.role.trim()).not.toBe('');
      expect(item.company.trim()).not.toBe('');
      expect(item.achievements.length).toBeGreaterThan(0);
      expect(item.start).toMatch(/^\d{4}-(0[1-9]|1[0-2])$/);
    }
  });

  it('gives every project a title and a description', () => {
    expect(resume.projects.length).toBeGreaterThan(0);
    for (const project of resume.projects) {
      expect(project.title.trim()).not.toBe('');
      expect(project.description.trim()).not.toBe('');
    }
  });

  it('exposes a valid email contact link', () => {
    const email = resume.contact.find((link) => link.kind === 'email');
    expect(email).toBeDefined();
    expect(email?.href.startsWith('mailto:')).toBe(true);
    expect(email?.href.slice('mailto:'.length)).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
  });

  it('uses an absolute https origin for the site URL', () => {
    expect(resume.meta.siteUrl).toMatch(/^https:\/\/[^/]+\/?$/);
  });

  it('contains no filler strings', () => {
    const serialised = JSON.stringify(resume).toLowerCase();
    expect(serialised).not.toContain('lorem ipsum');
    expect(serialised).not.toContain('todo');
    expect(serialised).not.toContain('tbd');
  });

  it('reports issues for a malformed resume', () => {
    const broken = {
      ...resume,
      profile: { ...resume.profile, name: '' },
      experience: [
        {
          id: 'broken',
          role: 'Engineer',
          company: 'Acme',
          start: '2021-13',
          end: '2020-01',
          achievements: [],
        },
      ],
      contact: [
        { kind: 'email' as const, label: 'Email', value: 'x', href: 'mailto:not-an-email', external: false },
      ],
    };

    const paths = validateResume(broken).map((issue) => issue.path);
    expect(paths).toContain('profile.name');
    expect(paths).toContain('experience[0].start');
    expect(paths).toContain('experience[0].achievements');
    expect(paths).toContain('contact[email:0].href');
  });
});
