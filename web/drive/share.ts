import { useEffect, useState } from 'react';
import { api, useMe } from '../api.ts';

const EVERY = 3000;
/** Meters. A desktop without GPS often only knows the city; that would send the van across the map. */
const EXACT = 200;

export type Sharing = 'off' | 'looking' | 'on' | 'weak' | 'blocked' | 'failed';

/** Sends where this phone is for as long as the switch is on and the screen is open. */
export function useShare() {
  const key = `share-location-${useMe().id}`;
  const [wanted, setWanted] = useState(() => localStorage.getItem(key) === 'yes');
  const [state, setState] = useState<Sharing>('looking');
  const [kmh, setKmh] = useState(0);

  useEffect(() => {
    if (!wanted) return;
    setState('looking');
    let last = 0;
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        if (coords.accuracy > EXACT) return setState('weak');
        const speed = Math.min(300, Math.round((coords.speed ?? 0) * 3.6));
        setKmh(speed);
        if (Date.now() - last < EVERY) return;
        last = Date.now();
        api('positions', 'POST', { lon: coords.longitude, lat: coords.latitude, kmh: speed }).then(
          () => setState('on'),
          () => setState('failed'),
        );
      },
      (e) => setState(e.code === e.PERMISSION_DENIED ? 'blocked' : 'looking'),
      { enableHighAccuracy: true, maximumAge: 2000 },
    );

    // A phone that falls asleep stops sending, so the screen stays on where the browser allows it.
    let lock: WakeLockSentinel | undefined;
    let over = false;
    const stayAwake = async () => {
      if (document.visibilityState !== 'visible') return;
      const got = await navigator.wakeLock?.request('screen').catch(() => undefined);
      if (over) got?.release();
      else lock = got;
    };
    stayAwake();
    document.addEventListener('visibilitychange', stayAwake);
    return () => {
      over = true;
      navigator.geolocation.clearWatch(watch);
      document.removeEventListener('visibilitychange', stayAwake);
      lock?.release();
      setKmh(0);
    };
  }, [wanted]);

  return {
    wanted,
    state: wanted ? state : 'off',
    kmh,
    share(yes: boolean) {
      localStorage.setItem(key, yes ? 'yes' : 'no');
      setWanted(yes);
    },
  } as const;
}
