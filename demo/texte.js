// Eigene Bücher: Word-, Text- und Markdown-Dateien in Kapitel zerlegen und wieder als Text ausgeben.
// Läuft auch in Node (Tests).
(function (global) {
  'use strict';
  const K = typeof module !== 'undefined' ? require('./kern.js') : global.Kern;

  // ---------- Aussprache (entspricht werkzeuge/kapitel_erzeugen.py) ----------
  const AUSSPRACHE = [
    [/§§\s*/g, 'Paragrafen '], [/§\s*/g, 'Paragraf '],
    [/\bAbs\./g, 'Absatz'], [/\bNr\./g, 'Nummer'], [/\bS\.\s*(?=\d)/g, 'Seite '],
    [/\bz\.\s?B\./g, 'zum Beispiel'], [/\bd\.\s?h\./g, 'das heißt'], [/\bu\.\s?a\./g, 'unter anderem'],
    [/\bi\.\s?V\.\s?m\./g, 'in Verbindung mit'], [/\bbzw\./g, 'beziehungsweise'], [/\bggf\./g, 'gegebenenfalls'],
    [/\bvgl\./g, 'vergleiche'], [/\binkl\./g, 'inklusive'], [/\bsog\./g, 'sogenannte'], [/\bca\./g, 'circa'],
    [/\busw\./g, 'und so weiter'], [/\betc\./g, 'et cetera'], [/\bff\./g, 'und folgende'],
    [/\bAbb\./g, 'Abbildung'], [/\bStr\./g, 'Straße'], [/\bDr\./g, 'Doktor'],
    [/\bGdWE\b/g, 'Gemeinschaft der Wohnungseigentümer'], [/\bWEG-/g, 'We-E-Ge-'], [/\bWEG\b/g, 'We-E-Ge'],
    [/\bSE\b/g, 'Sondereigentum'], [/\bGE\b/g, 'Gemeinschaftseigentum'],
    [/m²/g, 'Quadratmeter'], [/€/g, 'Euro'], [/\s*→\s*/g, ', dann '], [/\s*\/\/\s*|\s*\|\s*|\s*·\s*/g, ', '],
    [/[„“”"»«\[\]]/g, ''], [/…/g, ', '], [/[☐■▪●►▶✓✔*_#]/g, '']
  ];

  function saetze(text, grenze) {
    const max = grenze || 600;
    let t = text;
    for (const [muster, ersatz] of AUSSPRACHE) t = t.replace(muster, ersatz);
    t = t.replace(/\s{2,}/g, ' ').trim();
    // Satzende: Satzzeichen vor Großbuchstabe; nicht nach Zahlen („am 29. Juli“).
    const teile = t.replace(/([^\d\s][.!?])\s+(?=[A-ZÄÖÜ(])/g, '$1\n').split('\n');
    const ergebnis = [];
    for (let teil of teile) {
      while (teil.length > max) {
        let schnitt = Math.max(...['; ', ', ', ' '].map(z => teil.lastIndexOf(z, max - 1)));
        if (schnitt <= 0) schnitt = max - 1;
        ergebnis.push(teil.slice(0, schnitt + 1).trim());
        teil = teil.slice(schnitt + 1).trim();
      }
      if (/[A-Za-zÄÖÜäöüß0-9]/.test(teil)) ergebnis.push(teil);
    }
    return ergebnis;
  }

  // Nur eindeutige Vermerke aus Abschriften entfernen; sonstige Klammern gehören zum Text.
  const SCANVERMERK = /\s*\[[^\[\]]*(?:Scanrand|im Scan\b|durch Verschmutzung)[^\[\]]*\]/g;
  const SEITE = /\[Seite \d[^\]]*\]/g;
  function anzeige(t) {
    return t.replace(SEITE, '').replace(SCANVERMERK, '').replace(/\s{2,}/g, ' ').trim();
  }

  function absatz(text, kopf) {
    const t = anzeige(text);
    const s = t ? saetze(t) : [];
    return s.length ? { h: kopf ? 1 : 0, t, s } : null;
  }

  // ---------- Word ----------
  // Inhaltsverzeichnis der ZIP-Datei: Name → Lage der Daten.
  function verzeichnis(buffer) {
    const v = new DataView(buffer), bytes = new Uint8Array(buffer);
    let ende = -1;
    for (let i = buffer.byteLength - 22; i >= 0 && i >= buffer.byteLength - 65557; i--) {
      if (v.getUint32(i, true) === 0x06054b50) { ende = i; break; }
    }
    if (ende < 0) throw new Error('Die Datei ist keine gültige Word-Datei (.docx).');
    const eintraege = new Map();
    let p = v.getUint32(ende + 16, true);
    for (let n = v.getUint16(ende + 10, true); n > 0; n--) {
      const methode = v.getUint16(p + 10, true), groesse = v.getUint32(p + 20, true), roh = v.getUint32(p + 24, true);
      const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), kl = v.getUint16(p + 32, true);
      const lokal = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl));
      eintraege.set(name, { methode, groesse, roh, lokal });
      p += 46 + nl + el + kl;
    }
    return eintraege;
  }

  async function holeBytes(buffer, e) {
    if (e.roh > 30e6) throw new Error('Das Dokument ist zu groß.');
    const v = new DataView(buffer);
    const start = e.lokal + 30 + v.getUint16(e.lokal + 26, true) + v.getUint16(e.lokal + 28, true);
    const daten = new Uint8Array(buffer).slice(start, start + e.groesse);
    if (e.methode === 0) return daten;
    if (e.methode !== 8) throw new Error('Unbekannte Komprimierung in der Word-Datei.');
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Dieses Gerät kann Word-Dateien nicht öffnen. Bitte „Android System WebView“ im Play Store aktualisieren oder als Textdatei speichern.');
    }
    const strom = new Blob([daten]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(strom).arrayBuffer());
  }

  async function entpacke(buffer, gesucht) {
    const e = verzeichnis(buffer).get(gesucht);
    if (!e) throw new Error('Die Datei enthält kein Word-Dokument.');
    return new TextDecoder().decode(await holeBytes(buffer, e));
  }

  // ---------- Bilder ----------
  const BILDTYP = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp' };
  // Nur eingebettete Bilddaten werden angezeigt, nie fremde Adressen.
  const istBild = u => typeof u === 'string' && /^data:image\/(png|jpeg|gif|bmp|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(u);

  function alsDataUrl(bytes, typ) {
    let roh = '';
    for (let i = 0; i < bytes.length; i += 0x8000) roh += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return 'data:' + typ + ';base64,' + btoa(roh);
  }

  // document.xml.rels → Beziehungs-ID → Pfad in der ZIP-Datei (nur eingebettete Dateien)
  function beziehungen(xml) {
    const ziele = new Map();
    for (const m of xml.matchAll(/<Relationship\b([^>]*?)\/?>/g)) {
      const attr = name => (new RegExp('\\b' + name + '="([^"]*)"').exec(m[1]) || [])[1];
      const id = attr('Id'), ziel = attr('Target');
      if (!id || !ziel || attr('TargetMode') === 'External') continue;
      const teile = [];
      for (const t of (ziel.startsWith('/') ? ziel.slice(1) : 'word/' + entwerte(ziel)).split('/')) {
        if (t === '..') teile.pop(); else if (t !== '.' && t) teile.push(t);
      }
      ziele.set(id, teile.join('/'));
    }
    return ziele;
  }

  // Ersetzt die Bildverweise der Blöcke durch die Bilddaten. wandle darf verkleinern oder null liefern.
  async function ladeBilder(buffer, bloecke, wandle) {
    const zaehler = { bilder: 0, uebersprungen: 0 };
    if (!bloecke.some(b => b.bild)) return { bloecke, ...zaehler };
    const dateien = verzeichnis(buffer);
    const rels = dateien.has('word/_rels/document.xml.rels')
      ? beziehungen(await entpacke(buffer, 'word/_rels/document.xml.rels')) : new Map();
    const fertig = new Map();
    const lade = async rid => {
      const pfad = rels.get(rid), e = pfad && dateien.get(pfad);
      const typ = pfad && BILDTYP[pfad.slice(pfad.lastIndexOf('.') + 1).toLowerCase()];
      if (!e || !typ) return false; // z. B. Windows-Metafile oder verknüpftes Bild
      try {
        const bytes = await holeBytes(buffer, e);
        const url = wandle ? await wandle(bytes, typ) : alsDataUrl(bytes, typ);
        if (url === '') return ''; // bewusst weggelassen (winzige Zierbilder)
        return istBild(url) ? url : false;
      } catch (x) { return false; }
    };
    const ergebnis = [];
    for (const b of bloecke) {
      if (!b.bild) { ergebnis.push(b); continue; }
      if (!fertig.has(b.bild)) fertig.set(b.bild, await lade(b.bild));
      const url = fertig.get(b.bild);
      if (url) { ergebnis.push({ bild: url }); zaehler.bilder++; }
      else if (url === false) zaehler.uebersprungen++;
    }
    return { bloecke: ergebnis, ...zaehler };
  }

  const entwerte = s => s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e) => {
    const fest = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
    if (fest[e]) return fest[e];
    return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  });

  function ebene(stil) {
    if (/^(Title|Titel)$/i.test(stil)) return 0;
    const m = /^(?:heading|berschrift|überschrift)\s*(\d)/i.exec(stil);
    return m ? Number(m[1]) : null;
  }

  // document.xml → Blöcke {e: Überschriftenebene oder null, t: Text} oder {bild: Beziehungs-ID}
  function wordBloecke(xml) {
    const bloecke = [];
    const marke = /<(\/?)([\w:]+)([^>]*?)(\/?)>|([^<]+)/g;
    let m, text = '', stil = '', imText = false, ersatz = 0, tabelle = 0, zelle = [], zeile = [], bilder = [], zeilenbilder = [];
    const aussen = []; // Textfelder stecken als Absätze in Absätzen
    const wahl = []; // je mc:AlternateContent: Bildzahl zu Beginn
    let gefunden = 0, geloescht = 0, ersatzBilder = false;
    const merkeBild = rid => { (tabelle ? zeilenbilder : bilder).push({ bild: rid }); gefunden++; };
    const bildVerweis = attr => (/\br:(?:embed|id)="([^"]*)"/.exec(attr) || /\br:(?:link|href)="([^"]*)"/.exec(attr) || [])[1];
    while ((m = marke.exec(xml))) {
      const [, zu, name, attr, leer, inhalt] = m;
      if (inhalt !== undefined) { if (imText && !ersatz) text += entwerte(inhalt); continue; }
      if (name === 'mc:AlternateContent' && !leer) { if (zu) wahl.pop(); else wahl.push(gefunden); continue; }
      // Ersatzdarstellungen enthalten denselben Text noch einmal. Ihr Bild zählt nur, wenn die Hauptdarstellung keines hatte.
      if (name === 'mc:Fallback') {
        if (!leer) { if (!zu && !ersatz) ersatzBilder = wahl[wahl.length - 1] === gefunden; ersatz += zu ? -1 : 1; }
        continue;
      }
      // Bei „Änderungen nachverfolgen“ gelöschte oder wegverschobene Stellen.
      if (name === 'w:del' || name === 'w:moveFrom') { if (!leer) geloescht += zu ? -1 : 1; }
      if ((name === 'a:blip' || name === 'v:imagedata') && !zu) {
        const rid = bildVerweis(attr);
        if (rid && !geloescht && (!ersatz || ersatzBilder)) merkeBild(rid);
        continue;
      }
      if (ersatz) continue;
      // Diagramme und SmartArt sind keine Bilder; sie werden als ausgelassen gezählt.
      if ((name === 'c:chart' || name === 'dgm:relIds') && !zu && !geloescht) { (tabelle ? zeilenbilder : bilder).push({ bild: '?' }); continue; }
      if (name === 'w:t') imText = !zu && !leer;
      else if ((name === 'w:tab' || name === 'w:br') && !zu) text += ' ';
      else if (name === 'w:pStyle') stil = (/w:val="([^"]*)"/.exec(attr) || [])[1] || '';
      else if (name === 'w:tbl' && !leer) tabelle += zu ? -1 : 1;
      else if (name === 'w:p' && !zu && !leer) { aussen.push({ text, stil }); text = ''; stil = ''; }
      else if (name === 'w:p' && zu) {
        const t = text.trim();
        if (t) { if (tabelle) zelle.push(t); else bloecke.push({ e: ebene(stil), t }); }
        bloecke.push(...bilder.splice(0)); // Bilder folgen auf den Text ihres Absatzes
        ({ text, stil } = aussen.pop() || { text: '', stil: '' });
      } else if (name === 'w:tc' && zu) { if (zelle.length) zeile.push(zelle.join(' ')); zelle = []; }
      else if (name === 'w:tr' && zu) {
        if (zeile.length) bloecke.push({ e: null, t: zeile.join(' – ') });
        zeile = [];
        bloecke.push(...zeilenbilder.splice(0)); // Bilder einer Tabellenzeile folgen auf deren Text
      }
    }
    return bloecke;
  }

  // ---------- Text und Markdown ----------
  function textBloecke(text) {
    const zeilen = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
    const markdown = zeilen.some(z => /^#{1,6}\s+\S/.test(z));
    const mitLeerzeilen = zeilen.some((z, i) => !z.trim() && i > 0 && i < zeilen.length - 1);
    const bloecke = [];
    let puffer = [];
    const leere = () => { if (puffer.length) bloecke.push({ e: null, t: puffer.join(' ') }); puffer = []; };
    // Überschriften nur am Anfang, nach Leerzeile, Satzende oder anderer Überschrift – nie mitten im Satz.
    let frei = true;
    for (const roh of zeilen) {
      const z = roh.trim();
      const darf = frei;
      const kopf = /^(#{1,6})\s+(.+)$/.exec(z);
      if (!z) leere();
      else if (kopf) { leere(); bloecke.push({ e: kopf[1].length, t: kopf[2] }); }
      else if (!markdown && darf && /^Kapitel\s+\d+(\s*[:–-]\s*.{0,90})?$/i.test(z) && !/[.;,]$/.test(z)) { leere(); bloecke.push({ e: 1, t: z }); frei = true; continue; }
      else if (!markdown && darf && /^\d{1,2}(\.\d{1,2}){1,3}\s+[A-ZÄÖÜ].{0,80}$/.test(z) && !/[.;,:]$/.test(z)) { leere(); bloecke.push({ e: 2, t: z }); frei = true; continue; }
      else if (/^([-*•]|\d+\))\s+/.test(z)) { leere(); bloecke.push({ e: null, t: z.replace(/^[-*•]\s+/, ''), ...(/^[-*•]/.test(z) ? { punkt: true } : {}) }); }
      else { puffer.push(z); if (!mitLeerzeilen) leere(); }
      frei = !z || !!kopf || /[.!?:]$/.test(z);
    }
    leere();
    return bloecke;
  }

  // ---------- Blöcke → Kapitel ----------
  const VORSPANN = /^(Autor|Transkription|Quelle|Strukturierte Zusammenfassung|Kopfzeile)\b/;

  const haengeAn = (a, bilder) => { if (bilder.length) a.b = (a.b || []).concat(bilder.splice(0)); };

  function kapitelAus(bloecke, ersatzTitel) {
    const kapitel = [];
    const offen = []; // Bilder, die noch auf einen Absatz warten
    let k = null, ausTitel = false;
    const fuege = a => { k.absaetze.push(a); haengeAn(a, offen); };
    const neu = (titel, kopf) => {
      k = { titel, absaetze: [] };
      if (kopf) { const a = absatz(titel, true); if (a) fuege(a); }
      kapitel.push(k);
    };
    let seitenwechsel = false;
    for (const b of bloecke) {
      if (b.bild) {
        const letzter = k && k.absaetze[k.absaetze.length - 1];
        offen.push(b.bild);
        if (letzter) haengeAn(letzter, offen);
        continue;
      }
      if (/^\[Seite \d[^\]]*\]$/.test(b.t)) { seitenwechsel = true; continue; }
      if (/^Kopfzeile\s*:/.test(b.t)) continue;
      const titel = anzeige(b.t);
      if (!titel) continue;
      const umbruch = seitenwechsel;
      seitenwechsel = false;
      if (b.e === 0 || b.e === 1) {
        // Dokumenttitel mit bloßem Vorspann: die folgende Hauptüberschrift benennt das Kapitel.
        if (ausTitel && b.e === 1 && k.absaetze.slice(1).every(a => VORSPANN.test(a.t))) {
          for (const a of kapitel.pop().absaetze) offen.push(...(a.b || []));
        }
        neu(titel, true);
        ausTitel = b.e === 0;
        continue;
      }
      if (!k) neu(ersatzTitel, false);
      const vor = k.absaetze[k.absaetze.length - 1];
      // Nur ein über den Seitenumbruch laufender Satz wird wieder zusammengefügt.
      if (umbruch && b.e === null && vor && !vor.h && !/[.!?:“)]$/.test(vor.t) && /^[a-zäöü]/.test(titel)) {
        const zusammen = absatz(vor.t + ' ' + titel, false);
        if (vor.b) zusammen.b = vor.b;
        k.absaetze[k.absaetze.length - 1] = zusammen;
        continue;
      }
      const a = absatz(b.t, b.e !== null);
      if (a) fuege(b.punkt ? { ...a, l: 1 } : a); // l: Aufzählungspunkt, wird nur angezeigt
    }
    // Übrige Bilder an den letzten Absatz; ein Dokument nur aus Bildern wird ein Kapitel mit dem Dateinamen.
    if (offen.length) {
      const voll = kapitel.filter(x => x.absaetze.length).pop();
      if (voll) haengeAn(voll.absaetze[voll.absaetze.length - 1], offen); else neu(ersatzTitel, true);
    }
    return kapitel.filter(x => x.absaetze.length);
  }

  async function lies(name, buffer, decode, wandle) {
    const kurz = name.replace(/\.[^.]*$/, '').replace(/_+/g, ' ').trim() || 'Neues Buch';
    let bloecke, bilder = 0, uebersprungen = 0;
    if (/\.docx$/i.test(name)) {
      ({ bloecke, bilder, uebersprungen } = await ladeBilder(buffer, wordBloecke(await entpacke(buffer, 'word/document.xml')), wandle));
    }
    else if (/\.(txt|md|markdown)$/i.test(name) || !/\.(pdf|doc|odt|rtf|jpe?g|png)$/i.test(name)) {
      const text = decode(buffer);
      if (/\u0000/.test(text) || /^%PDF|^PK/.test(text)) throw new Error('Das ist keine Textdatei. Möglich sind .docx, .txt und .md.');
      bloecke = textBloecke(text);
    } else throw new Error('Dieses Format geht nicht. Möglich sind .docx, .txt und .md. PDF-Scans bitte vorher transkribieren.');
    const kapitel = kapitelAus(bloecke, kurz);
    if (!kapitel.length) throw new Error('In der Datei wurde kein Text gefunden.');
    // „R“/„L“ ausschreiben, in der Sprache der Datei
    const sprache = erkenneSprache(kapitel.flatMap(k => k.absaetze.map(a => a.t)).join(' ')) === 'de' ? 'de' : 'en';
    const aus = t => K.ausschreiben(t, sprache);
    const fertig = kapitel.map(k => ({ ...k, titel: aus(k.titel),
      absaetze: k.absaetze.map(a => { const t = aus(a.t); return t === a.t ? a : { ...a, t, s: saetze(t) }; }) }));
    return { titel: kurz, kapitel: fertig, bilder, uebersprungen };
  }

  // ---------- Text ausgeben und bearbeiten ----------
  const kapitelBilder = k => k.absaetze.flatMap(a => a.b || []);

  // Mit marken steht an jeder Bildstelle eine Zeile „[Bild n]“ (zum Bearbeiten).
  // Steht so etwas schon im Dokumenttext, schützt es ein unsichtbares Zeichen vor der Verwechslung.
  function kapitelText(k, marken) {
    const teile = [], schuetzen = marken && kapitelBilder(k).length;
    let n = 0;
    k.absaetze.forEach((a, i) => {
      const t = schuetzen ? a.t.replace(/\[(?=Bild \d+\])/g, '[\u2060') : a.t;
      if (!(i === 0 && a.h && a.t === k.titel)) teile.push((a.h ? '## ' : a.l ? '- ' : '') + t);
      if (marken) for (let j = 0; j < (a.b || []).length; j++) teile.push('[Bild ' + (++n) + ']');
    });
    return teile.join('\n\n');
  }
  const buchText = b => b.kapitel.map(k => '# ' + k.titel + '\n\n' + kapitelText(k)).join('\n\n\n') + '\n';

  // Aus Titel und bearbeitetem Text wieder ein Kapitel machen; bilder in der Reihenfolge der Marken.
  function kapitelAusText(titel, text, bilder) {
    const t = titel.trim();
    if (!t) return null;
    const absaetze = [], offen = [];
    const fuege = a => { if (a) { absaetze.push(a); haengeAn(a, offen); } };
    fuege(absatz(t, true));
    // Bekannte Marken (auch mitten in einer Zeile) abtrennen; unbekannte bleiben Text.
    const teile = text.replace(/\r\n?/g, '\n').replace(/\u0000/g, '')
      .replace(/\[Bild (\d+)\]/g, (m, n) => (bilder || [])[n - 1] ? '\u0000' + n + '\u0000' : m)
      .split(/\u0000(\d+)\u0000/);
    teile.forEach((teil, i) => {
      if (i % 2) {
        offen.push(bilder[teil - 1]);
        if (absaetze.length) haengeAn(absaetze[absaetze.length - 1], offen);
        return;
      }
      for (const stueck of teil.split(/\n\s*\n|\n(?=#{1,6}\s)|\n(?=\s*[-*•]\s)|(?<=^#{1,6}\s[^\n]*)\n/m)) {
        const kopf = /^\s*#{1,6}\s+/.test(stueck), punkt = /^\s*[-*•]\s+/.test(stueck);
        const a = absatz(stueck.replace(/^\s*(#{1,6}|[-*•])\s+/, '').replace(/\s*\n\s*/g, ' '), kopf);
        fuege(a && punkt ? { ...a, l: 1 } : a);
      }
    });
    return absaetze.length ? { titel: t, absaetze } : null;
  }

  // ---------- Übersetzung ----------
  // Ordnet die Absätze eines zweiten Textes (z. B. Deutsch) denen des Buches zu: Kapitel und Absätze der Reihe nach.
  // Stimmt in einem Kapitel die Zahl der Absätze nicht, bleibt es unverändert und wird in „fehler“ genannt.
  function mitUebersetzung(kapitel, andere) {
    const fehler = [];
    let passend = 0;
    const text = k => k.absaetze.filter(a => !a.h);
    const neu = kapitel.map((k, i) => {
      const o = andere[i];
      const hier = text(k), dort = o ? text(o) : [];
      if (!o || hier.length !== dort.length || !hier.length) {
        fehler.push(k.titel + (o ? ' (' + hier.length + ' Absätze, in der Übersetzung ' + dort.length + ')' : ' (fehlt in der Übersetzung)'));
        return k;
      }
      passend++;
      let n = 0;
      return { ...k, absaetze: k.absaetze.map((a, j) => a.h ? (j === 0 ? { ...a, u: o.titel } : a) : { ...a, u: dort[n++].t }) };
    });
    return { kapitel: neu, passend, fehler };
  }
  const hatUebersetzung = kapitel => kapitel.some(k => k.absaetze.some(a => a.u));
  const ohneUebersetzung = kapitel => kapitel.map(k => ({ ...k, absaetze: k.absaetze.map(({ u, ...a }) => a) }));
  // Nach Bearbeiten oder erneutem Import: unveränderte Absätze behalten ihre Übersetzung.
  function behalteUebersetzung(alt, neu) {
    const bekannt = new Map(alt.filter(a => a.u).map(a => [a.t, a.u]));
    return neu.map(a => bekannt.has(a.t) ? { ...a, u: bekannt.get(a.t) } : a);
  }

  // Text und Übersetzung eines Buches vertauschen: Angezeigt und vorgelesen wird dann die bisherige Übersetzung.
  // Absatzfolge und Kapitel-IDs bleiben, damit Lesezeichen passen. Zweimal tauschen ergibt wieder das Buch.
  function vertauscht(buch) {
    const hier = buch.sprache || 'de';
    const dort = buch.uspr || erkenneSprache(buch.kapitel.flatMap(k => k.absaetze.map(a => a.u || '')).join(' ')) || (hier === 'de' ? 'en' : 'de');
    const kapitel = buch.kapitel.map(k => {
      const { sprache, ...rest } = k;
      // Kapitel ohne Übersetzung behalten ihren Text und damit ihre Sprache.
      if (!k.absaetze.some(a => a.u)) return buch.getauscht ? rest : { ...rest, sprache: hier };
      const kopf = k.absaetze[0];
      return {
        ...rest,
        titel: kopf.h && kopf.u && kopf.t === k.titel ? kopf.u : k.titel,
        absaetze: k.absaetze.map(a => a.u ? { ...a, t: a.u, u: a.t, s: saetze(a.u) } : a)
      };
    });
    return { ...buch, sprache: dort, uspr: hier, getauscht: !buch.getauscht, kapitel };
  }

  // ---------- Sprache eines Textes erkennen (Spanisch, Deutsch, Englisch) ----------
  // Einfache Zählung typischer Wörter und Buchstaben; bei unklarem Ergebnis leer, dann entscheidet der Nutzer.
  const SPRACHWOERTER = {
    es: 'de la el en y que los las un una por con para no se mi pero muy del al está tengo soy hoy como más es su sus este esta son hay'.split(' '),
    de: 'der die das und ist nicht ein eine zu den mit von auf für sich auch ich dem im wir sie er aber wie wird sind war hat'.split(' '),
    en: 'the and is of that it you for with was are this have not be he she they we'.split(' ')
  };
  function erkenneSprache(text) {
    const t = String(text || '').toLowerCase().slice(0, 6000);
    const woerter = t.split(/[^\p{L}]+/u).filter(Boolean);
    const punkte = {};
    for (const l in SPRACHWOERTER) {
      const menge = new Set(SPRACHWOERTER[l]);
      punkte[l] = woerter.filter(w => menge.has(w)).length;
    }
    punkte.es += 3 * (t.match(/[ñ¿¡]/g) || []).length;
    punkte.de += 2 * (t.match(/[ßäöü]/g) || []).length;
    const rang = Object.keys(punkte).sort((a, b) => punkte[b] - punkte[a]);
    const [erste, zweite] = rang;
    return punkte[erste] >= 3 && punkte[erste] >= 1.3 * punkte[zweite] ? erste : '';
  }

  const api = { verzeichnis, datei: holeBytes, mitUebersetzung, hatUebersetzung, ohneUebersetzung, behalteUebersetzung, vertauscht, erkenneSprache, saetze, anzeige, wordBloecke, textBloecke, kapitelAus, kapitelAusText, kapitelText, kapitelBilder, istBild, alsDataUrl, buchText, entpacke, lies };
  if (typeof module !== 'undefined') module.exports = api; else global.Texte = api;
})(this);
