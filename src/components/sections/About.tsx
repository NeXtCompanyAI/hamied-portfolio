import { Section } from '../Section';

/** One paragraph per string in `resume.about`. */
export function About({ paragraphs }: { paragraphs: string[] }) {
  return (
    <Section id="about" title="About">
      {paragraphs.map((paragraph, index) => (
        <p key={index} className="about__paragraph">
          {paragraph}
        </p>
      ))}
    </Section>
  );
}
