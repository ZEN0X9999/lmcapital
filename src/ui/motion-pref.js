// Voľba animácií: rešpektuje systémové „obmedziť pohyb“, ale návštevník si ich môže zapnúť (a znova vypnúť).
const store = {
  get(k, s = localStorage) {
    try {
      return s.getItem(k);
    } catch {
      return null;
    }
  },
  set(k, v, s = localStorage) {
    try {
      s.setItem(k, v);
    } catch {}
  },
};

export function initMotionPref() {
  const html = document.documentElement;
  const reduced = html.classList.contains('reduce-motion');
  const apply = (on) => {
    store.set('lm-motion', on ? 'on' : 'off');
    location.reload();
  };
  document.querySelectorAll('[data-motion-toggle]').forEach((btn) => {
    btn.textContent = reduced ? 'Animácie: vypnuté' : 'Animácie: zapnuté';
    btn.setAttribute('aria-pressed', String(!reduced));
    btn.addEventListener('click', () => apply(reduced));
  });
  if (!html.classList.contains('motion-suggest') || store.get('lm-motion-note', sessionStorage)) return;
  const note = document.createElement('div');
  note.className = 'motion-note';
  note.setAttribute('role', 'region');
  note.setAttribute('aria-label', 'Nastavenie animácií');
  note.innerHTML = `
    <p>Vaše zariadenie má zapnuté <strong>obmedzenie pohybu</strong>, preto sú animácie vypnuté.</p>
    <button class="btn btn--gold btn--sm" type="button" data-note-on>Zapnúť animácie</button>
    <button class="motion-note__close" type="button" aria-label="Zavrieť">×</button>`;
  document.body.appendChild(note);
  requestAnimationFrame(() => note.classList.add('is-visible'));
  const close = () => {
    store.set('lm-motion-note', '1', sessionStorage);
    window.removeEventListener('scroll', onScroll);
    note.classList.remove('is-visible');
    setTimeout(() => note.remove(), 500);
  };
  // po odscrollovaní sa oznámenie samo skryje (voľba zostáva v pätičke)
  const onScroll = () => {
    if (window.scrollY > window.innerHeight * 0.6) close();
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  note.querySelector('[data-note-on]').addEventListener('click', () => apply(true));
  note.querySelector('.motion-note__close').addEventListener('click', close);
}
