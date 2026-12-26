import '@fontsource-variable/overpass/wght.css';
import './tokens.css';
import { LazyMotion, MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Board } from './board/Board.tsx';

const features = () => import('./motion-features.ts').then((m) => m.default);

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user">
        <Board />
      </MotionConfig>
    </LazyMotion>
  </StrictMode>,
);
