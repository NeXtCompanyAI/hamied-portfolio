import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';
import type { ExperienceItem, ProjectItem, Resume, SkillGroup } from '../src/types/resume';
import { requireById } from './helpers/dom';

const extraExperience: ExperienceItem = {
  id: 'added-role',
  role: 'Principal Frontend Engineer',
  company: 'Added Employer Ltd',
  start: '2024-01',
  end: null,
  achievements: ['Added an achievement that only exists in the modified data.'],
};

const extraProject: ProjectItem = {
  id: 'added-project',
  title: 'Added Project',
  description: 'A project that only exists in the modified data.',
};

const extraSkillGroup: SkillGroup = {
  id: 'added-skills',
  category: 'Added Category',
  skills: ['Added Skill'],
};

function counts(container: HTMLElement) {
  return {
    experience: requireById(container, 'experience').querySelectorAll('article').length,
    projects: requireById(container, 'projects').querySelectorAll('article').length,
    skills: requireById(container, 'skills').querySelectorAll('h3').length,
  };
}

describe('data-driven rendering', () => {
  it('adds an entry to the page with no code change', () => {
    const { container, rerender } = render(<App resume={resume} />);
    const before = counts(container);

    const withExtra: Resume = {
      ...resume,
      experience: [extraExperience, ...resume.experience],
      projects: [...resume.projects, extraProject],
      skills: [...resume.skills, extraSkillGroup],
    };
    rerender(<App resume={withExtra} />);

    const after = counts(container);
    expect(after.experience).toBe(before.experience + 1);
    expect(after.projects).toBe(before.projects + 1);
    expect(after.skills).toBe(before.skills + 1);

    expect(container.textContent).toContain(extraExperience.role);
    expect(container.textContent).toContain(extraExperience.company);
    expect(container.textContent).toContain(extraProject.title);
    expect(container.textContent).toContain(extraSkillGroup.category);
  });

  it('removes an entry from the page with no code change', () => {
    const { container, rerender } = render(<App resume={resume} />);
    const before = counts(container);
    const removedRole = resume.experience[0].role;
    const removedCompany = resume.experience[0].company;
    const removedProject = resume.projects[0].title;
    const removedCategory = resume.skills[0].category;

    const withLess: Resume = {
      ...resume,
      experience: resume.experience.slice(1),
      projects: resume.projects.slice(1),
      skills: resume.skills.slice(1),
    };
    rerender(<App resume={withLess} />);

    const after = counts(container);
    expect(after.experience).toBe(before.experience - 1);
    expect(after.projects).toBe(before.projects - 1);
    expect(after.skills).toBe(before.skills - 1);

    // The removed role title also appears in the hero headline, so the check is
    // scoped to the section that rendered it.
    expect(requireById(container, 'experience').textContent).not.toContain(removedRole);
    expect(container.textContent).not.toContain(removedCompany);
    expect(container.textContent).not.toContain(removedProject);
    expect(container.textContent).not.toContain(removedCategory);
  });
});
