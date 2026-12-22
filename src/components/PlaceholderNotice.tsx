import type { ResumeMeta } from '../types/resume';

/**
 * Shown while the shipped profile is not the client's real resume.
 * Setting `meta.contentStatus` to "final" removes it.
 */
export function PlaceholderNotice({ status }: { status: ResumeMeta['contentStatus'] }) {
  if (status !== 'placeholder') {
    return null;
  }

  return (
    <p role="note" className="placeholder-notice">
      This page currently shows a placeholder profile. The final resume content will replace it.
    </p>
  );
}
