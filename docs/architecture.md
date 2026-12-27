# Architecture — Hamied Portfolio

A single-page, responsive, static web portfolio built from Hamied's resume PDF. It presents a Hero,
About, Experience, Skills, Projects, Education & Certifications and Contact section, with a
light/dark theme toggle and a downloadable CV.

**The resume PDF is the single input the portfolio is built from.** `public/cv/hamied-cv.pdf` is
both the file the site serves for download and the file a build-time script reads to generate the
typed content model the page renders. There is one copy of the PDF and no hand-written resume prose
anywhere else in the repository.

This document is the single, complete description of the system: the stack, the folder layout, the
resume content model and the PDF text contract, the ingestion pipeline, the component breakdown, the
theming and accessibility rules, and how the product is built, tested and shipped.

---

## 1. Scope and non-goals

### 1.1 No backend

**There is no backend service, no API, no database and no server-side logic.** This is a deliberate
design decision, not an omission:

| Requirement | Why no server is needed |
| --- | --- |
| Content | The whole site is one person's resume. It changes a few times a year and is versioned in Git. A database would add hosting, backups, migrations and a runtime for data that is already a document in the repository. |
| Content ingestion | The resume PDF is turned into the typed content model by a **build-time** script (`npm run build:resume`), not by a service. The result is a committed TypeScript module, so the running site never parses a PDF, never calls an API and never needs a server. |
| Persistence | There is nothing to persist. The only client-side state is the visitor's theme preference, which belongs in `localStorage` on the visitor's own device. |
| Contact | Contact happens through `mailto:`, `tel:` and external profile links (LinkedIn, GitHub). The visitor's own mail client and phone dialler handle it; no form, no submission endpoint, no spam surface, no personal data collected or stored. |
| Rendering | Every page view is identical for every visitor. Pre-rendering the content into a static bundle and serving it from a static file server is faster, cheaper and more reliable than a server that renders the same HTML on every request. |
| Privacy | With no server there is no request logging, no cookies and no analytics to consent to. |

The only runtime component is a static file server inside the container image (§7.3). PDF parsing
happens on a developer's machine and in CI, never in the shipped image: the PDF extraction library
is a `devDependency` and is not present in the runtime stage (§2.1, §7.3).

### 1.2 Non-goals

- No user accounts, authentication or authorisation.
- No contact form, comments, blog, CMS admin UI or search.
- No analytics, tracking pixels or third-party scripts.
- No server-side rendering, i18n or multi-page routing.
- No runtime PDF parsing in the browser and no upload endpoint: the PDF is ingested at build time
  only.
- No OCR. A scanned, image-only PDF is rejected with a clear error (§4.9) rather than guessed at.

### 1.3 Content status — placeholder profile

The real resume file was **not** available when this design was written. The repository therefore
ships a **complete, realistic placeholder resume PDF** at `public/cv/hamied-cv.pdf`, containing the
placeholder profile, marked as such by `meta.contentStatus: "placeholder"` in `src/data/site.ts`.

- The placeholder is written as real resume prose (real-looking roles, dates, achievements, links).
  It must **not** contain `Lorem ipsum`, `TODO`, `TBD` or any other filler marker — the acceptance
  tests forbid those strings in the rendered output.
- While `meta.contentStatus === "placeholder"`, the page renders a small notice at the top of the
  document (`role="note"`) saying the profile is placeholder content. Setting
  `meta.contentStatus: "final"` removes the notice.
- **Replacing the placeholder with the client's real resume is a data-only change**: drop the real
  PDF at `public/cv/hamied-cv.pdf`, run `npm run build:resume`, and commit the regenerated
  `src/data/resume.ts`. No component, style or test needs to change. §7.7 lists the exact steps.
- **The placeholder PDF must be a real, text-based PDF.** It is not an empty file, a text stub or a
  renamed `.txt`: it starts with the `%PDF-` header, ends with `%%EOF`, is at least 1 KB, and its
  text is extractable by the ingestion pipeline. `tests/assets.test.ts` and
  `tests/resume-drift.test.ts` assert all of that (§7.2), so a stub or an image-only PDF fails the
  suite instead of shipping a broken download or an unbuildable site.
- **The placeholder PDF is produced by `scripts/generate-placeholder-resume-pdf.ts`** (§4.10), a
  one-off bootstrap writer that is committed so the placeholder is reproducible. It is never run by
  `scripts/test`, `npm run build` or CI, and it is deleted in the same change that replaces the
  placeholder PDF with the real resume.
- **The PDF currently committed on `main` is not that file.** It is a hand-written one-page PDF whose
  text does not follow the §4.7 grammar, so `npm run check:resume` cannot pass against it. It must be
  regenerated with `scripts/generate-placeholder-resume-pdf.ts` and the result committed before the
  drift gate can be green (§4.7, §4.10, §9).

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
| PDF text extraction (build time only) | **`pdfjs-dist@4.10.38`**, the `legacy/build/pdf.mjs` ESM build, as a **`devDependency`** | See §2.1.1. |
| Container | **Multi-stage Dockerfile**: `node:22-alpine` build → `nginxinc/nginx-unprivileged:1.27-alpine` runtime | The build toolchain never reaches the shipped image. The runtime is a ~40 MB static file server running as a non-root user. |
| CI/CD | The repository's existing `.github/workflows/ci.yml` and `cd.yml`, extended as described in §7.1 and §7.5 | The pipeline already runs `scripts/test`, builds the image and checks the container; this design conforms to it and adds the one step it is missing — the container CV check in `ci.yml` (§7.4). |

Total direct dependencies: **2 runtime** (`react`, `react-dom`) and a small dev set (Vite, the React
Vite plugin, TypeScript, ESLint + 3 plugins, Vitest, Testing Library, jsdom, and `pdfjs-dist`). No
CSS framework, no router, no state manager, no HTTP client, no UI kit, no icon library (icons are
inline SVG), and **no browser-based test runner** (§6.4).

#### 2.1.1 PDF text extraction — `pdfjs-dist@4.10.38`

The ingestion script must turn a PDF into text **in Node, at build time, with no browser and no
external service**. The chosen library is **`pdfjs-dist` version `4.10.38`**, imported from its
legacy ESM build:

```ts
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
```

Why this one:

- **It is the reference implementation.** PDF.js is Mozilla's PDF engine; it is the same code that
  renders PDFs in Firefox. Text extraction is a first-class API (`getDocument()` →
  `page.getTextContent()`), not a side effect.
- **Pure JavaScript, no native binary.** No `node-gyp`, no prebuilt `.node` addon, no system
  package. `npm ci` on an ubuntu runner and in `node:22-alpine` produces the same result.
- **No browser and no network.** The `legacy/` build is the one PDF.js ships for environments
  without a modern browser; in Node it runs the extraction in-process. `GlobalWorkerOptions.workerSrc`
  is pointed at the resolved `pdfjs-dist/legacy/build/pdf.worker.mjs` so no worker file is ever
  fetched over the network.
- **It is a `devDependency`.** The runtime stage of the Dockerfile copies only `dist/`, so nothing
  from `pdfjs-dist` reaches the shipped image (§7.3). The build stage installs it because `npm ci`
  installs `devDependencies` by default.
- **It is deterministic.** The same bytes in produce the same text out, on every machine.

The exact call is specified in §4.9.

**Rejected alternatives**

| Option | Why not |
| --- | --- |
| **`pdftotext` (poppler-utils)** | A system binary, not an npm package. It would have to be `apt-get install`ed in CI and in the Docker build stage, which makes the build depend on the runner image and on a network package index. The project's rule is that everything comes from `devDependencies`. |
| **`pdf-parse`** | A thin wrapper around an old PDF.js. Version 1.x is unmaintained and contains a debug branch that reads a bundled sample file when `module.parent` is falsy, which breaks under ESM. It adds a wrapper without removing the PDF.js dependency. |
| **`unpdf`** | A friendly wrapper around a serverless build of PDF.js. It is a smaller project with a single maintainer, and it is still PDF.js underneath — the indirection buys nothing here. |
| **`pdf2json`** | A fork of an old PDF.js with a callback API and no TypeScript types. |
| **`pdf-lib`** | Excellent for *writing* and *modifying* PDFs, but it cannot extract text at all. |
| **Tesseract / any OCR** | Needs a native binary and a language model, and is only needed for scanned PDFs. The resume PDF is required to be text-based; a scanned PDF is rejected with a clear error instead (§4.9). |
| **A hosted extraction API** | An external service and a network dependency in the build. The whole product has no backend (§1.1); the build must not acquire one. |
| **A headless browser (Puppeteer/Playwright) driving PDF.js** | Downloads a ~150 MB browser binary at install time for a job that needs no rendering. |

### 2.2 Rejected alternatives

