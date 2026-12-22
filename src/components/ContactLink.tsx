import { CONTACT_KIND_META, type ContactLink as ContactLinkModel } from '../types/resume';
import { Icon } from './Icon';

/**
 * One contact link. The icon and the expected href scheme both come from
 * CONTACT_KIND_META, so a new kind cannot be added without handling both.
 */
export function ContactLink({ link }: { link: ContactLinkModel }) {
  const meta = CONTACT_KIND_META[link.kind];

  return (
    <a
      className="contact-link"
      href={link.href}
      {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
    >
      <Icon name={meta.icon} />
      <span className="contact-link__label">{link.label}</span>
      <span className="contact-link__value">{link.value}</span>
      {link.external ? <span className="visually-hidden"> (opens in a new tab)</span> : null}
    </a>
  );
}
