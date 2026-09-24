// Oddelený balík s three.js – načíta sa len ak zariadenie podporuje WebGL2 a pohyb nie je obmedzený.
import { createHomeStage, detectTier, webglOk } from './home.js';
import { runIntro, setupDirector } from '../sections/director.js';
import { runMarketIntro } from '../sections/market-intro.js';
import { createServicesStage, setupServicesDirector } from './services.js';

export async function bootHome({ canvas, onProgress }) {
  if (!canvas || !webglOk()) throw new Error('WebGL2 nie je dostupné');
  const tier = detectTier();
  const stage = await createHomeStage(canvas, { tier, onProgress });
  return { stage, runIntro, runMarketIntro, setupDirector };
}

export async function bootServices({ canvas, sound }) {
  if (!canvas || !webglOk() || window.innerWidth < 1025) return null;
  const tier = detectTier();
  const stage = await createServicesStage(canvas, { tier });
  document.documentElement.classList.add('has-stage');
  setupServicesDirector({ stage, sound });
  stage.start();
  return stage;
}
