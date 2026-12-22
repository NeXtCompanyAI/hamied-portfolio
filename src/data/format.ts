/**
 * The only place a date is turned into text.
 *
 * The month table is hard-coded rather than using `Intl.DateTimeFormat`, so the
 * rendered output is identical on every machine and in CI regardless of the
 * runner's locale.
 */

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** "2021-03" → "Mar 2021". */
export function formatMonth(isoMonth: string): string {
  const parts = isoMonth.split('-');
  const year = parts[0];
  const month = parts[1];
  const name = month === undefined ? undefined : MONTHS[Number(month) - 1];
  if (!year || !name) {
    return isoMonth;
  }
  return `${name} ${year}`;
}

/** ("2021-03", null) → "Mar 2021 — Present". */
export function formatPeriod(start: string, end: string | null): string {
  return `${formatMonth(start)} — ${end === null ? 'Present' : formatMonth(end)}`;
}
