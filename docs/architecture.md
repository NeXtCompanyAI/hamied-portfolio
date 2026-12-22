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

---

## 2. Stack

### 2.1 Chosen stack

| Concern | Choice | Why it fits |
| --- | --- | --- |
| Language | **TypeScript 5.x** (strict) | The resume is the product's data. Typing it means a typo in a field name, a missing achievement or a malformed contact link is a compile error instead of a broken page. |
| UI library | **React 18** | The page is a set of small, data-driven components. React's component model maps one-to-one onto the sections in issue #1, and it is the best-supported option for the tooling below. |
| Build tool | **Vite 5** | Zero-config TypeScript + JSX, a fast dev server, and a static production build (`dist/`) that is just HTML, CSS, JS and copied assets. No server runtime in the output. |
| Styling | **Plain CSS with custom properties** (`src/styles/*.css`) | Theming is a token swap on `:root[data-theme]`. A CSS framework would add a dependency, a build step and a class-name vocabulary for a page with seven sections. Custom properties give WCAG-tokenised colours, `prefers-color-scheme` support and `prefers-reduced-motion` overrides with no runtime cost. |
| Linting | **ESLint 9 (flat config)** + `typescript-eslint` + `eslint-plugin-react-hooks` + `eslint-plugin-jsx-a11y` | `jsx-a11y` catches missing `alt` text, non-interactive click handlers and bad ARIA at lint time — directly supporting issue #2. |
| Unit / acceptance tests | **Vitest 2** + **@testing-library/react** + **@testing-library/user-event** + **@testing-library/jest-dom** + **jsdom** | Tests render the real components against the real data file in jsdom: no browser, no network, no external services, fast in CI. |
| Container | **Multi-stage Dockerfile**: `node:22-alpine` build → `nginxinc/nginx-unprivileged:1.27-alpine` runtime | The build toolchain never reaches the shipped image. The runtime is a ~40 MB static file server running as a non-root user. |
| CI/CD | The repository's existing `.github/workflows/ci.yml` and `cd.yml` | The pipeline already runs `scripts/test` and checks the container; this design conforms to it rather than replacing it. |

