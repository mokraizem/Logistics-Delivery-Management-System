import { animate, type MotionValue, useMotionValue, useReducedMotion } from 'motion/react';
import * as m from 'motion/react-m';
import { useLayoutEffect, useRef, useState } from 'react';
import { isDark, setDark } from '../appearance.ts';
import { useText } from '../lang.tsx';
import css from './road.module.css';
import { useWheels, Van } from './Scene.tsx';

const DRIVE = 9; // seconds from one end of the road to the other

/**
 * A road that runs from day into night. Where the van stops decides light or dark.
 * It lies at the foot of every page; on the sign-in page the whole sky follows it.
 */
export function Road({ time: sky, slim }: { time?: MotionValue<number>; slim?: boolean }) {
  const own = useMotionValue(isDark() ? 1 : 0);
  const time = sky ?? own;
  const VAN = slim ? 84 : 116;
  const t = useText().signIn;
  const [night, setNight] = useState(isDark);
  const still = useReducedMotion();
  const Box = slim ? 'footer' : 'div'; // the sign-in page has it inside its main part
  const road = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  const x = useMotionValue(0);
  const wheels = useWheels(x, VAN);
  const end = () => (road.current?.clientWidth ?? VAN) - VAN;

  function drive(to: boolean) {
    setNight(to);
    const far = Math.abs((to ? 1 : 0) - time.get());
    animate(x, to ? end() : 0, { duration: still ? 0 : DRIVE * far, ease: 'easeInOut' });
  }

  useLayoutEffect(() => {
    const park = () => {
      x.stop();
      x.set(isDark() ? end() : 0);
    };
    park();
    addEventListener('resize', park);
    // The screen turns dark while the sun is down and the moon is not up yet.
    const stop = x.on('change', (at) => {
      time.set(at / end());
      const dark = time.get() > 0.5;
      if (dark !== isDark()) setDark(dark);
    });
    return () => {
      removeEventListener('resize', park);
      stop();
    };
  }, [time, x, VAN]);

  return (
    <Box className={css.road} data-slim={slim || undefined}>
      <span>{t.day}</span>
      <div className={css.lane} ref={road}>
        <m.button
          type="button"
          role="switch"
          aria-checked={night}
          aria-label={t.road}
          title={t.roadHelp}
          className={css.van}
          style={{ x, width: VAN }}
          drag="x"
          dragConstraints={road}
          dragElastic={0}
          dragMomentum={false}
          onPointerDown={() => {
            moved.current = false;
          }}
          onDragStart={() => {
            moved.current = true;
          }}
          onDragEnd={() => drive(time.get() > 0.5)}
          onClick={() => !moved.current && drive(!night)}
        >
          <Van turn={wheels} width={VAN} />
        </m.button>
      </div>
      <span>{t.night}</span>
    </Box>
  );
}
