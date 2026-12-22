import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { resume } from '../src/data/resume';

describe('rendered output', () => {
  it('contains no filler strings', () => {
    const { container } = render(<App resume={resume} />);
    const text = (container.textContent ?? '').toLowerCase();

    expect(text).not.toContain('lorem ipsum');
    expect(text).not.toContain('todo');
    expect(text).not.toContain('tbd');
  });

  it('renders real prose in every section', () => {
    const { container } = render(<App resume={resume} />);
    for (const id of ['about', 'experience', 'skills', 'projects', 'education', 'contact']) {
      const section = container.querySelector(`#${id}`);
      expect(section?.textContent?.trim().length ?? 0).toBeGreaterThan(20);
    }
  });
});
