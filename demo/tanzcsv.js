// Ein Tanz als CSV (Figur;Rhythmus;Nr;Takte;Anweisung[;Gruppe;Deutsch;Quelle]) wird zu Markdown,
// damit er wie jedes andere Buch eingelesen wird. Reine Logik, läuft auch in Node (Tests).
(function (global) {
  'use strict';
  const node = typeof module !== 'undefined';
  const K = node ? require('./kern.js') : global.Kern;

  // Anführungszeichen, Semikolon und Zeilenumbrüche innerhalb eines Feldes
  function zeilen(text) {
    const alle = [];
    let zeile = [], feld = '', offen = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (offen) {
        if (c === '"' && text[i + 1] === '"') { feld += '"'; i++; } else if (c === '"') offen = false; else feld += c;
      } else if (c === '"' && !feld) offen = true;
      else if (c === ';') { zeile.push(feld); feld = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; zeile.push(feld); alle.push(zeile); zeile = []; feld = ''; }
      else feld += c;
    }
    if (feld || zeile.length) { zeile.push(feld); alle.push(zeile); }
    return alle.filter(z => z.some(f => f.trim()));
  }

  const spalten = kopf => kopf.map(s => s.replace(/^﻿/, '').trim().toLowerCase());
  const istTanz = text => {
    const kopf = spalten((zeilen(text.slice(0, 500))[0]) || []);
    return ['figur', 'takte', 'anweisung'].every(s => kopf.includes(s));
  };

  function zuMarkdown(text) {
    const [kopf, ...rest] = zeilen(text);
    const namen = spalten(kopf);
    const wert = (z, name) => (z[namen.indexOf(name)] || '').replace(/\s+/g, ' ').trim();
    const figuren = [], quellen = [];
    let zweisprachig = false;
    rest.forEach((z, i) => {
      const figur = wert(z, 'figur'), anweisung = wert(z, 'anweisung'), takte = Number(wert(z, 'takte'));
      if (wert(z, 'quelle')) quellen.push(wert(z, 'quelle'));
      if (!figur && !anweisung) return;
      if (!figur || !anweisung || !(takte > 0)) throw new Error('Zeile ' + (i + 2) + ': Figur, Anweisung und Takte (Zahl) werden gebraucht.');
      let f = figuren.find(x => x.name === figur);
      if (!f) figuren.push(f = { name: figur, rhythmus: wert(z, 'rhythmus') || 'Reel', zeilen: [], summe: 0 });
      if (wert(z, 'deutsch')) zweisprachig = true;
      f.summe += takte;
      f.zeilen.push({ takte, anweisung, gruppe: wert(z, 'gruppe'), deutsch: wert(z, 'deutsch') });
    });
    if (!figuren.length) throw new Error('Die Datei enthält keine Schritte.');

    // Eine Quellenangabe, die auf „16 bars“ endet, darf nicht als Tanzschritt zählen.
    const ohneTakte = q => q.replace(/(bars?|takte?)[\s.)\]]*$/i, '$1 …');
    const baue = deutsch => {
      const aus = [];
      for (const f of figuren) {
        aus.push('# ' + f.name + ' (' + f.rhythmus + ') ' + f.summe + (deutsch ? ' Takte' : ' bars'), '');
        let gruppe = '', hatteGruppe = false, nr = 0;
        for (const z of f.zeilen) {
          nr++;
          if (z.gruppe && z.gruppe !== gruppe) { aus.push(z.gruppe, ''); hatteGruppe = true; }
          gruppe = z.gruppe;
          const t = (deutsch && z.deutsch) || z.anweisung;
          // Die Taktzahl der Spalte muss am Ende stehen; „(2 bars)“ mitten im Schritt zählt nicht.
          const am = /(\d+)\s*(?:bars?|takte?)[\s.]*$/i.exec(t);
          const mit = am && Number(am[1]) === z.takte ? t : t.replace(/[\s.]+$/, '') + '. ' + z.takte + (deutsch ? ' Takte' : ' bars');
          // Nach einer Gruppe braucht ein Schritt ohne Gruppe eine Nummer, sonst zählte er noch dazu.
          if (z.gruppe) aus.push('- ' + mit);
          else aus.push(hatteGruppe && !/^\d+\./.test(mit) ? nr + '\\. ' + mit : mit);
          aus.push('');
        }
      }
      if (quellen.length) aus.push('# ' + (deutsch ? 'Quelle' : 'Source'), '', ...quellen.flatMap(q => [ohneTakte(q), '']));
      return aus.join('\n');
    };
    return { original: baue(false), deutsch: zweisprachig ? baue(true) : null };
  }

  const api = { istTanz, zuMarkdown, zeilen };
  if (node) module.exports = api; else global.TanzCsv = api;
})(this);
