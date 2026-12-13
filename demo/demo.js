// Demo der Tanzansicht im Browser. tanzen.js ist unverändert aus der App; hier werden nur die
// Pakete geladen und für ?lang=en die deutschen Bedientexte übersetzt.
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

// Nur innerhalb der Demo rollen, damit die umgebende Seite nicht mitspringt.
Element.prototype.scrollIntoView = function () {
  const r = this.getBoundingClientRect();
  window.scrollBy({ top: r.bottom - window.innerHeight + 40, behavior: 'smooth' });
};

const EN = [
  [/Start auf der „1“/g, 'Start on the “1”'], [/⏹ Stopp/g, '⏹ Stop'], [/^Tippen$/, 'Tap'],
  [/🎤 Mithören aus/g, '🎤 Stop listening'], [/🎤 Mithören/g, '🎤 Listen'], [/^Takt ([−+])$/, 'Bar $1'], [/^Figur$/, 'Figure'],
  [/^Figur beendet$/, 'Figure finished'], [/^Takt (\d+) von (\d+) · im Schritt (\d+) von (\d+)$/, 'Bar $1 of $2 · step bar $3 of $4'],
  [/^Danach: /, 'Next: '], [/^([\d.]+) s je Takt$/, '$1 s per bar'], [/^Tempo noch unbekannt$/, 'Tempo not known yet'],
  [/^Tempo kommt vom Mikrofon\.$/, 'Tempo comes from the microphone.'],
  [/^Tempo geschätzt.*$/, 'Tempo estimated – more exact with “Listen” or 5 taps.'],
  [/^Tipp (\d) von 5.*$/, 'Tap $1 of 5 – on every “1”.'],
  [/^Mikrofon aus\.$/, 'Microphone off.'], [/^Hier ist kein Mikrofon verfügbar\.$/, 'No microphone available here.'],
  [/^Mikrofon wird geöffnet …$/, 'Opening the microphone …'], [/^Mikrofon nicht freigegeben\.$/, 'Microphone not allowed.'],
  [/^Mikrofon: höre zu\. Auf.*$/, 'Microphone: listening. Press Start on the “1”.'], [/^Mikrofon: höre zu …$/, 'Microphone: listening …'],
  [/^Mikrofon: kein klarer Takt.*$/, 'Microphone: no clear beat – counting on steadily.'],
  [/^Mikrofon: folgt der Musik \(Signal gut\)$/, 'Microphone: following the music (good signal)'],
  [/^Mikrofon: folgt der Musik \(Signal schwach\)$/, 'Microphone: following the music (weak signal)'],
  [/^Mikrofon: lernt den Takt \(Signal gut\)$/, 'Microphone: learning the beat (good signal)'],
  [/^Mikrofon: lernt den Takt \(Signal schwach\)$/, 'Microphone: learning the beat (weak signal)']
];

function uebersetze(wurzel) {
  const gang = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  for (let n = gang.nextNode(); n; n = gang.nextNode()) {
    // Die Tanzschritte selbst kommen schon in der richtigen Sprache aus dem Paket.
    if (n.parentElement.closest('.tanz-liste, .tanz-jetzt, option')) continue;
    const neu = EN.reduce((t, [a, b]) => t.replace(a, b), n.nodeValue);
    if (neu !== n.nodeValue) n.nodeValue = neu;
  }
}

const rahmen = document.getElementById('ansicht');
const wahl = document.querySelector('#tanzwahl select');
document.querySelector('#tanzwahl span').textContent = sprache === 'de' ? 'Tanz ' : 'Dance ';
if (sprache === 'en') new MutationObserver(() => uebersetze(rahmen)).observe(rahmen, { childList: true, subtree: true, characterData: true });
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
    window.Tanzen.ansicht(figuren, el, button, muted, 'en', buch.tanzbilder).render(rahmen);
    window.scrollTo(0, 0);
  } catch (e) {
    rahmen.replaceChildren(muted((sprache === 'de' ? 'Laden fehlgeschlagen: ' : 'Loading failed: ') + e.message));
  }
}
wahl.onchange = () => lade(wahl.value);
lade(TAENZE[0]);
