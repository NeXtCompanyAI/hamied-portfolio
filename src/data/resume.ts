import type { Resume } from '../types/resume';

/**
 * THE single content source for the site.
 *
 * Everything a visitor reads comes from this object: no component contains
 * resume prose. To publish the real resume, replace the values below and drop
 * the real PDF at `public/cv/hamied-cv.pdf`, then set
 * `meta.contentStatus` to "final" to remove the placeholder notice.
 *
 * If `meta.title`, `meta.description`, `meta.ogImage`, `meta.ogImageAlt`,
 * `meta.siteUrl` or `meta.locale` change, update the matching tags in
 * `index.html` as well — `tests/document-meta.test.ts` keeps the two in sync.
 */
export const resume: Resume = {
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

  profile: {
    name: 'Hamied Rahman',
    headline: 'Senior Frontend Engineer',
    location: 'London, United Kingdom',
    availability: 'Open to senior frontend and design-systems roles.',
    primaryCta: { label: 'Get in touch', href: '#contact' },
    cv: {
      label: 'Download CV',
      href: '/cv/hamied-cv.pdf',
      fileName: 'Hamied-Rahman-CV.pdf',
    },
  },

  about: [
    'I am a senior frontend engineer with nine years of experience building accessible, high-performance web applications. I work mostly in TypeScript and React, and I care as much about the people using a product as about the code behind it.',
    'Over the last few years I have led design-system work, introduced automated accessibility and visual-regression testing, and helped teams ship faster by making the frontend build smaller and more predictable.',
    'Outside of work I maintain a small open-source component library and write about testing frontend code without a browser.',
  ],

  experience: [
    {
      id: 'northwind-digital',
      role: 'Senior Frontend Engineer',
      company: 'Northwind Digital',
      companyUrl: 'https://www.northwind-digital.example',
      location: 'London, United Kingdom',
      start: '2021-03',
      end: null,
      achievements: [
        'Led the migration of a legacy dashboard to React and TypeScript, cutting time to interactive by 42%.',
        'Designed and shipped a shared component library now used by six product teams.',
        'Introduced automated accessibility checks into the release pipeline, taking WCAG 2.1 AA issues to zero on the four highest-traffic pages.',
      ],
      tech: ['React', 'TypeScript', 'Vite', 'Vitest', 'Storybook'],
    },
    {
      id: 'bluebird-labs',
      role: 'Frontend Engineer',
      company: 'Bluebird Labs',
      companyUrl: 'https://www.bluebird-labs.example',
      location: 'Manchester, United Kingdom',
      start: '2018-06',
      end: '2021-02',
      achievements: [
        'Delivered a checkout rewrite that raised conversion by 11% and reduced the bundle size by a third.',
        'Built the team’s first end-to-end test suite, cutting release regressions by half.',
        'Mentored two junior engineers through their first production releases.',
      ],
      tech: ['React', 'JavaScript', 'Node.js', 'Cypress'],
    },
    {
      id: 'kestrel-studio',
      role: 'Web Developer',
      company: 'Kestrel Studio',
      location: 'Leeds, United Kingdom',
      start: '2015-09',
      end: '2018-05',
      achievements: [
        'Built responsive marketing sites for twelve clients, all scoring above 90 on Lighthouse accessibility.',
        'Replaced a jQuery plugin stack with a small vanilla JavaScript toolkit, halving page weight.',
      ],
      tech: ['HTML', 'CSS', 'JavaScript', 'PHP'],
    },
  ],

  skills: [
    {
      id: 'languages',
      category: 'Languages',
      skills: ['TypeScript', 'JavaScript', 'HTML', 'CSS', 'SQL'],
    },
    {
      id: 'frameworks',
      category: 'Frameworks & Libraries',
      skills: ['React', 'Vue', 'React Native', 'Node.js'],
    },
    {
      id: 'testing',
      category: 'Testing',
      skills: ['Vitest', 'Testing Library', 'Playwright', 'Jest'],
    },
    {
      id: 'tooling',
      category: 'Tooling & Platforms',
      skills: ['Vite', 'Docker', 'GitHub Actions', 'Figma', 'Git'],
    },
  ],

  projects: [
    {
      id: 'a11y-lens',
      title: 'a11y-lens',
      description:
        'A command-line tool that audits a built site for WCAG 2.1 AA contrast and landmark issues and prints a readable report.',
      url: 'https://a11y-lens.example',
      repoUrl: 'https://github.com/hamied/a11y-lens',
      tags: ['TypeScript', 'Node.js', 'CLI'],
      year: '2024',
    },
    {
      id: 'token-contrast',
      title: 'token-contrast',
      description:
        'A small library that parses CSS custom properties and computes WCAG contrast ratios, so design tokens can be tested in CI.',
      repoUrl: 'https://github.com/hamied/token-contrast',
      tags: ['TypeScript', 'CSS', 'Testing'],
      year: '2023',
    },
    {
      id: 'portfolio-kit',
      title: 'Portfolio Kit',
      description:
        'A static portfolio starter with a typed content model, light and dark themes and a single test command.',
      url: 'https://portfolio-kit.example',
      repoUrl: 'https://github.com/hamied/portfolio-kit',
      tags: ['React', 'Vite', 'TypeScript'],
      year: '2022',
    },
  ],

  education: [
    {
      id: 'bsc-computer-science',
      qualification: 'BSc Computer Science',
      institution: 'University of Manchester',
      location: 'Manchester, United Kingdom',
      start: '2012-09',
      end: '2015-06',
      details: 'First class honours. Final-year project on accessible form design.',
    },
  ],

  certifications: [
    {
      id: 'aws-developer-associate',
      name: 'AWS Certified Developer – Associate',
      issuer: 'Amazon Web Services',
      date: '2023-06',
      url: 'https://aws.amazon.com/certification/',
      credentialId: 'AWS-DVA-2023-0417',
    },
    {
      id: 'cpacc',
      name: 'Certified Professional in Accessibility Core Competencies',
      issuer: 'International Association of Accessibility Professionals',
      date: '2022-09',
      credentialId: 'CPACC-2022-1194',
    },
    {
      id: 'psm-i',
      name: 'Professional Scrum Master I',
      issuer: 'Scrum.org',
      date: '2021-02',
      url: 'https://www.scrum.org/professional-scrum-certifications',
      credentialId: 'PSM-I-2021-8823',
    },
  ],

  contact: [
    {
      kind: 'email',
      label: 'Email',
      value: 'hamied@example.com',
      href: 'mailto:hamied@example.com',
      external: false,
    },
    {
      kind: 'phone',
      label: 'Phone',
      value: '+44 20 7946 0958',
      href: 'tel:+442079460958',
      external: false,
    },
    {
      kind: 'linkedin',
      label: 'LinkedIn',
      value: 'linkedin.com/in/hamied',
      href: 'https://www.linkedin.com/in/hamied',
      external: true,
    },
    {
      kind: 'github',
      label: 'GitHub',
      value: 'github.com/hamied',
      href: 'https://github.com/hamied',
      external: true,
    },
  ],
};

export default resume;
