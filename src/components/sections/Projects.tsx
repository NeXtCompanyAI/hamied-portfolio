import type { ProjectItem } from '../../types/resume';
import { Section } from '../Section';

/** Project cards with their description, tags and outbound links. */
export function Projects({ items }: { items: ProjectItem[] }) {
  return (
    <Section id="projects" title="Projects">
      <div className="grid grid--two">
        {items.map((project) => {
          const hasLinks = Boolean(project.url ?? project.repoUrl);
          return (
            <article
              key={project.id}
              className="card"
              aria-labelledby={`project-${project.id}-heading`}
            >
              <h3 id={`project-${project.id}-heading`} className="card__title">
                {project.title}
              </h3>
              {project.year ? <p className="card__period">{project.year}</p> : null}
              <p>{project.description}</p>
              {project.tags && project.tags.length > 0 ? (
                <ul className="tag-list" aria-label={`Technologies used in ${project.title}`}>
                  {project.tags.map((tag) => (
                    <li key={tag} className="tag">
                      {tag}
                    </li>
                  ))}
                </ul>
              ) : null}
              {hasLinks ? (
                <p className="card__links">
                  {project.url ? (
                    <a href={project.url} target="_blank" rel="noopener noreferrer">
                      Live site
                      <span className="visually-hidden"> (opens in a new tab)</span>
                    </a>
                  ) : null}
                  {project.repoUrl ? (
                    <a href={project.repoUrl} target="_blank" rel="noopener noreferrer">
                      Source code
                      <span className="visually-hidden"> (opens in a new tab)</span>
                    </a>
                  ) : null}
                </p>
              ) : null}
            </article>
          );
        })}
      </div>
    </Section>
  );
}
