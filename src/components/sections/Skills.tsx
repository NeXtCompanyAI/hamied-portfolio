import type { SkillGroup } from '../../types/resume';
import { Section } from '../Section';

/** Skill categories, each with its own heading and list. */
export function Skills({ groups }: { groups: SkillGroup[] }) {
  return (
    <Section id="skills" title="Skills">
      <div className="grid grid--two">
        {groups.map((group) => (
          <div key={group.id} className="card">
            <h3 className="card__title">{group.category}</h3>
            <ul className="tag-list">
              {group.skills.map((skill) => (
                <li key={skill} className="tag">
                  {skill}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}
