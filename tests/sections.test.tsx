import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';
import { requireById } from './helpers/dom';

describe('content sections', () => {
  it('renders all seven sections in the required order', () => {
    const { container } = render(<App resume={resume} />);
    const ids = [...container.querySelectorAll('section[id]')].map((section) => section.id);
    expect(ids).toEqual([
      'hero',
      'about',
      'experience',
      'skills',
      'projects',
      'education',
      'contact',
    ]);
  });

  it('renders the hero from the profile data', () => {
    const { container } = render(<App resume={resume} />);
    const hero = requireById(container, 'hero');
    expect(hero.textContent).toContain(resume.profile.name);
    expect(hero.textContent).toContain(resume.profile.headline);
    expect(hero.textContent).toContain(resume.profile.location);
    expect(hero.textContent).toContain(resume.profile.primaryCta.label);
  });

  it('renders the about paragraphs', () => {
    const { container } = render(<App resume={resume} />);
    const about = requireById(container, 'about');
    for (const paragraph of resume.about) {
      expect(about.textContent).toContain(paragraph);
    }
  });

  it('renders every experience entry with its role, company and achievements', () => {
    const { container } = render(<App resume={resume} />);
    const experience = requireById(container, 'experience');
    expect(experience.querySelectorAll('article')).toHaveLength(resume.experience.length);
    for (const item of resume.experience) {
      expect(experience.textContent).toContain(item.role);
      expect(experience.textContent).toContain(item.company);
      for (const achievement of item.achievements) {
        expect(experience.textContent).toContain(achievement);
      }
    }
  });

  it('renders every skill group and project', () => {
    const { container } = render(<App resume={resume} />);
    const skills = requireById(container, 'skills');
    for (const group of resume.skills) {
      expect(skills.textContent).toContain(group.category);
      for (const skill of group.skills) {
        expect(skills.textContent).toContain(skill);
      }
    }

    const projects = requireById(container, 'projects');
    expect(projects.querySelectorAll('article')).toHaveLength(resume.projects.length);
    for (const project of resume.projects) {
      expect(projects.textContent).toContain(project.title);
      expect(projects.textContent).toContain(project.description);
    }
  });

  it('renders education and certifications', () => {
    const { container } = render(<App resume={resume} />);
    const education = requireById(container, 'education');
    for (const item of resume.education) {
      expect(education.textContent).toContain(item.qualification);
      expect(education.textContent).toContain(item.institution);
    }
    for (const item of resume.certifications) {
      expect(education.textContent).toContain(item.name);
      expect(education.textContent).toContain(item.issuer);
    }
  });

  it('keeps every section and its heading when the data arrays are empty', () => {
    const empty = {
      ...resume,
      about: [],
      experience: [],
      skills: [],
      projects: [],
      education: [],
      certifications: [],
      contact: [],
    };
    const { container } = render(<App resume={empty} />);

    const ids = [...container.querySelectorAll('section[id]')].map((section) => section.id);
    expect(ids).toEqual([
      'hero',
      'about',
      'experience',
      'skills',
      'projects',
      'education',
      'contact',
    ]);
    for (const id of ids) {
      expect(requireById(container, id).querySelector('h1, h2')).not.toBeNull();
    }
  });
});
