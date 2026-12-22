/**
 * The single source of section ids, order and navigation labels.
 *
 * `Header` builds its navigation from SECTIONS and every section renders
 * `<section id={id}>` from the same constant, so the navigation and the anchors
 * cannot drift apart.
 */

export const HERO_ID = 'hero';

export const SECTIONS = [
  { id: 'about', label: 'About' },
  { id: 'experience', label: 'Experience' },
  { id: 'skills', label: 'Skills' },
  { id: 'projects', label: 'Projects' },
  { id: 'education', label: 'Education' },
  { id: 'contact', label: 'Contact' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];
