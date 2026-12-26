const SUNRISE = 6 * 60 + 15;
const SUNSET = 17 * 60 + 45;

const share = (n: number, from: number, to: number) =>
  Math.min(1, Math.max(0, (n - from) / (to - from)));

/** The sky at that minute: how high the sun or the moon stands, how red it is and how dark. */
export function skyAt(minute: number) {
  const day = share(minute, SUNRISE, SUNSET);
  const sun = minute < SUNSET;
  const height = sun ? Math.sin(day * Math.PI) : share(minute, SUNSET, SUNSET + 150);
  const red = Math.max(
    1 - Math.abs(minute - SUNRISE) / 75,
    1 - Math.abs(minute - SUNSET + 10) / 80,
    0,
  );
  return { sun, height, red, dark: share(minute, SUNSET - 5, SUNSET + 45) };
}
