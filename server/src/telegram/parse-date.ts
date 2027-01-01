const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export const botTimeZone = () => process.env.TELEGRAM_TIME_ZONE || 'Asia/Almaty';

export const zoneName = () => `${botTimeZone().split('/').at(-1)!.replaceAll('_', ' ')} time`;

const wallClock = (at: number, timeZone: string) =>
    Date.parse(`${new Date(at).toLocaleString('sv-SE', { timeZone }).replace(' ', 'T')}Z`);

export const today = (timeZone: string, now = new Date()) => new Date(wallClock(now.getTime(), timeZone)).toISOString().slice(0, 10);

export function toDate(day: string, time: string, timeZone: string): Date | undefined {
    const wanted = Date.parse(`${day}T${time}:00Z`);
    let at = wanted;

    for (let i = 0; i < 2; i++) at += wanted - wallClock(at, timeZone);

    return wallClock(at, timeZone) === wanted ? new Date(at) : undefined;
}

function parseDay(text: string): string | undefined {
    const words = /^(\d{1,2}) ([a-z]{3,}) (\d{4})$/.exec(text);
    const month = words ? MONTHS.findIndex((name) => name.startsWith(words[2])) + 1 : 0;
    const day = words ? `${words[3]}-${String(month).padStart(2, '0')}-${words[1].padStart(2, '0')}` : text;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;

    const date = new Date(`${day}T00:00:00Z`);

    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) ? day : undefined;
}

export function parseWhen(text: string): { day?: string; time?: string } | undefined {
    const match = /^(.*?)(?:(?:^|,? )([01]?\d|2[0-3]):([0-5]\d))?$/.exec(text.toLowerCase().replace(/\s+/g, ' ').trim());

    if (!match) return undefined;

    const [, dayText, hours, minutes] = match;
    const time = hours ? { time: `${hours.padStart(2, '0')}:${minutes}` } : undefined;

    if (!dayText) return time;

    const day = parseDay(dayText);

    return day ? { day, ...time } : undefined;
}
