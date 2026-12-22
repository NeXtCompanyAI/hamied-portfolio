import type { ReactNode } from 'react';

/**
 * Shared section wrapper: `<section id>` labelled by its own `<h2>`.
 *
 * Every section renders its heading even when its data array is empty, so the
 * navigation anchors never dangle.
 */
export function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="section">
      <h2 id={`${id}-heading`} className="section__title">
        {title}
      </h2>
      {children}
    </section>
  );
}