Total direct dependencies: **2 runtime** (`react`, `react-dom`) and a small dev set (Vite, the React
Vite plugin, TypeScript, ESLint + 3 plugins, Vitest, Testing Library, jsdom). No CSS framework, no
router, no state manager, no HTTP client, no UI kit, no icon library (icons are inline SVG).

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
│       ├── ci.yml                  # tests + container build/health check (existing)
│       └── cd.yml                  # release → GHCR image (existing)
├── docker/
│   └── nginx.conf                  # static server config: SPA fallback, caching, headers
├── docs/
│   └── architecture.md             # this document
├── public/                         # copied verbatim into dist/ by Vite
│   ├── cv/
│   │   └── hamied-cv.pdf           # downloadable CV (placeholder until the real one is supplied)
│   ├── favicon.svg
│   └── og-image.png                # 1200×630 social preview image
├── scripts/
│   └── test                        # the single test entry point (see §7.1)
├── src/
│   ├── main.tsx                    # React entry: mounts <App /> into #root
│   ├── App.tsx                     # document shell: skip link, header, main, sections, footer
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
│   ├── setup.ts
│   ├── resume-data.test.ts
│   ├── sections.test.tsx
│   ├── contact-links.test.tsx
│   ├── theme-toggle.test.tsx
│   ├── document-meta.test.ts
│   ├── accessibility.test.tsx
│   └── no-placeholder-text.test.tsx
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
- `tests/` — all tests, mirroring the acceptance criteria of issues #1–#3.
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
/** A link in the Contact section. */
export interface ContactLink {
  /** Drives the icon and the link scheme check in tests. */
  kind: 'email' | 'phone' | 'linkedin' | 'github' | 'website';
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
  /** ISO month, e.g. "2021-03". Used for reverse-chronological sorting. */
  start: string;
  /** ISO month, or null when the role is current. */
  end: string | null;
  /** Human-readable period, e.g. "Mar 2021 — Present". */
  period: string;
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
  /** Display period, e.g. "2014 — 2018". */
  period: string;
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
  /** Display date, e.g. "2023-06" or "Jun 2023". */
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
  /** BCP-47 language tag for <html lang>. */
  locale: string;
  /** Canonical site origin, e.g. "https://hamied.example". */
  siteUrl: string;
  /** Document <title> and og:title. Must match index.html. */
  title: string;
  /** Meta description and og:description. Must match index.html. */
  description: string;
  /** Social preview image path, e.g. "/og-image.png". Must match index.html. */
  ogImage: string;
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
5. `meta.title`, `meta.description` and `meta.ogImage` are duplicated in `index.html` (the static
   document head that link previews read). A test asserts the two stay in sync (§7.2).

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
- Every experience entry has a non-empty `role`, `company`, `period` and **at least one**
  non-empty achievement; `start` matches `YYYY-MM`; `end` is `null` or `YYYY-MM` and not earlier
  than `start`.
- Every skill group has a `category` and at least one skill.
- Every project has a `title` and a `description`.
- Every education entry has `qualification`, `institution` and `period`.
- Every certification has `name`, `issuer` and `date`.
- `contact` contains at least one `kind: 'email'` entry whose `href` is `mailto:` + a valid address
  (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`), and every `kind: 'phone'` entry's `href` starts with `tel:`.
- Every `external: true` contact link's `href` starts with `https://`.
- No string anywhere in the object contains `Lorem ipsum`, `TODO` or `TBD` (case-insensitive).

The function is pure and dependency-free, so it runs in tests and could be wired into the build
later without changing the model.

---

## 5. Components and section mapping

### 5.1 Document shell (`src/App.tsx`)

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

`App` imports `resume` once and passes the relevant slice to each section as props. Sections are
pure functions of their props, which is what makes them testable in isolation.

### 5.2 Section order and anchors

The order is fixed by issue #1 and encoded in one exported constant in `src/App.tsx`:

```ts
export const SECTIONS = [
  { id: 'about',      label: 'About' },
  { id: 'experience', label: 'Experience' },
  { id: 'skills',     label: 'Skills' },
  { id: 'projects',   label: 'Projects' },
  { id: 'education',  label: 'Education' },
  { id: 'contact',    label: 'Contact' },
] as const;
```

`Header` renders `<nav aria-label="Sections">` from `SECTIONS`, so the navigation and the section
anchors can never drift apart. `id="hero"` is on the hero section but is not in the nav (the brand
link points to `#hero`).

### 5.3 Component breakdown

| Component | Data it renders | Markup / notes |
| --- | --- | --- |
| `Header` | `SECTIONS`, `resume.profile.name` | `<header>` with a brand link to `#hero`, the nav list, and `<ThemeToggle />`. Sticky on scroll; collapses to a wrapping row on narrow screens (no hamburger menu — six links fit). |
| `ThemeToggle` | none (theme state) | `<button type="button" aria-pressed={isDark} aria-label="Dark theme">` with an inline SVG sun/moon. |
| `Hero` | `profile.name`, `headline`, `location`, `availability`, `primaryCta`, `cv`, `photo` | `<section id="hero">`; `<h1>` is `profile.name`; the primary CTA is an anchor button to `#contact`; the CV link is `<a href={cv.href} download={cv.fileName}>`. |
| `About` | `about[]` | `<section id="about">` with `<h2>About</h2>` and one `<p>` per string. |
| `Experience` | `experience[]` | `<section id="experience">`; each role is an `<article>` with `<h3>{role}</h3>`, company (linked when `companyUrl` is set), `period`, optional `location`, and a `<ul>` of achievements. |
| `Skills` | `skills[]` | `<section id="skills">`; each group is an `<h3>{category}</h3>` plus a `<ul>` of skills. |
| `Projects` | `projects[]` | `<section id="projects">`; each project is an `<article>` with `<h3>{title}</h3>`, description, tag list, and "Live"/"Code" links when present. |
| `Education` | `education[]`, `certifications[]` | `<section id="education">` with `<h2>Education &amp; Certifications</h2>`, an `<h3>Education</h3>` list and an `<h3>Certifications</h3>` list. |
| `Contact` | `contact[]`, `profile.cv` | `<section id="contact">`; renders each `ContactLink` through `<ContactLink />`, plus the CV download link. |
| `ContactLink` | one `ContactLink` | Chooses the scheme-safe rendering: `mailto:`/`tel:` are plain anchors; `external: true` gets `target="_blank" rel="noopener noreferrer"` and an accessible "(opens in a new tab)" hint via `aria-label` or visually-hidden text. |
| `Section` | `id`, `title`, `children` | Shared wrapper: `<section id={id} aria-labelledby={`${id}-heading`}>` + `<h2 id={`${id}-heading`}>`. |
| `PlaceholderNotice` | `meta.contentStatus` | `<p role="note">` banner; renders `null` when `contentStatus === 'final'`. |
| `Footer` | `profile.name`, `meta.lastUpdated` | `<footer>` with a copyright line and the last-updated date. |

**Empty data:** every section always renders its `<section>` and heading, so navigation anchors
never dangle; an empty array simply renders no items inside. Adding or removing an entry in
`src/data/resume.ts` therefore changes the page with no code change (issue #1).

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
text and UI boundaries). Approximate ratios are given so the values can be re-checked if they change.

| Token | Light | Dark | Used for | Contrast |
| --- | --- | --- | --- | --- |
| `--color-bg` | `#ffffff` | `#0b0f14` | page background | — |
| `--color-surface` | `#f5f7fa` | `#141b24` | cards, header | — |
| `--color-text` | `#14181f` | `#e6edf3` | body text | ≈ 17:1 / ≈ 15:1 |
| `--color-text-muted` | `#4a5568` | `#9aa7b4` | periods, locations, meta | ≈ 7.0:1 / ≈ 7.2:1 |
| `--color-accent` | `#1d4ed8` | `#7cb7ff` | links, CTA | ≈ 6.3:1 / ≈ 9.0:1 |
| `--color-accent-contrast` | `#ffffff` | `#0b0f14` | text on accent | ≈ 6.3:1 / ≈ 9.0:1 |
| `--color-border` | `#d5dbe3` | `#2a3542` | dividers, card borders | ≥ 3:1 against surface |
| `--color-focus` | `#1d4ed8` | `#7cb7ff` | focus ring | ≥ 3:1 against both bg and surface |

Rules: text is never placed on a background it does not have a documented ratio against; the accent
colour is never used for body copy on `--color-surface` without re-checking; the focus ring is a
2px solid outline with a 2px offset, always visible on both themes.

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
- **Language:** `<html lang>` is set from `meta.locale`.
- **No JS-only content:** the theme toggle is the only interactive JavaScript; all content is
  rendered by React from the data file.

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

**`scripts/test` is the single entry point that CI runs.** It must:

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
- It must pass on `main` and on every pull request.

**CI toolchain note (issue #4):** the seeded `.github/workflows/ci.yml` has a placeholder comment
where the toolchain setup goes. Add this step before the `Tests` step so the runner uses the pinned
Node version and caches npm downloads:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc
          cache: npm
```

`.nvmrc` contains `22` and `package.json` declares `"engines": { "node": ">=20" }`.

### 7.2 Test suite (`tests/`)

All tests live under `tests/` and are picked up by `vitest run`. `vite.config.ts` configures Vitest
with `environment: 'jsdom'`, `setupFiles: ['tests/setup.ts']` and `include: ['tests/**/*.test.{ts,tsx}']`.
`tests/setup.ts` imports `@testing-library/jest-dom/vitest` and registers `afterEach(cleanup)`.

| File | What it asserts | Issue |
| --- | --- | --- |
| `resume-data.test.ts` | `validateResume(resume)` returns no issues: every experience entry has role, company, period and ≥1 achievement; every project has a title and description; contact includes a valid email; no filler strings. Also asserts the section order constant matches the required order. | #1, #3 |
| `sections.test.tsx` | Renders `<App />` and asserts all seven sections exist with their stable ids (`hero`, `about`, `experience`, `skills`, `projects`, `education`, `contact`), in document order, and that each renders content taken from `resume` (e.g. the first role's title and company appear). | #1, #3 |
| `contact-links.test.tsx` | Email link `href` starts with `mailto:` and matches the data; phone link starts with `tel:`; every external link has `target="_blank"` and `rel="noopener noreferrer"`; the CV download link is present in both the hero and the contact section. | #1, #3 |
| `theme-toggle.test.tsx` | Clicking the toggle flips `document.documentElement.dataset.theme`, writes `localStorage['hamied-portfolio:theme']`, and a fresh render with that stored value starts in the stored theme. With no stored value, the theme follows a mocked `matchMedia('(prefers-color-scheme: dark)')`. | #2, #3 |
| `document-meta.test.ts` | Reads `index.html` from disk and asserts it has a non-empty `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image`, `og:type`, `twitter:card`, and that the title/description/og:image values match `resume.meta`. | #2, #3 |
| `accessibility.test.tsx` | Exactly one `<h1>`; heading levels never skip; landmarks `header`, `nav`, `main`, `footer` and one `<section>` per area exist; every `<img>` has an `alt` attribute; every interactive element is a `button` or an `a` with an `href`; the skip link is the first focusable element. | #2, #3 |
| `no-placeholder-text.test.tsx` | Renders `<App />` and asserts the text content contains none of `Lorem ipsum`, `TODO`, `TBD` (case-insensitive). | #1, #3 |

Tests read the real `src/data/resume.ts`; they never use a fixture copy, so a broken data file fails
the suite.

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
- **Serving model:** `docker/nginx.conf` is a single `server` block:

  ```nginx
  server {
    listen 8080;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    gzip on;
    gzip_types text/css application/javascript application/json image/svg+xml;
    gzip_min_length 1024;

    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "geolocation=(), microphone=(), camera=()" always;

    # Hashed build assets are immutable.
    location /assets/ {
      expires 1y;
      add_header Cache-Control "public, immutable";
      try_files $uri =404;
    }

    # The document itself is always revalidated so content edits ship immediately.
    location = /index.html {
      add_header Cache-Control "no-cache";
    }

    # Single-page app: unknown paths fall back to the document.
    location / {
      try_files $uri $uri/ /index.html;
    }
  }
  ```

- **`.dockerignore`** excludes `node_modules`, `dist`, `.git`, `.github`, `tests`, `docs`, `*.md`
  and `scripts` so the build context stays small and the image contains only the built site.
- **Image size target:** under 60 MB.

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

`.github/workflows/cd.yml` runs on a published release (and on manual dispatch). Because a
`Dockerfile` exists, it logs in to GHCR, builds the image and pushes it as
`ghcr.io/nextcompanyai/hamied-portfolio:<release-tag>` and `:latest`, then runs the same
health-check verification against the published image. No change to `cd.yml` is required.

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
2. If the document title, description or social image changed, update the matching tags in
   `index.html` — `tests/document-meta.test.ts` fails if they drift.
3. Replace `public/cv/hamied-cv.pdf` with the real CV.
4. Set `meta.contentStatus` to `"final"` to remove the placeholder notice.
5. Run `bash scripts/test`.

No component or style change is needed for any of these.

---

## 8. How the backlog is satisfied

### Issue #1 — Portfolio content sections rendered from a single data source

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| Single page with Hero, About, Experience, Skills, Projects, Education & Certifications, Contact in that order | `App.tsx` renders the seven sections in a fixed order (§5.1); `SECTIONS` encodes the anchors and nav order (§5.2). |
| All resume content in one structured data file | `src/data/resume.ts`, typed by `src/types/resume.ts` (§4). Components receive data as props and contain no resume text. |
| Adding/removing an entry changes the page with no code change | Every list section maps over its array; sections always render their heading, so anchors stay stable and an empty array simply renders no items (§5.3). |
| Contact exposes email, phone, LinkedIn, GitHub as working links | `resume.contact: ContactLink[]` with `kind`-driven rendering; `mailto:`/`tel:` for email/phone, `target="_blank" rel="noopener noreferrer"` for external (§4.1, §5.3). |
| Downloadable CV link in hero and contact | `profile.cv` is rendered by both `Hero` and `Contact` as `<a href download>` (§5.3). |
| Nav links scroll to matching anchors, each section has a stable `id` | `SECTIONS` drives both the nav and the section ids; ids are `hero`, `about`, `experience`, `skills`, `projects`, `education`, `contact`. |
| No placeholder text such as "Lorem ipsum" or "TODO" | The shipped data is realistic placeholder prose, not filler; `validateResume` and `no-placeholder-text.test.tsx` forbid those strings (§4.3, §7.2). |

### Issue #2 — Responsive, accessible and themeable presentation layer

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| Responsive at 360 / 768 / 1440 with no horizontal scroll | Mobile-first CSS, single column below 768px, two-column grids above, 72rem max-width container, `overflow-wrap: anywhere` on long strings (§6.3). |
| Semantic landmarks, one `h1`, logical heading hierarchy | `header`/`nav`/`main`/`section`/`footer`; one `<h1>` in the hero; `<h2>` per section, `<h3>` per item; asserted by `accessibility.test.tsx` (§6.3, §7.2). |
| Meaningful `alt`, keyboard operable, visible focus | `alt` required on every `<img>` (enforced by `jsx-a11y` and the accessibility test); only real `a`/`button` elements; `:focus-visible` ring on both themes (§6.3). |
| WCAG 2.1 AA contrast in both themes | Token pairs with documented ratios in §6.2; components never use raw colours. |
| Theme toggle respects `prefers-color-scheme` and persists | Inline bootstrap script + `useTheme` hook: stored choice → OS preference → light; persisted under `hamied-portfolio:theme` (§6.1). |
| `prefers-reduced-motion` respected | Global reduced-motion media query neutralises transitions, animations and smooth scrolling (§6.3). |
| No console errors, no failed network requests | No third-party scripts, no analytics, no runtime fetches; all assets are local and hashed; the CV and OG image are committed under `public/` so no link 404s. |
| `<title>`, meta description, Open Graph tags | Static in `index.html`, kept in sync with `resume.meta` and asserted by `document-meta.test.ts` (§7.2). |

### Issue #3 — Acceptance tests

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| Tests under `tests/`, run in CI by the standard command | All tests live in `tests/`; `scripts/test` runs `vitest run` (§7.1, §7.2). |
| Every required section present and rendered from the data source | `sections.test.tsx` renders `<App />` and asserts each section id, order and data-derived content (§7.2). |
| Data source well-formed (role/company/period/achievement, project title+description, valid email) | `validateResume` in `src/data/validate.ts`, exercised by `resume-data.test.ts` (§4.3, §7.2). |
| Contact links use `mailto:`/`tel:`; external links carry `rel="noopener noreferrer"` | `contact-links.test.tsx` (§7.2). |
| Theme toggle switches and persists | `theme-toggle.test.tsx` (§7.2). |
| `<title>`, meta description, Open Graph tags | `document-meta.test.ts` (§7.2). |
| No "Lorem ipsum", "TODO", "TBD" in rendered output | `no-placeholder-text.test.tsx` plus the same check inside `validateResume` (§7.2). |
| All tests pass on `main` and in the release pipeline | `scripts/test` is the gate for both `ci.yml` (PRs and `main`) and the release flow (§7.1, §7.5). |

### Issue #4 — CI/CD pipeline and container image

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| CI installs deps, lints, tests and builds on PRs and `main` | `scripts/test` performs all four steps; `ci.yml` runs it on `pull_request` and on pushes to `main` (§7.1). |
| CI fails on lint errors, test failures or a broken build | `set -euo pipefail` in `scripts/test`; each step exits non-zero on failure (§7.1). |
| `Dockerfile` builds the site and serves it from a minimal web server on a documented port | Multi-stage build → `nginxinc/nginx-unprivileged:1.27-alpine`, port **8080** (§7.3). |
| Image builds in CI and `/` responds 200 | `ci.yml` builds the image, runs it and waits for the `HEALTHCHECK`, which requests `/` (§7.3, §7.4). |
| Image published to GHCR on release, tagged with the release version | `cd.yml` pushes `:<release-tag>` and `:latest` to `ghcr.io/nextcompanyai/hamied-portfolio` (§7.5). |
| Pipeline caches dependencies | `actions/setup-node@v4` with `cache: npm` (the one step to add to `ci.yml`, §7.1); the Dockerfile copies `package*.json` before the source so the dependency layer is cached between builds. |
| README documents local run, tests and container | The README links to this document and keeps the `bash scripts/test` command; the local-run, test and container commands are in §7.6. |

---

## 9. Implementation order

1. **Scaffold** — `package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `.nvmrc`,
   `index.html`, `scripts/test`. Confirm `bash scripts/test` runs green on an empty app.
2. **Content model** — `src/types/resume.ts`, `src/data/resume.ts` (placeholder profile),
   `src/data/validate.ts`, `tests/resume-data.test.ts`.
3. **Presentation** — `src/styles/*`, `src/App.tsx`, `src/components/**`, `src/theme/useTheme.ts`.
4. **Tests** — the remaining files in `tests/`.
5. **Container and pipeline** — `Dockerfile`, `docker/nginx.conf`, `.dockerignore`, and the
   `actions/setup-node` step in `ci.yml`.
6. **README** — local run, tests, container build/run, and how to replace the placeholder content.
