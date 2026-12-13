// Kernlogik ohne Oberfläche: CSV lesen/schreiben, Import, Karteikasten. Läuft auch in Node (Tests).
(function (global) {
  'use strict';

  const LETTERS = ['A', 'B', 'C', 'D'];
  const STANDARD = 'WEG'; // Sammlung der mitgelieferten Übungstests

  // Namen aus Versionen vor 1.6 auf die heutigen abbilden (Bestand, alte CSV-Dateien, alte Sicherungen).
  const neueSammlung = s => s === 'Zertifizierter Verwalter' ? STANDARD : s;
  function neuesThema(id, thema) {
    if (/^V-/.test(id)) return thema.replace(/^Test 0?(\d+)(\s+[–-]\s+)/, 'WEG $1$2');
    if (/^JA-/.test(id)) return thema.replace(/^Jahresabrechnung 0(\d)/, 'Jahresabrechnung $1');
    return thema;
  }
  function aktualisiere(c) {
    const sammlung = neueSammlung(c.sammlung || STANDARD), thema = neuesThema(c.id, c.thema);
    return sammlung === c.sammlung && thema === c.thema ? c : { ...c, sammlung, thema };
  }
  const HEADER = ['ID', 'Sammlung', 'Thema', 'Frage', 'Antwort A', 'Antwort B', 'Antwort C', 'Antwort D',
    'Richtig', 'Kernbegriff', 'Erklärung', 'Hinweis', 'Sprache', 'Sprache Antwort', 'Richtung'];
  const ALIASES = {
    id: ['id'],
    sammlung: ['sammlung'],
    thema: ['thema', 'kategorie', 'stapel', 'deck'],
    frage: ['frage', 'vorderseite', 'question'],
    a: ['antworta', 'a', 'antwort', 'rückseite', 'rueckseite', 'answer'],
    b: ['antwortb', 'b'],
    c: ['antwortc', 'c'],
    d: ['antwortd', 'd'],
    richtig: ['richtig', 'lösung', 'loesung', 'correct'],
    kernbegriff: ['kernbegriff', 'stichwort'],
    erklaerung: ['erklärung', 'erklaerung', 'explanation'],
    hinweis: ['hinweis', 'notiz'],
    sprache: ['sprache', 'sprachefrage', 'sprachevorderseite', 'lang'],
    spracheAntwort: ['spracheantwort', 'sprachrueckseite', 'sprachrückseite'],
    richtung: ['richtung', 'direction']
  };
  // Tage bis zur nächsten Wiederholung je Fach (Index = Fach 0..5)
  const INTERVALS = [0, 0, 1, 3, 7, 21];
  const MAX_BOX = 5;
  const DAY = 86400000;

  // UTF-8, sonst Windows-1252 (so speichert deutsches Excel „CSV (Trennzeichen-getrennt)“).
  // Excel „Unicode-Text“ ist UTF-16 mit Byte-Order-Marke.
  function decode(buffer) {
    const b = new Uint8Array(buffer.slice(0, 2));
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(buffer);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
    } catch (e) {
      return new TextDecoder('windows-1252').decode(buffer);
    }
  }

  function detectDelimiter(text) {
    const counts = { ';': 0, ',': 0, '\t': 0 };
    let quoted = false;
    for (const ch of text) {
      if (ch === '"') quoted = !quoted;
      else if (!quoted && (ch === '\n' || ch === '\r')) break;
      else if (!quoted && ch in counts) counts[ch]++;
    }
    return Object.keys(counts).sort((x, y) => counts[y] - counts[x])[0];
  }

  // Liefert Zeilen als {line, cells}; leere Zeilen werden übersprungen.
  function parseRows(text) {
    text = text.replace(/^\uFEFF/, '');
    // Führende Leerzeilen und die Excel-Zeile „sep=;“ überspringen, Zeilennummern bleiben erhalten.
    let skipped = 0, forced = null, m;
    while ((m = /^(?:sep=(.)|[ \t]*)(?:\r\n|\n|\r)/i.exec(text))) {
      if (m[1]) forced = m[1];
      text = text.slice(m[0].length); skipped++;
    }
    const delim = forced || detectDelimiter(text);
    const rows = [];
    let cells = [], cell = '', quoted = false, line = 1 + skipped, start = line;
    const endRow = () => {
      cells.push(cell);
      if (cells.some(c => c.trim() !== '')) rows.push({ line: start, cells });
      cells = []; cell = '';
    };
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
        } else {
          if (ch === '\n') line++;
          cell += ch;
        }
      } else if (ch === '"' && cell === '') quoted = true;
      else if (ch === delim) { cells.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && text[i + 1] === '\n') i++;
        endRow(); line++; start = line;
      } else cell += ch;
    }
    if (quoted) throw new Error('Ein Anführungszeichen ab Zeile ' + start + ' wird nicht geschlossen.');
    if (cell !== '' || cells.length) endRow();
    return rows;
  }

  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }

  function autoId(card) { return 'K-' + hash(card.thema + '\n' + card.frage); }

  // Sprachcode wie „es“ oder „de-DE“; Unsinn wird verworfen (Karte bleibt ohne Sprache = Standard der App).
  const sprachcode = s => /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/i.test(s) ? s.toLowerCase().replace(/-(\w+)$/, (m, r) => '-' + r.toUpperCase()) : '';

  const RUECK = '~R';
  const istRueck = id => id.endsWith(RUECK);
  // Karten mit Richtung „beide“ und genau einer Antwort bekommen eine Gegenkarte (Rückseite wird Frage).
  // Sie wird nicht gespeichert, sondern bei Bedarf erzeugt, hat aber eine eigene ID und damit einen eigenen Lernstand.
  function mitRueckrichtung(cards) {
    const liste = [];
    for (const c of cards) {
      liste.push(c);
      if (c.richtung === 'beide' && c.antworten.filter(Boolean).length === 1) {
        liste.push({ ...c, id: c.id + RUECK, frage: c.antworten[0], antworten: [c.frage, '', '', ''], richtig: 'A',
          sprache: c.spracheAntwort, spracheAntwort: c.sprache, rueck: true });
      }
    }
    return liste;
  }

  // Übungsrichtung: 'beide', 'hin' (wie in der Datei) oder 'rueck' (umgekehrt). Karten ohne Gegenrichtung bleiben immer erhalten.
  function mitRichtung(cards, wahl) {
    const alle = mitRueckrichtung(cards);
    if (wahl === 'hin') return alle.filter(c => !c.rueck);
    if (wahl === 'rueck') {
      const mitGegen = new Set(alle.filter(c => c.rueck).map(c => c.id.slice(0, -RUECK.length)));
      return alle.filter(c => c.rueck || !mitGegen.has(c.id));
    }
    return alle;
  }

  // Prüft und normalisiert eine Karte. Liefert {card} oder {error}.
  function makeCard(raw) {
    const t = k => String(raw[k] == null ? '' : raw[k]).trim();
    const frage = t('frage');
    if (!frage) return { error: 'Frage fehlt' };
    const antworten = LETTERS.map((_, i) => t(LETTERS[i].toLowerCase()));
    if (!antworten[0]) return { error: 'Antwort A fehlt' };
    const count = antworten.filter(Boolean).length;
    let richtig = t('richtig').toUpperCase().replace(/[.)]$/, '');
    if (/^[1-4]$/.test(richtig)) richtig = LETTERS[Number(richtig) - 1];
    if (count === 1) {
      // Sonst würde z. B. eine falsch benannte Spalte B die falsche Antwort zur Lösung machen.
      if (richtig && richtig !== 'A') return { error: '„Richtig“ ist „' + richtig + '“, aber nur Antwort A ist ausgefüllt' };
      richtig = 'A';
    } else {
      if (!richtig) return { error: 'Spalte „Richtig“ ist leer' };
      const idx = LETTERS.indexOf(richtig);
      if (idx < 0) return { error: '„Richtig“ muss A, B, C oder D sein, ist aber „' + richtig + '“' };
      if (!antworten[idx]) return { error: 'Richtige Antwort ' + richtig + ' ist leer' };
    }
    const card = {
      id: t('id'), sammlung: t('sammlung') || STANDARD, thema: t('thema') || 'Ohne Thema', frage, antworten, richtig,
      kernbegriff: t('kernbegriff'), erklaerung: t('erklaerung'), hinweis: t('hinweis'),
      sprache: sprachcode(t('sprache')), spracheAntwort: sprachcode(t('spracheAntwort')),
      richtung: /^(beide|both|2)/i.test(t('richtung')) ? 'beide' : ''
    };
    if (!card.id) card.id = autoId(card);
    return { card };
  }

  const fields = c => ({ id: c.id, sammlung: c.sammlung, thema: c.thema, frage: c.frage, a: c.antworten[0], b: c.antworten[1],
    c: c.antworten[2], d: c.antworten[3], richtig: c.richtig, kernbegriff: c.kernbegriff,
    erklaerung: c.erklaerung, hinweis: c.hinweis, sprache: c.sprache || '', spracheAntwort: c.spracheAntwort || '',
    richtung: c.richtung || '' });

  function kopfSpalten(zeile) {
    const head = zeile.cells.map(c => c.toLowerCase().replace(/[\s_-]/g, ''));
    const col = {};
    for (const key in ALIASES) col[key] = head.findIndex(h => ALIASES[key].includes(h));
    return col;
  }

  // Kommt eine ID in mehreren Sammlungen vor, hängt die App „@…“ an. Die Basis-ID bleibt erkennbar.
  const basis = id => id.replace(/@[0-9a-z]+(-\d+)?$/, '');
  const gleicheKarte = (x, thema, frage) => x.thema === thema || x.frage === frage;

  // Vorhandene Karte der Sammlung zu einer ID: exakt, sonst eindeutig über die Basis-ID
  // (trifft auch nach Umbenennen oder Verschieben).
  function sucheInSammlung(existing, sammlung, id) {
    const eigene = existing.filter(c => c.sammlung === sammlung);
    const exakt = eigene.find(c => c.id === id);
    if (exakt) return exakt;
    const treffer = eigene.filter(c => basis(c.id) === basis(id));
    return treffer.length === 1 ? treffer[0] : null;
  }

  function freieId(vergeben, id, sammlung) {
    if (!vergeben.has(id)) return id;
    const stamm = basis(id) + '@' + hash(sammlung);
    let neu = stamm;
    for (let n = 2; vergeben.has(neu); n++) neu = stamm + '-' + n;
    return neu;
  }

  // Sammlung, zu der die Karten einer Datei ohne Sammlungsangabe am ehesten gehören.
  function passendeSammlung(text, existing) {
    const { cards } = parseCsv(text);
    const nachBasis = new Map();
    for (const c of existing) nachBasis.set(basis(c.id), (nachBasis.get(basis(c.id)) || []).concat(c));
    const treffer = new Map();
    for (const c of cards) {
      for (const x of nachBasis.get(basis(c.id)) || []) {
        if (gleicheKarte(x, c.thema, c.frage)) treffer.set(x.sammlung, (treffer.get(x.sammlung) || 0) + 1);
      }
    }
    const beste = Array.from(treffer).sort((a, b) => b[1] - a[1])[0];
    return beste ? beste[0] : '';
  }

  // Originalfassung der mitgelieferten Karten; vorhandene behalten ID und Sammlung.
  function originale(existing, mitgeliefert) {
    const vergeben = new Set(existing.map(c => c.id));
    const nachBasis = new Map();
    for (const c of existing) nachBasis.set(basis(c.id), (nachBasis.get(basis(c.id)) || []).concat(c));
    return mitgeliefert.map(o => {
      const da = (nachBasis.get(o.id) || []).filter(x => gleicheKarte(x, o.thema, o.frage));
      const alt = da.find(x => x.id === o.id) || da[0];
      if (alt) return { ...o, id: alt.id, sammlung: alt.sammlung };
      const id = freieId(vergeben, o.id, o.sammlung);
      vergeben.add(id);
      return { ...o, id };
    });
  }

  // Sammlung „Jahresabrechnung“ ergänzen: schon importierte Karten dorthin holen, fehlende anlegen.
  // IDs und damit der Lernstand bleiben.
  function ergaenzeJahresabrechnung(existing, mitgeliefert) {
    const ja = mitgeliefert.filter(c => /^JA-/.test(c.id));
    const ziel = new Map(originale(existing, ja).map((o, i) => [o.id, ja[i].sammlung]));
    const da = new Set(existing.map(c => c.id));
    const bestand = existing.map(c => ziel.has(c.id) && c.sammlung !== ziel.get(c.id) ? { ...c, sammlung: ziel.get(c.id) } : c);
    const neu = originale(existing, ja).filter(c => !da.has(c.id)).map(c => ({ ...c, sammlung: ziel.get(c.id) }));
    return bestand.concat(neu);
  }

  // Muss vor dem Import nach der Ziel-Sammlung gefragt werden?
  function brauchtSammlung(text) {
    const rows = parseRows(text);
    if (!rows.length) return false;
    const i = kopfSpalten(rows[0]).sammlung;
    return i < 0 || rows.slice(1).some(r => !String(r.cells[i] || '').trim());
  }

  // existing: vorhandene Karten. Spalten, die in der Datei fehlen, behalten deren Werte.
  // ziel: Sammlung für Zeilen ohne eigene Angabe. Karten werden nur innerhalb ihrer Sammlung
  // aktualisiert; kommt eine ID auch in einer anderen vor, erhält die Karte eine abgeleitete ID.
  // erzwinge: alle Zeilen kommen nach ziel, auch wenn die Datei andere Sammlungen nennt.
  function parseCsv(text, existing, ziel, erzwinge) {
    const vorhanden = (existing || []).map(c => c.sammlung ? c : { ...c, sammlung: STANDARD });
    const vergeben = new Set(vorhanden.map(c => c.id));
    const inDatei = new Set();
    const rows = parseRows(text);
    if (!rows.length) throw new Error('Die Datei ist leer.');
    const col = kopfSpalten(rows[0]);
    if (col.frage < 0 || col.a < 0) {
      throw new Error('Kopfzeile nicht erkannt. Nötig sind mindestens die Spalten „Frage“ und „Antwort A“.');
    }
    const cards = [], errors = [], seen = new Set();
    for (const row of rows.slice(1)) {
      const raw = {};
      for (const key in col) raw[key] = col[key] < 0 ? '' : row.cells[col[key]];
      const sammlung = erzwinge ? ziel : neueSammlung(String(raw.sammlung || '').trim() || (ziel || '').trim() || STANDARD);
      const csvId = String(raw.id || '').trim() ||
        autoId({ thema: String(raw.thema || '').trim() || 'Ohne Thema', frage: String(raw.frage || '').trim() });
      const old = sucheInSammlung(vorhanden, sammlung, csvId);
      const schluessel = sammlung + '\n' + csvId;
      const id = inDatei.has(schluessel) ? null : (old ? old.id : freieId(vergeben, csvId, sammlung));
      if (old) for (const key in col) if (col[key] < 0 && key !== 'id' && key !== 'sammlung') raw[key] = fields(old)[key];
      raw.id = id || csvId;
      raw.thema = neuesThema(csvId, String(raw.thema || '').trim());
      raw.sammlung = sammlung;
      const res = makeCard(raw);
      if (res.error) errors.push('Zeile ' + row.line + ': ' + res.error);
      else if (!id || seen.has(id)) errors.push('Zeile ' + row.line + ': ID „' + csvId + '“ kommt doppelt vor');
      else {
        seen.add(id); inDatei.add(schluessel); vergeben.add(id);
        const k = res.card; // erst nach der ID, damit erneutes Einlesen dieselbe Karte trifft
        for (const f of ['frage', 'kernbegriff', 'erklaerung', 'hinweis']) k[f] = ausschreiben(k[f]);
        k.antworten = k.antworten.map(a => ausschreiben(a, k.spracheAntwort === 'de' ? 'de' : undefined));
        cards.push(k);
      }
    }
    return { cards, errors };
  }

  function toCsv(cards) {
    const esc = v => /[;"\r\n]/.test(v) || /^\s|\s$/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
    const lines = [HEADER].concat(cards.map(c => [c.id, c.sammlung, c.thema, c.frage, ...c.antworten,
      c.richtig, c.kernbegriff, c.erklaerung, c.hinweis, c.sprache || '', c.spracheAntwort || '', c.richtung || '']));
    return '\uFEFF' + lines.map(l => l.map(v => esc(String(v || ''))).join(';')).join('\r\n') + '\r\n';
  }

  // Feldweise, unabhängig von der Reihenfolge der gespeicherten Schlüssel.
  const same = (x, y) => JSON.stringify(fields(x)) === JSON.stringify(fields(y));

  function planImport(existing, incoming) {
    const byId = new Map(existing.map(c => [c.id, c]));
    const ids = new Set(incoming.map(c => c.id));
    const betroffen = new Set(incoming.map(c => c.sammlung));
    // nurVorhanden: Karten der betroffenen Sammlungen, die beim Ersetzen wegfielen.
    const plan = { neu: 0, geaendert: 0, gleich: 0, nurVorhanden: existing.filter(c => betroffen.has(c.sammlung) && !ids.has(c.id)).length };
    for (const c of incoming) {
      const old = byId.get(c.id);
      if (!old) plan.neu++; else if (same(old, c)) plan.gleich++; else plan.geaendert++;
    }
    return plan;
  }

  // mode: 'merge' (ergänzen/aktualisieren) oder 'replace' (die betroffenen Sammlungen ersetzen)
  function applyImport(existing, incoming, mode) {
    const betroffen = new Set(incoming.map(c => c.sammlung));
    const basis = mode === 'replace' ? existing.filter(c => !betroffen.has(c.sammlung)) : existing;
    const map = new Map(basis.map(c => [c.id, c]));
    for (const c of incoming) map.set(c.id, c);
    return Array.from(map.values());
  }

  function review(entry, correct, now) {
    const old = entry || { box: 0, due: 0, right: 0, wrong: 0 };
    const box = correct ? Math.min(MAX_BOX, Math.max(1, old.box) + 1) : 1;
    const today = new Date(now); today.setHours(0, 0, 0, 0);
    return {
      box, due: correct ? today.getTime() + INTERVALS[box] * DAY : now,
      right: old.right + (correct ? 1 : 0), wrong: old.wrong + (correct ? 0 : 1)
    };
  }

  function shuffle(list, random) {
    const a = list.slice(), r = random || Math.random;
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  // Fällige Wiederholungen zuerst (niedrigstes Fach zuerst), danach neue Karten in Reihenfolge.
  function pickSession(cards, progress, now, size) {
    const due = shuffle(cards.filter(c => progress[c.id] && progress[c.id].due <= now))
      .sort((x, y) => progress[x.id].box - progress[y.id].box);
    const fresh = cards.filter(c => !progress[c.id]);
    return due.concat(fresh).slice(0, size);
  }

  function stats(cards, progress, now) {
    const s = { total: cards.length, neu: 0, faellig: 0, sicher: 0 };
    for (const c of cards) {
      const p = progress[c.id];
      if (!p) s.neu++;
      else {
        if (p.due <= now) s.faellig++;
        if (p.box >= 3) s.sicher++;
      }
    }
    return s;
  }

  // Versionsnummern wie „2.7“ vergleichen: true, wenn a neuer ist als b. Teile werden als Zahlen verglichen (2.10 > 2.9).
  function neuereVersion(a, b) {
    const teile = v => String(v).split('.').map(t => parseInt(t, 10));
    const x = teile(a), y = teile(b);
    if (x.concat(y).some(n => !Number.isFinite(n))) return false;
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
      const d = (x[i] || 0) - (y[i] || 0);
      if (d) return d > 0;
    }
    return false;
  }

  // „R“ und „L“ aus den Tanzbeschreibungen klingen vorgelesen falsch und werden beim Import ausgeschrieben:
  // englisch „right“/„left“, deutsch „rechts“/„links“ bzw. vor einem Körperteil mit passender Endung („auf der linken Seite“).
  const RL = /(^|[^\p{L}\p{N}\/&.-])([RL])(?![\p{L}\p{N}\/&’'-])/gu;
  const DEUTSCH = /[äöüß]|(?:^|\s)(?:der|die|das|den|dem|und|mit|zur|auf|an|Seite|Takte?)(?=\s|$)/i;
  // Geschlecht der Wörter, die in den Texten nach „R“/„L“ stehen
  const WOERTER = { Seite: 'f', Hand: 'f', Faust: 'f', Schulter: 'f', Ferse: 'f', Hüfte: 'f', Arm: 'm', Fuß: 'm', Ellbogen: 'm',
    Daumen: 'm', Knie: 'n', Bein: 'n', Hände: 'p', Arme: 'p', Füße: 'p' };

  function endung(davor, wort) {
    let art = WOERTER[wort];
    if (art === 'm' && wort === 'Ellbogen' && /\b(?:die|beide|ihre|seine)$/i.test(davor.trimEnd())) art = 'p';
    const d = (/[\p{L}]+$/u.exec(davor.trimEnd()) || [''])[0].toLowerCase();
    if (/^(?:den|dem|des|im|am|beim|vom|zum|zur|ins)$/.test(d) || /^(?:ihr|sein|ein|d|dies|jed)e[nmrs]$/.test(d)) return 'en';
    if (d === 'der') return art === 'm' ? 'e' : 'en';
    if (d === 'die' || d === 'das') return art === 'p' ? 'en' : 'e';
    if (/^(?:ihre|seine|eine|deine|jede)$/.test(d)) return art === 'p' ? 'en' : 'e';
    if (/^(?:ihr|sein|ein|dein|kein)$/.test(d)) return art === 'n' ? 'es' : 'er';
    if (/^(?:mit|bei|von|zu|in|an|auf|unter|über)$/.test(d)) return art === 'f' ? 'er' : art === 'p' ? 'en' : 'em';
    return art === 'm' ? 'en' : art === 'n' ? 'es' : 'e';
  }

  function ausschreiben(text, sprache) {
    const s = String(text == null ? '' : text);
    // Karten tragen nach „Original:“ den englischen Wortlaut im selben Feld.
    const teil = s.indexOf('Original:');
    if (teil >= 0) return ausschreiben(s.slice(0, teil), sprache) + 'Original:' + ausschreiben(s.slice(teil + 9), 'en');
    const deutsch = sprache ? sprache === 'de' : DEUTSCH.test(s);
    return s.replace(RL, (treffer, vor, buchstabe, stelle) => {
      const davor = s.slice(0, stelle) + vor, danach = s.slice(stelle + treffer.length);
      const rechts = buchstabe === 'R';
      let wort;
      if (!deutsch) wort = rechts ? 'right' : 'left';
      else {
        const stamm = rechts ? 'recht' : 'link';
        const folgt = (/^[  ](\p{Lu}\p{Ll}+)/u.exec(danach) || [])[1];
        if (WOERTER[folgt]) wort = stamm + endung(davor, folgt);
        else if (/\b(?:ihrer|seiner|zur|der)\s$/i.test(davor)) wort = stamm + 'en';
        else if (/\bin\s$/i.test(davor)) wort = 'der ' + stamm + 'en';
        else wort = stamm + 's';
      }
      // Am Satzanfang groß weiterschreiben
      if (/(?:^|[.!?:]\s+|^[-•*]\s*)$/.test(davor) && !/:\s+$/.test(davor)) wort = wort[0].toUpperCase() + wort.slice(1);
      return vor + wort;
    });
  }

  const api = { ausschreiben, neuereVersion, mitRueckrichtung, mitRichtung, istRueck, sprachcode, STANDARD, aktualisiere, ergaenzeJahresabrechnung, basis, freieId, hash, brauchtSammlung, passendeSammlung, originale, LETTERS, HEADER, MAX_BOX, decode, parseRows, parseCsv, toCsv, makeCard, autoId,
    fields, planImport, applyImport, review, shuffle, pickSession, stats };
  if (typeof module !== 'undefined') module.exports = api; else global.Kern = api;
})(this);
