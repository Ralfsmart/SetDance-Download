// Paket (ZIP) einlesen: Lernkarten (.csv), Bücher (.md, .txt, .docx) und ihre Übersetzungen („…_deutsch“).
// Reine Logik, es wird nichts gespeichert. Läuft auch in Node (Tests).
(function (global) {
  'use strict';
  const node = typeof module !== 'undefined';
  const K = node ? require('./kern.js') : global.Kern;
  const T = node ? require('./texte.js') : global.Texte;
  const TC = node ? require('./tanzcsv.js') : global.TanzCsv;

  const UEBERSETZUNG = /[ _-](deutsch|de)$/i;
  const BILDLISTE = /(^tanzbilder|\.bilder)\.csv$/i;
  // „rufe.csv“ oder „<Name>.rufe.csv“: kurze Rufe je Bewegung für die Tanzansicht.
  const RUFLISTE = /(^|\.)rufe\.csv$/i;
  const kurz = pfad => pfad.split('/').pop();
  const stamm = pfad => kurz(pfad).replace(/\.[^.]*$/, '');
  const gruppenName = datei => stamm(datei).replace(/\s*\(\d+\)$/, '').replace(/_+/g, ' ').trim() || 'Paket';

  // Tanz-CSV als Buch (und gegebenenfalls Übersetzung) zu den Texten legen
  async function alsTanz(name, csv, texte, wandle) {
    const md = TC.zuMarkdown(csv);
    const lies = async (datei, inhalt) => {
      const bytes = new TextEncoder().encode(inhalt);
      texte.push({ name: datei, gelesen: await T.lies(datei, bytes.buffer, K.decode, wandle) });
    };
    await lies(stamm(name) + '.md', md.original);
    if (md.deutsch) await lies(stamm(name) + '_deutsch.md', md.deutsch);
  }

  // „tanzbilder.csv“ im Paket ordnet den Takten jeder Figur Zeichnungen aus dem Ordner „bilder“ zu.
  // „vorrat“ hält jedes gelesene Bild nur einmal, auch wenn mehrere Tänze es zeigen.
  async function liesBilder(buffer, eintraege, liste, uebersprungen, vorrat) {
    const ordner = liste.slice(0, liste.length - kurz(liste).length) + 'bilder/';
    const bilder = {}, zuordnung = [];
    const bild = async name => {
      if (!name) return '';
      if (name in vorrat) bilder[name] = vorrat[name];
      if (!(name in bilder)) {
        const pfad = ordner + name + '.png';
        if (!/^[\w-]+$/.test(name) || !eintraege.has(pfad)) { uebersprungen.push('Bild fehlt: ' + name); return ''; }
        const url = T.alsDataUrl(await T.datei(buffer, eintraege.get(pfad)), 'image/png');
        if (!T.istBild(url)) return '';
        bilder[name] = vorrat[name] = url;
      }
      return name;
    };
    const text = K.decode(await T.datei(buffer, eintraege.get(liste)));
    for (const zeile of text.split(/\r?\n/).slice(1)) {
      const [figur, ab, takte, name, haltung, hinweis] = zeile.split(';').map(f => f.trim());
      if (!(Number(figur) > 0 && Number(ab) > 0 && Number(takte) > 0) || !await bild(name)) continue;
      const dazu = [];
      for (const h of (haltung || '').split('+')) if (await bild(h)) dazu.push(h);
      zuordnung.push({ figur: Number(figur), ab: Number(ab), takte: Number(takte), bild: name, haltung: dazu, hinweis: hinweis || '' });
    }
    return zuordnung.length ? { bilder, liste: zuordnung } : null;
  }

  // Spalten: Figur;Abschnitt;Takte;Wer;Ruf;Gleichzeitig. Ergebnis je Figur (Nummer - 1) eine Liste aus
  // Überschriften (Text) und Rufen [Takte, Wer, Ruf, Gleichzeitig].
  function liesRufe(text) {
    const figuren = [];
    for (const zeile of text.replace(/^\ufeff/, '').split(/\r?\n/).slice(1)) {
      const [figur, abschnitt, takte, wer, ruf, dazu] = zeile.split(';').map(f => f.trim().replace(/^"(.*)"$/, '$1'));
      const n = Number(figur);
      if (!(n > 0 && n <= 30 && Number(takte) > 0 && wer && ruf)) continue;
      const liste = figuren[n - 1] || (figuren[n - 1] = []);
      if (abschnitt) liste.push(abschnitt);
      liste.push([Number(takte), wer, ruf, dazu || '']);
    }
    return figuren.length ? Array.from(figuren, f => f || []) : null;
  }

  // Eine einzelne Tanz-CSV wird wie ein Paket mit einer Datei behandelt.
  async function liesTanz(dateiname, buffer, wandle) {
    const csv = K.decode(buffer);
    if (!TC.istTanz(csv)) throw new Error('In der CSV fehlen die Spalten Figur, Takte und Anweisung.');
    const texte = [];
    await alsTanz(dateiname, csv, texte, wandle);
    return fertig(dateiname, [], texte, []);
  }

  async function lies(dateiname, buffer, bestand, wandle) {
    if (/\.csv$/i.test(dateiname)) return liesTanz(dateiname, buffer, wandle);
    let eintraege;
    try { eintraege = T.verzeichnis(buffer); }
    catch (e) { throw new Error('Das ist keine gültige ZIP-Datei.'); }
    const namen = [...eintraege.keys()].filter(n => !n.endsWith('/') && !n.startsWith('__MACOSX') && !kurz(n).startsWith('.') && !kurz(n).startsWith('~')).sort();
    if (namen.length > 500) throw new Error('Das Paket enthält zu viele Dateien.');
    const uebersprungen = [], karten = [], texte = [];
    let stand = bestand;
    for (const n of namen) {
      const art = (/\.([^./]+)$/.exec(n) || [])[1];
      const endung = (art || '').toLowerCase();
      if (BILDLISTE.test(kurz(n)) || RUFLISTE.test(kurz(n)) || /(^|\/)bilder\/[^/]+\.png$/i.test(n)) continue;
      try {
        if (!['csv', 'md', 'markdown', 'txt', 'docx'].includes(endung)) { uebersprungen.push(kurz(n) + ': Dateiart wird nicht unterstützt'); continue; }
        const bytes = await T.datei(buffer, eintraege.get(n));
        const inhalt = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        if (endung === 'csv' && TC.istTanz(K.decode(inhalt))) await alsTanz(kurz(n), K.decode(inhalt), texte, wandle);
        else if (endung === 'csv') {
          const r = K.parseCsv(K.decode(inhalt), stand, gruppenName(dateiname)); // ohne Spalte „Sammlung“: Name des Pakets
          karten.push(...r.cards);
          stand = K.applyImport(stand, r.cards, 'merge');
          if (r.errors.length) uebersprungen.push(kurz(n) + ': ' + r.errors.length + ' Zeilen fehlerhaft');
        } else texte.push({ name: kurz(n), gelesen: await T.lies(kurz(n), inhalt, K.decode, wandle) });
      } catch (e) { uebersprungen.push(kurz(n) + ': ' + e.message); }
    }
    const ergebnis = fertig(dateiname, karten, texte, uebersprungen);
    const vorrat = {};
    // „<Name>.bilder.csv“ gehört zum Tanz „<Name>.csv“ (ein Paket mit vielen Tänzen).
    const eigene = namen.filter(n => /\.bilder\.csv$/i.test(n));
    for (const n of eigene) {
      const titel = kurz(n).replace(/\.bilder\.csv$/i, '').toLowerCase();
      const ziel = ergebnis.buecher.find(x => x.titel.toLowerCase() === titel || x.datei === titel);
      const tanzbilder = ziel && await liesBilder(buffer, eintraege, n, uebersprungen, vorrat);
      if (tanzbilder) ziel.tanzbilder = tanzbilder;
      else if (!ziel) uebersprungen.push(kurz(n) + ': kein passender Tanz');
    }
    const liste = namen.find(n => kurz(n).toLowerCase() === 'tanzbilder.csv');
    const tanzbilder = liste && await liesBilder(buffer, eintraege, liste, uebersprungen, vorrat);
    // Diese Bilder gehören zu dem Buch mit den meisten Schritten.
    if (tanzbilder) {
      const zahl = b => b.kapitel.reduce((s, k) => s + k.absaetze.filter(a => /\d+\s*(bars?|takte?)\b[\s.)\]]*$/i.test(a.t)).length, 0);
      const ziel = ergebnis.buecher.slice().sort((a, b) => zahl(b) - zahl(a))[0];
      if (ziel) ziel.tanzbilder = tanzbilder;
    }
    for (const n of namen.filter(x => RUFLISTE.test(kurz(x)))) {
      const titel = kurz(n).replace(/\.?rufe\.csv$/i, '').toLowerCase();
      // „rufe.csv“ ohne Namen passt nur, wenn das Paket genau einen Tanz enthält.
      const ziel = titel ? ergebnis.buecher.find(x => x.titel.toLowerCase() === titel || x.datei === titel)
        : ergebnis.buecher.length === 1 && ergebnis.buecher[0];
      const rufe = ziel && liesRufe(K.decode(await T.datei(buffer, eintraege.get(n))));
      if (rufe) ziel.rufe = rufe;
      else uebersprungen.push(kurz(n) + ': kein passender Tanz oder keine Rufe');
    }
    return ergebnis;
  }

  // Übersetzungen zuordnen und das Ergebnis zusammenstellen
  function fertig(dateiname, karten, texte, uebersprungen) {
    const schluessel = name => stamm(name).toLowerCase();
    const uebersetzungen = new Map(texte.filter(x => UEBERSETZUNG.test(stamm(x.name))).map(x => [schluessel(x.name).replace(UEBERSETZUNG, ''), x]));
    const zahl = {};
    for (const c of karten) if (c.sprache && c.sprache !== 'de') zahl[c.sprache] = (zahl[c.sprache] || 0) + 1;
    const kartenSprache = Object.keys(zahl).sort((a, b) => zahl[b] - zahl[a])[0];
    const buecher = [];
    for (const x of texte.filter(x => !UEBERSETZUNG.test(stamm(x.name)))) {
      let kapitel = x.gelesen.kapitel, uebersetzt = 0;
      const u = uebersetzungen.get(schluessel(x.name));
      if (u) {
        uebersetzungen.delete(schluessel(x.name));
        const r = T.mitUebersetzung(kapitel, u.gelesen.kapitel);
        kapitel = r.kapitel; uebersetzt = r.passend;
        if (r.fehler.length) uebersprungen.push(u.name + ': ohne Übersetzung bleiben ' + r.fehler.join(', '));
      }
      const erkannt = T.erkenneSprache(kapitel.flatMap(k => k.absaetze.map(a => a.t)).join(' '));
      // Erkannt werden nur wenige Sprachen: Bei fremden Texten zählt die Sprache der Karten (z. B. fi).
      const sprache = erkannt === 'de' ? 'de' : kartenSprache || erkannt || 'es';
      buecher.push({ titel: x.gelesen.titel, datei: schluessel(x.name), sprache, kapitel, uebersetzt });
    }
    for (const u of uebersetzungen.values()) uebersprungen.push(u.name + ': kein passender Text zu dieser Übersetzung');
    if (!karten.length && !buecher.length) throw new Error('Im Paket wurde nichts Lesbares gefunden.\n' + uebersprungen.slice(0, 8).join('\n'));
    return { gruppe: gruppenName(dateiname), karten, sammlungen: [...new Set(karten.map(c => c.sammlung))], buecher, uebersprungen };
  }

  // Bücher des Pakets in die Bibliothek übernehmen. Gleicher Name = dasselbe Buch: Kapitel-IDs (Lesezeichen),
  // gewählte Sprache und – wenn das Paket keine mitbringt – die Übersetzung bleiben erhalten.
  // „gruppe“ ist der Name des Pakets; eine selbst gewählte Gruppe und ein getauschter Text bleiben.
  function mitBuechern(buecher, neue, nurNeues, neueId, gruppe) {
    const liste = buecher.slice();
    for (const n of neue) {
      const i = liste.findIndex(b => b.titel === n.titel);
      const vorher = i >= 0 ? liste[i] : null;
      const inGruppe = vorher && typeof vorher.gruppe === 'string' ? vorher.gruppe : gruppe || '';
      if (vorher && nurNeues) { liste[i] = { ...vorher, gruppe: inGruppe }; continue; }
      const tauschen = vorher ? !!vorher.getauscht : !!inGruppe && liste.some(b => b.gruppe === inGruppe && b.getauscht);
      const alt = vorher && vorher.getauscht ? T.vertauscht(vorher) : vorher;
      const frei = alt ? alt.kapitel.slice() : [];
      const absaetze = frei.flatMap(k => k.absaetze);
      const kapitel = n.kapitel.map(k => {
        const j = frei.findIndex(x => x.titel === k.titel);
        return { id: j >= 0 ? frei.splice(j, 1)[0].id : neueId('t'), titel: k.titel, absaetze: T.behalteUebersetzung(absaetze.filter(a => !k.absaetze.some(x => x.u && x.t === a.t)), k.absaetze) };
      });
      // Selbst hinzugefügte Kapitel, die das Paket nicht kennt, bleiben.
      let buch = { id: alt ? alt.id : neueId('b'), titel: n.titel, sprache: (alt && alt.sprache) || n.sprache, kapitel: kapitel.concat(frei), ...(inGruppe || alt ? { gruppe: inGruppe } : {}) };
      const tanzbilder = n.tanzbilder || (vorher && vorher.tanzbilder);
      if (tanzbilder) buch.tanzbilder = tanzbilder;
      const rufe = n.rufe || (vorher && vorher.rufe);
      if (rufe) buch.rufe = rufe;
      if (tauschen && T.hatUebersetzung(buch.kapitel)) buch = T.vertauscht(buch);
      if (alt) liste[i] = buch; else liste.push(buch);
    }
    return liste;
  }

  const api = { lies, mitBuechern, gruppenName };
  if (node) module.exports = api; else global.Paket = api;
})(this);