| Option | Why not |
| --- | --- |
| **Next.js (static export)** | Brings a router, a bundler, a server runtime and a large dependency tree for a single page with no routes, no data fetching and no server. The static export mode is a workaround for a framework whose value is server rendering. |
| **Astro / Eleventy** | Excellent static-site generators, but they introduce a second templating language and a content-collection layer on top of the TypeScript model we already need. The typed data file plus React components is simpler and keeps one language across data, view and tests. |
| **Vue 3 + Vite** | Technically equivalent for this product. React was chosen because the accessibility linting (`eslint-plugin-jsx-a11y`) and the Testing Library ecosystem are more mature, and it keeps the option of reusing components in a React Native app later. |
| **Server-side rendering / pre-rendering the HTML at build time** | Would improve first-paint for crawlers that do not execute JavaScript, but adds an SSR build, a hydration boundary and a second failure mode. The document `<head>` (title, description, Open Graph tags) is static in `index.html`, which is what link previews read; search engines execute the bundle. Revisit only if SEO data shows a need. |
| **Tailwind / CSS-in-JS** | Extra dependency and build surface for seven sections. Design tokens in plain CSS custom properties are enough and are trivially testable. |
| **A contact form service (Formspree, Netlify Forms)** | Adds a third-party dependency, a spam surface and a privacy obligation for a feature the resume does not ask for. `mailto:` is the honest, zero-dependency answer. |
| **A CMS (Contentful, Sanity, Decap)** | The content is one PDF edited a few times a year by one person who has Git. A CMS adds an account, an API key, a network dependency at build time and a failure mode where the site cannot build. |
| **GitHub Pages / Netlify hosting instead of a container** | The delivery target is a container image published to GHCR on release (issue #4). The same image runs anywhere. |
| **Playwright / Cypress / Puppeteer for responsive and contrast checks** | A browser runner downloads a ~150 MB browser binary, adds a second test runner and a second config, and makes the test suite depend on a browser download at install time. For a static page with no routing, no data fetching and no canvas, the criteria it would cover are already covered by a token-contrast unit test, a CSS-structure unit test and a documented manual viewport check (§6.4). Revisit only if the product grows interactive behaviour that jsdom cannot exercise. |
| **A hand-written `src/data/resume.ts` plus a separate PDF** | The two drift: the page and the download say different things. This design makes the PDF the only input and generates the data file from it (§4.7–§4.9). |
| **Parsing the PDF in the browser at runtime** | Would ship a ~1 MB PDF engine to every visitor, add a network request for the PDF on first paint, and make the page depend on a parser running in the visitor's browser. The content is known at build time; there is nothing to parse at runtime. |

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
│       ├── ci.yml                  # tests + container build/health check + CV check
│       └── cd.yml                  # release → tests → GHCR image
├── docker/
│   ├── nginx.conf                  # static server config: SPA fallback, caching, headers
│   └── security-headers.conf       # add_header snippet included by every location
├── docs/
│   └── architecture.md             # this document
├── public/                         # copied verbatim into dist/ by Vite
│   ├── cv/
│   │   └── hamied-cv.pdf           # THE RESUME PDF — the single source of truth (§4.7)
│   ├── favicon.svg
│   └── og-image.png                # 1200×630 social preview image (generated, not committed)
├── scripts/
│   ├── test                        # the single test entry point (see §7.1)
│   ├── build-resume.ts             # PDF → src/data/resume.ts, and --check (the drift gate)
│   ├── pdf-writer.ts               # minimal deterministic PDF writer (placeholder + test fixtures)
│   ├── generate-placeholder-resume-pdf.ts  # one-off bootstrap for the placeholder PDF (§4.10)
│   ├── generate-og-image.ts        # writes/verifies public/og-image.png
│   └── types/
│       └── pdfjs-dist-legacy.d.ts  # minimal module declaration for pdfjs-dist/legacy/build/pdf.mjs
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
│   │   ├── resume.ts               # GENERATED from the PDF — do not edit by hand (§4.8)
│   │   ├── site.ts                 # hand-written site metadata the PDF does not carry (§4.6)
│   │   ├── meta.ts                 # resolveDocumentMeta(): absolute og:image / og:url (§4.4)
│   │   ├── format.ts               # formatMonth() / formatPeriod(): the only date formatter (§4.5)
│   │   └── validate.ts             # validateResume(): structural checks used by tests and ingestion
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
│   │   ├── contrast.ts             # WCAG relative-luminance / contrast-ratio helper
│   │   ├── dom.ts                  # requireById()
│   │   ├── matchMedia.ts           # installMatchMedia()
│   │   └── text.ts                 # htmlToText(): strip tags and decode entities
│   ├── setup.ts
│   ├── resume-ingest.test.ts       # parser unit tests + failure modes (node environment)
│   ├── resume-drift.test.ts        # committed data === ingested PDF; the PDF is text-based
│   ├── resume-acceptance.test.tsx  # PDF → model → rendered page (node environment)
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
│   ├── section-content.test.tsx
│   ├── link-targets.test.tsx
│   ├── og-image.test.ts
│   ├── test-gate.test.ts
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

- `public/cv/hamied-cv.pdf` — **the single source of truth for the portfolio content.** It is also
  the file the site serves at `/cv/hamied-cv.pdf`, because Vite copies `public/` verbatim into
  `dist/`. One copy, no drift (§4.7).
- `src/data/resume.ts` — **generated** from that PDF by `npm run build:resume`. It is committed, and
  `bash scripts/test` fails when it disagrees with the PDF (§7.1). Never edit it by hand.
- `src/data/site.ts` — the site metadata the PDF does not carry (origin, social image, locale,
  document title and description, content status, last-updated date) plus the two UI labels the
  hero needs. Hand-written, and the only hand-written strings outside the PDF (§4.6).
- `src/types/` — the content model contract. Changing it is a design change.
- `src/components/` — presentation only. Components read from the data module and never hardcode
  resume text.
- `src/theme/` — theme state and persistence.
- `src/styles/` — design tokens and layout. No component-specific inline styles.
- `public/` — binary/static assets served from the site root (`/cv/hamied-cv.pdf`, `/og-image.png`).
- `tests/` — all tests, mirroring the acceptance criteria of issues #1–#3 and #15–#17. Test-only
  helpers live in `tests/helpers/`.
- `scripts/` — the `test` entry point, the resume ingestion pipeline and the build-time asset
  generators.
- `docker/` — the container's web-server configuration.
- `docs/` — design documentation.

---

## 4. Resume content model

All resume content lives in **`src/data/resume.ts`**, which exports a single `resume` object typed
by **`src/types/resume.ts`**. That file is **generated** from `public/cv/hamied-cv.pdf` by
`npm run build:resume` (§4.8). Components import `resume` and render it; no component contains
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
bug where `period` says "Mar 2021" while `start` says "2021-04".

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

`src/data/resume.ts` is **generated** by `npm run build:resume` from `public/cv/hamied-cv.pdf`
(§4.8). It is committed, and it is the only module that contains resume prose. Its shape is fixed:

```ts
/**
 * GENERATED FILE — do not edit by hand.
 *
 * Produced by `npm run build:resume` from `public/cv/hamied-cv.pdf`.
 * Edit the PDF and re-run the command; `bash scripts/test` fails when this file
 * and the PDF disagree.
 */
import type { Resume } from '../types/resume';

export const resume: Resume = {
  meta: { /* … copied verbatim from src/data/site.ts … */ },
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
   strings such as a job title, a company name or an email address, and neither must any other
   file — the prose comes from the PDF (§4.7).
2. It is **never edited by hand**. `npm run build:resume` overwrites it; `npm run check:resume` and
   `tests/resume-drift.test.ts` fail when it disagrees with the PDF.
3. `experience` is stored newest-first; the Experience component renders the array in order and does
   not sort, so the file's order is the page's order. The PDF must therefore list roles newest-first
   (§4.7).
4. `contact` must contain an entry with `kind: 'email'` whose `href` starts with `mailto:` and whose
   address is syntactically valid.
5. Every `external: true` contact link, and every `companyUrl` / `url` / `repoUrl` field, is rendered
   with `target="_blank" rel="noopener noreferrer"`.
6. `meta.title`, `meta.description`, `meta.ogImage`, `meta.ogImageAlt`, `meta.siteUrl` and
   `meta.locale` are duplicated in `index.html` (the static document head that link previews read).
   `tests/document-meta.test.ts` asserts the two stay in sync, including the **absolute** Open Graph
   URLs derived in §4.4.
7. `profile.cv.href` is always `/cv/hamied-cv.pdf` — the site path of the very PDF that was
   ingested. The generator derives it from the ingestion path, so the download and the input cannot
   diverge (§4.7).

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

The function is pure and dependency-free, so it runs in tests **and** in the ingestion script: it is
the second gate that rejects a bad extraction (§4.9).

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

### 4.6 Site configuration (`src/data/site.ts`)

The PDF carries the resume. It does not carry the site's origin, its social preview image, its
locale, its document title or its content status — those are deployment configuration, and they
must not change when the PDF is replaced. They live in one hand-written module:

```ts
import type { ResumeMeta } from '../types/resume.ts';

export interface SiteConfig {
  /** Document metadata. Copied verbatim into `resume.meta` by the generator. */
  meta: ResumeMeta;
  /** Label of the CV download link, rendered in the hero and the contact section. */
  cvLabel: string;
  /** The hero's primary call to action. */
  primaryCta: { label: string; href: string };
}

export const siteConfig: SiteConfig = {
  meta: {
    contentStatus: 'placeholder',
    lastUpdated: '2025-01-15',
    locale: 'en',
    siteUrl: 'https://hamied.example',
    title: 'Hamied Rahman — Senior Frontend Engineer',
    description:
      'Portfolio of Hamied Rahman, a senior frontend engineer in London: experience, skills, projects, education and contact details.',
    ogImage: '/og-image.png',
    ogImageAlt: 'Hamied Rahman, senior frontend engineer - portfolio preview',
  },
  cvLabel: 'Download CV',
  primaryCta: { label: 'Get in touch', href: '#contact' },
};
```

`src/data/site.ts` is the **only** hand-written file that contains any string a visitor can read,
and it contains no resume prose: no role, no company, no achievement, no skill, no qualification, no
contact detail. Everything else comes from the PDF.

Two `Profile` fields are derived rather than configured:

- `profile.cv.href` = `'/cv/' + basename(RESUME_PDF_PATH)` → `/cv/hamied-cv.pdf`. It is computed
  from the ingestion path, so the download link always points at the file that was ingested.
- `profile.cv.fileName` = `profile.name` with whitespace replaced by `-`, plus `-CV.pdf` →
  `Hamied-Rahman-CV.pdf`.

`profile.photo` is **not** produced by the generator: the PDF has no portrait, and the hero renders
without an image. Adding a portrait later is a design change.

### 4.7 The resume PDF — the single source of truth

**Path:** `public/cv/hamied-cv.pdf`.

**Why that path.** `public/` is copied verbatim into `dist/` by Vite, so the file that is ingested
and the file served at `/cv/hamied-cv.pdf` are the *same file on disk*. There is no copy step, no
second location and therefore nothing that can drift. The path is a single exported constant:

```ts
// scripts/build-resume.ts
export const RESUME_PDF_PATH = 'public/cv/hamied-cv.pdf';
export const RESUME_MODULE_PATH = 'src/data/resume.ts';
```

`tests/resume-drift.test.ts` asserts that `public/cv/hamied-cv.pdf` is the only PDF under `public/`
and that `resume.profile.cv.href` resolves to it, so a second copy cannot be introduced by accident.
It also compares the **bytes**: the file at `public/` + `resume.profile.cv.href` must be
byte-identical to the bytes that were ingested, asserted with `Buffer.equals` inside the test suite
(§7.2.1).

**The PDF currently on `main` does not follow this grammar.** The committed
`public/cv/hamied-cv.pdf` is a hand-written one-page PDF whose text is unlabelled prose — title-case
`Profile` / `Experience` headings instead of the uppercase section headings, `Senior Frontend
Engineer, Northwind Digital, London` on a single line instead of `ROLE:` / `COMPANY:` / `LOCATION:`
fields, no `ABOUT`, `PROJECTS` or `CONTACT` section, two roles and three skill groups. The parser in
§4.9 rejects it, so `npm run check:resume` fails against it. It **must be regenerated** with
`scripts/generate-placeholder-resume-pdf.ts` (§4.10) and the regenerated file committed **before**
`npm run check:resume` can pass:

```bash
npm run generate:resume-pdf -- --force   # replaces the hand-written PDF with the §4.7 grammar
npm run build:resume                     # regenerates src/data/resume.ts from it
npm run check:resume                     # now passes
```

That is step 2 of the implementation order in §9.

**The text contract.** The PDF must be a **text-based** PDF (not a scan, not an image) whose
extracted text follows the grammar below. The grammar is deliberately explicit: every field is
labelled, so the parser never has to guess whether a line is a job title, a date or a bullet, and a
missing field produces a precise error instead of a silently wrong page.

> **The block below is an abbreviated example of the grammar, not the content of the shipped PDF.**
> It shows **one** role, **one** skill group, **one** project, **one** education entry, **one**
> certification, **two** `ABOUT` paragraphs and **four** contact links — just enough to show every
> field key and every line rule. The PDF that ships in this repository must carry the **full**
> placeholder profile described in §4.9 and §4.10: **3 roles, 4 skill groups, 3 projects, 1 education
> entry, 3 certifications, 3 `ABOUT` paragraphs and 4 contact links** (email, phone, LinkedIn,
> GitHub). Do not copy this abbreviated block into `scripts/generate-placeholder-resume-pdf.ts` and
> drop the rest: `tests/resume-drift.test.ts` asserts those counts against the ingested model
> (§7.2), so a PDF that silently loses entries fails the suite.

```
PROFILE
NAME: Hamied Rahman
HEADLINE: Senior Frontend Engineer
LOCATION: London, United Kingdom
AVAILABILITY: Open to senior frontend and design-systems roles.

ABOUT
PARAGRAPH: I am a senior frontend engineer with nine years of experience building accessible,
high-performance web applications. I work mostly in TypeScript and React, and I care as much about
the people using a product as about the code behind it.
PARAGRAPH: Over the last few years I have led design-system work, introduced automated
accessibility and visual-regression testing, and helped teams ship faster by making the frontend
build smaller and more predictable.

EXPERIENCE
ROLE: Senior Frontend Engineer
COMPANY: Northwind Digital
LOCATION: London, United Kingdom
PERIOD: Mar 2021 - Present
URL: https://www.northwind-digital.example
- Led the migration of a legacy dashboard to React and TypeScript, cutting time to interactive by
42%.
- Designed and shipped a shared component library now used by six product teams.
TECH: React, TypeScript, Vite, Vitest, Storybook

SKILLS
CATEGORY: Languages
SKILLS: TypeScript, JavaScript, HTML, CSS, SQL

PROJECTS
TITLE: a11y-lens
DESCRIPTION: A command-line tool that audits a built site for WCAG 2.1 AA contrast and landmark
issues and prints a readable report.
URL: https://a11y-lens.example
REPO: https://github.com/hamied/a11y-lens
TAGS: TypeScript, Node.js, CLI
YEAR: 2024

EDUCATION
QUALIFICATION: BSc Computer Science
INSTITUTION: University of Manchester
LOCATION: Manchester, United Kingdom
PERIOD: Sep 2012 - Jun 2015
DETAILS: First class honours. Final-year project on accessible form design.

CERTIFICATIONS
NAME: AWS Certified Developer - Associate
ISSUER: Amazon Web Services
DATE: Jun 2023
URL: https://aws.amazon.com/certification/
CREDENTIAL: AWS-DVA-2023-0417

CONTACT
EMAIL: hamied@example.com
PHONE: +44 20 7946 0958
LINKEDIN: linkedin.com/in/hamied
GITHUB: github.com/hamied
```

**Line rules.** After extraction the text is a flat list of lines. Each line is classified in this
order:

1. **Section heading** — the trimmed line, uppercased, is exactly one of `PROFILE`, `ABOUT`,
   `EXPERIENCE`, `SKILLS`, `PROJECTS`, `EDUCATION`, `CERTIFICATIONS`, `CONTACT`. It starts that
   section. A heading may appear only once; a repeat is an error.
2. **Field** — the line matches `^([A-Z][A-Z ]*):\s*(.*)$` **and** the key is in the documented set
   for the current section (table below). It sets that field on the current entry.
3. **Bullet** — the line starts with `- ` (hyphen, space). Only valid in `EXPERIENCE`; it appends an
   achievement to the current entry.
4. **Continuation** — anything else. It is appended to the previous line's value, joined with a
   single space. This is how a wrapped line in the PDF is reassembled, and it is why a long
   `PARAGRAPH:`, `DESCRIPTION:` or bullet may wrap freely.

Blank lines are ignored. A line that looks like a field but whose key is not in the section's set is
treated as a continuation — so a typo such as `COMPANYY:` does not silently disappear; it leaves
`COMPANY` missing and the parser fails with `EXPERIENCE entry 1 is missing "COMPANY"`.

**Field keys per section**

| Section | Entry-start key | Other keys |
| --- | --- | --- |
| `PROFILE` | — (one entry) | `NAME`, `HEADLINE`, `LOCATION`, `AVAILABILITY` |
| `ABOUT` | `PARAGRAPH` (one entry per paragraph) | — |
| `EXPERIENCE` | `ROLE` | `COMPANY`, `LOCATION`, `PERIOD`, `URL`, `TECH`, bullets |
| `SKILLS` | `CATEGORY` | `SKILLS` |
| `PROJECTS` | `TITLE` | `DESCRIPTION`, `URL`, `REPO`, `TAGS`, `YEAR` |
| `EDUCATION` | `QUALIFICATION` | `INSTITUTION`, `LOCATION`, `PERIOD`, `DETAILS` |
| `CERTIFICATIONS` | `NAME` | `ISSUER`, `DATE`, `URL`, `CREDENTIAL` |
| `CONTACT` | `EMAIL`, `PHONE`, `LINKEDIN`, `GITHUB`, `WEBSITE` (one entry each) | — |

A field that appears before any entry-start key in its section is an error
(`EXPERIENCE has a COMPANY before any ROLE`).

**Required and optional sections.** `PROFILE`, `ABOUT`, `EXPERIENCE`, `SKILLS`, `EDUCATION` and
`CONTACT` are **required**: a PDF without one of them is rejected (§4.9). `PROJECTS` and
`CERTIFICATIONS` are optional — the page renders their headings with no items when they are absent,
exactly as it does for an empty array (§5.3).

**Required fields.** `PROFILE` needs `NAME`, `HEADLINE` and `LOCATION`. Each `EXPERIENCE` entry
needs `ROLE`, `COMPANY`, `PERIOD` and at least one bullet. Each `SKILLS` entry needs `CATEGORY` and
`SKILLS`. Each `EDUCATION` entry needs `QUALIFICATION`, `INSTITUTION` and `PERIOD`. `CONTACT` needs
at least one `EMAIL`. When `PROJECTS` is present each entry needs `TITLE` and `DESCRIPTION`; when
`CERTIFICATIONS` is present each entry needs `NAME`, `ISSUER` and `DATE`.

**Order.** Entries are emitted in document order. `experience` is documented as newest-first, so the
PDF must list roles newest-first; the parser does not sort, because sorting would silently reorder
the page relative to the document the client signed off.

**Dates.** `PERIOD` is `<start> - <end>`; `DATE` is a single month. A month token is one of
`Jan Feb Mar Apr May Jun Jul Aug Sep Sept Oct Nov Dec` (case-insensitive, optional trailing `.`)
followed by a four-digit year, or an ISO month `YYYY-MM`. The separator is ` - `, `–`, `—` or
` to `. An end token of `Present`, `Current` or `Now` (case-insensitive) becomes `null`. Anything
else is an error naming the entry and the raw value:

```
EXPERIENCE entry 1 has an unparseable PERIOD "Spring 2021"
```

**Contact links.** The value is what the visitor sees; the `href` is derived by a fixed rule per
kind, so the two can never disagree:

| Key | `kind` | `label` | `href` | `external` |
| --- | --- | --- | --- | --- |
| `EMAIL` | `email` | `Email` | `'mailto:' + value` | `false` |
| `PHONE` | `phone` | `Phone` | `'tel:' + value.replace(/[^\d+]/g, '')` | `false` |
| `LINKEDIN` | `linkedin` | `LinkedIn` | `https://www.` + value without a scheme or leading `www.` | `true` |
| `GITHUB` | `github` | `GitHub` | `https://` + value without a scheme or leading `www.` | `true` |
| `WEBSITE` | `website` | `Website` | `https://` + value without a scheme | `true` |

A value that already starts with `http://` or `https://` is used as-is for the three external
kinds. Contact entries are emitted in the order the keys appear in the PDF.

**Ids.** Every list entry gets a deterministic slug id, computed from its entry-start field:

| Section | Slug source |
| --- | --- |
| `EXPERIENCE` | `COMPANY` |
| `SKILLS` | `CATEGORY` |
| `PROJECTS` | `TITLE` |
| `EDUCATION` | `QUALIFICATION` |
| `CERTIFICATIONS` | `NAME` |

```ts
function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}
```

A slug that has already been used in the same list gets `-2`, `-3`, … appended in document order.
No random value and no counter that depends on anything but the document is involved, so the ids are
reproducible.

**Comma-separated lists.** `SKILLS`, `TECH` and `TAGS` are split on `,`, each item trimmed, empty
items dropped. `SKILLS` must yield at least one item.

### 4.8 The generated artefact (`src/data/resume.ts`)

`npm run build:resume` writes **`src/data/resume.ts`**. The file is **committed**: the site is a
static bundle and the tests, the type checker and the linter all read it, so it must exist in a
fresh checkout without running anything first.

**The output is deterministic — byte-identical on every run.** The generator:

- emits **no timestamp** — no `generatedAt`, no `new Date()`, no build id;
- emits **no random id** — ids are slugs of the content (§4.7);
- builds every object with a **fixed key order** (the order of the interfaces in §4.1);
- serialises with its own writer, not `JSON.stringify` and not a formatter: 2-space indent,
  single-quoted strings (`'` and `\` escaped), unquoted keys when they match
  `/^[A-Za-z_$][A-Za-z0-9_$]*$/`, `null` for null, arrays inline when their inline form is 80
  characters or shorter and one element per line otherwise, a trailing comma after the last
  property or element of a multi-line construct, LF line endings and exactly one trailing newline;
- writes the file in one `writeFileSync` call, after the whole string has been built and validated.

`tests/resume-ingest.test.ts` runs the generator twice and asserts the two strings are equal, and
asserts the output contains no ISO timestamp (`/\d{4}-\d{2}-\d{2}T\d{2}:/`). `npm run check:resume`
compares the committed file with the freshly generated string byte for byte.

The generated module keeps the two exports the rest of the codebase imports: the named `resume` and
the default export.

### 4.9 The ingestion pipeline (`scripts/build-resume.ts`)

One script, two modes, one code path:

```bash
npm run build:resume    # ingest the PDF and write src/data/resume.ts
npm run check:resume    # ingest the PDF and fail if src/data/resume.ts differs (the drift gate)
```

Both are `node --experimental-strip-types scripts/build-resume.ts [--check]`, run from the
repository root. The script exports its building blocks so the tests can drive them directly:

```ts
export const RESUME_PDF_PATH = 'public/cv/hamied-cv.pdf';
export const RESUME_MODULE_PATH = 'src/data/resume.ts';

/** A failure that names the part of the resume that could not be produced. */
export class ResumeIngestError extends Error {
  /** e.g. "EXPERIENCE", "PROFILE.NAME", "CONTACT.EMAIL", "PDF". */
  readonly part: string;
  constructor(part: string, message: string);
}

/** Extracts the PDF's text as a flat list of lines, in reading order. */
export async function extractPdfLines(bytes: Uint8Array): Promise<string[]>;

/** Turns extracted lines into the Resume model. Throws ResumeIngestError. */
export function parseResumeLines(lines: string[], site: SiteConfig): Resume;

/** Reads the PDF, parses it, validates it and returns the model. Throws ResumeIngestError. */
export async function ingestResumePdf(pdfPath?: string): Promise<Resume>;

/** Renders the deterministic TypeScript module source for a model (§4.8). */
export function renderResumeModule(resume: Resume): string;
```

**Step 1 — read the file.** `readFileSync(RESUME_PDF_PATH)`. A missing or unreadable file throws
`ResumeIngestError('PDF', 'resume PDF not found at public/cv/hamied-cv.pdf')`. The bytes must start
with `%PDF-`; anything else throws `ResumeIngestError('PDF', 'public/cv/hamied-cv.pdf is not a PDF
file (no %PDF- header)')`.

**Step 2 — extract the text.** `pdfjs-dist` is called exactly like this:

```ts
import { createRequire } from 'node:module';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
pdfjs.GlobalWorkerOptions.workerSrc = require.resolve(
  'pdfjs-dist/legacy/build/pdf.worker.mjs',
);

const doc = await pdfjs.getDocument({
  data: bytes,
  useSystemFonts: false,
  isEvalSupported: false,
  disableFontFace: true,
  verbosity: 0,
}).promise;
```

`verbosity: 0` silences PDF.js's console output; `disableFontFace` and `useSystemFonts: false` keep
it away from the filesystem and the DOM; `isEvalSupported: false` keeps it away from `eval`. No
canvas, no worker thread and no network access is involved — `workerSrc` is a local file path, and
in Node PDF.js runs the extraction in-process.

For each page, `page.getTextContent()` returns positioned text items. Lines are reconstructed
deterministically:

1. Group items by their baseline `transform[5]`, treating items whose baselines differ by less than
   half the item height as the same line.
2. Sort the lines of a page by descending baseline, and the items within a line by ascending
   `transform[4]`.
3. Join the items of a line in that order, inserting a single space when the horizontal gap between
   one item's right edge (`transform[4] + width`) and the next item's left edge exceeds a quarter of
   the font size, and concatenating them otherwise.
4. Trim each line and drop the empty ones. Pages are concatenated in page order.

If the result is empty, the PDF has no text layer — a scan or an image-only export — and the script
throws `ResumeIngestError('PDF', 'no text could be extracted from public/cv/hamied-cv.pdf; the
resume PDF must be a text-based PDF')`.

**Step 3 — parse.** `parseResumeLines()` applies the grammar of §4.7 as a single pass with a
"current section" and a "current entry" cursor. It throws `ResumeIngestError` with the part named in
the message for every failure listed in §4.9.1.

**Step 4 — validate.** The parsed model is passed to `validateResume()` from
`src/data/validate.ts` (§4.3). If it returns any issue, the script prints each one as
`<path>: <message>` and exits non-zero. This is the second gate: the parser guarantees the shape,
`validateResume` guarantees the invariants the type system cannot express — ISO months, a valid
`mailto:` address, an absolute https `siteUrl`, no filler strings.

**Step 5 — render and write.** `renderResumeModule()` produces the exact file text (§4.8). In write
mode the script writes it to `src/data/resume.ts` and prints
`Wrote src/data/resume.ts from public/cv/hamied-cv.pdf (3 roles, 4 skill groups, 3 projects, 1
education entry, 3 certifications, 4 contact links)`. In `--check` mode it reads the committed file
and compares:

- identical → prints `src/data/resume.ts is up to date with public/cv/hamied-cv.pdf` and exits 0;
- different → prints the first differing line and exits 1:

```
src/data/resume.ts is out of date with public/cv/hamied-cv.pdf.
  first difference at line 42:
    committed:       role: 'Senior Frontend Engineer',
    generated:       role: 'Staff Frontend Engineer',
Run `npm run build:resume` and commit the result.
```

- missing → prints `src/data/resume.ts is missing; run npm run build:resume` and exits 1.

#### 4.9.1 Failure behaviour

**The script never falls back to the existing `src/data/resume.ts`.** A failure exits non-zero and
leaves the committed file untouched: the new source is built and validated entirely in memory, and
only a fully valid result is written. Every message names the part that failed.

| Condition | Exit | Message (the part is in the message) |
| --- | --- | --- |
| `public/cv/hamied-cv.pdf` missing or unreadable | 1 | `resume PDF not found at public/cv/hamied-cv.pdf` |
| File is not a PDF | 1 | `public/cv/hamied-cv.pdf is not a PDF file (no %PDF- header)` |
| PDF is encrypted or cannot be opened | 1 | `public/cv/hamied-cv.pdf could not be opened: <reason>` |
| PDF has no text layer (a scan) | 1 | `no text could be extracted from public/cv/hamied-cv.pdf; the resume PDF must be a text-based PDF` |
| A required section is absent | 1 | `resume PDF is missing the required section "EXPERIENCE"` |
| A section heading appears twice | 1 | `resume PDF has more than one "EXPERIENCE" section` |
| A required field is absent | 1 | `EXPERIENCE entry 2 is missing "COMPANY"` |
| A field appears before any entry | 1 | `EXPERIENCE has a COMPANY before any ROLE` |
| A date cannot be parsed | 1 | `EXPERIENCE entry 1 has an unparseable PERIOD "Spring 2021"` |
| `CONTACT` has no `EMAIL` | 1 | `CONTACT is missing an EMAIL entry` |
| `validateResume()` reports issues | 1 | one `<path>: <message>` line per issue |
| `--check` and the committed file differs | 1 | `src/data/resume.ts is out of date with public/cv/hamied-cv.pdf.` |

`ResumeIngestError` carries the part in `error.part`, so the tests assert on the part rather than on
the exact wording of the sentence.

### 4.10 The shipped placeholder PDF

The real resume is not available yet, so the repository ships a real, text-based resume PDF
containing the current placeholder profile. It is produced **once** by
`scripts/generate-placeholder-resume-pdf.ts`:

```bash
npm run generate:resume-pdf             # writes public/cv/hamied-cv.pdf
npm run generate:resume-pdf -- --force  # replaces an existing public/cv/hamied-cv.pdf
```

- **It writes the full placeholder profile, not the abbreviated example in §4.7.** The content is
  **3 roles, 4 skill groups, 3 projects, 1 education entry, 3 certifications, 3 `ABOUT` paragraphs
  and 4 contact links** — the same content the current `src/data/resume.ts` holds — expressed in the
  §4.7 grammar. The block in §4.7 is an abbreviated example of the grammar (one role, one skill
  group, one project, one certification, two paragraphs); it is **not** the content to write.
  `tests/resume-drift.test.ts` asserts the counts against the ingested model (§7.2), so a PDF that
  drops entries fails the suite instead of quietly shrinking the page.
- **It replaces the PDF currently committed on `main`.** That file is a hand-written one-page PDF
  whose text does not follow the §4.7 grammar, so `npm run check:resume` cannot pass against it.
  Running the script with `--force` (or deleting the file first) and committing the result is what
  makes the drift gate green; it is step 2 of the implementation order in §9.
- The script holds the placeholder profile as the text contract of §4.7 and writes it with
  `scripts/pdf-writer.ts`, a ~150-line, dependency-free PDF writer: one Helvetica Type 1 font, A4
  pages, 8 pt text with 10 pt leading, lines wrapped at 100 characters, a new page when the page is
  full, and a correct cross-reference table. It is the same approach as the hand-rolled PNG encoder
  in `scripts/generate-og-image.ts` — no image or PDF toolchain on the build machine.
- The output is **deterministic**: fixed object order, no `/CreationDate`, no `/ID`, no compression
  timestamps, so re-running the script produces the same bytes.
- The text is **ASCII only** (a plain hyphen instead of an em dash, a straight apostrophe instead of
  a curly one), because the writer emits WinAnsi literals. The parser accepts any UTF-8 the PDF
  contains, so the real resume is not restricted to ASCII.
- The script **refuses to overwrite an existing `public/cv/hamied-cv.pdf`** unless `--force` is
  passed, so it can never clobber the real resume by accident.
- It is **not** wired into `dev`, `build`, `test` or CI. It is a bootstrap tool, and it is deleted in
  the same change that replaces the placeholder PDF with the real resume.

**What the tests assert about the shipped PDF** (§7.2):

| Assertion | Test |
| --- | --- |
| It exists, is ≥ 1 KB, starts with `%PDF-` and ends with `%%EOF` | `tests/assets.test.ts` |
| It is **text-based**: extraction yields at least 20 non-empty lines, and the text contains the profile name, the headline, all eight section headings and the contact email | `tests/resume-drift.test.ts` |
| It is the **only** PDF under `public/`, and `resume.profile.cv.href` resolves to it | `tests/resume-drift.test.ts` |
| The bytes at `public/` + `resume.profile.cv.href` are byte-identical (`Buffer.equals`) to the bytes that were ingested | `tests/resume-drift.test.ts` (§7.2.1) |
| The ingested model carries the **full** placeholder profile: 3 roles, 4 skill groups, 3 projects, 1 education entry, 3 certifications, 3 `ABOUT` paragraphs and 4 contact links | `tests/resume-drift.test.ts` |
| Ingesting it produces exactly the committed `src/data/resume.ts` | `tests/resume-drift.test.ts` |
| Ingesting it twice produces the same model and the same module source | `tests/resume-ingest.test.ts` |
| The model it produces passes `validateResume()` with zero issues | `tests/resume-ingest.test.ts` |
| The page rendered from the model it produces contains the name, headline, every role and company, the skill groups, the education entries and the contact email | `tests/resume-acceptance.test.tsx` |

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
never dangle; an empty array simply renders no items inside. Adding or removing an entry in the
resume PDF therefore changes the page with no code change (issue #1) — asserted by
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
- `documentTheme()` returns `null` when `typeof document === 'undefined'`, so the component tree can
  be rendered with `react-dom/server` in a Node test environment (§7.2,
  `tests/resume-acceptance.test.tsx`). This is the only environment guard in the hook; the
  `localStorage` and `matchMedia` reads are already wrapped in `try`/`catch`.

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
| `build:resume` | `node --experimental-strip-types scripts/build-resume.ts` | Ingest `public/cv/hamied-cv.pdf` and write `src/data/resume.ts` (§4.9) |
| `check:resume` | `node --experimental-strip-types scripts/build-resume.ts --check` | Fail when `src/data/resume.ts` disagrees with the PDF — the drift gate |
| `generate:og` | `node --experimental-strip-types scripts/generate-og-image.ts` | Write `public/og-image.png` |
| `verify:og` | `node --experimental-strip-types scripts/generate-og-image.ts --verify dist/og-image.png` | Check the built social preview image |
| `generate:resume-pdf` | `node --experimental-strip-types scripts/generate-placeholder-resume-pdf.ts` | Bootstrap the placeholder PDF (§4.10); never run by the build or CI |
| `lint` | `eslint .` | Lint `src/`, `tests/` and config files |
| `typecheck` | `tsc --noEmit` | Strict TypeScript check |
| `test:unit` | `vitest run` | Every test under `tests/` |
| `test` | `bash scripts/test` | The full gate (below) |

Lifecycle hooks keep the generated files in step with their inputs:

- `predev` = `npm run generate:og && npm run build:resume` — the dev server always shows the PDF's
  content.
- `prebuild` = `npm run generate:og && npm run build:resume` — **the production bundle, and therefore
  the container image, is always built from the PDF**, never from a stale committed file.
- `pretest` / `pretest:unit` = `npm run generate:og`.

Because `prebuild` regenerates `src/data/resume.ts`, the drift gate in `scripts/test` **must run
before `npm run build`** — otherwise the build would silently repair the very drift the gate exists
to catch.

**`scripts/test` is the single entry point that CI and the release job run.** It must:

```bash
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [ ! -f package-lock.json ]; then
  npm install --package-lock-only --no-audit --no-fund
fi

npm ci --no-audit --no-fund

# Drift gate: regenerate the resume data from the PDF and fail when the committed
# file differs. Runs before anything that regenerates, so a stale commit is caught.
npm run check:resume

# public/og-image.png is generated at build time and is not committed, so it has
# to exist before the tests read it.
npm run generate:og

npm run lint
npm run typecheck
npm run test:unit
npm run build

npm run verify:og

# dist/ is what ships. The CV in it must be the very PDF the content was built
# from — one copy, no drift.
if ! cmp -s public/cv/hamied-cv.pdf dist/cv/hamied-cv.pdf; then
  echo "dist/cv/hamied-cv.pdf is not byte-identical to public/cv/hamied-cv.pdf" >&2
  exit 1
fi
```

Contract:

- It is a bash script at `scripts/test`, executable (`chmod +x`), and exits **non-zero** if any
  step fails (`set -euo pipefail`).
- It installs dependencies itself, so a fresh CI checkout needs no prior step.
- It runs the **drift gate, lint, typecheck, all tests, the production build and the two
  post-build asset checks** — this is what makes `ci.yml`, which only calls `bash scripts/test`,
  satisfy issue #4's "installs dependencies, lints, runs the unit tests, and builds the production
  bundle" and issue #15's "regenerates the resume data from the resume PDF and fails when the
  committed data differs".
- It needs **no network beyond the npm install** and **no external services**: the tests run in
  jsdom or in Node against the local PDF and the local data file.
- It must not depend on a globally installed tool; everything comes from `devDependencies`.
- It must pass on `main`, on every pull request, **and in the release job** (§7.5).
- **No step bypasses or skips the drift gate.** There is no `--no-verify` flag, no environment
  variable that turns it off, and no second, weaker test command.

**CI toolchain step (issue #4).** `.github/workflows/ci.yml` sets up Node from `.nvmrc` and caches
  the npm cache directory keyed on `package.json`, then runs `bash scripts/test`. `.nvmrc` contains
`22` and `package.json` declares `"engines": { "node": ">=20" }`.

**TypeScript configuration for the ingestion script.** `scripts/build-resume.ts` is executed by
Node's type stripper, which resolves relative imports by their real file name. Two settings make
that work without a build step:

- `tsconfig.json` sets `"allowImportingTsExtensions": true` (valid because `noEmit` is already
  `true`), so `import { validateResume } from '../src/data/validate.ts'` type-checks.
- `src/data/validate.ts` and `src/data/site.ts` import the model with an explicit `.ts` extension
  (`'../types/resume.ts'`). `src/data/site.ts` uses `import type`, which the type stripper erases
  entirely; `src/data/validate.ts` imports `CONTACT_KIND_META` as a value, so the specifier must
  resolve at runtime.

Vite, Vitest and `tsc` all accept the explicit extension, so the same import works in every tool.

### 7.2 Test suite (`tests/`)

All tests live under `tests/` and are picked up by `vitest run`. `vite.config.ts` configures Vitest
with `environment: 'jsdom'`, `setupFiles: ['tests/setup.ts']` and
`include: ['tests/**/*.test.{ts,tsx}']`.

**`tests/setup.ts` must guard its DOM-only imports.** `setupFiles` run for *every* test file,
including the three that declare `// @vitest-environment node`, and `@testing-library/react` pulls
in `@testing-library/dom`, whose `screen` module evaluates `document.body` at module scope. A plain
top-level `import { cleanup } from '@testing-library/react'` therefore throws
`ReferenceError: document is not defined` while the setup file is being loaded — before a single
test in those files runs. The setup file imports the DOM helpers **only when a DOM exists**:

```ts
// tests/setup.ts
import { afterEach } from 'vitest';

// setupFiles run for every test file, including the `// @vitest-environment node` ones.
// @testing-library/react pulls in @testing-library/dom, whose `screen` module evaluates
// `document.body` at module scope, so importing it in a Node environment throws
// "ReferenceError: document is not defined" before any test runs. Guard the import.
if (typeof document !== 'undefined') {
  await import('@testing-library/jest-dom/vitest');
  const { cleanup } = await import('@testing-library/react');
  afterEach(() => {
    cleanup();
  });
}
```

The `await import(...)` calls are dynamic on purpose: a static `import` is hoisted and evaluated
before the `if`, which is exactly the failure this guards against. Vitest awaits an async setup
file, so the jest-dom matchers and the `afterEach(cleanup)` hook are registered before the first
test in every jsdom file, and the Node files get neither — they need neither.

The alternatives were considered and rejected: a second setup file selected per environment, or
`test.environmentMatchGlobs: [['tests/resume-*.test.{ts,tsx}', 'node']]` in `vite.config.ts`. Both
split the setup across two files and make the environment a config detail that a new test file can
silently get wrong. With the guard, `// @vitest-environment node` on line 1 of a test file is the
only thing that decides, and a file that forgets it still works.

**Test environments.** The default environment is `jsdom`. The three files that load `pdfjs-dist` —
`tests/resume-ingest.test.ts`, `tests/resume-drift.test.ts` and
`tests/resume-acceptance.test.tsx` — declare `// @vitest-environment node` on their first line:
PDF.js's legacy build targets Node and references canvas APIs that jsdom does not implement, and the
ingestion pipeline is a Node program anyway. `tests/resume-acceptance.test.tsx` therefore renders
the page with `renderToStaticMarkup` from `react-dom/server` and asserts on the resulting HTML
through `tests/helpers/text.ts` (`htmlToText()` strips tags and decodes entities). That is why
`useTheme` guards `document` (§6.1).

| File | What it asserts | Issue |
| --- | --- | --- |
| `resume-ingest.test.ts` | **Parser unit tests.** `parseResumeLines()` turns a small in-memory PDF built with `scripts/pdf-writer.ts` into the exact expected `Resume` model. `parsePeriod()` maps `Mar 2021 - Present` → `['2021-03', null]`, `Jun 2018 - Feb 2021` → `['2018-06', '2021-02']`, `Sep 2012 - Jun 2015` → `['2012-09', '2015-06']`, and rejects `Spring 2021`. `slugify()` maps `Frameworks & Libraries` → `frameworks-libraries` and de-duplicates collisions with `-2`. Contact hrefs: `+44 20 7946 0958` → `tel:+442079460958`, `linkedin.com/in/hamied` → `https://www.linkedin.com/in/hamied`, `github.com/hamied` → `https://github.com/hamied`. Wrapped lines are rejoined. **Failure modes:** a PDF with no `EXPERIENCE` section, an experience entry with no `COMPANY`, a `CONTACT` section with no `EMAIL`, a file that is not a PDF, and a PDF with no text layer each throw `ResumeIngestError` whose `part` and message name the missing part. **Determinism:** ingesting the same bytes twice yields deep-equal models and identical module source, and the source contains no ISO timestamp. **Validation:** the model from the shipped PDF passes `validateResume()` with zero issues. | #16, #17 |
| `resume-drift.test.ts` | **The drift gate as a test.** Reads `public/cv/hamied-cv.pdf`, ingests it, renders the module source and asserts it is **byte-identical** to the committed `src/data/resume.ts`; a hand edit or a PDF change without a regeneration fails here. Asserts the committed file starts with the generated-file header. **Asserts the downloadable CV is byte-identical to the ingested PDF** (issue #17, criterion 3): it reads the bytes that were ingested and the bytes at `public/` + `resume.profile.cv.href` and asserts `servedBytes.equals(ingestedBytes)` — an explicit `Buffer.equals` comparison of the two files, not a path-identity assertion (§7.2.1). Asserts the shipped PDF is **text-based**: extraction yields ≥ 20 non-empty lines containing the profile name, the headline, all eight section headings and the contact email. Asserts `public/cv/hamied-cv.pdf` is the **only** PDF under `public/` and that `resume.profile.cv.href` resolves to it — one copy, no drift. Asserts the ingested model carries the **full** placeholder profile — 3 roles, 4 skill groups, 3 projects, 1 education entry, 3 certifications, 3 `ABOUT` paragraphs and 4 contact links — so the abbreviated example in §4.7 cannot be shipped as the real content. | #15, #16, #17 |
| `resume-acceptance.test.tsx` | **End to end.** Parses the committed PDF, generates the model, renders `<App resume={model} />` with `renderToStaticMarkup`, and asserts the rendered page contains the PDF's name, headline, every role and company, every skill group and its skills, every education qualification and institution, and the contact email. Also asserts the generated model deep-equals the committed `resume` export. | #17 |
| `resume-data.test.ts` | `validateResume(resume)` returns no issues: every experience entry has role, company, a valid `start`/`end` and ≥1 achievement; every project has a title and description; contact includes a valid email whose scheme matches its `kind`; `meta.siteUrl` is an absolute https origin; no filler strings. Also asserts the section order constant matches the required order. | #1, #3 |
| `sections.test.tsx` | Renders `<App resume={resume} />` and asserts all seven sections exist with their stable ids (`hero`, `about`, `experience`, `skills`, `projects`, `education`, `contact`), in document order, and that each renders content taken from `resume` (e.g. the first role's title and company appear). | #1, #3 |
| `data-driven.test.tsx` | **Adding or removing an entry changes the page with no code change.** Renders `<App />` with the real `resume`, counts the rendered items per section, then re-renders with a copy that has one extra experience entry, one extra project and one extra skill group: the new titles appear and each count is exactly one higher. Then renders with one entry removed: its title is gone and the count is one lower. No component is touched — only the data object passed in. | #1 |
| `nav-anchors.test.tsx` | **Every nav `href` matches a real section id.** For each link in `<nav aria-label="Sections">`: `href` starts with `#`, `document.getElementById(href.slice(1))` is non-null, and the link's text equals the label in `SECTIONS`. Also asserts the set of `<section id>` values in the DOM equals `{hero} ∪ SECTIONS.map(s => s.id)` — no dangling anchor and no unlinked section. | #1 |
| `contact-links.test.tsx` | Email link `href` starts with `mailto:` and matches the data; phone link starts with `tel:`; every external link has `target="_blank"` and `rel="noopener noreferrer"`; the CV download link is present in both the hero and the contact section. | #1, #3 |
| `theme-toggle.test.tsx` | Clicking the toggle flips `document.documentElement.dataset.theme`, writes `localStorage['hamied-portfolio:theme']`, and a fresh render with that stored value starts in the stored theme. With no stored value, the theme follows a mocked `matchMedia('(prefers-color-scheme: dark)')`. | #2, #3 |
| `document-meta.test.ts` | Reads `index.html` from disk and asserts it has a non-empty `<title>`, `<meta name="description">`, `og:title`, `og:description`, `og:image`, `og:url`, `og:type`, `og:image:alt`, `twitter:card`, `twitter:image` and `link[rel=canonical]`. Asserts each value equals `resolveDocumentMeta(resume)` — so `og:image` and `og:url` are **absolute** and derived from `meta.siteUrl` — and that `<html lang>` equals `meta.locale`. | #2, #3 |
| `accessibility.test.tsx` | Exactly one `<h1>`; heading levels never skip; landmarks `header`, `nav`, `main`, `footer` and one `<section>` per area exist; every `<img>` has an `alt` attribute; every interactive element is a `button` or an `a` with an `href`; the skip link is the first focusable element. | #2, #3 |
| `no-placeholder-text.test.tsx` | Renders `<App />` and asserts the text content contains none of `Lorem ipsum`, `TODO`, `TBD` (case-insensitive). | #1, #3 |
| `no-console-errors.test.tsx` | **No console errors and no failed network requests.** Spies on `console.error`, replaces `globalThis.fetch` with a `vi.fn()` that records calls and rejects, and replaces `globalThis.XMLHttpRequest` with a stub class that records every `open()`/`send()`. Renders `<App />`, toggles the theme, and clicks a nav link. Asserts `console.error` was called zero times, `fetch` was called zero times and no `XMLHttpRequest` was opened. Then walks the rendered DOM: every `img[src]`, `link[href]` and `a[href]` that is a site-relative path (`/…`) must exist as a file under `public/` — so a missing CV, favicon or OG image fails the suite instead of 404ing in production. | #2 |
| `contrast.test.ts` | Parses `src/styles/tokens.css` and, for both `:root[data-theme='light']` and `:root[data-theme='dark']`, computes the WCAG 2.1 contrast ratio for every pair in §6.2 and asserts it meets the documented minimum (4.5:1 for text pairs, 3:1 for `--color-border-strong` and `--color-focus`). Uses `tests/helpers/contrast.ts` (relative luminance + ratio). Fails if a token is missing, is not a `#rrggbb` literal, or drops below its threshold. | #2 |
| `responsive-css.test.ts` | Reads `src/styles/layout.css` and asserts the documented responsive rules are present: a `@media (min-width: 768px)` block, a `max-width: 72rem` container, and `overflow-wrap: anywhere`; and that no rule sets a fixed `width` in `px` on a text container. | #2 |
| `assets.test.ts` | `public/cv/hamied-cv.pdf` exists, is at least 1 KB, starts with `%PDF-` and ends with `%%EOF` — i.e. it is a valid PDF, not a stub. `public/og-image.png` exists and starts with the PNG signature. `public/favicon.svg` exists and contains `<svg`. | #2, #4 |
| `test-gate.test.ts` | Reads `scripts/test` and asserts it runs `npm run check:resume` **before** `npm run build`, runs lint, typecheck, the unit tests and the production build, verifies the built social preview image after the build, compares `dist/cv/hamied-cv.pdf` with `public/cv/hamied-cv.pdf` after the build, stops at the first failing step, and is the command CI runs. | #4, #15 |

Tests read the real `src/data/resume.ts`; they never use a fixture copy, so a broken data file fails
the suite. `data-driven.test.tsx` is the one exception, and it starts from the real data and derives
its modified copies from it. The parser tests build their input PDFs in memory with
`scripts/pdf-writer.ts` — no binary fixture is committed, so a fixture can never go stale or be
mistaken for the real resume.

#### 7.2.1 The byte-identity test (issue #17, criterion 3)

"the downloadable CV file is byte-identical to the ingested PDF" is asserted **in the test suite**,
with an explicit byte comparison, in `tests/resume-drift.test.ts`:

```ts
// tests/resume-drift.test.ts — first line: // @vitest-environment node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RESUME_PDF_PATH, ingestResumePdf } from '../scripts/build-resume.ts';

describe('the downloadable CV is the ingested PDF', () => {
  it('serves the very bytes that were ingested', async () => {
    // The bytes the ingestion pipeline reads.
    const ingestedBytes = readFileSync(resolve(process.cwd(), RESUME_PDF_PATH));

    // The model built from those bytes, and the path the page links to.
    const model = await ingestResumePdf(RESUME_PDF_PATH);
    const servedPath = resolve(process.cwd(), 'public', `.${model.profile.cv.href}`);

    // The bytes a visitor downloads: public/ + resume.profile.cv.href.
    const servedBytes = readFileSync(servedPath);

    // The path is the same file …
    expect(servedPath).toBe(resolve(process.cwd(), RESUME_PDF_PATH));

    // … and the bytes are identical. Buffer.equals compares the contents, so a
    // re-encoded, truncated or replaced PDF fails here even when the path matches.
    expect(servedBytes.equals(ingestedBytes)).toBe(true);
    expect(servedBytes.byteLength).toBe(ingestedBytes.byteLength);
  });
});
```

Why this shape:

- **`Buffer.equals`, not a path check.** `readFileSync` returns a `Buffer`, and
  `servedBytes.equals(ingestedBytes)` compares the contents byte for byte. The path assertion above
  it is a second, weaker check kept for its error message; on its own it would pass for a file that
  was re-encoded or truncated in place.
- **The served path is derived from the data, not hard-coded.** `public/` + `resume.profile.cv.href`
  is what the `<a href>` in the hero and the contact section points at, so the test follows the link
  the visitor actually clicks.
- **The ingested bytes are the ones the pipeline read.** `RESUME_PDF_PATH` is the same constant
  `ingestResumePdf()` reads, so the two sides of the comparison cannot be pointed at different
  files.
- **It runs in the Node environment** (`// @vitest-environment node`), like the other two files that
  load `pdfjs-dist`, so `readFileSync` and `Buffer` are the real Node ones.

The shell `cmp` steps in `scripts/test` (on `dist/cv/hamied-cv.pdf`, §7.1) and in `ci.yml` (on the
copy the container serves, §7.4) check the same property one stage further down the pipeline. They
are **additional** checks, not a substitute: the criterion is satisfied by the test above, which runs
in `npm run test:unit` and therefore in `bash scripts/test` and in CI.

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
- **The resume PDF is in the build context and is the one that ships.** `.dockerignore` does not
  exclude `public/`, so `public/cv/hamied-cv.pdf` is copied into the build stage; `npm run build`
  runs `prebuild` → `npm run build:resume`, which regenerates `src/data/resume.ts` from that PDF
  before Vite bundles it; and Vite copies `public/` verbatim into `dist/`, so the image serves
  exactly the PDF the content was built from at `/cv/hamied-cv.pdf`. The build fails if the PDF is
  missing or unparseable, because `build:resume` exits non-zero.
- **`pdfjs-dist` never reaches the runtime stage.** It is a `devDependency`, installed in the build
  stage by `npm ci` and left behind with the rest of the toolchain. The runtime stage copies only
  `dist/`.
- **`.dockerignore`** excludes `node_modules`, `dist`, `.git`, `.github`, `tests`, `docs`, `*.md`
  and `scripts/test` so the build context stays small and the image contains only the built site.
  `scripts/build-resume.ts`, `scripts/pdf-writer.ts` and `scripts/types/` stay in the context
  because `npm run build` needs them.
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

`ci.yml` already sets up Node from `.nvmrc`, caches the npm cache directory, runs `bash scripts/test`,
builds the image and waits for its `HEALTHCHECK`; those steps are unchanged. This design adds **one**
step to the workflow — the container CV check at the end of this section — and changes nothing else:

1. `docker build -t app:ci .` — fails the check if the production build, the resume ingestion or the
   image build breaks.
2. `docker run -d --name app app:ci` — starts the container with no port mapping.
3. Because the image declares a `HEALTHCHECK`, the workflow polls
   `docker inspect --format '{{.State.Health.Status}}' app` for up to 120 seconds and passes when it
   reports `healthy`. The health check hits `/` inside the container, so a `200` on `/` is what
   makes the container healthy.
4. On failure it prints `docker logs app` and exits non-zero.

Two further checks run against the running container, because both files are produced during the
image build and the only way to know the image serves them is to ask it. The first is already in
`ci.yml`; the second is the one step this design adds:

- **The social preview image** (already in `ci.yml`) — `docker exec … wget -q -O -
  http://127.0.0.1:8080/og-image.png` is written to a file and validated as a complete 1200×630 PNG
  (signature, IHDR size, IEND).
- **The resume PDF** (new) — `docker exec … wget -q -O - http://127.0.0.1:8080/cv/hamied-cv.pdf` is
  compared with the repository's `public/cv/hamied-cv.pdf` using `cmp`. A non-zero exit fails the
  check, which proves the image serves the very PDF the content was built from (issue #15).

```yaml
      - name: Check the CV in the container
        if: hashFiles('Dockerfile') != ''
        shell: bash
        run: |
          set -euo pipefail
          docker rm -f cv-check >/dev/null 2>&1 || true
          docker run -d --name cv-check app:ci
          for i in $(seq 1 60); do
            if [ "$(docker inspect --format '{{.State.Health.Status}}' cv-check)" = "healthy" ]; then break; fi
            if [ "$(docker inspect --format '{{.State.Running}}' cv-check)" != "true" ]; then break; fi
            sleep 2
          done
          docker exec cv-check wget -q -O - http://127.0.0.1:8080/cv/hamied-cv.pdf > /tmp/cv.pdf
          cmp /tmp/cv.pdf public/cv/hamied-cv.pdf
          echo "The container serves the resume PDF byte for byte"
```

### 7.5 Release (CD)

`.github/workflows/cd.yml` runs on a published release (and on manual dispatch). Issue #3 requires
that **all tests pass in the release pipeline**, so `cd.yml` runs the test gate before it publishes
anything:

```yaml
      - uses: actions/setup-node@v4
        with:
          node-version-file: .nvmrc

      - name: Tests
        run: bash scripts/test
```

Why exactly this:

- **`bash scripts/test` is the same gate CI runs** — the resume drift gate, lint, typecheck, all
  unit tests, the production build and the post-build asset checks. There is no second, weaker test
  command for releases.
- **It runs unconditionally** (no `if:`), unlike the image steps: the tests must pass for every
  release, whether or not the product ships as a container.
- **It runs before the login, build and push steps**, and `scripts/test` exits non-zero on the first
  failure (`set -euo pipefail`), so a failing test stops the job before any image is built or
  pushed. A release can never publish an image whose tests fail, and it can never publish an image
  whose content disagrees with the resume PDF.
- **The npm cache** gives the release job the same dependency caching as CI (issue #4's "the
  pipeline caches dependencies" applies to both workflows). `scripts/test` runs `npm ci` itself, so
  the cache is what keeps the release run fast.

The rest of `cd.yml` is unchanged: it logs in to GHCR, builds the image, pushes
`ghcr.io/nextcompanyai/hamied-portfolio:<release-tag>` and `:latest`, and runs the same
health-check and asset verification against the published image. The `No container image to publish`
step stays for the case where no `Dockerfile` exists.

### 7.6 Running locally

```bash
# 1. Install dependencies (Node 22 — see .nvmrc)
npm ci

# 2. Develop with hot reload (regenerates src/data/resume.ts from the PDF first)
npm run dev            # http://localhost:5173

# 3. Regenerate the content after editing the resume PDF
npm run build:resume

# 4. Check that the committed content still matches the PDF
npm run check:resume

# 5. Run the full gate (drift check + lint + typecheck + tests + build + asset checks)
bash scripts/test

# 6. Check the production build locally
npm run build && npm run preview   # http://localhost:4173

# 7. Build and run the container
docker build -t hamied-portfolio:local .
docker run --rm -p 8080:8080 hamied-portfolio:local   # http://localhost:8080
```

### 7.7 Updating the content

**Replacing the resume PDF is the only content change needed.**

1. Put the new resume PDF at `public/cv/hamied-cv.pdf`. It must be a **text-based** PDF whose text
   follows the contract in §4.7 — the same file is what visitors download, so there is nothing else
   to copy.
2. Run `npm run build:resume`. It rewrites `src/data/resume.ts` and prints a summary of what it
   found. If a required part is missing it exits non-zero and names the part; the committed file is
   left untouched.
3. If the name or the headline changed, update the matching tags in `index.html` —
   `tests/document-meta.test.ts` fails and names the tags that drifted. `meta.title`,
   `meta.description`, `meta.ogImage`, `meta.ogImageAlt`, `meta.siteUrl` and `meta.locale` live in
   `src/data/site.ts`.
4. Set `meta.contentStatus` to `"final"` in `src/data/site.ts` to remove the placeholder notice.
5. Delete `scripts/generate-placeholder-resume-pdf.ts` and the `generate:resume-pdf` script — the
   placeholder bootstrap is no longer needed once the real PDF is in place.
6. Run `bash scripts/test`.

No component or style change is needed for any of these. If the PDF changes but
`src/data/resume.ts` is not regenerated, `bash scripts/test` fails at the drift gate with the first
differing line, and CI fails the pull request.

### 7.8 README contract

The README is the entry point for anyone who clones the repository, and issue #4 requires it to
document the workflow **itself** — a link to this document is not sufficient. `README.md` must
contain, inline, with the real commands:

| Section | Must contain |
| --- | --- |
| Requirements | Node 22 (see `.nvmrc`); Docker, optional, for the container. |
| Run locally | `npm ci` and `npm run dev`, with the URL it serves on (`http://localhost:5173`). |
| Tests | `bash scripts/test`, and one sentence saying it runs the resume drift check, lint, typecheck, the unit tests, the production build and the post-build asset checks. |
| Build and run the container | `docker build -t hamied-portfolio:local .` and `docker run --rm -p 8080:8080 hamied-portfolio:local`, with the URL (`http://localhost:8080`) and the port number stated. |
| Updating the content | That the resume PDF lives at `public/cv/hamied-cv.pdf` and is the single source of truth; that `npm run build:resume` regenerates `src/data/resume.ts` from it; that replacing the PDF is the only content change needed; and that `bash scripts/test` fails when the committed data and the PDF disagree. |

A link to `docs/architecture.md` for the full design may be added **in addition** to these sections,
never instead of them. The README must not describe the pipeline in terms of internal process; it
documents how to build, test and run the product.

---

## 8. How the backlog is satisfied

### Issue #1 — Portfolio content sections rendered from a single data source

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| Single page with Hero, About, Experience, Skills, Projects, Education & Certifications, Contact in that order | `App.tsx` renders the seven sections in a fixed order (§5.1); `SECTIONS` encodes the anchors and nav order (§5.2). |
| All resume content in one structured data file | `src/data/resume.ts`, typed by `src/types/resume.ts` and generated from the resume PDF (§4, §4.8). Components receive data as props and contain no resume text. |
| Adding/removing an entry changes the page with no code change | Every list section maps over its array; sections always render their heading, so anchors stay stable and an empty array simply renders no items (§5.3). `App` takes the resume as a prop, so `data-driven.test.tsx` renders it with an entry added and with an entry removed and asserts the page changes accordingly (§7.2). |
| Contact exposes email, phone, LinkedIn, GitHub as working links | `resume.contact: ContactLink[]` with a closed `ContactKind` union driving icon, scheme and validation; `mailto:`/`tel:` for email/phone, `target="_blank" rel="noopener noreferrer"` for external (§4.1, §5.3). The links come from the `CONTACT` section of the PDF (§4.7). |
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
| Data source well-formed (role/company/period/achievement, project title+description, valid email) | `validateResume` in `src/data/validate.ts`, exercised by `resume-data.test.ts` and by the ingestion script itself (§4.3, §4.9, §7.2). Dates are ISO months with no free-text `period` field, so the check is exact (§4.1, §4.5). |
| Contact links use `mailto:`/`tel:`; external links carry `rel="noopener noreferrer"` | `contact-links.test.tsx` (§7.2). |
| Theme toggle switches and persists | `theme-toggle.test.tsx` (§7.2). |
| `<title>`, meta description, Open Graph tags | `document-meta.test.ts` (§7.2). |
| No "Lorem ipsum", "TODO", "TBD" in rendered output | `no-placeholder-text.test.tsx` plus the same check inside `validateResume` (§7.2). |
| All tests pass on `main` and in the release pipeline | `scripts/test` is the gate for `ci.yml` (PRs and `main`) **and** for `cd.yml`, which runs `bash scripts/test` before it logs in to GHCR or builds the image (§7.1, §7.5). |

### Issue #4 — CI/CD pipeline and container image

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| CI installs deps, lints, tests and builds on PRs and `main` | `scripts/test` performs all of those steps; `ci.yml` runs it on `pull_request` and on pushes to `main` (§7.1). |
| CI fails on lint errors, test failures or a broken build | `set -euo pipefail` in `scripts/test`; each step exits non-zero on failure (§7.1). |
| `Dockerfile` builds the site and serves it from a minimal web server on a documented port | Multi-stage build → `nginxinc/nginx-unprivileged:1.27-alpine`, port **8080** (§7.3). |
| Image builds in CI and `/` responds 200 | `ci.yml` builds the image, runs it and waits for the `HEALTHCHECK`, which requests `/` (§7.3, §7.4). |
| Image published to GHCR on release, tagged with the release version | `cd.yml` pushes `:<release-tag>` and `:latest` to `ghcr.io/nextcompanyai/hamied-portfolio`, **after** `bash scripts/test` has passed (§7.5). |
| Pipeline caches dependencies | `actions/setup-node@v4` plus an explicit `actions/cache@v4` on `~/.npm` in **both** `ci.yml` and `cd.yml` (§7.1, §7.5); the Dockerfile copies `package*.json` before the source so the dependency layer is cached between builds. |
| README documents local run, tests and container | The README itself must contain the local-run, test and container build/run commands inline, per the contract in §7.8 — a link to this document is not sufficient. |

### Issue #15 — Gate CI and the container build on the resume PDF

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| `bash scripts/test` regenerates the resume data from the PDF and fails when the committed data differs | `npm run check:resume` is the first step after `npm ci` in `scripts/test`; it regenerates the module source from the PDF and compares it byte for byte with the committed `src/data/resume.ts`, printing the first differing line and exiting 1 (§4.9, §7.1). `tests/resume-drift.test.ts` asserts the same thing inside the unit test run (§7.2). |
| CI runs that gate on every pull request and on `main`; a PR that changes the PDF without regenerating the data fails | `ci.yml` runs `bash scripts/test` on `pull_request` and on pushes to `main`; the drift gate is inside it (§7.1). |
| The Docker build context contains the resume PDF and the built image serves that same PDF at `/cv/hamied-cv.pdf` | `.dockerignore` keeps `public/` in the context; `prebuild` regenerates the content from that PDF during the image build; Vite copies `public/` verbatim into `dist/`; and `ci.yml` fetches `/cv/hamied-cv.pdf` from the running container and `cmp`s it against the repository file (§7.3, §7.4). |
| The README documents where the resume PDF lives, the command that regenerates the content, and that replacing the PDF is the only content change needed | The README contract in §7.8 makes all three mandatory, inline. |
| No pipeline step bypasses or skips the check | `scripts/test` is the only test entry point in `ci.yml` and `cd.yml`; the drift gate has no opt-out flag or environment variable, and it runs before `npm run build`, which is the only step that could otherwise repair the drift (§7.1). |

### Issue #16 — Build the portfolio content from the resume PDF

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| The resume PDF is the single source of truth and lives at a documented path | `public/cv/hamied-cv.pdf`, exported as `RESUME_PDF_PATH` and documented in §4.7. |
| A build-time script (`npm run build:resume`) reads that PDF and generates the typed resume data | `scripts/build-resume.ts` (§4.9) writes `src/data/resume.ts` typed by `src/types/resume.ts` (§4.8). |
| The generated data passes `validateResume()` with zero issues | The script calls `validateResume()` before writing and exits non-zero on any issue (§4.9); `tests/resume-ingest.test.ts` asserts zero issues for the shipped PDF (§7.2). |
| The site renders the generated content; no resume prose is hand-written in any other file | `src/data/resume.ts` is the only module with resume prose; `src/data/site.ts` holds only site metadata and two UI labels (§4.6). |
| Running the script twice on the same PDF produces byte-identical output | No timestamps, no random ids, fixed key order, a fixed serialiser (§4.8); asserted by `tests/resume-ingest.test.ts` (§7.2). |
| If the PDF is missing, unreadable, or a required part cannot be extracted, the script exits non-zero with a message naming the missing part; it never silently falls back to stale data | The failure table in §4.9.1; the new source is built and validated in memory and written only on success, so a failure leaves the committed file untouched. |
| The PDF served for download at `/cv/hamied-cv.pdf` is the same file that was ingested — one copy, no drift | The ingestion path *is* the served path: `public/cv/hamied-cv.pdf` is copied verbatim into `dist/` by Vite, and `profile.cv.href` is derived from the ingestion path (§4.7). `tests/resume-drift.test.ts` asserts it is the only PDF under `public/` and compares the bytes at `public/` + `resume.profile.cv.href` with the ingested bytes using `Buffer.equals` (§7.2.1); `scripts/test` `cmp`s `dist/cv/hamied-cv.pdf` against it after the build (§7.1). |
| Unit tests cover the parser: a fixture PDF produces the expected model; a PDF missing a required part produces a clear error | `tests/resume-ingest.test.ts` builds its fixture PDFs in memory with `scripts/pdf-writer.ts` and asserts both (§7.2). |
| `bash scripts/test` passes | The gate in §7.1. |

### Issue #17 — Acceptance tests: the portfolio is built from the resume PDF

| Acceptance criterion | How the design satisfies it |
| --- | --- |
| A test parses the committed resume PDF, generates the model, renders `<App />` and asserts the rendered page contains the PDF's name, headline, every role and company, the skill groups, the education entries and the contact email | `tests/resume-acceptance.test.tsx` does exactly that in one test: ingest → model → `renderToStaticMarkup(<App resume={model} />)` → assert on the rendered text (§7.2). |
| A test asserts the committed resume data equals the output of ingesting the committed PDF | `tests/resume-drift.test.ts` compares the rendered module source with the committed `src/data/resume.ts` byte for byte, and `tests/resume-acceptance.test.tsx` deep-equals the two models (§7.2). |
| A test asserts the downloadable CV file is byte-identical to the ingested PDF | `tests/resume-drift.test.ts` reads the bytes that were ingested and the bytes at `public/` + `resume.profile.cv.href` and asserts `servedBytes.equals(ingestedBytes)` — an explicit `Buffer.equals` byte comparison inside the test suite, not only a path-identity assertion (§7.2.1). The shell `cmp` steps in `scripts/test` (on `dist/cv/hamied-cv.pdf`, §7.1) and in `ci.yml` (on the copy the container serves, §7.4) check the same property one stage further down the pipeline and are additional, not a substitute. |
| A test asserts that ingesting a PDF missing a required part fails with a clear error | `tests/resume-ingest.test.ts` covers a missing section, a missing field, a missing email, a non-PDF file and a PDF with no text layer, asserting `ResumeIngestError.part` and the message (§7.2). |
| All tests live under `tests/` and pass under `bash scripts/test` in CI | §7.1, §7.2. |

---

## 9. Implementation order

1. **Scaffold and the test gate first** — `package.json`, `package-lock.json`, `tsconfig.json`,
   `vite.config.ts`, `eslint.config.js`, `.nvmrc`, `index.html`, `scripts/test`, and the Node setup
   step in `ci.yml`. **`scripts/test` must be in this first pull request**: until it exists, `ci.yml`
   prints `No scripts/test yet` and passes, so the `ci` check gates nothing (§7.1). Confirm
   `bash scripts/test` runs green on an empty app.
2. **Content model** — `src/types/resume.ts`, `src/data/format.ts`, `src/data/meta.ts`,
   `src/data/validate.ts`, `src/sections.ts`, `tests/resume-data.test.ts`,
   `tests/document-meta.test.ts`.
3. **Presentation** — `src/styles/*`, `src/App.tsx`, `src/components/**`, `src/theme/useTheme.ts`
   (including the `typeof document === 'undefined'` guard in `documentTheme()`, §6.1).
4. **Tests** — the remaining files in `tests/`, including `data-driven.test.tsx`,
   `nav-anchors.test.tsx`, `no-console-errors.test.tsx`, `contrast.test.ts`,
   `responsive-css.test.ts` and `assets.test.ts`.
5. **Container and release pipeline** — `Dockerfile`, `docker/nginx.conf`,
   `docker/security-headers.conf`, `.dockerignore`, and the `Tests` step in `cd.yml` (§7.5).
6. **README** — the sections required by §7.8.
7. **Resume ingestion (issues #15–#17)** — in this order, because each step depends on the previous
   one:
   1. `scripts/pdf-writer.ts` — the deterministic PDF writer, plus its unit tests.
   2. `scripts/generate-placeholder-resume-pdf.ts` — write the placeholder PDF to
      `public/cv/hamied-cv.pdf` and commit it (§4.10). **This replaces the hand-written PDF that is
      on `main` today**, whose text does not follow the §4.7 grammar: run
      `npm run generate:resume-pdf -- --force` and commit the result. `npm run check:resume` cannot
      pass until this has been done. From this point the PDF is the source of truth.
   3. `src/data/site.ts` — move the site metadata out of `src/data/resume.ts` (§4.6).
   4. `tsconfig.json` `allowImportingTsExtensions` and the explicit `.ts` specifiers in
      `src/data/validate.ts` and `src/data/site.ts` (§7.1).
   5. `scripts/types/pdfjs-dist-legacy.d.ts` and the `pdfjs-dist` devDependency (§2.1.1).
   6. `scripts/build-resume.ts` — extraction, parsing, validation, rendering, `--check` (§4.9).
   7. Run `npm run build:resume` and commit the generated `src/data/resume.ts` (§4.8). Confirm
      `bash scripts/test` is green: every existing test must still pass against the generated file.
   8. `npm run check:resume` in `scripts/test`, before `npm run build`, plus the `cmp` of
      `dist/cv/hamied-cv.pdf` after the build (§7.1); `predev`/`prebuild` gain `build:resume`.
   9. `tests/setup.ts` gains the `typeof document !== 'undefined'` guard (§7.2), then
      `tests/resume-ingest.test.ts`, `tests/resume-drift.test.ts` (including the `Buffer.equals`
      byte-identity test, §7.2.1), `tests/resume-acceptance.test.tsx`, and the new assertions in
      `tests/test-gate.test.ts`.
   10. The container CV check in `ci.yml` (§7.4) and the README updates required by §7.8.
