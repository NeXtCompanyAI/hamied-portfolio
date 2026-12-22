import { HERO_ID, SECTIONS } from '../sections';
import { ThemeToggle } from './ThemeToggle';

/** Brand link, the section navigation and the theme toggle. */
export function Header({ name }: { name: string }) {
  return (
    <header className="site-header">
      <div className="container site-header__inner">
        <a className="brand" href={`#${HERO_ID}`}>
          {name}
        </a>
        <nav aria-label="Sections" className="site-nav">
          <ul className="site-nav__list">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a href={`#${section.id}`}>{section.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <ThemeToggle />
      </div>
    </header>
  );
}
