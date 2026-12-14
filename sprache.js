// Umschalter EN/DE, Start auf Englisch.
(function () {
  'use strict';
  const lies = () => { try { return localStorage.getItem('sd.seite'); } catch (e) { return null; } };
  const aus = new URLSearchParams(location.search).get('lang');
  function setze(l) {
    document.documentElement.lang = l;
    try { localStorage.setItem('sd.seite', l); } catch (e) { /* nur Komfort */ }
    document.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.set === l)));
    const demo = document.getElementById('demorahmen');
    if (demo) demo.src = 'demo/?v=19&lang=' + l;
  }
  document.querySelectorAll('[data-set]').forEach(b => { b.onclick = () => setze(b.dataset.set); });
  document.querySelectorAll('.mail').forEach(e => {
    const a = ['ralf.schultheiss', '+', 'setdance', '@', 'gmail.com'].join('');
    const l = document.createElement('a'); l.href = 'mailto:' + a; l.textContent = a; e.replaceChildren(l);
    if (e.nextElementSibling && e.nextElementSibling.tagName === 'SMALL') e.nextElementSibling.remove();
  });
  setze((aus || lies()) === 'de' ? 'de' : 'en');
})();
