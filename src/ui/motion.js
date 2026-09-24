// Plynulé scrollovanie, animácie nadpisov, kurzor a magnetické tlačidlá.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger, SplitText);

export { gsap, ScrollTrigger };

export function initScroll({ reduce }) {
  if (!reduce) document.documentElement.classList.add('has-gsap');
  ScrollTrigger.config({ ignoreMobileResize: true });
  const headerOffset = () => -(document.querySelector('.site-header')?.offsetHeight || 80) + 8;
  if (reduce) {
    return {
      lenis: null,
      scrollTo: (target) => {
        const y = target.getBoundingClientRect().top + window.scrollY + headerOffset();
        window.scrollTo({ top: y, behavior: 'auto' });
      },
    };
  }
  const lenis = new Lenis({ lerp: 0.1, smoothWheel: true, syncTouch: false, wheelMultiplier: 0.95 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  // Lenis rešpektuje CSS scroll-padding-top (výška hlavičky), preto bez ďalšieho posunu
  const scrollTo = (target, opts = {}) => lenis.scrollTo(target, { duration: 1.6, ...opts });
  return { lenis, scrollTo };
}

/* Nadpisy sekcií: riadky sa vysúvajú spoza masky */
export function initSplitHeadings({ reduce }) {
  if (reduce) return;
  document.querySelectorAll('.section .h2, .page-hero .h1').forEach((el) => {
    if (el.closest('.act') || el.closest('.page-hero')) return;
    SplitText.create(el, {
      type: 'lines',
      mask: 'lines',
      linesClass: 'split-line',
      autoSplit: true,
      aria: 'auto',
      onSplit(self) {
        return gsap.from(self.lines, {
          yPercent: 115,
          duration: 1.2,
          ease: 'expo.out',
          stagger: 0.09,
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        });
      },
    });
  });
}

/* Kurzor: zlatý krúžok, ktorý sa zväčší nad interaktívnymi prvkami */
export function initCursor() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const el = document.querySelector('.cursor');
  if (!el) return;
  const ring = el.querySelector('.cursor__ring');
  const label = el.querySelector('.cursor__label');
  const xTo = gsap.quickTo(ring, 'x', { duration: 0.45, ease: 'power3.out' });
  const yTo = gsap.quickTo(ring, 'y', { duration: 0.45, ease: 'power3.out' });
  let current = null;
  window.addEventListener('pointermove', (e) => {
    el.classList.add('is-visible');
    xTo(e.clientX);
    yTo(e.clientY);
    const t = e.target instanceof Element ? e.target : null;
    const labelled = t && t.closest('[data-cursor]');
    const inter = t && t.closest('a, button, input, select, textarea, label, summary, [role="button"]');
    const light = t && t.closest('.theme-light');
    el.classList.toggle('is-light', Boolean(light));
    el.classList.toggle('is-hidden', Boolean(t && t.closest('.game[data-state="running"] .game__screen')));
    if (labelled !== current) {
      current = labelled;
      label.textContent = labelled ? labelled.dataset.cursor : '';
    }
    el.classList.toggle('has-label', Boolean(labelled) && !inter);
    el.classList.toggle('is-hover', Boolean(inter));
  }, { passive: true });
  document.addEventListener('pointerleave', () => el.classList.remove('is-visible'));
}

/* Magnetické tlačidlá */
export function initMagnetic() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  document.querySelectorAll('[data-magnetic]').forEach((btn) => {
    const xTo = gsap.quickTo(btn, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    const yTo = gsap.quickTo(btn, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.3);
    });
    btn.addEventListener('pointerleave', () => {
      xTo(0);
      yTo(0);
    });
  });
}

/* Kapitoly: počet krokov a priebeh v pripnutých sekciách */
export function setActProgress(act, p, steps, step) {
  const bar = act.querySelector('.act__progress');
  if (!bar) return;
  bar.style.setProperty('--p', p.toFixed(3));
  bar.dataset.label = `${String(step + 1).padStart(2, '0')} / ${String(steps).padStart(2, '0')}`;
}
