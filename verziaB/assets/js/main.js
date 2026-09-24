/* LMCapital – interakcie webu (bez knižníc) */
(() => {
  'use strict';

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const hasIO = 'IntersectionObserver' in window;

  /* ---- Hlavička: pozadie po odscrollovaní ---- */
  const header = $('.site-header');
  const onScroll = () => header && header.classList.toggle('is-scrolled', window.scrollY > 24);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  /* ---- Mobilné menu ---- */
  const toggle = $('.nav-toggle');
  const menu = $('#mobile-menu');
  if (toggle && menu) {
    const setOpen = (open) => {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Zavrieť menu' : 'Otvoriť menu');
      menu.classList.toggle('is-open', open);
      document.body.classList.toggle('menu-open', open);
      if (header) header.classList.toggle('menu-is-open', open);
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

  /* ---- Odhaľovanie obsahu pri scrollovaní ---- */
  const revealEls = $$('[data-reveal]');
  if (hasIO && !reduceMotion) {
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

  /* ---- Počítadlá v štatistikách ---- */
  const counters = $$('[data-count]');
  if (counters.length && hasIO && !reduceMotion) {
    const format = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    const animate = (el) => {
      const target = Number(el.dataset.count);
      const duration = 1900;
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        el.textContent = format(target * (1 - Math.pow(1 - p, 4)));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };
    const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    ready.then(() => {
      counters.forEach((el) => {
        el.style.minWidth = `${el.getBoundingClientRect().width}px`;
        el.style.textAlign = 'right';
        el.textContent = '0';
      });
      const cio = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          animate(entry.target);
          cio.unobserve(entry.target);
        });
      }, { threshold: 0.6 });
      counters.forEach((el) => cio.observe(el));
    });
  }

  /* ---- Zvýraznenie aktívnej sekcie v navigácii ---- */
  const spyLinks = $$('.nav__link[href^="#"]');
  const spySections = $$('main > section[id]');
  if (spyLinks.length && spySections.length && hasIO) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        spyLinks.forEach((a) => a.classList.toggle('is-active', a.getAttribute('href') === `#${entry.target.id}`));
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    spySections.forEach((s) => spy.observe(s));
  }

  /* ---- Jemný svetelný efekt na kartách ---- */
  if (finePointer) {
    $$('[data-glow]').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - r.left}px`);
        card.style.setProperty('--my', `${e.clientY - r.top}px`);
      });
    });
  }

  /* ---- Priestorové natočenie emblému v hero ---- */
  const tilt = $('[data-tilt]');
  if (tilt && finePointer && !reduceMotion) {
    const area = tilt.closest('.hero') || document.body;
    let frame = 0;
    area.addEventListener('pointermove', (e) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = tilt.getBoundingClientRect();
        const x = (e.clientX - (r.left + r.width / 2)) / window.innerWidth;
        const y = (e.clientY - (r.top + r.height / 2)) / window.innerHeight;
        tilt.style.transform = `rotateY(${(x * 9).toFixed(2)}deg) rotateX(${(-y * 7).toFixed(2)}deg)`;
      });
    });
    area.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame);
      tilt.style.transform = '';
    });
  }

  /* ---- Kopírovanie kontaktov + notifikácia ---- */
  const toast = $('#toast');
  let toastTimer = 0;
  const showToast = (message) => {
    if (!toast) return;
    $('[data-toast-text]', toast).textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
  };
  $$('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy;
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Skopírované: ${text}`);
      } catch {
        showToast('Kopírovanie sa nepodarilo, skopírujte údaj ručne.');
      }
    });
  });

  /* ---- Kontaktný formulár → pripravený e-mail ---- */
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
      card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    });

    const resetBtn = $('[data-form-reset]', card);
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        card.classList.remove('is-sent');
        form.elements.name.focus();
      });
    }
  }

  /* ---- Mobilná lišta s kontaktom ---- */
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
    $$('#kontakt, .cta-band, .site-footer').forEach((el) => bio.observe(el));
  }

  /* ---- Aktuálny rok v pätičke ---- */
  $$('[data-year]').forEach((el) => {
    el.textContent = String(new Date().getFullYear());
  });
})();
