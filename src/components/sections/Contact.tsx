import type { ContactLink as ContactLinkModel, CvLink } from '../../types/resume';
import { ContactLink } from '../ContactLink';
import { Section } from '../Section';

/** Contact links plus the CV download. */
export function Contact({ links, cv }: { links: ContactLinkModel[]; cv: CvLink }) {
  return (
    <Section id="contact" title="Contact">
      <ul className="contact-list">
        {links.map((link) => (
          <li key={link.kind}>
            <ContactLink link={link} />
          </li>
        ))}
      </ul>
      <p className="contact__cv">
        <a className="button" href={cv.href} download={cv.fileName}>
          {cv.label}
        </a>
      </p>
    </Section>
  );
}
