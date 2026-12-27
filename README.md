# hamied-portfolio

A single-page personal portfolio for Hamied, built from his resume: a Hero, About, Experience,
Skills, Projects, Education & Certifications and Contact section, a light/dark theme toggle and a
downloadable CV. The site is fully static — there is no backend, no database and no router.

## Requirements

- **Node.js 22** (see `.nvmrc`). `package.json` requires Node `>=20`.
- **Docker**, optional — only needed to build and run the container image.

## Run locally

```bash
npm ci
npm run dev
```

The dev server serves the site on <http://localhost:5173> with hot reload.

To check the production build instead:

```bash
npm run build
npm run preview
```

That serves the built `dist/` folder on <http://localhost:4173>.

## Tests

```bash
bash scripts/test
```

This is the single gate: it installs dependencies, generates the build-time assets, runs ESLint,
type-checks with `tsc --noEmit`, runs every unit test under `tests/` with Vitest, builds the
production bundle and verifies the social preview image in that bundle. It exits non-zero as soon
as any step fails.

The individual steps are also available on their own:

```bash
npm run generate:og
npm run lint
npm run typecheck
npm run test:unit
npm run build
npm run verify:og
```

## Build and run the container

```bash
docker build -t hamied-portfolio:local .
docker run --rm -p 8080:8080 hamied-portfolio:local
```

The container serves the built site on **port 8080** — open <http://localhost:8080>. The image is a
multi-stage build: Node builds the static bundle, and a minimal unprivileged nginx image serves it.
It declares a `HEALTHCHECK` that requests `/`, so `docker ps` reports the container as healthy once
the site is being served.

## Generated assets

The social preview image `public/og-image.png` (1200×630) is **generated at build time and is not
committed**. `scripts/generate-og-image.ts` writes it, and `npm run generate:og` runs automatically
before `npm run dev`, `npm run build` and the tests, so the file always exists when it is needed. It
is listed in `.gitignore`, which keeps the working tree clean after a build.

The generator is self-healing. It writes a fresh image when `public/og-image.png` is missing **or**
is not a complete 1200×630 PNG — wrong signature, wrong width or height, truncated or byte-damaged,
which is what a PNG written through a text path looks like — and keeps a valid file untouched. So a
corrupt image can never survive a build, while real artwork dropped in at that path does: a valid
PNG is never overwritten.

`npm run verify:og` checks the built `dist/og-image.png` and exits non-zero when it is missing or is
not a complete 1200×630 PNG. `bash scripts/test` runs it after the build, so a broken social preview
fails the gate instead of being published.

When you have a real social image, replace the generated one: commit your own `public/og-image.png`
(remove it from `.gitignore`) — a valid PNG is kept as it is by every build.

## Updating the content

All resume content lives in **`src/data/resume.ts`**, typed by `src/types/resume.ts`. No component
contains resume text, so editing that one file changes the page — adding or removing an experience
entry, project, skill group, education entry, certification or contact link needs no code change.

- **CV download:** replace `public/cv/hamied-cv.pdf` with the real CV. It must be a valid PDF.
- **Social preview image:** generated at build time — see [Generated assets](#generated-assets).
- **Page title, description and Open Graph tags:** these are static in `index.html` so link previews
  can read them. If you change `meta.title`, `meta.description`, `meta.ogImage`, `meta.ogImageAlt`,
  `meta.siteUrl` or `meta.locale` in `src/data/resume.ts`, update the matching tags in `index.html`
  too — `tests/document-meta.test.ts` fails if the two drift apart.
- **Placeholder notice:** the shipped profile is placeholder content, marked by
  `meta.contentStatus: "placeholder"`, which renders a notice at the top of the page. Set it to
  `"final"` once the real resume is in place to remove the notice.

After any content change, run `bash scripts/test`.

## Design

The full design — stack, folder layout, content model, theming and accessibility rules, and how the
product is built, tested and shipped — is in [docs/architecture.md](docs/architecture.md).
