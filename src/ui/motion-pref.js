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
  // systémové „obmedziť pohyb“: výrazná ponuka zapnúť plný zážitok (voľba ostáva na návštevníkovi)
  const dlg = document.createElement('dialog');
  dlg.className = 'motion-offer';
  dlg.setAttribute('aria-labelledby', 'motion-offer-title');
  const img = document.querySelector('.brand__mono')?.getAttribute('src')?.replace('brand/monogram.svg', 'og-image.jpg') || 'assets/img/og-image.jpg';
  dlg.innerHTML = `
    <div class="motion-offer__preview"><img src="${img}" alt="" width="1200" height="630"></div>
    <div class="motion-offer__body">
      <p class="motion-offer__badge">Odporúčame</p>
      <h2 class="motion-offer__title" id="motion-offer-title">Zapnite si <em>plný zážitok</em></h2>
      <p class="motion-offer__text">Vaše zariadenie má zapnuté <strong>obmedzenie pohybu</strong>, preto teraz vidíte zjednodušenú verziu. Web LMCapital je postavený ako interaktívny príbeh.</p>
      <ul class="motion-offer__list" role="list">
        <li>Zlaté 3D logo, ktoré sa zloží z&nbsp;tisícok častíc</li>
        <li>Príbeh zakladateľa – od futbalového ihriska k&nbsp;investíciám</li>
        <li>150 rokov akciového trhu na jeden posun</li>
      </ul>
      <div class="motion-offer__actions">
        <button class="btn btn--gold" type="button" data-offer-on>Zapnúť animácie</button>
        <button class="motion-offer__skip" type="button" data-offer-off>Pokračovať bez animácií</button>
      </div>
      <p class="motion-offer__note">Voľbu môžete kedykoľvek zmeniť v&nbsp;pätičke stránky.</p>
    </div>`;
  document.body.appendChild(dlg);
  const dismiss = () => {
    store.set('lm-motion-note', '1', sessionStorage);
    dlg.close();
    dlg.remove();
  };
  dlg.querySelector('[data-offer-on]').addEventListener('click', () => apply(true));
  dlg.querySelector('[data-offer-off]').addEventListener('click', dismiss);
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    dismiss();
  });
  setTimeout(() => {
    if (!dlg.isConnected) return;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    dlg.querySelector('[data-offer-on]').focus();
  }, 350);
}
