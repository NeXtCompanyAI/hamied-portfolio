# Architecture — Hamied Portfolio

A single-page, responsive, static web portfolio built from Hamied's resume. It presents a Hero,
About, Experience, Skills, Projects, Education & Certifications and Contact section, with a
light/dark theme toggle and a downloadable CV.

This document is the single, complete description of the system: the stack, the folder layout, the
resume content model, the component breakdown, the theming and accessibility rules, and how the
product is built, tested and shipped.

---

## 1. Scope and non-goals

### 1.1 No backend

**There is no backend service, no API, no database and no server-side logic.** This is a deliberate
design decision, not an omission:

| Requirement | Why no server is needed |
| --- | --- |
| Content | The whole site is one person's resume. It changes a few times a year and is versioned in Git. A database would add hosting, backups, migrations and a runtime for data that is already a text file. |
| Persistence | There is nothing to persist. The only client-side state is the visitor's theme preference, which belongs in `localStorage` on the visitor's own device. |
| Contact | Contact happens through `mailto:`, `tel:` and external profile links (LinkedIn, GitHub). The visitor's own mail client and phone dialler handle it; no form, no submission endpoint, no spam surface, no personal data collected or stored. |
| Rendering | Every page view is identical for every visitor. Pre-rendering the content into a static bundle and serving it from a static file server is faster, cheaper and more reliable than a server that renders the same HTML on every request. |
| Privacy | With no server there is no request logging, no cookies and no analytics to consent to. |

The only runtime component is a static file server inside the container image (§7.3).

### 1.2 Non-goals

- No user accounts, authentication or authorisation.
- No contact form, comments, blog, CMS admin UI or search.
- No analytics, tracking pixels or third-party scripts.
- No server-side rendering, i18n or multi-page routing.

### 1.3 Content status — placeholder profile

The real resume file was **not** available when this design was written. The repository therefore
ships a **complete, realistic placeholder profile** in `src/data/resume.ts`, marked as such by
`meta.contentStatus: "placeholder"`.

- The placeholder is written as real resume prose (real-looking roles, dates, achievements, links).
  It must **not** contain `Lorem ipsum`, `TODO`, `TBD` or any other filler marker — the acceptance
  tests forbid those strings in the rendered output.
- While `meta.contentStatus === "placeholder"`, the page renders a small notice at the top of the
  document (`role="note"`) saying the profile is placeholder content. Setting
  `meta.contentStatus: "final"` removes the notice.
- **Replacing the placeholder with the client's real resume is a data-only change**: edit
  `src/data/resume.ts` (and drop the real PDF at `public/cv/hamied-cv.pdf`). No component, style or
  test needs to change.
- **The placeholder CV must be a valid PDF.** `public/cv/hamied-cv.pdf` is a real, openable PDF
  document (a one-page placeholder CV), not an empty file, a text stub or a renamed `.txt`. It must
  start with the `%PDF-` header, end with `%%EOF`, and be at least 1 KB. `tests/assets.test.ts`
  asserts all three (§7.2), so a stub file fails the suite instead of shipping a broken download.

---

## 2. Stack

### 2.1 Chosen stack

| Concern | Choice | Why it fits |
| --- | --- | --- |
| Language | **TypeScript 5.x** (strict) | The resume is the product's data. Typing it means a typo in a field name, a missing achievement or a malformed contact link is a compile error instead of a broken page. |
| UI library | **React 18** | The page is a set of small, data-driven components. React's component model maps one-to-one onto the sections in issue #1, and it is the best-supported option for the tooling below. |
| Build tool | **Vite 5** | Zero-config TypeScript + JSX, a fast dev server, and a static production build (`dist/`) that is just HTML, CSS, JS and copied assets. No server runtime in the output. |
| Styling | **Plain CSS with custom properties** (`src/styles/*.css`) | Theming is a token swap on `:root[data-theme]`. A CSS framework would add a dependency, a build step and a class-name vocabulary for a page with seven sections. Custom properties give WCAG-tokenised colours, `prefers-color-scheme` support and `prefers-reduced-motion` overrides with no runtime cost — and, because they are plain text, a unit test can parse them and check contrast (§6.2). |
| Linting | **ESLint 9 (flat config)** + `typescript-eslint` + `eslint-plugin-react-hooks` + `eslint-plugin-jsx-a11y` | `jsx-a11y` catches missing `alt` text, non-interactive click handlers and bad ARIA at lint time — directly supporting issue #2. |
| Unit / acceptance tests | **Vitest 2** + **@testing-library/react** + **@testing-library/user-event** + **@testing-library/jest-dom** + **jsdom** | Tests render the real components against the real data file in jsdom: no browser, no network, no external services, fast in CI. |
| Container | **Multi-stage Dockerfile**: `node:22-alpine` build → `nginxinc/nginx-unprivileged:1.27-alpine` runtime | The build toolchain never reaches the shipped image. The runtime is a ~40 MB static file server running as a non-root user. |
| CI/CD | The repository's existing `.github/workflows/ci.yml` and `cd.yml`, extended as described in §7.1 and §7.5 | The pipeline already runs `scripts/test` and checks the container; this design conforms to it and adds the two steps it is missing (Node setup with npm caching, and running the tests in the release job). |

Total direct dependencies: **2 runtime** (`react`, `react-dom`) and a small dev set (Vite, the React
Vite plugin, TypeScript, ESLint + 3 plugins, Vitest, Testing Library, jsdom). No CSS framework, no
router, no state manager, no HTTP client, no UI kit, no icon library (icons are inline SVG), and
**no browser-based test runner** (§6.4).

### 2.2 Rejected alternatives

