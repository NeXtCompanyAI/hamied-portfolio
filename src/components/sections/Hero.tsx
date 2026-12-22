import { HERO_ID } from '../../sections';
import type { Profile } from '../../types/resume';

/** Name, headline, location, the primary call to action and the CV download. */
export function Hero({ profile }: { profile: Profile }) {
  return (
    <section id={HERO_ID} aria-labelledby="hero-heading" className="section hero">
      <div className="hero__body">
        <h1 id="hero-heading" className="hero__name">
          {profile.name}
        </h1>
        <p className="hero__headline">{profile.headline}</p>
        <p className="hero__location">{profile.location}</p>
        {profile.availability ? <p className="hero__availability">{profile.availability}</p> : null}
        <div className="hero__actions">
          <a className="button button--primary" href={profile.primaryCta.href}>
            {profile.primaryCta.label}
          </a>
          <a className="button" href={profile.cv.href} download={profile.cv.fileName}>
            {profile.cv.label}
          </a>
        </div>
      </div>
      {profile.photo ? (
        <img
          className="hero__photo"
          src={profile.photo.src}
          alt={profile.photo.alt}
          width={320}
          height={320}
        />
      ) : null}
    </section>
  );
}
