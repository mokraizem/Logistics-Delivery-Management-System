import '@fontsource-variable/overpass/wght.css';
import '@fontsource-variable/readex-pro/wght.css';
import './tokens.css';
import './appearance.ts';
import { QueryClientProvider } from '@tanstack/react-query';
import { LazyMotion, MotionConfig } from 'motion/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { queries } from './api.ts';
import { LangProvider } from './lang.tsx';

const features = () => import('./motion-features.ts').then((m) => m.default);

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <LangProvider>
      <QueryClientProvider client={queries}>
        <LazyMotion features={features} strict>
          <MotionConfig reducedMotion="user">
            <App />
          </MotionConfig>
        </LazyMotion>
      </QueryClientProvider>
    </LangProvider>
  </StrictMode>,
);
