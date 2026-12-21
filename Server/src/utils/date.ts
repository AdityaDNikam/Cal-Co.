// Checks that a string matches "YYYY-MM-DD" AND is a real calendar date.
// Catches things like "2026-02-31" (which JS normally rolls over to March 3).
export function isValidDateString(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return false;
  }

  const parsed = new Date(`${dateStr}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return false;
  }

  return parsed.toISOString().slice(0, 10) === dateStr;
}

// Turns "2026-12-22" into a Date at UTC midnight so Postgres `@db.Date` stores the exact day.
export function parseDateString(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

// Turns a Prisma `@db.Date` Date object back into "YYYY-MM-DD".
export function formatDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// Computes "today" in the user's own timezone (e.g. "Asia/Kolkata").
export function getLocalTodayDate(timezone: string): Date {
  // "en-CA" locale outputs ISO date order: "YYYY-MM-DD"
  const localDateStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  return parseDateString(localDateStr);
}

// Shifts a UTC-midnight Date forward or backward by `days` (e.g., -6 or -1).
// Using UTC methods avoids daylight-saving shifts.
export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

// Returns a 3-letter weekday like "Tue" for a UTC-midnight @db.Date value.
// Setting `timeZone: "UTC"` stops the date from sliding back to "Mon" in western regions.
export function getShortWeekday(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
  }).format(date);
}