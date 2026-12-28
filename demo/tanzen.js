// Ansicht „Tanzen“: Die Erklärschritte einer Figur werden im Takt der Musik markiert.
// Die „1“ gibt der Tänzer vor (Schritt antippen oder 5× tippen), „Mithören“ führt das Tempo über das Mikrofon nach.
(function (global) {
  'use strict';
  const Tanz = global.Tanz;
  const MERKER = 'sd.tempo';
  let laufend = null; // Aufräumen der offenen Ansicht
  // Vom Tänzer selbst getippte Tempos je Rhythmus, auch über einen Neustart hinweg.
  const GETIPPT = 'sd.getippt';
  const getippt = () => { try { return JSON.parse(localStorage.getItem(GETIPPT)) || {}; } catch (e) { return {}; } };
  const merkeTipp = (rhythmus, beat) => {
    try { localStorage.setItem(GETIPPT, JSON.stringify({ ...getippt(), [rhythmus]: beat })); } catch (e) { /* nur Komfort */ }
  };

  const gemerkt = () => { try { return JSON.parse(localStorage.getItem(MERKER)) || {}; } catch (e) { return {}; } };
  const merke = (rhythmus, beat) => {
    if (!(beat > 0.6 && beat < 2)) return;
    try { localStorage.setItem(MERKER, JSON.stringify({ ...gemerkt(), [rhythmus]: beat })); } catch (e) { /* nur Komfort */ }
  };
  const bildschirm = an => { if (global.Android && global.Android.bildschirmAn) global.Android.bildschirmAn(an); };
  const jetzt = () => performance.now() / 1000;
  // Die Taktzahl am Ende steht in der Ansicht einheitlich als „(8 Takte)“.
  const ohneZahl = t => t.replace(/[\s.]*\d+\s*(?:bars?|takte?)[\s.]*$/i, '');
  const SPRACHE = 'sd.sprache';
  const gewaehlt = () => { try { return localStorage.getItem(SPRACHE) === 'en' ? 'en' : 'de'; } catch (e) { return 'de'; } };
  const ANSAGE = 'sd.ansage';
  // Wie viel die Ansage sagt, wählt man in den Einstellungen.
  const UMFANG = 'sd.ansage-umfang';
  const umfang = () => { try { const w = localStorage.getItem(UMFANG); return w === 'kopf' || w === 'teil' || w === 'alles' ? w : 'rufe'; } catch (e) { return 'rufe'; } };
  const setzeUmfang = w => { try { localStorage.setItem(UMFANG, w); return true; } catch (e) { return false; } };
  const ansageAn = () => { try { return localStorage.getItem(ANSAGE) !== 'aus'; } catch (e) { return true; } };

  // Alle Beschriftungen des Tanzbereichs; die gewählte Sprache gilt auch für die Erklärtexte.
  const WORTE = {
    de: {
      titel: 'Tanzen', hilfe: 'Hilfe', sprache: 'Sprache für Bedienung und Erklärtexte',
      texteBeide: 'Erklärtexte Deutsch und Englisch', texteDe: 'Erklärtexte nur auf Deutsch', texteEn: 'Erklärtexte nur auf Englisch',
      mitgeliefert: 'Mitgeliefert', figuren: n => n + ' Figuren',
      leer: 'Noch kein Tanz geladen. Installiere ein Paket unter Einstellungen (Zahnrad) → Hinzufügen.',
      vorige: 'Vorige Figur', naechste: 'Nächste Figur', stopp: '⏹\nStopp', tippen: '👆\nTippen', mithoeren: '🎤\nMithören', mithoerenAus: '🎤\nHören aus',
      ansageEin: '🔊\nAnsage ein', ansageAus: '🔇\nAnsage aus',
      takte: n => n + ' Takte', vorspiel: 'Vorspiel', ende: 'Figur beendet',
      zaehler: (a, b, c, d) => 'Takt ' + a + ' von ' + b + ' · im Schritt ' + c + ' von ' + d,
      tempo: b => b.toFixed(2).replace('.', ',') + ' s je Takt', tempoFehlt: 'Tempo noch unbekannt',
      gleich: 'Side Couples tanzen dasselbe – das Bild zeigt die Top Couples.',
      tempoMikro: 'Tempo kommt vom Mikrofon.', gelernt: 'Tempo aus deinen Tipps berechnet.', geschaetzt: 'Tempo geschätzt – genauer mit „Mithören“ oder 5× tippen.',
      tipp: n => 'Tipp ' + n + ' von 5 – auf jede „1“.',
      mikroAus: 'Mikrofon aus.', hoert: 'Mikrofon: höre zu …', schwach: 'Mikrofon: kein klarer Takt – ich zähle gleichmäßig weiter.',
      folgt: gut => 'Mikrofon: folgt der Musik (Signal ' + (gut ? 'gut' : 'schwach') + ')',
      lernt: gut => 'Mikrofon: lernt den Takt (Signal ' + (gut ? 'gut' : 'schwach') + ')',
      keinMikro: 'Hier ist kein Mikrofon verfügbar.', oeffnet: 'Mikrofon wird geöffnet …',
      offen: 'Mikrofon: höre zu. Auf der „1“ den ersten Schritt antippen.', verweigert: fehler => 'Mikrofon nicht freigegeben. Erlaube es in den Android-Einstellungen → Apps → Set Dance → Berechtigungen. (' + fehler + ')'
    },
    en: {
      titel: 'Dancing', hilfe: 'Help', sprache: 'Language for controls and explanations',
      texteBeide: 'Explanations in German and English', texteDe: 'Explanations in German only', texteEn: 'Explanations in English only',
      mitgeliefert: 'Included', figuren: n => n + ' figures',
      leer: 'No dance loaded yet. Install a package under Einstellungen (gear) → Hinzufügen.',
      vorige: 'Previous figure', naechste: 'Next figure', stopp: '⏹\nStop', tippen: '👆\nTap', mithoeren: '🎤\nListen', mithoerenAus: '🎤\nMic off',
      ansageEin: '🔊\nCalls on', ansageAus: '🔇\nCalls off',
      takte: n => n + ' bars', vorspiel: 'Introduction', ende: 'Figure finished',
      zaehler: (a, b, c, d) => 'Bar ' + a + ' of ' + b + ' · step bar ' + c + ' of ' + d,
      tempo: b => b.toFixed(2) + ' s per bar', tempoFehlt: 'Tempo not yet known',
      gleich: 'Side couples dance the same – the picture shows the top couples.',
      tempoMikro: 'Tempo comes from the microphone.', gelernt: 'Tempo worked out from your taps.', geschaetzt: 'Tempo guessed – better with “Listen” or 5 taps.',
      tipp: n => 'Tap ' + n + ' of 5 – on every “1”.',
      mikroAus: 'Microphone off.', hoert: 'Microphone: listening …', schwach: 'Microphone: no clear beat – counting on steadily.',
      folgt: gut => 'Microphone: following the music (signal ' + (gut ? 'good' : 'weak') + ')',
      lernt: gut => 'Microphone: learning the beat (signal ' + (gut ? 'good' : 'weak') + ')',
      keinMikro: 'No microphone available here.', oeffnet: 'Opening microphone …',
      offen: 'Microphone: listening. Tap the first step on the “1”.', verweigert: fehler => 'Microphone access denied. Allow it in the Android settings → Apps → Set Dance → Permissions. (' + fehler + ')'
    }
  };
  const worte = () => WORTE[gewaehlt()];
  // Text in der gewählten Sprache; ohne Übersetzung bleibt es beim Haupttext.
  const liesIn = (x, buchSprache) => gewaehlt() === (buchSprache === 'de' ? 'de' : 'en') ? x.t : x.u || x.t;
  // Umschalter für die ganze Tanzansicht; die aktive Sprache ist hervorgehoben.
  function schalter(el, button, wechsel) {
    const knopf = (code, name) => button(name, () => {
      try { localStorage.setItem(SPRACHE, code); } catch (e) { /* nur Komfort */ }
      wechsel();
    }, gewaehlt() === code ? 'primary' : '');
    return el('div', { className: 'tanz-sprache' }, el('div', { className: 'muted' }, worte().sprache),
      el('div', { className: 'tanz-knoepfe' }, knopf('de', 'Deutsch'), knopf('en', 'English')));
  }

  function stopp() { if (laufend) laufend(); laufend = null; }

  // Zeichnung zu Figur und Takt, daneben die Haltung dazu.
  // Zwei Bilder übereinander: das neue blendet ein, während das alte ausblendet.
  function bildfeld(el, tanzbilder) {
    const lagen = [el('img', { className: 'tanz-bild', alt: '' }), el('img', { className: 'tanz-bild', alt: '' })];
    const wechsel = el('div', { className: 'tanz-wechsel' }, ...lagen), haltungen = el('div', { className: 'tanz-haltungen' });
    const hinweis = el('div', { className: 'muted tanz-bildhinweis' });
    const feld = el('div', { className: 'tanz-bilder' }, wechsel, haltungen);
    let oben = 0, haltungJetzt = '', eintrag;
    function zeige(figur, takt, sprache) {
      if (!tanzbilder) return;
      const z = tanzbilder.liste.find(x => x.figur === figur && takt >= x.ab && takt < x.ab + x.takte) || null;
      const schluessel = z ? [z.figur, z.bild, z.haltung, z.hinweis, sprache].join() : '';
      if (schluessel === eintrag) return;
      eintrag = schluessel;
      feld.style.display = z ? '' : 'none';
      hinweis.textContent = !z || z.hinweis !== 'side' ? '' : WORTE[sprache].gleich;
      if (!z) return;
      const url = tanzbilder.bilder[z.bild];
      if (lagen[oben].getAttribute('src') !== url) {
        const alt = lagen[oben], neu = lagen[oben = 1 - oben];
        neu.src = url;
        neu.classList.add('da'); alt.classList.remove('da');
      }
      if (z.haltung.join() !== haltungJetzt) {
        haltungJetzt = z.haltung.join();
        haltungen.replaceChildren(...z.haltung.map(h => el('img', { src: tanzbilder.bilder[h], alt: '' })));
      }
    }
    return { hinweis, feld, zeige };
  }

  // buchSprache: Sprache des Haupttexts (t); u ist die Übersetzung in die jeweils andere.
  // extra: name (Tanz), quelle (Absatz mit Autor und Link), ausgabe (Sprachausgabe der App)
  function ansicht(figuren, el, button, muted, buchSprache, tanzbilder, extra) {
    let nr = 0;
    const { name, quelle, ausgabe, rufe: paketRufe } = extra || {};
    const kopfzeile = () => worte().titel + (name ? ' · ' + name : '');
    return {
      get title() { return kopfzeile(); },
      render(main) {
        let fig = Tanz.figur(figuren[nr]), beat = gemerkt()[fig.rhythmus] || null;
        let ref = null, laeuft = false, stelle = 0, aktiv = -1, tipps = [], bild = 0, mikro = null, zuletztRegel = 0;
        let geraten = false; // Tempo nur angenommen, weder getippt noch eingelernt
        let anker = null; // letzter angetippter Schritt { t, takt }, daraus wird das Tempo berechnet
        let sprache = gewaehlt(), ansage = ansageAn(), angesagt = -1;
        let hinweisStand = null, mikroStand = null; // erst melden, wenn das Mikrofon benutzt wird
        const W = () => WORTE[sprache];
        const zweisprachig = figuren.some(k => k.absaetze.some(a => a.u));
        // Text eines Schritts oder einer Gruppe in der gewählten Sprache
        const lies = x => x.t === 'Vorspiel' && !x.u ? W().vorspiel : liesIn(x, buchSprache);
        const mitZahl = s => ohneZahl(lies(s)) + ' (' + W().takte(s.takte) + ')';
        const figurName = k => {
          const kopf = k.absaetze[0];
          return (kopf && kopf.h && kopf.t === k.titel ? lies(kopf) : k.titel).replace(/^(?:Kapitel|Chapter) \d+:\s*/, '');
        };

        const zaehler = el('strong', {}), tempoText = el('div', { className: 'muted' });
        const hinweis = el('div', { className: 'muted' }), mikroText = el('div', { className: 'muted' });
        const liste = el('div', { className: 'tanz-liste' });
        const zeichnung = bildfeld(el, tanzbilder);
        const bildHinweis = zeichnung.hinweis, bildFeld = zeichnung.feld;
        const zeigeBild = takt => zeichnung.zeige(nr + 1, takt, sprache);

        // „Kurze Rufe“ mit Rufskript: Liste, Zähler und Ansage gehen nach den Rufen statt nach den Absätzen.
        let rufe = null, reihen = [];
        function zeichneListe() {
          let kopf = null;
          liste.replaceChildren();
          aktiv = -1;
          rufe = null;
          // Rufe aus dem Tanzpaket haben Vorrang vor den eingebauten.
          if (umfang() === 'rufe') rufe = Tanz.rufliste(paketRufe && paketRufe[nr], fig) || (global.Rufe ? global.Rufe.rufe(name, nr, fig) : null);
          if (rufe) {
            const vorspiel = rufe[0].ab - 1;
            reihen = (vorspiel ? [{ ab: 1, takte: vorspiel }] : []).concat(rufe);
            fig.zeilen = reihen.map(r => el('button', { type: 'button', className: 'tanz-schritt tanz-ruf', onclick: () => springe(r.ab) },
              (r.text || W().vorspiel) + ' (' + W().takte(r.takte) + ')', r.dazu ? el('small', { className: 'tanz-dazu' }, r.dazu) : ''));
            // Abschnittsüberschriften als Anker: antippen steigt am Anfang des Abschnitts ein.
            fig.zeilen.forEach((z, k) => {
              const r = reihen[k];
              if (r.kopf) liste.append(el('button', { type: 'button', className: 'tanz-kopf tanz-anker', onclick: () => springe(r.ab) }, r.kopf));
              liste.append(z);
            });
            return;
          }
          reihen = fig.schritte;
          fig.zeilen = fig.schritte.map(s => {
            if (s.kopf && s.kopf !== kopf) liste.append(el('div', { className: 'tanz-kopf' }, lies(s.kopf)));
            kopf = s.kopf;
            const zusatz = x => el('div', { className: 'tanz-zusatz' }, lies(x));
            liste.append(...s.vor.map(zusatz));
            const zeile = el('button', { type: 'button', className: 'tanz-schritt' + (s.l ? ' unter' : ''), onclick: () => springe(s.ab) },
              mitZahl(s));
            liste.append(zeile, ...s.nach.map(zusatz));
            return zeile;
          });
        }

        function zeige() {
          markiere();
          if (laeuft && beat && ref !== null) {
            stelle = Math.max(0, Math.floor((jetzt() - ref) / beat));
            if (stelle >= fig.gesamt) { stelle = fig.gesamt; halt(); }
          }
          const fertig = stelle >= fig.gesamt, takt = Math.min(stelle + 1, fig.gesamt);
          let i = 0;
          while (i + 1 < reihen.length && takt >= reihen[i + 1].ab) i++;
          const s = reihen[i], n = reihen[i + 1];
          zaehler.textContent = fertig ? W().ende : W().zaehler(takt, fig.gesamt, takt - s.ab + 1, s.takte);
          const bald = !fertig && n !== undefined && n.ab - takt <= 2;
          zaehler.classList.toggle('bald', bald);
          tempoText.textContent = beat ? W().tempo(beat) : W().tempoFehlt;
          // Ein Ruf je Bewegung, zwei Takte vorher, auf Englisch.
          if (rufe && ansage && ausgabe && laeuft) {
            const j = rufe.findIndex(r => r.ab >= takt && r.ab - takt <= 2);
            if (j >= 0 && angesagt !== j) { angesagt = j; ausgabe.sprechen(rufe[j].sag, 'en', 1.15); }
          }
          // Den nächsten Schritt kurz vorher ansagen (rund 3,5 Sekunden, mindestens 2 Takte).
          if (!rufe && ansage && ausgabe && laeuft && n && angesagt !== i + 1 && n.ab - takt <= Math.max(2, Math.ceil(3.5 / beat))) {
            angesagt = i + 1;
            const ruf = Tanz.ansage(n, s, umfang(), lies);
            if (ruf) ausgabe.sprechen(ruf, ansageSprache(n), 1.15);
          }
          zeigeBild(takt);
          if (i !== aktiv) {
            aktiv = i;
            fig.zeilen.forEach((z, k) => z.classList.toggle('aktiv', k === i));
            // Nur der Textbereich rollt; Knöpfe und Bild bleiben stehen.
            if (laeuft) {
              const z = fig.zeilen[i];
              textFeld.scrollTo({ top: z.offsetTop - Math.max(0, textFeld.clientHeight - z.offsetHeight) / 2, behavior: 'smooth' });
            }
          }
        }

        // Fehlt die Übersetzung, liest die Stimme der Sprache, in der der Text wirklich steht.
        const ansageSprache = n => n.u || n.t === 'Vorspiel' ? sprache : buchSprache === 'de' ? 'de' : 'en';
        const still = () => { if (ausgabe) ausgabe.probeEnde(); };

        const melde = (...stand) => { hinweisStand = stand[0] ? stand : null; zeigeMeldungen(); };
        const meldeMikro = (...stand) => { mikroStand = stand; zeigeMeldungen(); };
        const satz = stand => { if (!stand) return ''; const w = W()[stand[0]]; return typeof w === 'function' ? w(stand[1]) : w; };
        function zeigeMeldungen() { hinweis.textContent = satz(hinweisStand); mikroText.textContent = satz(mikroStand); }

        function regle(t) {
          if (!mikro || !laeuft || ref === null || !beat || t - zuletztRegel < 0.5) return;
          zuletztRegel = t;
          if (geraten) mikro.tracker.ohneTempo(); else mikro.tracker.mitTempo(Tanz.bestaetigt(getippt()[fig.rhythmus], beat));
          const e = mikro.tracker.schritt(t, ref, beat, fig.rhythmus);
          if (!e) { meldeMikro('hoert'); return; }
          if (e.schwach) { meldeMikro('schwach'); return; }
          beat = e.beat; ref = e.ref;
          // Erst das eingelernte Tempo merken, nicht schon die Versuche davor.
          if (e.eingelernt) { geraten = false; merke(fig.rhythmus, beat); }
          meldeMikro(e.eingelernt ? 'folgt' : 'lernt', e.guete > 0.45);
        }

        function schleife() {
          if (!laeuft) return;
          regle(jetzt());
          zeige();
          if (laeuft) bild = requestAnimationFrame(schleife);
        }
        function los() { laeuft = true; bildschirm(true); cancelAnimationFrame(bild); schleife(); }
        function halt() { laeuft = false; anker = null; cancelAnimationFrame(bild); bildschirm(!!mikro); markiere(); }
        // Gelb nur, solange gezählt wird: So sieht man nach dem Antippen sofort, dass es läuft.
        function markiere() { [liste, kasten].forEach(x => x.classList.toggle('laeuft', laeuft)); }
        // Stopp von Hand bricht auch eine laufende Ansage ab.
        function anhalten() { halt(); still(); }

        function tippe() {
          const t = jetzt();
          if (tipps.length && t - tipps[tipps.length - 1] > 3) tipps = [];
          tipps.push(t);
          if (tipps.length < 5) { melde('tipp', tipps.length); return; }
          beat = (tipps[4] - tipps[0]) / 4; geraten = false; ref = tipps[0]; tipps = []; aktiv = -1; angesagt = -1;
          anker = { t: ref, takt: 1 };
          merkeTipp(fig.rhythmus, beat);
          merke(fig.rhythmus, beat); melde(); los();
        }
        // Schritt auf der „1“ antippen: Er beginnt jetzt.
        function springe(takt) {
          tipps = []; angesagt = -1; still();
          const t = jetzt(), lern = Tanz.tempoAusTipps(anker, { t, takt }, beat, geraten);
          anker = lern.anker;
          if (lern.beat) { beat = lern.beat; geraten = false; merkeTipp(fig.rhythmus, beat); merke(fig.rhythmus, beat); }
          // Ohne bekanntes Tempo läuft es mit angenommenem Tempo los.
          if (!beat) { beat = 1.0; geraten = true; }
          melde(lern.beat ? 'gelernt' : geraten ? (mikro ? 'tempoMikro' : 'geschaetzt') : null);
          ref = t - (takt - 1) * beat; stelle = takt - 1; aktiv = -1;
          if (laeuft) zeige(); else los();
        }
        function wechsle(i) {
          halt(); still(); nr = i; fig = Tanz.figur(figuren[nr]);
          beat = gemerkt()[fig.rhythmus] || null; geraten = false; ref = null; stelle = 0; tipps = []; angesagt = -1; melde();
          zeichneListe(); textFeld.scrollTop = 0; beschrifteFigur(); zeige();
        }

        const stoppKnopf = button('', anhalten), tippKnopf = button('', tippe);
        const mikroKnopf = button('', () => { if (mikro) mikroAus(); else mikroAn(); });
        const ansageKnopf = button('', () => {
          ansage = !ansage; angesagt = -1;
          try { localStorage.setItem(ANSAGE, ansage ? 'ein' : 'aus'); } catch (e) { /* nur Komfort */ }
          if (!ansage) still();
          beschrifte();
        });
        const linksKnopf = button('‹', () => wechsle(nr - 1)), rechtsKnopf = button('›', () => wechsle(nr + 1));
        const figurText = el('strong', {});
        function beschrifteFigur() {
          figurText.textContent = figurName(figuren[nr]);
          linksKnopf.disabled = nr === 0; rechtsKnopf.disabled = nr === figuren.length - 1;
        }
        const sprachFeld = el('div', {}), quellText = el('div', { className: 'muted tanz-quelle' });
        function beschrifte() {
          sprachFeld.replaceChildren(schalter(el, button, () => { sprache = gewaehlt(); still(); beschrifte(); zeichneListe(); zeige(); }),
            zweisprachig ? '' : muted(buchSprache === 'de' ? W().texteDe : W().texteEn));
          beschrifteFigur();
          linksKnopf.setAttribute('aria-label', W().vorige); rechtsKnopf.setAttribute('aria-label', W().naechste);
          stoppKnopf.textContent = W().stopp; tippKnopf.textContent = W().tippen;
          mikroKnopf.textContent = mikro ? W().mithoerenAus : W().mithoeren;
          ansageKnopf.textContent = ansage ? W().ansageEin : W().ansageAus;
          quellText.textContent = quelle ? liesIn(quelle, buchSprache) : '';
          const titel = document.getElementById('title');
          if (titel) titel.textContent = kopfzeile();
          zeigeMeldungen();
        }

        function mikroAus() {
          if (!mikro) return;
          mikro.stream.getTracks().forEach(s => s.stop()); mikro.ctx.close(); mikro = null;
          mikroKnopf.textContent = W().mithoeren; meldeMikro('mikroAus'); bildschirm(laeuft);
        }
        function mikroAn() {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { meldeMikro('keinMikro'); return; }
          meldeMikro('oeffnet');
          navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(stream => {
            if (!liste.isConnected) { stream.getTracks().forEach(s => s.stop()); return; }
            const ctx = new (global.AudioContext || global.webkitAudioContext)(), n = 1024;
            const tracker = global.neuerTracker(n / ctx.sampleRate), anschlag = global.neuerAnschlag(n);
            const quelle = ctx.createMediaStreamSource(stream), knoten = ctx.createScriptProcessor(n, 1, 1), stumm = ctx.createGain();
            stumm.gain.value = 0;
            knoten.onaudioprocess = ev => tracker.fuettern(anschlag(ev.inputBuffer.getChannelData(0)), jetzt());
            quelle.connect(knoten); knoten.connect(stumm); stumm.connect(ctx.destination); ctx.resume();
            mikro = { stream, ctx, tracker, knoten };
            mikroKnopf.textContent = W().mithoerenAus; meldeMikro('offen'); bildschirm(true);
          }).catch(e => { meldeMikro('verweigert', (e && e.name) || 'Fehler'); });
        }

        stopp();
        laufend = () => { document.body.classList.remove('tanzt'); laeuft = false; cancelAnimationFrame(bild); still(); mikroAus(); bildschirm(false); };

        const kasten = el('div', { className: 'box tanz-kasten' }, zaehler, tempoText);
        const textFeld = el('div', { className: 'tanz-text' }, liste, sprachFeld, quellText);
        // Von oben: Figur, Knöpfe, Takt; dann der Text zum Rollen, unten fest das Bild.
        document.body.classList.add('tanzt');
        document.body.style.setProperty('--kopf', document.querySelector('header').offsetHeight + 'px');
        main.append(
          el('div', { className: 'tanz-figur' }, linksKnopf, figurText, rechtsKnopf),
          el('div', { className: 'tanz-knoepfe vier' }, mikroKnopf, ansageKnopf, stoppKnopf, tippKnopf),
          hinweis, mikroText, kasten, textFeld);
        if (tanzbilder) main.append(bildHinweis, bildFeld);
        beschrifte();
        zeichneListe();
        zeige();
      }
    };
  }

  global.Tanzen = { umfang, setzeUmfang, ansicht, bildfeld, stopp, schalter, worte, sprache: gewaehlt, lies: liesIn };
})(this);
