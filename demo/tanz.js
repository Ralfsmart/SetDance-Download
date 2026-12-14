// Tanzschritte mit Takten aus den Kapiteln eines Pakets ableiten. Reine Logik, läuft auch in Node (Tests).
// Ein Absatz, der auf „8 bars“ bzw. „8 Takte“ endet, ist ein Schritt. Absätze ohne Takte
// („3. Top couples:“) gelten als Überschrift für die folgenden Schritte.
(function (global) {
  'use strict';
  const TAKTE = /(\d+)\s*(?:bars?|takte?)\b[\s.)\]]*$/i;
  const RHYTHMUS = /\(([^)]*(?:reel|jig|polka|slide|hornpipe)[^)]*)\)/i;

  // „5. Side couples now dance 3. 40 bars“: die Side-Paare wiederholen ab Abschnitt 3.
  const WIEDERHOLT = /\bside\b.*?\b(?:dance|repeat|lead)\s+(\d+)\b/i;
  const ENDZAHL = /[\s.]*\d+\s*(?:bars?|takte?)[\s.)\]]*$/i;

  // Die Schritte ab Abschnitt „nummer“, die zusammen genau „takte“ Takte lang sind – sonst null.
  function wiederholung(schritte, nummer, takte) {
    const von = schritte.findIndex(s => s.abschnitt === nummer);
    let summe = 0;
    for (let i = von; von >= 0 && i < schritte.length && summe < takte; i++) {
      summe += schritte[i].takte;
      if (summe === takte) return schritte.slice(von, i + 1);
    }
    return null;
  }

  const takteAm = text => { const m = TAKTE.exec(text || ''); return m ? Number(m[1]) : 0; };

  // vorspiel: Takte Einleitung vor dem ersten Schritt (0 = keins). Ohne Angabe: der Unterschied
  // zwischen der Taktzahl in der Überschrift und der Summe der Schritte (höchstens 16).
  function figur(kapitel, vorspiel) {
    if (vorspiel === undefined) {
      const ohne = figur(kapitel, 0), rest = ohne.soll - ohne.summe;
      return ohne.schritte.length && rest > 0 && rest <= 16 ? figur(kapitel, rest) : ohne;
    }
    const schritte = [];
    let kopf = null, ab = 1, vor = []; // vor: Zeilen ohne Takte, die zum nächsten Schritt gehören
    let offen = null; // Überschrift, unter der noch kein Schritt stand
    let abschnitt = 0; // Nummer des laufenden Hauptpunkts
    const nimm = (t, u, takte, kopfT, l) => { schritte.push({ t, u: u || '', takte, ab, abschnitt, kopf: kopfT, l: l ? 1 : 0, vor, nach: [] }); vor = []; ab += takte; };
    if (vorspiel > 0) nimm('Vorspiel', '', vorspiel, null);
    for (const a of kapitel.absaetze) {
      if (a.h) continue;
      const takte = takteAm(a.t);
      const punkt = !a.l && /^(\d+)[.\s]/.exec(a.t);
      if (punkt) abschnitt = Number(punkt[1]);
      if (!takte) {
        // Unterpunkte ohne Takte sind Erläuterungen, Hauptpunkte sind Überschriften.
        if (a.l) vor.push({ t: a.t, u: a.u || '' });
        else { if (offen) vor.push(offen); kopf = offen = { t: a.t, u: a.u || '' }; }
        continue;
      }
      if (!a.l && /^\d+\./.test(a.t)) kopf = null; // neuer nummerierter Hauptpunkt
      const w = WIEDERHOLT.exec(a.t);
      const noch = w && wiederholung(schritte, Number(w[1]), takte);
      if (noch) {
        // Die Teilfiguren erscheinen noch einmal einzeln, unter der Zeile der Side-Paare.
        const seiten = { t: a.t.replace(ENDZAHL, '.'), u: (a.u || '').replace(ENDZAHL, '.') };
        if (offen) vor.push(offen);
        for (const s of noch) nimm(s.t, s.u, s.takte, seiten, s.l);
        kopf = null;
      } else nimm(a.t, a.u, takte, kopf, a.l);
      offen = null;
    }
    if (offen) vor.push(offen);
    if (vor.length && schritte.length) schritte[schritte.length - 1].nach = vor;
    const titel = kapitel.titel || '';
    const soll = takteAm(titel);
    const r = RHYTHMUS.exec(titel);
    const summe = ab - 1 - (vorspiel > 0 ? vorspiel : 0);
    return { titel, schritte, gesamt: ab - 1, summe, soll, rhythmus: r ? r[1].replace(/s$/i, '') : 'Reel' };
  }

  // Index des Schritts, der im Takt „takt“ (ab 1) dran ist
  function schrittIn(fig, takt) {
    let i = 0;
    while (i + 1 < fig.schritte.length && fig.schritte[i + 1].ab <= takt) i++;
    return i;
  }

  const hatSchritte = kapitel => figur(kapitel, 0).schritte.length > 0;

  // Absatz mit Autor, Link und Rechten aus dem Quellenkapitel eines Tanzes, sonst null.
  function quelle(kapitel) {
    const k = kapitel.find(x => /source|copyright|quelle|urheber/i.test(x.titel || ''));
    return (k && k.absaetze.find(a => !a.h)) || null;
  }
  // „Joe O'Hara · setdanceteacher.ie“ für die Tanzliste
  function quelleKurz(absatz) {
    const text = absatz ? absatz.t : '';
    const autor = /(?:written by|geschrieben von)\s+([^.]+)\./i.exec(text);
    const seite = /https?:\/\/(?:www\.)?([^\/\s]+)/i.exec(text);
    return [autor && autor[1], seite && seite[1]].filter(Boolean).join(' · ');
  }

  // Ein Absatz ohne Nummer, Taktzahl und Klammern
  const blank = t => t.replace(ENDZAHL, '.').replace(/\([^)]*\)/g, '').replace(/\s+([.,:])/g, '$1').replace(/\s{2,}/g, ' ')
    .replace(/^\s*\d+[.)]\s*/, '').trim();
  // Sein Anfang: bis zum Doppelpunkt, sonst bis zum ersten Komma oder Punkt ab vier Wörtern.
  function anfang(t) {
    const doppel = t.indexOf(':');
    if (doppel > 0 && doppel < 60) return t.slice(0, doppel);
    let ende = 0;
    for (const m of t.matchAll(/[,.;](?=\s|$)/g)) {
      ende = m.index;
      if (t.slice(0, ende).split(/\s+/).length >= 4) break;
    }
    return (ende ? t.slice(0, ende) : t).replace(/[.,;:]$/, '');
  }

  // Was die Ansage für den nächsten Schritt n nach dem Schritt s sagt, als Liste von Texten ('' = nichts).
  // umfang: 'alles' · 'teil' = Überschriften und Teilüberschriften · 'kopf' = nur Überschriften.
  // Überschrift ist eine Zwischenzeile („Top couples:“) oder ein nummerierter Hauptpunkt, Teilüberschrift der
  // Anfang eines Schritts: bis zum Doppelpunkt, sonst bis zum ersten Komma oder Punkt ab vier Wörtern.
  function ansage(n, s, umfang, text) {
    const ohne = x => blank(text(x));
    const kurz = x => anfang(ohne(x));
    const neu = n.kopf && n.kopf !== s.kopf ? ohne(n.kopf).replace(/[.:]$/, '') : '';
    const haupt = !n.kopf && /^\s*\d+[.)]/.test(n.t);
    const rest = umfang === 'kopf' ? (haupt ? kurz(n) : '') : umfang === 'teil' ? kurz(n) : ohne(n);
    return neu && rest ? neu + ': ' + rest : neu || rest;
  }

  // Tempo aus zwei angetippten Schritten: Die Takte dazwischen sind bekannt, die Zeit wurde gemessen.
  // anker/tipp = { t: Sekunden, takt }, beat = bisheriges Tempo (Sekunden je Takt), geraten = nur angenommen.
  // Ergibt { beat, anker }; beat ist null, wenn sich daraus nichts Glaubwürdiges rechnen lässt.
  function tempoAusTipps(anker, tipp, beat, geraten) {
    const takte = anker ? tipp.takt - anker.takt : 0;
    if (takte <= 0) return { beat: null, anker: tipp }; // erster Tipp, derselbe Schritt oder zurück
    if (takte < 8) return { beat: null, anker }; // zu kurz zum Rechnen, die längere Strecke behalten
    const neu = (tipp.t - anker.t) / takte;
    const passt = geraten || !beat ? neu >= 0.75 && neu <= 1.65 : Math.abs(neu / beat - 1) <= 0.15;
    return { beat: passt ? neu : null, anker: tipp };
  }

  // Gilt das laufende Tempo als vom Tänzer bestätigt? Nur, solange es nahe am getippten liegt.
  const bestaetigt = (getippt, beat) => getippt > 0 && beat > 0 && Math.abs(beat / getippt - 1) <= 0.08;

  const api = { bestaetigt, tempoAusTipps, ansage, blank, anfang, figur, schrittIn, hatSchritte, takteAm, quelle, quelleKurz };
  if (typeof module !== 'undefined') module.exports = api; else global.Tanz = api;
})(this);
