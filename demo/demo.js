// Demo der Tanzansicht im Browser. tanzen.js ist unverändert aus der App (samt Sprachumschalter);
// hier werden nur die Pakete geladen.
'use strict';
const sprache = new URLSearchParams(location.search).get('lang') === 'de' ? 'de' : 'en';
document.documentElement.lang = sprache;
try { localStorage.setItem('sd.sprache', sprache); } catch (e) { /* nur Komfort */ }

const TAENZE = ['Ballyvourney Jig Set', 'Caledonian Set', 'Connemara Reel Set', 'Hurry the Jug'];

function el(tag, attrs, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'className') e.className = v;
    else if (k.startsWith('on')) e[k] = v;
    else e.setAttribute(k, v);
  }
  e.append(...children.flat().filter(c => c !== null && c !== undefined && c !== false));
  return e;
}
const button = (text, onclick, cls) => el('button', { type: 'button', className: 'btn ' + (cls || ''), onclick }, text);
const muted = text => el('div', { className: 'muted' }, text);

// Ansage der Schritte über die Sprachausgabe des Browsers
const ausgabe = {
  sprechen(text, l, tempo) {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = l === 'de' ? 'de-DE' : 'en-GB';
    u.rate = tempo || 1;
    speechSynthesis.speak(u);
  },
  probeEnde() { if (window.speechSynthesis) speechSynthesis.cancel(); }
};

const rahmen = document.getElementById('ansicht');
const wahl = document.querySelector('#tanzwahl select');
document.querySelector('#tanzwahl span').textContent = sprache === 'de' ? 'Tanz ' : 'Dance ';
wahl.append(...TAENZE.map(t => el('option', { value: t }, t)));

async function lade(name) {
  window.Tanzen.stopp();
  rahmen.replaceChildren(muted(sprache === 'de' ? 'Lade …' : 'Loading …'));
  try {
    const r = await fetch('../pakete/' + encodeURIComponent(name) + '.zip');
    if (!r.ok) throw new Error(r.status);
    const p = await window.Paket.lies(name + '.zip', await r.arrayBuffer(), [], null);
    if (wahl.value !== name) return;
    const buch = p.buecher[0], figuren = buch.kapitel.filter(window.Tanz.hatSchritte);
    rahmen.replaceChildren();
    window.Tanzen.ansicht(figuren, el, button, muted, 'en', buch.tanzbilder, { name: buch.titel, quelle: window.Tanz.quelle(buch.kapitel), ausgabe }).render(rahmen);
    window.scrollTo(0, 0);
  } catch (e) {
    rahmen.replaceChildren(muted((sprache === 'de' ? 'Laden fehlgeschlagen: ' : 'Loading failed: ') + e.message));
  }
}
wahl.onchange = () => lade(wahl.value);

// Umfang der Ansage wie in den Einstellungen der App; gilt ab dem nächsten angesagten Schritt.
const umfangWahl = document.querySelector('#umfangwahl select');
document.querySelector('#umfangwahl span').textContent = sprache === 'de' ? 'Ansage ' : 'Calls ';
// Einmalig auf die neuen Anweisungen stellen, auch wenn früher etwas anderes gewählt war.
try { if (!localStorage.getItem('demo.rufe')) { window.Tanzen.setzeUmfang('rufe'); localStorage.setItem('demo.rufe', '1'); } } catch (e) { /* nur Komfort */ }
umfangWahl.append(...[['rufe', 'Kurze Anweisungen', 'Short calls'], ['kopf', 'Nur Überschriften', 'Headings only'], ['teil', 'Überschriften und Teilüberschriften', 'Headings and sub-headings'],
  ['alles', 'Alles vorlesen', 'Everything']].map(([wert, de, en]) => el('option', { value: wert }, sprache === 'de' ? de : en)));
umfangWahl.value = window.Tanzen.umfang();
umfangWahl.onchange = () => { ausgabe.probeEnde(); window.Tanzen.setzeUmfang(umfangWahl.value); };
lade(TAENZE[0]);
