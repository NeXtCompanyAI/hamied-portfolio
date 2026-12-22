import { formatMonth, formatPeriod } from '../../data/format';
import type { CertificationItem, EducationItem } from '../../types/resume';
import { Section } from '../Section';

/** Education and certifications, each with its own sub-heading and list. */
export function Education({
  education,
  certifications,
}: {
  education: EducationItem[];
  certifications: CertificationItem[];
}) {
  return (
    <Section id="education" title="Education & Certifications">
      <h3 className="subsection__title">Education</h3>
      <ul className="timeline">
        {education.map((item) => (
          <li key={item.id}>
            <article className="card" aria-labelledby={`education-${item.id}-heading`}>
              <h4 id={`education-${item.id}-heading`} className="card__title">
                {item.qualification}
              </h4>
              <p className="card__meta">
                {item.institution}
                {item.location ? <span className="card__location"> · {item.location}</span> : null}
              </p>
              <p className="card__period">{formatPeriod(item.start, item.end)}</p>
              {item.details ? <p>{item.details}</p> : null}
            </article>
          </li>
        ))}
      </ul>

      <h3 className="subsection__title">Certifications</h3>
      <ul className="timeline">
        {certifications.map((item) => (
          <li key={item.id}>
            <article className="card" aria-labelledby={`certification-${item.id}-heading`}>
              <h4 id={`certification-${item.id}-heading`} className="card__title">
                {item.name}
              </h4>
              <p className="card__meta">
                {item.issuer}
                {item.credentialId ? (
                  <span className="card__location"> · {item.credentialId}</span>
                ) : null}
              </p>
              <p className="card__period">{formatMonth(item.date)}</p>
              {item.url ? (
                <p className="card__links">
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    Verify credential
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                </p>
              ) : null}
            </article>
          </li>
        ))}
      </ul>
    </Section>
  );
}
