// Numbers and dates as the page prints them.
//
// The browser's own formatters are thorough and slow to wake: building one costs
// a slow phone a tenth of a second. Grouping thousands needs none, and the date
// formatter is built only when a date is first shown.

/** 23206 -> "23,206". */
export function group(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export const plural = (n: number, one: string, many = one + 's'): string => `${group(n)} ${n === 1 ? one : many}`;

let dateFormat: Intl.DateTimeFormat | undefined;
export function formatDate(d: Date): string {
  dateFormat ??= new Intl.DateTimeFormat('en', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return dateFormat.format(d);
}
