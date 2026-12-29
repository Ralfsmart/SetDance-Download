// Korrekturseite: Tanz wählen, Rufe ansehen, Korrekturen an das Google-Formular übergeben.
(function () {
  'use strict';
  const FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSfGJhcHrNyf8-gHO2ji7el2cy0K9Cst5-hpQiEsEL7il0fkuQ/viewform';
  const el = id => document.getElementById(id);
  const neu = (art, text) => { const e = document.createElement(art); if (text !== undefined) e.textContent = text; return e; };
  const wahl = el('tanz'), inhalt = el('inhalt'), feld = el('text'), meldung = el('meldung');
  const speicher = {
    lies: n => { try { return localStorage.getItem('sd.korr.' + n) || ''; } catch (e) { return ''; } },
    setze: (n, t) => { try { localStorage.setItem('sd.korr.' + n, t); } catch (e) { /* nur Komfort */ } }
  };
  const de = () => document.documentElement.lang === 'de';

  wahl.add(new Option('— choose a dance / Tanz wählen —', ''));
  Object.keys(window.TAENZE).sort().forEach(n => wahl.add(new Option(n, n)));

  function zeige() {
    const name = wahl.value;
    inhalt.textContent = ''; meldung.textContent = '';
    feld.value = speicher.lies(name);
    (window.TAENZE[name] || []).forEach(figur => {
      inhalt.append(neu('h3', figur.titel));
      figur.schritte.forEach(([text, rufe]) => {
        inhalt.append(neu('p', text));
        const tabelle = neu('table');
        rufe.forEach(([von, bis, wer, ruf, unsicher]) => {
          const z = tabelle.insertRow();
          if (unsicher) z.className = 'x';
          [von + '–' + bis, wer, ruf].forEach(t => z.insertCell().textContent = t);
          const knopf = neu('button', '✎');
          knopf.type = 'button'; knopf.setAttribute('aria-label', 'Correct ' + ruf);
          knopf.onclick = () => {
            feld.value += (feld.value && !feld.value.endsWith('\n') ? '\n' : '') +
              'Figure ' + figur.nr + ', bars ' + von + '-' + bis + ', ' + wer + ' "' + ruf + '": ';
            speicher.setze(name, feld.value);
            feld.focus(); feld.setSelectionRange(feld.value.length, feld.value.length);
          };
          z.insertCell().append(knopf);
        });
        inhalt.append(tabelle);
      });
    });
  }

  wahl.onchange = zeige;
  feld.oninput = () => speicher.setze(wahl.value, feld.value);
  el('senden').onclick = () => {
    const name = wahl.value, text = feld.value.trim();
    if (!name || !text) {
      meldung.textContent = de() ? 'Bitte erst einen Tanz wählen und eine Korrektur schreiben.' : 'Please choose a dance and write a correction first.';
      return;
    }
    let adresse = FORM + '?usp=pp_url&entry.1605692667=' + encodeURIComponent(name);
    const ganz = adresse + '&entry.1576816100=' + encodeURIComponent(text);
    if (ganz.length < 1800) {
      adresse = ganz;
      meldung.textContent = de() ? 'Im Formular unten auf „Senden“ tippen.' : 'Press “Submit” at the bottom of the form.';
    } else {
      // Zu lang für die Adresse: über die Zwischenablage.
      feld.select();
      if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
      meldung.textContent = de() ? 'Der Text ist lang: im Formular bei „Corrections“ einfügen (vorher hier kopieren, falls nötig).'
        : 'Long text: paste it into “Corrections” in the form (copy it here first if necessary).';
    }
    window.open(adresse, '_blank', 'noopener');
  };
})();
