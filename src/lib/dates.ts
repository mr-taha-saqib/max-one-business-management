/** Calendar dates are plain "yyyy-mm-dd" strings in local time, so they never shift across time zones. */

export function toISODate(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export const today = () => toISODate(new Date());

export function parseISODate(s: string): Date {
  const [y = 1970, m = 1, d = 1] = s.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, n: number): string {
  const d = parseISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86_400_000);
}

/** Monday of the week that contains the date. */
export function weekStart(s: string): string {
  return addDays(s, -((parseISODate(s).getDay() + 6) % 7));
}

/** Last `count` months as "yyyy-mm", oldest first. */
export function lastMonths(count: number, ref: string): string[] {
  const d = parseISODate(ref);
  return Array.from({ length: count }, (_, i) =>
    toISODate(new Date(d.getFullYear(), d.getMonth() - (count - 1 - i), 1)).slice(0, 7),
  );
}
