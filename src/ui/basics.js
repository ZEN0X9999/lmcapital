// Základné správanie stránky (hlavička, menu, odhaľovanie, počítadlá, formulár, …).
const $ = (sel, ctx = document) => ctx.querySelector(sel);
const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

export function initBasics({ reduce, scrollTo }) {
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasIO = 'IntersectionObserver' in window;
  const api = {};

  /* Hlavička */
  const header = $('.site-header');
  const onScroll = () => header && header.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* Mobilné menu */
  const toggle = $('.nav-toggle');
  const menu = $('#mobile-menu');
  if (toggle && menu) {
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Zavrieť menu' : 'Otvoriť menu');
      menu.classList.toggle('is-open', open);
      document.body.classList.toggle('menu-open', open);
      if (header) header.classList.toggle('menu-is-open', open);
      if (api.onMenu) api.onMenu(open);
    };
    toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => {
      if (e.target.closest('a')) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (!menu.classList.contains('is-open')) return;
      if (e.key === 'Escape') {
        setOpen(false);
        toggle.focus();
        return;
      }
      if (e.key === 'Tab') {
        const items = [toggle, ...$$('a, button', menu)];
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });
    window.matchMedia('(min-width: 1025px)').addEventListener('change', (e) => {
      if (e.matches) setOpen(false);
    });
  }

  /* Odhaľovanie obsahu */
  const revealEls = $$('[data-reveal]');
  if (hasIO && !reduce) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
    revealEls.forEach((el) => io.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add('is-visible'));
  }

  /* Počítadlá (spustí ich úvod, keď je hero viditeľné) */
  const counters = $$('[data-count]');
  const format = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  let countersPrepared = false;
  api.prepareCounters = () => {
    if (reduce || countersPrepared) return;
    countersPrepared = true;
    counters.forEach((el) => {
      el.style.minWidth = `${el.getBoundingClientRect().width}px`;
      el.style.textAlign = 'right';
      el.textContent = '0';
    });
  };
  api.startCounters = () => {
    if (reduce || !countersPrepared) return;
    counters.forEach((el, i) => {
      const target = Number(el.dataset.count);
      const start = performance.now() + i * 120;
      const tick = (now) => {
        const p = Math.max(0, Math.min(1, (now - start) / 2000));
        el.textContent = format(target * (1 - Math.pow(1 - p, 4)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  };

  /* Aktívna sekcia v hlavnej navigácii */
  const spyLinks = $$('.nav__link[href^="#"], .chapters a[href^="#"]');
  const spySections = $$('main > section[id]');
  if (spyLinks.length && spySections.length && hasIO) {
    const map = new Map();
    spyLinks.forEach((a) => map.set(a, a.getAttribute('href').slice(1)));
    const chapterIds = $$('.chapters a').map((a) => a.getAttribute('href').slice(1));
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        spyLinks.forEach((a) => {
          if (a.closest('.chapters')) {
            // kapitola zostáva aktívna, kým nezačne ďalšia
            if (chapterIds.includes(id)) a.classList.toggle('is-active', map.get(a) === id);
          } else {
            a.classList.toggle('is-active', map.get(a) === id || (id === 'o-mne' && map.get(a) === 'pribeh'));
          }
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    spySections.forEach((s) => spy.observe(s));
  }

  /* Svetlo na kartách */
  if (finePointer) {
    $$('[data-glow]').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - r.left}px`);
        card.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    });
  }

  /* Notifikácia + kopírovanie */
  const toast = $('#toast');
  let toastTimer = 0;
  api.toast = (message) => {
    if (!toast) return;
    $('[data-toast-text]', toast).textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2800);
  };
  $$('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy;
      try {
        await navigator.clipboard.writeText(text);
        api.toast(`Skopírované: ${text}`);
      } catch {
        api.toast('Kopírovanie sa nepodarilo, skopírujte údaj ručne.');
      }
    });
  });

  /* Kontaktný formulár -> pripravený e-mail */
  const form = $('#contact-form');
  if (form) {
    const card = form.closest('.form-card');
    const success = $('#form-success');
    const EMAIL = 'lmcapital24@gmail.com';
    const rules = {
      name: (v) => (v.trim().length >= 2 ? '' : 'Zadajte, prosím, vaše meno.'),
      email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Zadajte, prosím, platnú e-mailovú adresu.'),
      message: (v) => (v.trim().length >= 10 ? '' : 'Napíšte, prosím, aspoň pár slov (minimálne 10 znakov).'),
    };
    const check = (input) => {
      const rule = rules[input.name];
      if (!rule) return true;
      const msg = rule(input.value);
      const field = input.closest('.field');
      field.classList.toggle('has-error', Boolean(msg));
      input.setAttribute('aria-invalid', msg ? 'true' : 'false');
      const err = $('.field__error', field);
      if (err) err.textContent = msg;
      return !msg;
    };
    form.addEventListener('input', (e) => {
      if (e.target.closest('.field.has-error')) check(e.target);
    });
    form.addEventListener('focusout', (e) => {
      if (rules[e.target.name] && e.target.value) check(e.target);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const inputs = Object.keys(rules).map((name) => form.elements[name]);
      const results = inputs.map(check);
      if (results.includes(false)) {
        inputs[results.indexOf(false)].focus();
        return;
      }
      const val = (name) => form.elements[name].value.trim();
      const topic = val('topic') || 'Všeobecný dopyt';
      const lines = [`Meno: ${val('name')}`, `E-mail: ${val('email')}`];
      if (val('phone')) lines.push(`Telefón: ${val('phone')}`);
      lines.push(`Oblasť záujmu: ${topic}`, '', val('message'));
      const subject = `Dopyt z webu LMCapital – ${topic}`;
      window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\r\n'))}`;
      card.classList.add('is-sent');
      success.focus({ preventScroll: true });
      if (api.onFormSent) api.onFormSent();
    });
    const resetBtn = $('[data-form-reset]', card);
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        card.classList.remove('is-sent');
        form.elements.name.focus();
      });
    }
    // predvyplnenie z kalkulačky
    api.prefill = ({ topic, message }) => {
      card.classList.remove('is-sent');
      if (topic) form.elements.topic.value = topic;
      if (message) form.elements.message.value = message;
      const field = form.elements.message.closest('.field');
      field.classList.remove('has-error');
      form.elements.message.setAttribute('aria-invalid', 'false');
    };
  }

  /* Mobilná lišta */
  const mobileCta = $('.mobile-cta');
  if (mobileCta && hasIO) {
    const hero = $('.hero, .page-hero');
    const state = { pastHero: !hero, blockers: new Set() };
    const update = () => mobileCta.classList.toggle('is-visible', state.pastHero && state.blockers.size === 0);
    if (hero) {
      new IntersectionObserver(([entry]) => {
        state.pastHero = !entry.isIntersecting;
        update();
      }).observe(hero);
    }
    const bio = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) state.blockers.add(entry.target);
        else state.blockers.delete(entry.target);
      });
      update();
    });
    $$('#kontakt, .cta-band, .site-footer, #test, .act').forEach((el) => bio.observe(el));
  }

  /* Rok */
  $$('[data-year]').forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });

  /* Kotvy (plynulý posun cez Lenis, ak je k dispozícii) */
  if (scrollTo) {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"], a[href^="./#"]');
      if (!a) return;
      const href = a.getAttribute('href').replace('./', '');
      if (href.length < 2) return;
      const target = document.getElementById(decodeURIComponent(href.slice(1)));
      if (!target) return;
      e.preventDefault();
      scrollTo(target);
      history.replaceState(null, '', href);
    });
  }

  return api;
}
