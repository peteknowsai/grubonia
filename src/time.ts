// Dates are Denver calendar dates ('YYYY-MM-DD'); instants are epoch milliseconds.
import { NIGHT, TZ } from '../public/settings.js';

const parts = new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const offset = (t: number) => {
  const p = Object.fromEntries(parts.formatToParts(t).map(x => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
};
const utc = (date: string) => { const [y, m, d] = date.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The instant a Denver wall clock reads this date and hour, on either side of a clock change. */
export const at = (date: string, hour: number, minute = 0) => {
  const wall = utc(date) + (hour * 60 + minute) * 60_000;
  return wall - offset(wall - offset(wall));
};
export const dateOf = (t: number) => iso(t + offset(t));
export const addDays = (date: string, n: number) => iso(utc(date) + n * 86_400_000);

const nightIn = (y: number, m: number) => {
  const first = new Date(Date.UTC(y, m, 1));
  return iso(first.getTime() + ((NIGHT.weekday - first.getUTCDay() + 7) % 7 + (NIGHT.nth - 1) * 7) * 86_400_000);
};
/** The first dinner night strictly after this date. */
export const nightAfter = (date: string) => {
  const d = new Date(utc(date)), y = d.getUTCFullYear(), m = d.getUTCMonth();
  return [0, 1, 2].map(i => nightIn(y, m + i)).find(n => n > date)!;
};

export const checkAt = (night: string) => at(addDays(night, -NIGHT.checkDaysBefore), NIGHT.checkHour);
export const chooseBy = (night: string) => checkAt(night) + NIGHT.choiceHours * 3_600_000;
export const closeAt = (night: string) => at(addDays(night, -NIGHT.closeDaysBefore), NIGHT.closeHour);
export const endAt = (night: string) => at(addDays(night, 1), 0);

const fmt = (o: Intl.DateTimeFormatOptions) => { const f = new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }); return (date: string) => f.format(utc(date)); };
export const longDay = fmt({ weekday: 'long', month: 'long', day: 'numeric' });
export const shortDay = fmt({ month: 'long', day: 'numeric' });
export const monthName = fmt({ month: 'long' });
