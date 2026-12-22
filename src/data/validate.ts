import { CONTACT_KIND_META, type Resume } from '../types/resume';

export interface ValidationIssue {
  /** e.g. "experience[2].achievements" */
  path: string;
  /** e.g. "must contain at least one achievement" */
  message: string;
}

const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SITE_URL = /^https:\/\/[^/]+\/?$/;
const FILLER = /(lorem ipsum|todo|tbd)/i;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Months since year 0, so two ISO months can be compared. */
function monthIndex(isoMonth: string): number {
  const parts = isoMonth.split('-');
  return Number(parts[0]) * 12 + Number(parts[1]) - 1;
}

function collectStrings(value: unknown, path: string, out: Array<{ path: string; value: string }>): void {
  if (typeof value === 'string') {
    out.push({ path, value });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectStrings(item, `${path}[${index}]`, out));
    return;
  }
  if (value !== null && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      collectStrings(item, path === '' ? key : `${path}.${key}`, out);
    }
  }
}

/** Returns an empty array when the resume is well-formed. */
export function validateResume(resume: Resume): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const add = (path: string, message: string): void => {
    issues.push({ path, message });
  };

  // --- profile -------------------------------------------------------------
  if (!isNonEmptyString(resume.profile.name)) add('profile.name', 'must be a non-empty string');
  if (!isNonEmptyString(resume.profile.headline)) add('profile.headline', 'must be a non-empty string');
  if (!isNonEmptyString(resume.profile.location)) add('profile.location', 'must be a non-empty string');

  const cvHref = resume.profile.cv.href;
  if (!isNonEmptyString(cvHref) || !cvHref.startsWith('/')) {
    add('profile.cv.href', 'must be a non-empty site-relative path starting with "/"');
  }

  // --- about ---------------------------------------------------------------
  if (resume.about.length === 0) {
    add('about', 'must contain at least one paragraph');
  } else if (!resume.about.some((paragraph) => isNonEmptyString(paragraph))) {
    add('about', 'must contain at least one non-empty paragraph');
  }

  // --- experience ----------------------------------------------------------
  resume.experience.forEach((item, index) => {
    const path = `experience[${index}]`;
    if (!isNonEmptyString(item.role)) add(`${path}.role`, 'must be a non-empty string');
    if (!isNonEmptyString(item.company)) add(`${path}.company`, 'must be a non-empty string');
    if (!ISO_MONTH.test(item.start)) add(`${path}.start`, 'must be an ISO month (YYYY-MM)');
    if (item.end !== null) {
      if (!ISO_MONTH.test(item.end)) {
        add(`${path}.end`, 'must be null or an ISO month (YYYY-MM)');
      } else if (ISO_MONTH.test(item.start) && monthIndex(item.end) < monthIndex(item.start)) {
        add(`${path}.end`, 'must not be earlier than start');
      }
    }
    if (!item.achievements.some((achievement) => isNonEmptyString(achievement))) {
      add(`${path}.achievements`, 'must contain at least one achievement');
    }
  });

  // --- skills --------------------------------------------------------------
  resume.skills.forEach((group, index) => {
    const path = `skills[${index}]`;
    if (!isNonEmptyString(group.category)) add(`${path}.category`, 'must be a non-empty string');
    if (!group.skills.some((skill) => isNonEmptyString(skill))) {
      add(`${path}.skills`, 'must contain at least one skill');
    }
  });

  // --- projects ------------------------------------------------------------
  resume.projects.forEach((project, index) => {
    const path = `projects[${index}]`;
    if (!isNonEmptyString(project.title)) add(`${path}.title`, 'must be a non-empty string');
    if (!isNonEmptyString(project.description)) add(`${path}.description`, 'must be a non-empty string');
  });

  // --- education -----------------------------------------------------------
  resume.education.forEach((item, index) => {
    const path = `education[${index}]`;
    if (!isNonEmptyString(item.qualification)) add(`${path}.qualification`, 'must be a non-empty string');
    if (!isNonEmptyString(item.institution)) add(`${path}.institution`, 'must be a non-empty string');
    if (!ISO_MONTH.test(item.start)) add(`${path}.start`, 'must be an ISO month (YYYY-MM)');
    if (item.end !== null) {
      if (!ISO_MONTH.test(item.end)) {
        add(`${path}.end`, 'must be null or an ISO month (YYYY-MM)');
      } else if (ISO_MONTH.test(item.start) && monthIndex(item.end) < monthIndex(item.start)) {
        add(`${path}.end`, 'must not be earlier than start');
      }
    }
  });

  // --- certifications ------------------------------------------------------
  resume.certifications.forEach((item, index) => {
    const path = `certifications[${index}]`;
    if (!isNonEmptyString(item.name)) add(`${path}.name`, 'must be a non-empty string');
    if (!isNonEmptyString(item.issuer)) add(`${path}.issuer`, 'must be a non-empty string');
    if (!ISO_MONTH.test(item.date)) add(`${path}.date`, 'must be an ISO month (YYYY-MM)');
  });

  // --- contact -------------------------------------------------------------
  const emailLinks = resume.contact.filter((link) => link.kind === 'email');
  if (emailLinks.length === 0) {
    add('contact', 'must contain at least one entry with kind "email"');
  }
  emailLinks.forEach((link, index) => {
    const path = `contact[email:${index}]`;
    if (!link.href.startsWith('mailto:')) {
      add(`${path}.href`, 'must start with "mailto:"');
    } else if (!EMAIL.test(link.href.slice('mailto:'.length))) {
      add(`${path}.href`, 'must contain a syntactically valid email address');
    }
  });

  resume.contact.forEach((link, index) => {
    const path = `contact[${index}]`;
    const meta = CONTACT_KIND_META[link.kind];
    if (!meta) {
      add(`${path}.kind`, `unknown contact kind "${String(link.kind)}"`);
      return;
    }
    if (!link.href.startsWith(meta.scheme)) {
      add(`${path}.href`, `must start with "${meta.scheme}" for kind "${link.kind}"`);
    }
    if (link.kind === 'phone' && !link.href.startsWith('tel:')) {
      add(`${path}.href`, 'must start with "tel:"');
    }
    if (link.external && !link.href.startsWith('https://')) {
      add(`${path}.href`, 'must start with "https://" when external is true');
    }
  });

  // --- meta ----------------------------------------------------------------
  if (!SITE_URL.test(resume.meta.siteUrl)) {
    add('meta.siteUrl', 'must be an absolute https origin with no path');
  }
  if (!resume.meta.ogImage.startsWith('/')) {
    add('meta.ogImage', 'must be a site-relative path starting with "/"');
  }
  if (!isNonEmptyString(resume.meta.locale)) {
    add('meta.locale', 'must be a non-empty BCP-47 language tag');
  }

  // --- filler text ---------------------------------------------------------
  const strings: Array<{ path: string; value: string }> = [];
  collectStrings(resume, '', strings);
  for (const entry of strings) {
    if (FILLER.test(entry.value)) {
      add(entry.path, 'must not contain placeholder filler text');
    }
  }

  return issues;
}
