/**
 * The closed set of contact link kinds. Adding a member here is a compile error
 * until CONTACT_KIND_META (below) and the validation rules handle it.
 */
export type ContactKind = 'email' | 'phone' | 'linkedin' | 'github' | 'website';

/** The inline SVG icon used for a contact link. */
export type ContactIconName = 'mail' | 'phone' | 'linkedin' | 'github' | 'globe';

/** A link in the Contact section. */
export interface ContactLink {
  /** Drives the icon, the href scheme and the validation rule. */
  kind: ContactKind;
  /** Visible label, e.g. "Email". */
  label: string;
  /** Visible value, e.g. "hamied@example.com" or "linkedin.com/in/hamied". */
  value: string;
  /** Full href: "mailto:…", "tel:…" or "https://…". */
  href: string;
  /** true → rendered with target="_blank" rel="noopener noreferrer". */
  external: boolean;
}

export interface CvLink {
  /** Button text, e.g. "Download CV". */
  label: string;
  /** Site-relative path to the PDF, e.g. "/cv/hamied-cv.pdf". */
  href: string;
  /** Suggested filename for the download, e.g. "Hamied-CV.pdf". */
  fileName: string;
}

export interface Profile {
  /** Full name — rendered as the page's single <h1>. */
  name: string;
  /** One-line professional headline. */
  headline: string;
  /** "City, Country". */
  location: string;
  /** Short availability/positioning line shown under the headline. */
  availability?: string;
  /** Primary call to action in the hero, e.g. { label: "Get in touch", href: "#contact" }. */
  primaryCta: { label: string; href: string };
  /** Downloadable CV, shown in the hero and in the contact section. */
  cv: CvLink;
  /** Optional portrait. Omit to render the hero without an image. */
  photo?: { src: string; alt: string };
}

export interface ExperienceItem {
  /** Stable slug, used as the React key and the heading anchor. */
  id: string;
  /** Job title, e.g. "Senior Frontend Engineer". */
  role: string;
  /** Employer name. */
  company: string;
  /** Optional employer website (external link). */
  companyUrl?: string;
  /** Optional "City, Country" or "Remote". */
  location?: string;
  /** ISO month, e.g. "2021-03". The only date input for this role. */
  start: string;
  /** ISO month, or null when the role is current. */
  end: string | null;
  /** Bullet achievements. Must contain at least one entry. */
  achievements: string[];
  /** Optional tech tags, e.g. ["React", "TypeScript"]. */
  tech?: string[];
}

export interface SkillGroup {
  id: string;
  /** Category heading, e.g. "Languages", "Frameworks", "Tooling". */
  category: string;
  /** Skill names in display order. */
  skills: string[];
}

export interface ProjectItem {
  id: string;
  /** Project title. */
  title: string;
  /** One or two sentences describing the project and its outcome. */
  description: string;
  /** Optional live URL (external link). */
  url?: string;
  /** Optional source repository URL (external link). */
  repoUrl?: string;
  /** Optional tech tags. */
  tags?: string[];
  /** Optional display year, e.g. "2024". */
  year?: string;
}

export interface EducationItem {
  id: string;
  /** Degree or qualification, e.g. "BSc Computer Science". */
  qualification: string;
  /** School or university. */
  institution: string;
  /** ISO month, e.g. "2014-09". */
  start: string;
  /** ISO month, or null when the course is ongoing. */
  end: string | null;
  location?: string;
  /** Optional one-line detail (grade, focus, thesis). */
  details?: string;
}

export interface CertificationItem {
  id: string;
  /** Certification name. */
  name: string;
  /** Issuing body, e.g. "Amazon Web Services". */
  issuer: string;
  /** ISO month, e.g. "2023-06". */
  date: string;
  /** Optional verification URL (external link). */
  url?: string;
  /** Optional credential ID. */
  credentialId?: string;
}

export interface ResumeMeta {
  /** "placeholder" while the shipped profile is not the client's real resume. */
  contentStatus: 'placeholder' | 'final';
  /** ISO date of the last content edit, e.g. "2025-01-15". */
  lastUpdated: string;
  /** BCP-47 language tag. Must equal the <html lang> attribute in index.html. */
  locale: string;
  /** Canonical site origin, e.g. "https://hamied.example". Absolute, https, no path. */
  siteUrl: string;
  /** Document <title> and og:title. Must match index.html. */
  title: string;
  /** Meta description and og:description. Must match index.html. */
  description: string;
  /** Social preview image path, site-relative, e.g. "/og-image.png". */
  ogImage: string;
  /** Alt text for the social preview image. Must match index.html. */
  ogImageAlt: string;
}

export interface Resume {
  meta: ResumeMeta;
  profile: Profile;
  /** About section: one string per paragraph. */
  about: string[];
  /** Roles, newest first. */
  experience: ExperienceItem[];
  /** Skill categories, in display order. */
  skills: SkillGroup[];
  projects: ProjectItem[];
  education: EducationItem[];
  certifications: CertificationItem[];
  /** Contact links, in display order. Must include an email entry. */
  contact: ContactLink[];
}

/**
 * Per-kind metadata that makes the ContactKind union exhaustive: the icon a link
 * renders and the href scheme it must use.
 */
export const CONTACT_KIND_META: Record<
  ContactKind,
  { icon: ContactIconName; scheme: 'mailto:' | 'tel:' | 'https://' }
> = {
  email: { icon: 'mail', scheme: 'mailto:' },
  phone: { icon: 'phone', scheme: 'tel:' },
  linkedin: { icon: 'linkedin', scheme: 'https://' },
  github: { icon: 'github', scheme: 'https://' },
  website: { icon: 'globe', scheme: 'https://' },
};
