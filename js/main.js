// LM Capital — main.js

// ----- Mobile nav -----
const navToggle = document.getElementById('navToggle');
const siteNav = document.getElementById('siteNav');

navToggle.addEventListener('click', () => {
  const open = siteNav.classList.toggle('open');
  navToggle.classList.toggle('open', open);
  navToggle.setAttribute('aria-expanded', open);
});

siteNav.addEventListener('click', (e) => {
  if (e.target.tagName === 'A') {
    siteNav.classList.remove('open');
    navToggle.classList.remove('open');
    navToggle.setAttribute('aria-expanded', 'false');
  }
});

// ----- Forms (zatiaľ neaktívne — len potvrdenie) -----
const toast = document.getElementById('toast');
let toastTimer;

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 4200);
}

const FORM_MESSAGES = {
  newsletter: 'Ďakujem! Čoskoro ti príde prvý newsletter. 📈',
  ebook: 'Ďakujem! E-book ti pošlem na e-mail. 📘',
  contact: 'Ďakujem za správu! Ozvem sa ti čo najskôr. ✉️',
};

document.querySelectorAll('form[data-form]').forEach((form) => {
  form.addEventListener('submit', (e) => {
    e.preventDefault();

    // jednoduchá validácia povinných polí
    let valid = true;
    form.querySelectorAll('[required]').forEach((field) => {
      if (!field.value.trim()) {
        valid = false;
        field.style.borderColor = '#d4534b';
        setTimeout(() => (field.style.borderColor = ''), 2500);
      }
    });
    if (!valid) {
      showToast('Vyplň prosím všetky povinné polia.');
      return;
    }

    // TODO: sem príde napojenie na backend / e-mail službu
    showToast(FORM_MESSAGES[form.dataset.form] || 'Odoslané!');
    form.reset();
  });
});

// ----- Reveal on scroll -----
const observer = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.12 }
);

document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
