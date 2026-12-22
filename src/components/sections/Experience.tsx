import { formatPeriod } from '../../data/format';
import type { ExperienceItem } from '../../types/resume';
import { Section } from '../Section';

/** Roles in the order they appear in the data file (newest first). */
export function Experience({ items }: { items: ExperienceItem[] }) {
  return (
    <Section id="experience" title="Experience">
      <ol className="timeline">
        {items.map((item) => (
          <li key={item.id}>
            <article className="card" aria-labelledby={`experience-${item.id}-heading`}>
              <h3 id={`experience-${item.id}-heading`} className="card__title">
                {item.role}
              </h3>
              <p className="card__meta">
                {item.companyUrl ? (
                  <a href={item.companyUrl} target="_blank" rel="noopener noreferrer">
                    {item.company}
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                ) : (
                  item.company
                )}
                {item.location ? <span className="card__location"> · {item.location}</span> : null}
              </p>
              <p className="card__period">{formatPeriod(item.start, item.end)}</p>
              <ul className="card__list">
                {item.achievements.map((achievement, index) => (
                  <li key={index}>{achievement}</li>
                ))}
              </ul>
              {item.tech && item.tech.length > 0 ? (
                <ul className="tag-list" aria-label={`Technologies used as ${item.role}`}>
                  {item.tech.map((tech) => (
                    <li key={tech} className="tag">
                      {tech}
                    </li>
                  ))}
                </ul>
              ) : null}
            </article>
          </li>
        ))}
      </ol>
    </Section>
  );
}
