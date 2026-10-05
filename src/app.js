// LMCapital – vstupný bod. Načíta ľahké časti hneď a 3D scénu len tam, kde to zariadenie zvládne.
import { initBasics } from './ui/basics.js';
import { initScroll, initSplitHeadings, initCursor, initMagnetic, ScrollTrigger } from './ui/motion.js';
import { Sound, initSoundToggle } from './audio/sound.js';
import { initMotionPref } from './ui/motion-pref.js';

const html = document.documentElement;
// „reduce-motion“ nastavuje skript v hlavičke: systémové nastavenie alebo voľba návštevníka
const reduce = html.classList.contains('reduce-motion');
const page = document.body.dataset.page || 'page';

const { lenis, scrollTo } = initScroll({ reduce });
const basics = initBasics({ reduce, scrollTo });
const sound = new Sound();
initSoundToggle(sound);
initCursor();
initMagnetic();
initMotionPref();
basics.onMenu = (open) => (open ? lenis?.stop() : lenis?.start());

// ladenie: ?debug sprístupní interné objekty pre automatické testy
if (new URLSearchParams(location.search).has('debug')) window.LM = { lenis, ScrollTrigger, basics, sound };

if (page === 'home') home();
else if (page === 'services') services();
else finishSimple();

function finishSimple() {
  html.classList.add('hero-in');
  initSplitHeadings({ reduce });
}

async function home() {
  const boot = document.querySelector('.boot');
  // 3D úvod s grafom trhu: o tom, či sa má prehrať, rozhoduje skript v hlavičke (trieda intro-full)
  const fullIntro = html.classList.contains('intro-full');
  // prehrá sa len vtedy, keď je stránka hore a poistka z hlavičky ešte nezobrazila obsah
  const canPlayIntro = () => fullIntro && !html.classList.contains('intro-late') && window.scrollY < window.innerHeight * 0.3;
  const restoreScroll = () => {
    try {
      history.scrollRestoration = 'auto';
    } catch {}
  };
  // úvod začína vždy hore: po obnovení stránky prehliadač vracia pôvodnú pozíciu (pod úvodnou obrazovkou to nevidno)
  if (fullIntro) {
    window.scrollTo(0, 0);
    lenis?.scrollTo(0, { immediate: true, force: true });
  }
  const t0 = performance.now();
  const progress = (p) => boot && boot.style.setProperty('--p', String(p));
  progress(0.12);
  basics.prepareCounters();

  let revealed = false;
  const reveal = () => {
    if (revealed) return;
    revealed = true;
    html.classList.add('hero-in');
    basics.startCounters();
  };
  // bez úvodu sa obsah zobrazí hneď a 3D logo sa zloží z častíc, keď je scéna pripravená
  if (!fullIntro) reveal();

  const [{ initZoom }, { initCalculator }] = await Promise.all([
    import('./sections/zoom.js'),
    import('./sections/calculator.js'),
  ]);

  let stageApi = null;
  if (!reduce) {
    try {
      const mod = await import('./stage/boot.js');
      progress(0.4);
      stageApi = await mod.bootHome({ canvas: document.getElementById('stage'), onProgress: progress });
    } catch (err) {
      console.warn('[LMCapital] 3D scéna nie je dostupná, použijem statický režim.', err);
      stageApi = null;
    }
  }

  if (stageApi) {
    html.classList.add('has-stage');
    const { stage, runIntro, runMarketIntro, setupDirector } = stageApi;
    const director = setupDirector({ stage, sound });
    if (window.LM) Object.assign(window.LM, { stage, director });
    stage.start();
    progress(1);
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      director.enabled = true;
      lenis?.start();
      restoreScroll();
    };
    let introTl = null;
    if (canPlayIntro()) {
      // úvodná obrazovka aspoň chvíľu, potom sa rozplynie do obchodného parketu
      lenis?.stop();
      await new Promise((r) => setTimeout(r, Math.max(0, 900 - (performance.now() - t0))));
    }
    if (canPlayIntro()) {
      boot?.classList.add('is-leaving');
      introTl = runMarketIntro({ stage, market: stage.market, sound, onReveal: reveal, onDone: done });
    } else {
      // krátka verzia: obsah hneď, logo sa zloží z častíc
      boot?.classList.add('is-leaving');
      reveal();
      introTl = runIntro({ stage, onDone: done });
      // stránka otvorená uprostred (obnovenie, odkaz s kotvou): scéna hneď podľa pozície
      if (window.scrollY > window.innerHeight * 0.3 || location.hash.length > 1) introTl.progress(1, false);
    }
    // poistka: ak by sa úvod zasekol (napr. karta na pozadí), dokončíme ho naraz
    setTimeout(() => {
      if (finished) return;
      introTl?.progress(1, false);
      reveal();
      done();
    }, 16000);
  } else {
    html.classList.add('no-stage');
    boot?.classList.add('is-leaving');
    reveal();
    restoreScroll();
  }

  await initZoom({ reduce, sound });
  initCalculator({ basics, scrollTo, sound, reduce });
  initSplitHeadings({ reduce });
  ScrollTrigger.sort();
  ScrollTrigger.refresh();
  if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
  // odkaz s kotvou (napr. zo stránky Služby) po načítaní
  if (location.hash && location.hash.length > 1) {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target) setTimeout(() => scrollTo(target, { immediate: true }), 60);
  }
}

async function services() {
  html.classList.add('hero-in');
  initSplitHeadings({ reduce });
  if (reduce) return;
  try {
    const mod = await import('./stage/boot.js');
    await mod.bootServices?.({ canvas: document.getElementById('stage'), sound });
  } catch (err) {
    console.warn('[LMCapital] 3D scéna nie je dostupná.', err);
  }
}
