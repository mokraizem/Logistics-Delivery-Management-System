import { useText } from './lang.tsx';
import css from './sign-in.module.css';

const PHONE = '+970-593661876';
const EMAIL = 'kraizemmo@gmail.com';

/** Who made this, as the sign before a motorway exit: a name, and a symbol for each way to reach them. */
export function Credit() {
  const t = useText().signIn;
  return (
    <footer className={css.credit} dir="ltr">
      <span>© 2026 Eng.mokraizem</span>
      <a href={`tel:${PHONE}`} title={t.call(PHONE)}>
        <svg viewBox="0 0 24 24" role="img" aria-label={t.call(PHONE)}>
          <path d="M7.200 3.500 9.800 8.600 7.900 10.700Q9.800 14.300 13.300 16.100L15.400 14.200 20.500 16.800Q20.300 20.600 16.600 20.500 4 19.300 3.500 7.400 3.500 3.700 7.200 3.500z" />
        </svg>
      </a>
      <a href={`mailto:${EMAIL}`} title={t.write(EMAIL)}>
        <svg viewBox="0 0 24 24" role="img" aria-label={t.write(EMAIL)}>
          <path d="M3 6.500 12 13l9-6.500V5H3zM3 9v10h18V9l-9 6.500z" />
        </svg>
      </a>
      <a
        href="https://github.com/mokraizem"
        target="_blank"
        rel="noopener noreferrer"
        title="GitHub: mokraizem"
      >
        <svg viewBox="0 0 16 16" role="img" aria-label="GitHub: mokraizem">
          <path d="M8 0C3.580 0 0 3.580 0 8c0 3.540 2.290 6.530 5.470 7.590.400.070.550-.170.550-.380 0-.190-.010-.820-.010-1.490-2.010.370-2.530-.490-2.690-.940-.090-.230-.480-.940-.820-1.130-.280-.150-.680-.520-.010-.530.630-.010 1.080.580 1.230.820.720 1.210 1.870.870 2.330.660.070-.520.280-.870.510-1.070-1.780-.200-3.640-.890-3.640-3.950 0-.870.310-1.590.820-2.150-.080-.200-.360-1.020.080-2.120 0 0 .670-.210 2.200.820A7.600 7.600 0 0 1 8 3.860c.680.003 1.360.092 2 .270 1.530-1.040 2.200-.820 2.200-.820.440 1.100.160 1.920.080 2.120.510.560.820 1.270.820 2.150 0 3.070-1.870 3.750-3.650 3.950.290.250.540.730.540 1.480 0 1.070-.010 1.930-.010 2.200 0 .210.150.460.550.380A8.010 8.010 0 0 0 16 8c0-4.420-3.580-8-8-8z" />
        </svg>
      </a>
    </footer>
  );
}
