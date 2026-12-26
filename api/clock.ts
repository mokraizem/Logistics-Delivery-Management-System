import { today } from '../shared/api.ts';

/** Minutes after midnight in Dubai, or past either end when the day is not today. */
export function nowOn(day: string): number {
  if (day !== today()) return day > today() ? 0 : 1440;
  const { DEMO_PASSWORD, DEMO_TIME } = process.env;
  // The demo day stands still, so there is always something on the road to look at.
  const time =
    (DEMO_PASSWORD && DEMO_TIME) ||
    new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dubai' });
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}
