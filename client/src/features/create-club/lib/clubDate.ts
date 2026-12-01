const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

function makeDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month, day);
  const valid = date.getFullYear() === year && date.getMonth() === month && date.getDate() === day;
  return valid ? date : null;
}

export function parseClubDate(text: string): Date | null {
  const input = text.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  if (iso) return makeDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
  const words = /^(\d{1,2})\s+([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})$/.exec(input);
  if (!words) return null;
  const month = MONTHS.indexOf(words[2].toLowerCase());
  return month === -1 ? null : makeDate(Number(words[3]), month, Number(words[1]));
}

export function isValidTime(text: string): boolean {
  const match = /^(\d{2}):(\d{2})$/.exec(text);
  return !!match && Number(match[1]) < 24 && Number(match[2]) < 60;
}

export function buildStartsAt(date: string, time: string): string | null {
  const day = parseClubDate(date);
  if (!day || !isValidTime(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  day.setHours(hours, minutes, 0, 0);
  return day.toISOString();
}

export function isTodayOrLater(date: string, now: Date = new Date()): boolean {
  const day = parseClubDate(date);
  if (!day) return false;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return day.getTime() >= today.getTime();
}
