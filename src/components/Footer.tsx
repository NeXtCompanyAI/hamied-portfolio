import { formatMonth } from '../data/format';

/** Copyright line and the date the content was last edited. */
export function Footer({ name, lastUpdated }: { name: string; lastUpdated: string }) {
  return (
    <footer className="site-footer">
      <div className="container site-footer__inner">
        <p>
          © {new Date().getFullYear()} {name}. All rights reserved.
        </p>
        <p className="site-footer__meta">Last updated {formatMonth(lastUpdated.slice(0, 7))}</p>
      </div>
    </footer>
  );
}
