import { engine } from 'animejs';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

gsap.registerPlugin(ScrollTrigger);

/** Smooth scrolling with one clock: GSAP's ticker moves the page and drives anime.js, so nothing runs a frame late. */
export function startScroll() {
  const lenis = new Lenis({ autoRaf: false });
  lenis.on('scroll', ScrollTrigger.update);
  const tick = (seconds: number) => {
    lenis.raf(seconds * 1000);
    engine.update();
  };
  engine.useDefaultMainLoop = false;
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  return {
    lenis,
    stop() {
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      engine.useDefaultMainLoop = true;
      lenis.destroy();
    },
  };
}
export { gsap, ScrollTrigger };
