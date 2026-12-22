import type { Resume } from './types/resume';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { PlaceholderNotice } from './components/PlaceholderNotice';
import { About } from './components/sections/About';
import { Contact } from './components/sections/Contact';
import { Education } from './components/sections/Education';
import { Experience } from './components/sections/Experience';
import { Hero } from './components/sections/Hero';
import { Projects } from './components/sections/Projects';
import { Skills } from './components/sections/Skills';

/**
 * The document shell: skip link, placeholder notice, header, the seven content
 * sections in their fixed order, and the footer.
 *
 * The whole resume arrives as a prop so the page is a pure function of the data
 * file — nothing here knows what the content says.
 */
export function App({ resume }: { resume: Resume }) {
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <PlaceholderNotice status={resume.meta.contentStatus} />
      <Header name={resume.profile.name} />
      <main id="main">
        <Hero profile={resume.profile} />
        <About paragraphs={resume.about} />
        <Experience items={resume.experience} />
        <Skills groups={resume.skills} />
        <Projects items={resume.projects} />
        <Education education={resume.education} certifications={resume.certifications} />
        <Contact links={resume.contact} cv={resume.profile.cv} />
      </main>
      <Footer name={resume.profile.name} lastUpdated={resume.meta.lastUpdated} />
    </>
  );
}

export default App;