| Option | Why not |
| --- | --- |
| **Next.js (static export)** | Brings a router, a bundler, a server runtime and a large dependency tree for a single page with no routes, no data fetching and no server. The static export mode is a workaround for a framework whose value is server rendering. |
| **Astro / Eleventy** | Excellent static-site generators, but they introduce a second templating language and a content-collection layer on top of the TypeScript model we already need. The typed data file plus React components is simpler and keeps one language across data, view and tests. |
| **Vue 3 + Vite** | Technically equivalent for this product. React was chosen because the accessibility linting (`eslint-plugin-jsx-a11y`) and the Testing Library ecosystem are more mature, and it keeps the option of reusing components in a React Native app later. |
| **Server-side rendering / pre-rendering the HTML at build time** | Would improve first-paint for crawlers that do not execute JavaScript, but adds an SSR build, a hydration boundary and a second failure mode. The document `<head>` (title, description, Open Graph tags) is static in `index.html`, which is what link previews read; search engines execute the bundle. Revisit only if SEO data shows a need. |
| **Tailwind / CSS-in-JS** | Extra dependency and build surface for seven sections. Design tokens in plain CSS custom properties are enough and are trivially testable. |
| **A contact form service (Formspree, Netlify Forms)** | Adds a third-party dependency, a spam surface and a privacy obligation for a feature the resume does not ask for. `mailto:` is the honest, zero-dependency answer. |
| **A CMS (Contentful, Sanity, Decap)** | The content is one file edited a few times a year by one person who has Git. A CMS adds an account, an API key, a network dependency at build time and a failure mode where the site cannot build. |
| **GitHub Pages / Netlify hosting instead of a container** | The delivery target is a container image published to GHCR on release (issue #4). The same image runs anywhere. |
| **Playwright / Cypress / Puppeteer for responsive and contrast checks** | A browser runner downloads a ~150 MB browser binary, adds a second test runner and a second config, and makes the test suite depend on a browser download at install time. For a static page with no routing, no data fetching and no canvas, the criteria it would cover are already covered by a token-contrast unit test, a CSS-structure unit test and a documented manual viewport check (§6.4). Revisit only if the product grows interactive behaviour that jsdom cannot exercise. |

### 2.3 Browser support

Evergreen browsers (last two versions of Chrome, Edge, Firefox, Safari) and iOS/Android Safari.
The build targets `es2020`; no polyfills are shipped.

---

## 3. Repository structure

```
.
├── .github/
│   ├── pull_request_template.md
│   └── workflows/
│       ├── ci.yml                  # tests + container build/health check (existing; add Node setup)
│       └── cd.yml                  # release → tests → GHCR image (existing; add Node setup + tests)
├── docker/
│   ├── nginx.conf                  # static server config: SPA fallback, caching, headers
│   └── security-headers.conf       # add_header snippet included by every location
├── docs/
│   └── architecture.md             # this document
├── public/                         # copied verbatim into dist/ by Vite
│   ├── cv/
│   │   └── hamied-cv.pdf           # downloadable CV — a valid PDF (placeholder until the real one)
│   ├── favicon.svg
│   └── og-image.png                # 1200×630 social preview image
├── scripts/
│   └── test                        # the single test entry point (see §7.1)
├── src/
│   ├── main.tsx                    # React entry: mounts <App resume={resume} /> into #root
│   ├── App.tsx                     # document shell: skip link, header, main, sections, footer
│   ├── sections.ts                 # SECTIONS: the single source of section ids, order and nav labels
│   ├── components/
│   │   ├── Header.tsx              # brand + section nav
│   │   ├── Footer.tsx
│   │   ├── ThemeToggle.tsx
│   │   ├── Section.tsx             # <section id> + heading wrapper
│   │   ├── ContactLink.tsx         # mailto:/tel:/external link with correct rel
│   │   ├── PlaceholderNotice.tsx   # shown while meta.contentStatus === "placeholder"
│   │   └── sections/
│   │       ├── Hero.tsx
│   │       ├── About.tsx
│   │       ├── Experience.tsx
│   │       ├── Skills.tsx
│   │       ├── Projects.tsx
│   │       ├── Education.tsx       # education + certifications
│   │       └── Contact.tsx
│   ├── data/
│   │   ├── resume.ts               # THE single content source (see §4)
│   │   ├── meta.ts                 # resolveDocumentMeta(): absolute og:image / og:url (§4.4)
│   │   ├── format.ts               # formatMonth() / formatPeriod(): the only date formatter (§4.5)
│   │   └── validate.ts             # validateResume(): structural checks used by tests
│   ├── theme/
│   │   └── useTheme.ts             # theme state, persistence, prefers-color-scheme
│   ├── styles/
│   │   ├── index.css               # imports the files below
│   │   ├── tokens.css              # colour/spacing/typography custom properties, light + dark
│   │   ├── base.css                # reset, typography, focus-visible, reduced-motion
│   │   └── layout.css              # header/nav/section/grid responsive rules
│   └── types/
│       └── resume.ts               # the resume content model (§4)
├── tests/                          # every test lives here (see §7.2)
│   ├── helpers/
│   │   └── contrast.ts             # WCAG relative-luminance / contrast-ratio helper
│   ├── setup.ts
│   ├── resume-data.test.ts
│   ├── sections.test.tsx
│   ├── data-driven.test.tsx
│   ├── nav-anchors.test.tsx
│   ├── contact-links.test.tsx
│   ├── theme-toggle.test.tsx
│   ├── document-meta.test.ts
│   ├── accessibility.test.tsx
│   ├── no-placeholder-text.test.tsx
│   ├── no-console-errors.test.tsx
│   ├── contrast.test.ts
│   ├── responsive-css.test.ts
│   └── assets.test.ts
├── .dockerignore
├── .nvmrc                          # 22
├── Dockerfile
├── eslint.config.js
├── index.html                      # static document head: title, description, OG tags, theme bootstrap
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts                  # Vite + Vitest configuration
└── README.md
```

**Folder responsibilities**

- `src/data/` — the only place resume content lives. Editing the site's content means editing
  `src/data/resume.ts` and nothing else.
- `src/types/` — the content model contract. Changing it is a design change.
- `src/components/` — presentation only. Components read from the data module and never hardcode
  resume text.
- `src/theme/` — theme state and persistence.
- `src/styles/` — design tokens and layout. No component-specific inline styles.
- `public/` — binary/static assets served from the site root (`/cv/hamied-cv.pdf`, `/og-image.png`).
- `tests/` — all tests, mirroring the acceptance criteria of issues #1–#3. Test-only helpers live in
  `tests/helpers/`.
- `docker/` — the container's web-server configuration.
- `scripts/` — the `test` entry point used by CI and by developers.
- `docs/` — design documentation.

---

## 4. Resume content model

All resume content lives in **`src/data/resume.ts`**, which exports a single `resume` object typed
by **`src/types/resume.ts`**. Components import `resume` and render it; no component contains
resume text.

### 4.1 Types (`src/types/resume.ts`)

```ts
/**
 * The closed set of contact link kinds. Adding a member here is a compile error
 * until CONTACT_KIND_META (below) and the validation rules handle it.
 */
export type ContactKind = 'email' | 'phone' | 'linkedin' | 'github' | 'website';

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
```

**One date representation, no drift.** Every date in the model is an ISO month (`YYYY-MM`) or
`null` for "ongoing". There is **no** free-text `period` field anywhere: the human-readable
"Mar 2021 — Present" string is always derived by `formatPeriod()` (§4.5). This removes the class of
bug where `period` says "Mar 2021" while `start` says `2021-04`.

**`ContactKind` is a closed union.** `src/types/resume.ts` also exports the per-kind metadata that
makes the union exhaustive:

```ts
export const CONTACT_KIND_META: Record<
  ContactKind,
  { icon: 'mail' | 'phone' | 'linkedin' | 'github' | 'globe'; scheme: 'mailto:' | 'tel:' | 'https://' }
> = {
  email:    { icon: 'mail',     scheme: 'mailto:' },
  phone:    { icon: 'phone',    scheme: 'tel:' },
  linkedin: { icon: 'linkedin', scheme: 'https://' },
  github:   { icon: 'github',   scheme: 'https://' },
  website:  { icon: 'globe',    scheme: 'https://' },
};
```

`ContactLink.tsx` looks the icon up in this map and `validateResume` checks `href` against the
mapped scheme, so a new kind cannot be added without handling both.

### 4.2 Data file (`src/data/resume.ts`)

```ts
import type { Resume } from '../types/resume';

export const resume: Resume = {
  meta: { /* … */ },
  profile: { /* … */ },
  about: [ /* … */ ],
  experience: [ /* … */ ],
  skills: [ /* … */ ],
  projects: [ /* … */ ],
  education: [ /* … */ ],
  certifications: [ /* … */ ],
  contact: [ /* … */ ],
};

export default resume;
```

Rules for the data file:

1. It is the **only** module that contains resume prose. Components must not contain literal
   strings such as a job title, a company name or an email address.
2. `experience` is stored newest-first; the Experience component renders the array in order and does
   not sort, so the file's order is the page's order.
3. `contact` must contain an entry with `kind: 'email'` whose `href` starts with `mailto:` and whose
   address is syntactically valid.
4. Every `external: true` contact link, and every `companyUrl` / `url` / `repoUrl` field, is rendered
   with `target="_blank" rel="noopener noreferrer"`.
5. `meta.title`, `meta.description`, `meta.ogImage`, `meta.ogImageAlt`, `meta.siteUrl` and
   `meta.locale` are duplicated in `index.html` (the static document head that link previews read).
   `tests/document-meta.test.ts` asserts the two stay in sync, including the **absolute** Open Graph
   URLs derived in §4.4.

### 4.3 Validation (`src/data/validate.ts`)

```ts
export interface ValidationIssue {
  path: string;    // e.g. "experience[2].achievements"
  message: string; // e.g. "must contain at least one achievement"
}

/** Returns an empty array when the resume is well-formed. */
export function validateResume(resume: Resume): ValidationIssue[];
```

`validateResume` performs the structural checks that the type system cannot express:

- `profile.name`, `profile.headline`, `profile.location` are non-empty.
- `profile.cv.href` is a non-empty site-relative path.
- `about` has at least one non-empty paragraph.
- Every experience entry has a non-empty `role`, `company` and **at least one** non-empty
  achievement; `start` matches `YYYY-MM`; `end` is `null` or `YYYY-MM` and not earlier than `start`.
- Every skill group has a `category` and at least one skill.
- Every project has a `title` and a `description`.
- Every education entry has `qualification`, `institution`, a `start` matching `YYYY-MM`, and an
  `end` that is `null` or `YYYY-MM` and not earlier than `start`.
- Every certification has `name`, `issuer` and a `date` matching `YYYY-MM`.
- `contact` contains at least one `kind: 'email'` entry whose `href` is `mailto:` + a valid address
  (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`), and every `kind: 'phone'` entry's `href` starts with `tel:`.
- Every contact link's `href` starts with the scheme mapped to its `kind` in `CONTACT_KIND_META`.
- Every `external: true` contact link's `href` starts with `https://`.
- `meta.siteUrl` matches `/^https:\/\/[^/]+\/?$/` (an absolute https origin, no path).
- `meta.ogImage` starts with `/` (site-relative; it is made absolute by `resolveDocumentMeta`).
- `meta.locale` is a non-empty BCP-47 tag.
- No string anywhere in the object contains `Lorem ipsum`, `TODO` or `TBD` (case-insensitive).

The function is pure and dependency-free, so it runs in tests and could be wired into the build
later without changing the model.

### 4.4 Document metadata and absolute Open Graph URLs (`src/data/meta.ts`)

Open Graph consumers (Slack, LinkedIn, X, WhatsApp) require **absolute** URLs for `og:image` and
`og:url`; a relative `/og-image.png` is silently ignored by most of them. `meta.ogImage` therefore
stays a site-relative path in the data file (it is also the path the browser loads), and the
absolute form is derived from `meta.siteUrl`:

```ts
export interface DocumentMeta {
  /** meta.title — also og:title and twitter:title. */
  title: string;
  /** meta.description — also og:description and twitter:description. */
  description: string;
  /** Absolute canonical page URL, e.g. "https://hamied.example/". */
  ogUrl: string;
  /** Absolute social image URL, e.g. "https://hamied.example/og-image.png". */
  ogImage: string;
  /** meta.ogImageAlt. */
  ogImageAlt: string;
  /** profile.name — og:site_name. */
  siteName: string;
  /** meta.locale — the <html lang> value. */
  locale: string;
}

/** Derives every value the static <head> in index.html must contain. */
export function resolveDocumentMeta(resume: Resume): DocumentMeta;
```

Derivation rules:

- `ogUrl` = `meta.siteUrl` normalised to end with a single `/` (the site is one page, so the
  canonical URL is the origin root).
- `ogImage` = `new URL(meta.ogImage, meta.siteUrl).href` — always absolute, always `https://`.
- `title`, `description`, `ogImageAlt`, `siteName`, `locale` are copied verbatim from
  `resume.meta` / `resume.profile`.

**How the static `index.html` head stays in sync with `resume.meta`.** `index.html` is the file link
previews read, so the tags are written there literally — no build-time templating, no runtime
injection. The sync is enforced by a test, not by hope:

1. `resolveDocumentMeta(resume)` is the single definition of what the head must contain.
2. `tests/document-meta.test.ts` reads `index.html` from disk, parses the `<head>`, and asserts that
   every tag below equals the corresponding `DocumentMeta` field, character for character.
3. The same test asserts `og:image` and `og:url` (and `twitter:image` and `link[rel=canonical]`)
   start with `https://` — a relative value fails the suite.
4. The same test asserts `<html lang>` equals `meta.locale`.

So changing `meta.siteUrl`, `meta.ogImage`, `meta.title`, `meta.description`, `meta.ogImageAlt` or
`meta.locale` without updating `index.html` fails `bash scripts/test`. §7.7 lists the edit steps.

The required `<head>` of `index.html`:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />

    <title>Hamied Rahman — Senior Frontend Engineer</title>
    <meta name="description" content="…" />
    <link rel="canonical" href="https://hamied.example/" />

    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Hamied Rahman" />
    <meta property="og:title" content="Hamied Rahman — Senior Frontend Engineer" />
    <meta property="og:description" content="…" />
    <meta property="og:url" content="https://hamied.example/" />
    <meta property="og:image" content="https://hamied.example/og-image.png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="…" />

    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Hamied Rahman — Senior Frontend Engineer" />
    <meta name="twitter:description" content="…" />
    <meta name="twitter:image" content="https://hamied.example/og-image.png" />
    <meta name="twitter:image:alt" content="…" />

    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />

    <script>
      /* theme bootstrap — see §6.1 */
    </script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`<html lang>` has exactly one source: the literal attribute in `index.html`. React never renders the
`<html>` element, so nothing sets it at runtime; `meta.locale` is the data-side mirror of that
attribute and the test keeps the two equal.

### 4.5 Date formatting (`src/data/format.ts`)

```ts
/** "2021-03" → "Mar 2021". Uses a fixed month table, never the runtime locale. */
export function formatMonth(isoMonth: string): string;

/** ("2021-03", null) → "Mar 2021 — Present"; ("2019-01", "2021-02") → "Jan 2019 — Feb 2021". */
export function formatPeriod(start: string, end: string | null): string;
```

The month table is a hard-coded `['Jan', 'Feb', …]` array rather than `Intl.DateTimeFormat`, so the
rendered output is identical on every machine and in CI regardless of the runner's locale. This is
the only place a date is turned into text; `Experience`, `Education` and `Certifications` all call
it.

---

## 5. Components and section mapping

### 5.1 Document shell (`src/App.tsx`)

```tsx
export function App({ resume }: { resume: Resume }) { /* … */ }
```

`App` takes the whole resume as a **prop** — `src/main.tsx` passes the imported `resume`, and tests
pass a modified copy to prove that adding or removing an entry changes the page with no code change
(§7.2, `data-driven.test.tsx`). `App` passes the relevant slice to each section as props; sections
are pure functions of their props, which is what makes them testable in isolation.

```
<a class="skip-link" href="#main">Skip to content</a>
<PlaceholderNotice />          ← only when meta.contentStatus === "placeholder"
<Header />                     ← <header> with brand + <nav aria-label="Sections">
<main id="main">
  <Hero />                     ← <section id="hero">      h1
  <About />                    ← <section id="about">     h2
  <Experience />               ← <section id="experience">h2
  <Skills />                   ← <section id="skills">    h2
  <Projects />                 ← <section id="projects">  h2
  <Education />                ← <section id="education"> h2
  <Contact />                  ← <section id="contact">   h2
</main>
<Footer />                     ← <footer>
```

### 5.2 Section order and anchors (`src/sections.ts`)

The order is fixed by issue #1 and encoded in one exported constant:

```ts
export const HERO_ID = 'hero';

export const SECTIONS = [
  { id: 'about',      label: 'About' },
  { id: 'experience', label: 'Experience' },
  { id: 'skills',     label: 'Skills' },
  { id: 'projects',   label: 'Projects' },
  { id: 'education',  label: 'Education' },
  { id: 'contact',    label: 'Contact' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];
```

`Header` renders `<nav aria-label="Sections">` from `SECTIONS` and each section renders
`<section id={id}>` from the same constant, so the navigation and the section anchors cannot drift
apart. `id="hero"` is on the hero section but is not in the nav (the brand link points to `#hero`).
`tests/nav-anchors.test.tsx` asserts the invariant against the rendered DOM (§7.2).

### 5.3 Component breakdown

| Component | Data it renders | Markup / notes |
| --- | --- | --- |
| `Header` | `SECTIONS`, `resume.profile.name` | `<header>` with a brand link to `#hero`, the nav list, and `<ThemeToggle />`. Sticky on scroll; collapses to a wrapping row on narrow screens (no hamburger menu — six links fit). |
| `ThemeToggle` | none (theme state) | `<button type="button" aria-pressed={isDark} aria-label="Dark theme">` with an inline SVG sun/moon. Its border uses `--color-border-strong` (§6.2). |
| `Hero` | `profile.name`, `headline`, `location`, `availability`, `primaryCta`, `cv`, `photo` | `<section id="hero">`; `<h1>` is `profile.name`; the primary CTA is an anchor button to `#contact`; the CV link is `<a href={cv.href} download={cv.fileName}>`. |
| `About` | `about[]` | `<section id="about">` with `<h2>About</h2>` and one `<p>` per string. |
| `Experience` | `experience[]` | `<section id="experience">`; each role is an `<article>` with `<h3>{role}</h3>`, company (linked when `companyUrl` is set), `formatPeriod(start, end)`, optional `location`, and a `<ul>` of achievements. |
| `Skills` | `skills[]` | `<section id="skills">`; each group is an `<h3>{category}</h3>` plus a `<ul>` of skills. |
| `Projects` | `projects[]` | `<section id="projects">`; each project is an `<article>` with `<h3>{title}</h3>`, description, tag list, and "Live"/"Code" links when present. |
| `Education` | `education[]`, `certifications[]` | `<section id="education">` with `<h2>Education &amp; Certifications</h2>`, an `<h3>Education</h3>` list (dates via `formatPeriod`) and an `<h3>Certifications</h3>` list (dates via `formatMonth`). |
| `Contact` | `contact[]`, `profile.cv` | `<section id="contact">`; renders each `ContactLink` through `<ContactLink />`, plus the CV download link. |
| `ContactLink` | one `ContactLink` | Picks the icon from `CONTACT_KIND_META[kind]`; `mailto:`/`tel:` are plain anchors; `external: true` gets `target="_blank" rel="noopener noreferrer"` and an accessible "(opens in a new tab)" hint via `aria-label` or visually-hidden text. |
| `Section` | `id`, `title`, `children` | Shared wrapper: `<section id={id} aria-labelledby={`${id}-heading`}>` + `<h2 id={`${id}-heading`}>`. |
| `PlaceholderNotice` | `meta.contentStatus` | `<p role="note">` banner; renders `null` when `contentStatus === 'final'`. |
| `Footer` | `profile.name`, `meta.lastUpdated` | `<footer>` with a copyright line and the last-updated date. |

**Empty data:** every section always renders its `<section>` and heading, so navigation anchors
never dangle; an empty array simply renders no items inside. Adding or removing an entry in
`src/data/resume.ts` therefore changes the page with no code change (issue #1) — asserted by
`tests/data-driven.test.tsx` (§7.2).

---

## 6. Theming and accessibility

### 6.1 Theme model

- The theme is stored on the document element: `<html data-theme="light">` or `<html data-theme="dark">`.
- All colours are CSS custom properties defined in `src/styles/tokens.css` under
  `:root[data-theme='light']` and `:root[data-theme='dark']`. Components never use raw hex values.
- `color-scheme: light` / `dark` is set alongside `data-theme` so form controls, scrollbars and the
  browser UI match.

**Resolution order**

1. A stored choice in `localStorage` under the key `hamied-portfolio:theme` (`"light"` | `"dark"`).
2. Otherwise the OS preference: `window.matchMedia('(prefers-color-scheme: dark)')`.
3. Otherwise `light`.

**No flash of the wrong theme.** `index.html` contains a small inline script in `<head>`, before
any stylesheet-dependent paint, that applies the resolved theme to `<html data-theme>`:

```html
<script>
  (function () {
    try {
      var stored = localStorage.getItem('hamied-portfolio:theme');
      var dark = stored
        ? stored === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    } catch (e) {
      document.documentElement.dataset.theme = 'light';
    }
  })();
</script>
```

**`src/theme/useTheme.ts`** exposes:

```ts
export type ThemeName = 'light' | 'dark';
export const THEME_STORAGE_KEY = 'hamied-portfolio:theme';

export function useTheme(): {
  theme: ThemeName;
  /** true when the visitor has made an explicit choice (stored in localStorage). */
  hasStoredPreference: boolean;
  toggleTheme(): void;   // flips the theme and persists it
  setTheme(next: ThemeName): void;
};
```

- On mount it reads the current `data-theme` (set by the inline script) so React and the DOM agree.
- `toggleTheme()` writes `localStorage` and updates `data-theme`; a failed write (private mode,
  storage disabled) is caught and the theme still switches for the session.
- While no explicit choice is stored, the hook subscribes to the `matchMedia` change event and
  follows the OS when the visitor switches appearance mid-session. Once a choice is stored, the OS
  event is ignored.
- The hook also listens to the `storage` event so two open tabs stay in sync.

### 6.2 Colour tokens and contrast

Tokens are defined as pairs and verified against WCAG 2.1 AA (4.5:1 for body text, 3:1 for large
text and UI boundaries). The ratios below are **enforced by a unit test**, not just documented:
`tests/contrast.test.ts` parses `src/styles/tokens.css` and computes the WCAG contrast ratio for
every pair in the "Required pairs" table (§7.2).

| Token | Light | Dark | Used for |
| --- | --- | --- | --- |
| `--color-bg` | `#ffffff` | `#0b0f14` | page background |
| `--color-surface` | `#f5f7fa` | `#141b24` | cards, header |
| `--color-text` | `#14181f` | `#e6edf3` | body text |
| `--color-text-muted` | `#4a5568` | `#9aa7b4` | periods, locations, meta |
| `--color-accent` | `#1d4ed8` | `#7cb7ff` | links, CTA |
| `--color-accent-contrast` | `#ffffff` | `#0b0f14` | text on accent |
| `--color-border` | `#d5dbe3` | `#2a3542` | decorative dividers and card edges only — no contrast requirement |
| `--color-border-strong` | `#767f8c` | `#5b6b7d` | boundaries that identify a control (the theme toggle) |
| `--color-focus` | `#1d4ed8` | `#7cb7ff` | focus ring |

**Required pairs** — asserted for both themes by `tests/contrast.test.ts`:

| Foreground | Background | Minimum ratio |
| --- | --- | --- |
| `--color-text` | `--color-bg` | 4.5 |
| `--color-text` | `--color-surface` | 4.5 |
| `--color-text-muted` | `--color-bg` | 4.5 |
| `--color-text-muted` | `--color-surface` | 4.5 |
| `--color-accent` | `--color-bg` | 4.5 |
| `--color-accent` | `--color-surface` | 4.5 |
| `--color-accent-contrast` | `--color-accent` | 4.5 |
| `--color-border-strong` | `--color-bg` | 3.0 |
| `--color-border-strong` | `--color-surface` | 3.0 |
| `--color-focus` | `--color-bg` | 3.0 |
| `--color-focus` | `--color-surface` | 3.0 |

`--color-border` is deliberately **not** in that list: it is a decorative hairline, and WCAG 1.4.11
does not require 3:1 for purely decorative boundaries. Anything that identifies a control uses
`--color-border-strong`.

**Token file format contract.** For the parser to be deterministic, `src/styles/tokens.css` must
declare each theme in its own block, with one colour token per line as a 6-digit hex value:

```css
:root[data-theme='light'] {
  --color-bg: #ffffff;
  --color-surface: #f5f7fa;
  /* … */
}

:root[data-theme='dark'] {
  --color-bg: #0b0f14;
  --color-surface: #141b24;
  /* … */
}
```

Non-colour tokens (spacing, radii, font sizes) may live in the same blocks; the test only reads
`--color-*` declarations whose value is a `#rrggbb` literal. A token written as `rgb()`, `hsl()`, a
`var()` alias or a named colour fails the test with a clear message, which is the point: the
contrast of every colour must be computable from the file.

Rules: text is never placed on a background it does not have a documented ratio against; the accent
colour is never used for body copy on `--color-surface` without adding the pair to the table above;
the focus ring is a 2px solid outline with a 2px offset, always visible on both themes.

### 6.3 Accessibility requirements

- **Landmarks:** one `<header>`, one `<nav aria-label="Sections">`, one `<main id="main">`, one
  `<section>` per content area (each labelled by its heading via `aria-labelledby`), one `<footer>`.
- **Headings:** exactly one `<h1>` (the name in the hero). Sections use `<h2>`; items inside a
  section use `<h3>`. No level is skipped.
- **Skip link:** the first focusable element is "Skip to content" → `#main`, visually hidden until
  focused.
- **Keyboard:** every interactive element is a real `<a>` or `<button>`. No `div` with a click
  handler. Tab order follows the document order. The theme toggle is operable with Enter and Space.
- **Focus:** `:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }` and
  `:focus:not(:focus-visible) { outline: none; }`. Focus is never removed without a replacement.
- **Images:** every `<img>` has an `alt`. Decorative inline SVGs get `aria-hidden="true"` and
  `focusable="false"`; meaningful ones get `role="img"` and a `<title>`. The optional hero portrait
  uses `profile.photo.alt`; if `photo` is omitted, no `<img>` is rendered.
- **Links:** external links open in a new tab and carry `rel="noopener noreferrer"` plus a
  visually-hidden "(opens in a new tab)" hint. Link text is descriptive — never "click here".
- **Motion:** `@media (prefers-reduced-motion: reduce)` sets `animation-duration: 0.01ms`,
  `transition-duration: 0.01ms` and `scroll-behavior: auto` on all elements. Smooth scrolling and
  the small hover transitions are the only motion in the product.
- **Responsive:** mobile-first CSS, single column below 768px, two-column grids at 768px and above,
  a centred max-width container (72rem) at 1440px. No fixed pixel widths on text containers, no
  horizontal overflow at 360px, 768px or 1440px. Long words and URLs wrap
  (`overflow-wrap: anywhere`).
- **Zoom:** the layout is usable at 200% zoom and at a 320px viewport (WCAG 1.4.10 reflow).
- **Language:** `<html lang>` is the literal attribute in `index.html`; `meta.locale` mirrors it and
  `tests/document-meta.test.ts` asserts they are equal (§4.4). Nothing sets `lang` at runtime.
- **No JS-only content:** the theme toggle is the only interactive JavaScript; all content is
  rendered by React from the data file.

### 6.4 Verifying responsiveness and contrast

Two of issue #2's criteria — "no horizontal scrolling at 360/768/1440" and "WCAG 2.1 AA contrast in
both themes" — are verified without a browser:

**Automated (runs in `bash scripts/test`):**

| Criterion | Test | What it proves |
| --- | --- | --- |
| WCAG AA contrast, both themes | `tests/contrast.test.ts` | Every required pair in §6.2 meets its minimum ratio, computed from the real `tokens.css` values. |
| Responsive rules exist | `tests/responsive-css.test.ts` | `src/styles/layout.css` declares the documented breakpoints (`@media (min-width: 768px)`), the `72rem` max-width container, and `overflow-wrap: anywhere`; and no rule sets a fixed `width` in `px` on a text container. |

**Manual viewport check (documented, performed before a release):**

No browser-based test runner is part of this design (§2.2). The layout check is a short, repeatable
manual pass against the production build, recorded in the pull request that changes layout or
tokens:

```bash
npm run build && npm run preview     # http://localhost:4173
```

For each of **360px, 768px and 1440px** (devtools device toolbar), in **both** light and dark themes:

1. `document.documentElement.scrollWidth <= window.innerWidth` — no horizontal scrollbar.
2. The header nav wraps rather than overflowing; every nav link is reachable.
3. No heading, paragraph, tag list or URL overflows its container.
4. The theme toggle is visible, has a visible focus ring when tabbed to, and its border is
   distinguishable from the header background.
5. Text is not clipped at 200% zoom.
6. With `prefers-reduced-motion: reduce` emulated, no transition or smooth scroll plays.

The same pass is repeated once against the container (`docker run -p 8080:8080 …`) before a release,
because that is the artefact that ships.

---

## 7. Build, test and container strategy

### 7.1 npm scripts and the `scripts/test` contract

`package.json` scripts:

| Script | Command | Purpose |
| --- | --- | --- |
| `dev` | `vite` | Local dev server on http://localhost:5173 |
| `build` | `vite build` | Static production bundle into `dist/` |
| `preview` | `vite preview --port 4173` | Serve `dist/` locally to check the production build |
| `lint` | `eslint .` | Lint `src/`, `tests/` and config files |
| `typecheck` | `tsc --noEmit` | Strict TypeScript check |
| `test:unit` | `vitest run` | Every test under `tests/` |
| `test` | `bash scripts/test` | The full gate (below) |

**`scripts/test` is the single entry point that CI and the release job run.** It must:

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

npm ci --no-audit --no-fund
npm run lint
npm run typecheck
npm run test:unit
npm run build
```

Contract:

- It is a bash script at `scripts/test`, executable (`chmod +x`), and exits **non-zero** if any
  step fails (`set -euo pipefail`).
- It installs dependencies itself, so a fresh CI checkout needs no prior step.
- It runs **lint, typecheck, all tests and the production build** — this is what makes the seeded
  `ci.yml`, which only calls `bash scripts/test`, satisfy issue #4's "installs dependencies, lints,
  runs the unit tests, and builds the production bundle".
- It needs **no network beyond the npm install** and **no external services**: the tests run in
  jsdom against the local data file.
- It must not depend on a globally installed tool; everything comes from `devDependencies`.
- It must pass on `main`, on every pull request, **and in the release job** (§7.5).

> **`scripts/test` must land in the first implementation pull request.** The seeded `ci.yml` runs
> `bash scripts/test` only when the file exists and otherwise prints `No scripts/test yet` and
> **passes**. Until the script exists, the `ci` check is a no-op and proves nothing about the
> product. The first implementation PR therefore ships `scripts/test` together with the
> `actions/setup-node` step below, so that every later PR is actually gated.

**CI toolchain step (issue #4).** The seeded `.github/workflows/ci.yml` has a placeholder comment
where the toolchain setup goes. Add this step before the `Tests` step so the runner uses the pinned
Node version and caches npm downloads:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
```

`.nvmrc` contains `22` and `package.json` declares `"engines": { "node": ">=20" }`. The `cache: npm`
key is derived from `package-lock.json`, so a lockfile change invalidates the cache and an unchanged
lockfile restores it.

### 7.2 Test suite (`tests/`)

All tests live under `tests/` and are picked up by `vitest run`. `vite.config.ts` configures Vitest
with `environment: 'jsdom'`, `setupFiles: ['tests/setup.ts']` and
`include: ['tests/**/*.test.{ts,tsx}']`. `tests/setup.ts` imports `@testing-library/jest-dom/vitest`
and registers `afterEach(cleanup)`.

| File | What it asserts | Issue |
| --- | --- | --- |
| `resume-data.test.ts` | `validateResume(resume)` returns no issues: every experience entry has role, company, a valid `start`/`end` and ≥1 achievement; every project has a title and description; contact includes a valid email whose scheme matches its `kind`; `meta.siteUrl` is an absolute https origin; no filler strings. Also asserts the section order constant matches the required order. | #1, #3 |
| `sections.test.tsx` | Renders `<App resume={resume} />` and asserts all seven sections exist with their stable ids (`hero`, `about`, `experience`, `skills`, `projects`, `education`, `contact`), in document order, and that each renders content taken from `resume` (e.g. the first role's title and company appear). | #1, #3 |
| `data-driven.test.tsx` | **Adding or removing an entry changes the page with no code change.** Renders `<App />` with the real `resume`, counts the rendered items per section, then re-renders with a copy that has one extra experience entry, one extra project and one extra skill group: the new titles appear and each count is exactly one higher. Then renders with one entry removed: its title is gone and the count is one lower. No component is touched — only the data object passed in. | #1 |
| `nav-anchors.test.tsx` | **Every nav `href` matches a real section id.** For each link in `<nav aria-label="Sections">`: `href` starts with `#`, `document.getElementById(href.slice(1))` is non-null, and the link's text equals the label in `SECTIONS`. Also asserts the set of `<section id>` values in the DOM equals `{hero} ∪ SECTIONS.map(s => s.id)` — no dangling anchor and no unlinked section. | #1 |
| `contact-links.test.tsx` | Email link `href` starts with `mailto:` and matches the data; phone link starts with `tel:`; every external link has `target="_blank"` and `rel="noopener noreferrer"`; the CV download link is present in both the hero and the contact section. | #1, #3 |
| `theme-toggle.test.tsx` | Clicking the toggle flips `document.documentElement.dataset.theme`, writes `localStorage['hamied-portfolio:theme']`, and a fresh render with that stored value starts in the stored theme. With no stored value, the theme follows a mocked `matchMedia('(prefers-color-scheme: dark)')`. | #2, #3 |
| `document-meta.test.ts` | Reads `index.html` from disk and asserts it has a non-empty `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image`, `og:url`, `og:type`, `og:image:alt`, `twitter:card`, `twitter:image` and `link[rel=canonical]`. Asserts each value equals `resolveDocumentMeta(resume)` — so `og:image` and `og:url` are **absolute** and derived from `meta.siteUrl` — and that `<html lang>` equals `meta.locale`. | #2, #3 |
| `accessibility.test.tsx` | Exactly one `<h1>`; heading levels never skip; landmarks `header`, `nav`, `main`, `footer` and one `<section>` per area exist; every `<img>` has an `alt` attribute; every interactive element is a `button` or an `a` with an `href`; the skip link is the first focusable element. | #2, #3 |
| `no-placeholder-text.test.tsx` | Renders `<App />` and asserts the text content contains none of `Lorem ipsum`, `TODO`, `TBD` (case-insensitive). | #1, #3 |
| `no-console-errors.test.tsx` | **No console errors and no failed network requests.** Spies on `console.error` with `vi.spyOn(console, 'error')`, replaces `globalThis.fetch` with a `vi.fn()` that records calls and rejects, and replaces `globalThis.XMLHttpRequest` with a stub class that records every `open()`/`send()`. Renders `<App />`, toggles the theme, and clicks a nav link. Asserts `console.error` was called zero times, `fetch` was called zero times and no `XMLHttpRequest` was opened. Then walks the rendered DOM: every `img[src]`, `link[href]` and `a[href]` that is a site-relative path (`/…`) must exist as a file under `public/` — so a missing CV, favicon or OG image fails the suite instead of 404ing in production. | #2 |
| `contrast.test.ts` | Parses `src/styles/tokens.css` and, for both `:root[data-theme='light']` and `:root[data-theme='dark']`, computes the WCAG 2.1 contrast ratio for every pair in §6.2 and asserts it meets the documented minimum (4.5:1 for text pairs, 3:1 for `--color-border-strong` and `--color-focus`). Uses `tests/helpers/contrast.ts` (relative luminance + ratio). Fails if a token is missing, is not a `#rrggbb` literal, or drops below its threshold. | #2 |
| `responsive-css.test.ts` | Reads `src/styles/layout.css` and asserts the documented responsive rules are present: a `@media (min-width: 768px)` block, a `max-width: 72rem` container, and `overflow-wrap: anywhere`; and that no rule sets a fixed `width` in `px` on a text container. | #2 |
| `assets.test.ts` | `public/cv/hamied-cv.pdf` exists, is at least 1 KB, starts with `%PDF-` and ends with `%%EOF` — i.e. it is a valid PDF, not a stub. `public/og-image.png` exists and starts with the PNG signature. `public/favicon.svg` exists and contains `<svg`. | #2, #4 |

Tests read the real `src/data/resume.ts`; they never use a fixture copy, so a broken data file fails
the suite. `data-driven.test.tsx` is the one exception, and it starts from the real data and derives
its modified copies from it.

### 7.3 Container image

**`Dockerfile`** (multi-stage):

```dockerfile
# syntax=docker/dockerfile:1

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime
COPY --from=build /app/dist /usr/share/nginx/html
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/security-headers.conf /etc/nginx/security-headers.conf
EXPOSE 8080
HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
```

Contract:

- **Base image:** `nginxinc/nginx-unprivileged:1.27-alpine` — a minimal static file server that runs
  as a non-root user (uid 101). The Node toolchain stays in the build stage and is not in the image.
- **Port:** the server listens on **8080** (`EXPOSE 8080`). 8080 rather than 80 so the container
  runs unprivileged. `docker run -p 8080:8080 ghcr.io/nextcompanyai/hamied-portfolio:latest` serves
  the site at http://localhost:8080.
- **HEALTHCHECK:** `wget -q -O /dev/null http://127.0.0.1:8080/` (busybox `wget` is present in the
  Alpine base). It exits non-zero when `/` does not return a 2xx/3xx response, which is what the
  `ci` and `cd` workflows poll via `docker inspect --format '{{.State.Health.Status}}'`.
- **`.dockerignore`** excludes `node_modules`, `dist`, `.git`, `.github`, `tests`, `docs`, `*.md`
  and `scripts` so the build context stays small and the image contains only the built site.
- **Image size target:** under 60 MB.

**`docker/security-headers.conf`** — the security headers, in one place:

```nginx
# Included by every location that sets its own headers.
# nginx does NOT inherit add_header from the server block into a location that
# declares any add_header of its own, so the headers must be repeated (via this
# include) in each such location. Omitting the include silently drops them.
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;
```

**`docker/nginx.conf`** — a single `server` block:

```nginx
server {
  listen 8080;
  server_name _;
  root /usr/share/nginx/html;
  index index.html;

  gzip on;
  gzip_types text/css application/javascript application/json image/svg+xml;
  gzip_min_length 1024;

  # Hashed build output: immutable, cached for a year.
  # Cache-Control is set with add_header only — never together with `expires`,
  # which emits a second Cache-Control header of its own.
  location /assets/ {
    include /etc/nginx/security-headers.conf;
    add_header Cache-Control "public, max-age=31536000, immutable";
    try_files $uri =404;
  }

  # The document itself is always revalidated so content edits ship immediately.
  location = /index.html {
    include /etc/nginx/security-headers.conf;
    add_header Cache-Control "no-cache";
  }

  # Everything else (favicon, og-image, CV) plus the single-page fallback.
  # A fallback to /index.html is an internal redirect, so it is re-matched by
  # `location = /index.html` above and gets `no-cache`, not this header.
  location / {
    include /etc/nginx/security-headers.conf;
    add_header Cache-Control "public, max-age=3600";
    try_files $uri $uri/ /index.html;
  }
}
```

Two nginx rules this config obeys, and why:

1. **`add_header` inheritance.** A `location` that declares *any* `add_header` discards every
   `add_header` inherited from the enclosing `server` block. Putting the security headers only at
   `server` level would therefore drop them from `/index.html` and `/assets/` — the document and the
   bundles, i.e. exactly the responses that need them. Every location that sets a header includes
   `security-headers.conf`, so all three locations send the full set.
2. **One caching mechanism.** `expires 1y` and `add_header Cache-Control "…"` both emit a
   `Cache-Control` header, so using both produces two conflicting `Cache-Control` headers on the
   same response. This config uses `add_header Cache-Control` exclusively and never uses `expires`.
   The caching headers are declared **without** `always`, so an error response (for example a 404
   from `try_files $uri =404` in `/assets/`) is not cached for a year; the security headers use
   `always` so they are present on error responses too.

### 7.4 How CI verifies the container

The seeded `ci.yml` already does this and needs no change beyond the Node setup step:

1. `docker build -t app:ci .` — fails the check if the production build or the image build breaks.
2. `docker run -d --name app app:ci` — starts the container with no port mapping.
3. Because the image declares a `HEALTHCHECK`, the workflow polls
   `docker inspect --format '{{.State.Health.Status}}' app` for up to 120 seconds and passes when it
   reports `healthy`. The health check hits `/` inside the container, so a `200` on `/` is what
   makes the container healthy.
4. On failure it prints `docker logs app` and exits non-zero.

### 7.5 Release (CD)

`.github/workflows/cd.yml` runs on a published release (and on manual dispatch). Issue #3 requires
that **all tests pass in the release pipeline**, so `cd.yml` must run the test gate before it
publishes anything. The seeded workflow does not do that today; this is the required change.

**Required change to `cd.yml`** — add these two steps after `actions/checkout@v4` and **before**
`Log in to GHCR`:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm

      - name: Tests
        run: bash scripts/test
```

Why exactly this:

- **`bash scripts/test` is the same gate CI runs** — lint, typecheck, all unit tests and the
  production build. There is no second, weaker test command for releases.
- **It runs unconditionally** (no `if:`), unlike the image steps: the tests must pass for every
  release, whether or not the product ships as a container.
- **It runs before the login, build and push steps**, and `scripts/test` exits non-zero on the first
  failure (`set -euo pipefail`), so a failing test stops the job before any image is built or
  pushed. A release can never publish an image whose tests fail.
- **`actions/setup-node@v4` with `cache: npm`** gives the release job the same dependency caching as
  CI (issue #4's "the pipeline caches dependencies" applies to both workflows). `scripts/test` runs
  `npm ci` itself, so the cache is what keeps the release run fast.

The rest of `cd.yml` is unchanged: it logs in to GHCR, builds the image, pushes
`ghcr.io/nextcompanyai/hamied-portfolio:<release-tag>` and `:latest`, and runs the same
health-check verification against the published image. The `No container image to publish` step
stays for the case where no `Dockerfile` exists.

### 7.6 Running locally

```bash
# 1. Install dependencies (Node 22 — see .nvmrc)
npm ci

# 2. Develop with hot reload
npm run dev            # http://localhost:5173

# 3. Run the full gate (lint + typecheck + tests + production build)
bash scripts/test

# 4. Check the production build locally
npm run build && npm run preview   # http://localhost:4173

# 5. Build and run the container
docker build -t hamied-portfolio:local .
docker run --rm -p 8080:8080 hamied-portfolio:local   # http://localhost:8080
```

### 7.7 Updating the content

1. Edit `src/data/resume.ts` (types in `src/types/resume.ts`).
2. If `meta.title`, `meta.description`, `meta.ogImage`, `meta.ogImageAlt`, `meta.siteUrl` or
   `meta.locale` changed, update the matching tags in `index.html` — `tests/document-meta.test.ts`
   fails if they drift, including the absolute `og:image` / `og:url` derived from `meta.siteUrl`.
3. Replace `public/cv/hamied-cv.pdf` with the real CV (a valid PDF — `tests/assets.test.ts` checks
   the header, the trailer and the size).
4. Set `meta.contentStatus` to `"final"` to remove the placeholder notice.
5. Run `bash scripts/test`.

No component or style change is needed for any of these.

### 7.8 README contract

The README is the entry point for anyone who clones the repository, and issue #4 requires it to
document the workflow **itself** — a link to this document is not sufficient. `README.md` must
contain, inline, with the real commands:

| Section | Must contain |
| --- | --- |
| Requirements | Node 22 (see `.nvmrc`); Docker, optional, for the container. |
| Run locally | `npm ci` and `npm run dev`, with the URL it serves on (`http://localhost:5173`). |
| Tests | `bash scripts/test`, and one sentence saying it runs lint, typecheck, the unit tests and the production build. |
| Build and run the container | `docker build -t hamied-portfolio:local .` and `docker run --rm -p 8080:8080 hamied-portfolio:local`, with the URL (`http://localhost:8080`) and the port number stated. |
| Updating the content | That the resume lives in `src/data/resume.ts`, and that the CV is `public/cv/hamied-cv.pdf`. |

A link to `docs/architecture.md` for the full design may be added **in addition** to these sections,
never instead of them. The README must not describe the pipeline in terms of internal process; it
documents how to build, test and run the product.

---

## 8. How the backlog is satisfied

### Issue #1 — Portfolio content sections rendered from a single data source

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| Single page with Hero, About, Experience, Skills, Projects, Education & Certifications, Contact in that order | `App.tsx` renders the seven sections in a fixed order (§5.1); `SECTIONS` encodes the anchors and nav order (§5.2). |
| All resume content in one structured data file | `src/data/resume.ts`, typed by `src/types/resume.ts` (§4). Components receive data as props and contain no resume text. |
| Adding/removing an entry changes the page with no code change | Every list section maps over its array; sections always render their heading, so anchors stay stable and an empty array simply renders no items (§5.3). `App` takes the resume as a prop, so `data-driven.test.tsx` renders it with an entry added and with an entry removed and asserts the page changes accordingly (§7.2). |
| Contact exposes email, phone, LinkedIn, GitHub as working links | `resume.contact: ContactLink[]` with a closed `ContactKind` union driving icon, scheme and validation; `mailto:`/`tel:` for email/phone, `target="_blank" rel="noopener noreferrer"` for external (§4.1, §5.3). |
| Downloadable CV link in hero and contact | `profile.cv` is rendered by both `Hero` and `Contact` as `<a href download>` (§5.3); the PDF itself is validated by `assets.test.ts` (§7.2). |
| Nav links scroll to matching anchors, each section has a stable `id` | `SECTIONS` drives both the nav and the section ids; ids are `hero`, `about`, `experience`, `skills`, `projects`, `education`, `contact`. `nav-anchors.test.tsx` asserts every nav `href` resolves to a real section id and that no section is unlinked (§7.2). |
| No placeholder text such as "Lorem ipsum" or "TODO" | The shipped data is realistic placeholder prose, not filler; `validateResume` and `no-placeholder-text.test.tsx` forbid those strings (§4.3, §7.2). |

### Issue #2 — Responsive, accessible and themeable presentation layer

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| Responsive at 360 / 768 / 1440 with no horizontal scroll | Mobile-first CSS, single column below 768px, two-column grids above, 72rem max-width container, `overflow-wrap: anywhere` on long strings (§6.3). `responsive-css.test.ts` asserts the breakpoints, the container and the wrapping rule exist; the documented manual viewport pass at 360/768/1440 in both themes checks for horizontal overflow (§6.4). |
| Semantic landmarks, one `h1`, logical heading hierarchy | `header`/`nav`/`main`/`section`/`footer`; one `<h1>` in the hero; `<h2>` per section, `<h3>` per item; asserted by `accessibility.test.tsx` (§6.3, §7.2). |
| Meaningful `alt`, keyboard operable, visible focus | `alt` required on every `<img>` (enforced by `jsx-a11y` and the accessibility test); only real `a`/`button` elements; `:focus-visible` ring on both themes (§6.3). |
| WCAG 2.1 AA contrast in both themes | Token pairs with documented ratios in §6.2, **enforced by `contrast.test.ts`**, which parses `tokens.css` and computes the ratio for every required pair in both themes; components never use raw colours. |
| Theme toggle respects `prefers-color-scheme` and persists | Inline bootstrap script + `useTheme` hook: stored choice → OS preference → light; persisted under `hamied-portfolio:theme` (§6.1). |
| `prefers-reduced-motion` respected | Global reduced-motion media query neutralises transitions, animations and smooth scrolling (§6.3); checked in the manual pass (§6.4). |
| No console errors, no failed network requests | `no-console-errors.test.tsx` spies on `console.error`, stubs `fetch` and `XMLHttpRequest`, renders and interacts with the app, and asserts zero console errors and zero network calls; it also asserts every site-relative `src`/`href` in the rendered DOM resolves to a file under `public/` (§7.2). |
| `<title>`, meta description, Open Graph tags | Static in `index.html` with **absolute** `og:image` and `og:url` derived from `meta.siteUrl` (§4.4); `document-meta.test.ts` asserts every tag equals `resolveDocumentMeta(resume)` and that the URLs are absolute (§7.2). |

### Issue #3 — Acceptance tests

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| Tests under `tests/`, run in CI by the standard command | All tests live in `tests/`; `scripts/test` runs `vitest run` (§7.1, §7.2). |
| Every required section present and rendered from the data source | `sections.test.tsx` renders `<App />` and asserts each section id, order and data-derived content (§7.2). |
| Data source well-formed (role/company/period/achievement, project title+description, valid email) | `validateResume` in `src/data/validate.ts`, exercised by `resume-data.test.ts` (§4.3, §7.2). Dates are ISO months with no free-text `period` field, so the check is exact (§4.1, §4.5). |
| Contact links use `mailto:`/`tel:`; external links carry `rel="noopener noreferrer"` | `contact-links.test.tsx` (§7.2). |
| Theme toggle switches and persists | `theme-toggle.test.tsx` (§7.2). |
| `<title>`, meta description, Open Graph tags | `document-meta.test.ts` (§7.2). |
| No "Lorem ipsum", "TODO", "TBD" in rendered output | `no-placeholder-text.test.tsx` plus the same check inside `validateResume` (§7.2). |
| All tests pass on `main` and in the release pipeline | `scripts/test` is the gate for `ci.yml` (PRs and `main`) **and** for `cd.yml`, which runs `bash scripts/test` before it logs in to GHCR or builds the image (§7.1, §7.5). |

### Issue #4 — CI/CD pipeline and container image

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| CI installs deps, lints, tests and builds on PRs and `main` | `scripts/test` performs all four steps; `ci.yml` runs it on `pull_request` and on pushes to `main` (§7.1). |
| CI fails on lint errors, test failures or a broken build | `set -euo pipefail` in `scripts/test`; each step exits non-zero on failure (§7.1). |
| `Dockerfile` builds the site and serves it from a minimal web server on a documented port | Multi-stage build → `nginxinc/nginx-unprivileged:1.27-alpine`, port **8080** (§7.3). |
| Image builds in CI and `/` responds 200 | `ci.yml` builds the image, runs it and waits for the `HEALTHCHECK`, which requests `/` (§7.3, §7.4). |
| Image published to GHCR on release, tagged with the release version | `cd.yml` pushes `:<release-tag>` and `:latest` to `ghcr.io/nextcompanyai/hamied-portfolio`, **after** `bash scripts/test` has passed (§7.5). |
| Pipeline caches dependencies | `actions/setup-node@v4` with `cache: npm` in **both** `ci.yml` (§7.1) and `cd.yml` (§7.5); the Dockerfile copies `package*.json` before the source so the dependency layer is cached between builds. |
| README documents local run, tests and container | The README itself must contain the local-run, test and container build/run commands inline, per the contract in §7.8 — a link to this document is not sufficient. |

---

## 9. Implementation order

1. **Scaffold and the test gate first** — `package.json`, `package-lock.json`, `tsconfig.json`,
   `vite.config.ts`, `eslint.config.js`, `.nvmrc`, `index.html`, `scripts/test`, and the
   `actions/setup-node` step in `ci.yml`. **`scripts/test` must be in this first pull request**:
   until it exists, `ci.yml` prints `No scripts/test yet` and passes, so the `ci` check gates
   nothing (§7.1). Confirm `bash scripts/test` runs green on an empty app.
2. **Content model** — `src/types/resume.ts`, `src/data/resume.ts` (placeholder profile),
   `src/data/format.ts`, `src/data/meta.ts`, `src/data/validate.ts`, `src/sections.ts`,
   `tests/resume-data.test.ts`, `tests/document-meta.test.ts`.
3. **Presentation** — `src/styles/*`, `src/App.tsx`, `src/components/**`, `src/theme/useTheme.ts`.
4. **Tests** — the remaining files in `tests/`, including `data-driven.test.tsx`,
   `nav-anchors.test.tsx`, `no-console-errors.test.tsx`, `contrast.test.ts`,
   `responsive-css.test.ts` and `assets.test.ts`.
5. **Container and release pipeline** — `Dockerfile`, `docker/nginx.conf`,
   `docker/security-headers.conf`, `.dockerignore`, and the `actions/setup-node` + `Tests` steps in
   `cd.yml` (§7.5).
6. **README** — the sections required by §7.8: local run, tests, container build/run, and how to
   replace the placeholder content.
