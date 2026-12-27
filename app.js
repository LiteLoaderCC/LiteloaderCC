'use strict';

const english = new URLSearchParams(location.search).get('lang') === 'en';
const languageLink = document.querySelector('.lang-link');

if (english) {
  document.documentElement.lang = 'en';
  document.title = 'LiteLoaderCC · Open-source plugins for Claude Desktop';
  languageLink.hreflang = 'zh-CN';
  languageLink.setAttribute('aria-label', '切换为简体中文');
  for (const [key, attr] of [['enLabel', 'aria-label'], ['enAlt', 'alt'], ['enHref', 'href']]) {
    const source = attr === 'aria-label' ? 'label' : attr;
    document.querySelectorAll('[data-en-' + source + ']').forEach(element => {
      element.setAttribute(attr, element.dataset[key]);
    });
  }
}

function languageTarget() {
  languageLink.href = (english ? '?lang=zh-CN' : '?lang=en') + location.hash;
}
languageTarget();
window.addEventListener('hashchange', languageTarget);

const menuButton = document.querySelector('#menu-toggle');
const nav = document.querySelector('#nav');
const navLinks = Array.from(nav.querySelectorAll('a'));
const sections = navLinks.map(link => document.querySelector(link.hash));

function toggleMenu(open) {
  nav.classList.toggle('open', open);
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.querySelector('use').setAttribute('href', open ? '#close' : '#menu');
}
menuButton.addEventListener('click', () => toggleMenu(!nav.classList.contains('open')));
document.addEventListener('click', event => {
  if (nav.classList.contains('open') && !menuButton.contains(event.target)) toggleMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleMenu(false);
    menuButton.focus();
  }
});
window.matchMedia('(max-width: 900px)').addEventListener('change', () => toggleMenu(false));

let active = -1;
function updateNav() {
  const atBottom = window.scrollY > 0 && window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  let next = 0;
  sections.forEach((section, index) => {
    if (section.getBoundingClientRect().top <= Math.max(98, Math.min(220, innerHeight * 0.28))) next = index;
  });
  if (atBottom) next = sections.length - 1;
  if (active === next) return;
  navLinks.forEach((link, index) => {
    if (index === next) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
  active = next;
}
window.addEventListener('scroll', updateNav, { passive: true });
window.addEventListener('resize', updateNav);
window.addEventListener('load', updateNav);
updateNav();

// Keep the preview still while visitors read the screenshot.
const picker = document.querySelector('.picker');
const tabs = Array.from(picker.querySelectorAll('[role=tab]'));
const compact = window.matchMedia('(max-width: 740px)');
function orientation() {
  picker.setAttribute('aria-orientation', compact.matches ? 'horizontal' : 'vertical');
}
orientation();
compact.addEventListener('change', orientation);

function selectTab(index) {
  for (const [i, tab] of tabs.entries()) {
    const selected = i === index;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
  }
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(index));
  tab.addEventListener('keydown', event => {
    const last = tabs.length - 1;
    const previous = compact.matches ? 'ArrowLeft' : 'ArrowUp';
    const next = compact.matches ? 'ArrowRight' : 'ArrowDown';
    const target = { [previous]: index === 0 ? last : index - 1, [next]: index === last ? 0 : index + 1,
      Home: 0, End: last }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    selectTab(target);
    tabs[target].focus();
  });
});

const dialog = document.querySelector('#lightbox');
const large = dialog.querySelector('img');
document.querySelectorAll('.shot').forEach(button => button.addEventListener('click', () => {
  const image = button.querySelector('img');
  large.src = image.src;
  large.alt = image.alt;
  dialog.showModal();
}));
dialog.querySelector('.close').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});

const art = document.querySelector('.art');
const mascot = art.querySelector('.mascot');
const speech = art.querySelector('.greeting');
const reactions = english
  ? ['Ouch! (>_<)', 'Bonk!', 'I’m fine!', 'Hey! (╥﹏╥)']
  : ['呜！(＞﹏＜)', '咚！', '才不疼呢！', '哼！(╥﹏╥)'];
let reaction = 0;
let bounce;
speech.textContent = reactions[0];
art.addEventListener('click', () => {
  reaction = (reaction + 1) % reactions.length;
  speech.textContent = reactions[reaction];
  bounce?.cancel();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  bounce = mascot.animate([
    { transform: 'none' },
    { transform: 'scale(1.045, .91) rotate(-1.8deg)', offset: .22 },
    { transform: 'scale(.985, 1.035) rotate(1deg)', offset: .55 },
    { transform: 'scale(1.01, .985)', offset: .78 },
    { transform: 'none' }
  ], { duration: 440, easing: 'ease-out' });
});
