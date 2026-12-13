// Ansicht „Tanzen“: Die Erklärschritte einer Figur werden im Takt der Musik markiert.
// Die „1“ gibt der Tänzer vor (Start oder 5× tippen), „Mithören“ führt das Tempo über das Mikrofon nach.
(function (global) {
  'use strict';
  const Tanz = global.Tanz;
  const MERKER = 'sd.tempo';
  let laufend = null; // Aufräumen der offenen Ansicht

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

  function stopp() { if (laufend) laufend(); laufend = null; }

  // buchSprache: Sprache des Haupttexts (t); u ist die Übersetzung in die jeweils andere.
  function ansicht(figuren, el, button, muted, buchSprache, tanzbilder) {
    let nr = 0;
    return {
      title: 'Tanzen',
      render(main) {
        let fig = Tanz.figur(figuren[nr]), beat = gemerkt()[fig.rhythmus] || null;
        let ref = null, laeuft = false, stelle = 0, aktiv = -1, tipps = [], bild = 0, mikro = null, zuletztRegel = 0;
        let sprache = gewaehlt();
        const zweisprachig = figuren.some(k => k.absaetze.some(a => a.u));
        // Text eines Schritts oder einer Gruppe in der gewählten Sprache (ohne Übersetzung: der Haupttext)
        const lies = x => {
          if (x.t === 'Vorspiel' && !x.u) return sprache === 'de' ? 'Vorspiel' : 'Introduction';
          return (sprache === (buchSprache === 'de' ? 'de' : 'en') ? x.t : x.u || x.t);
        };
        const mitZahl = s => ohneZahl(lies(s)) + ' (' + s.takte + (sprache === 'de' ? ' Takte)' : ' bars)');

        const gross = el('div', { className: 'tanz-jetzt' }), danach = el('div', { className: 'muted' });
        const zaehler = el('strong', {}), tempoText = el('div', { className: 'muted' });
        const hinweis = el('div', { className: 'muted' }), mikroText = el('div', { className: 'muted' }, 'Mikrofon aus.');
        const liste = el('div', { className: 'tanz-liste' });
        const wahl = el('select', { onchange: e => wechsle(Number(e.target.value)) },
          figuren.map((k, i) => el('option', { value: String(i) }, k.titel.replace(/^Kapitel \d+:\s*/, ''))));
        wahl.value = String(nr);

        // Zeichnung zum laufenden Takt, daneben die Haltung dazu
        // Zwei Bilder übereinander: das neue blendet ein, während das alte ausblendet.
        const lagen = [el('img', { className: 'tanz-bild', alt: '' }), el('img', { className: 'tanz-bild', alt: '' })];
        const wechsel = el('div', { className: 'tanz-wechsel' }, ...lagen), haltungen = el('div', { className: 'tanz-haltungen' });
        let oben = 0, haltungJetzt = '';
        const bildHinweis = el('div', { className: 'muted' });
        const bildFeld = el('div', { className: 'tanz-bilder' }, wechsel, haltungen);
        let bildEintrag;
        function zeigeBild(takt) {
          if (!tanzbilder) return;
          const z = tanzbilder.liste.find(x => x.figur === nr + 1 && takt >= x.ab && takt < x.ab + x.takte) || null;
          const schluessel = z ? [z.figur, z.bild, z.haltung, z.hinweis, sprache].join() : '';
          if (schluessel === bildEintrag) return;
          bildEintrag = schluessel;
          bildFeld.style.display = z ? '' : 'none';
          // Mit Bild ist der große Text darunter überflüssig, ohne Bild wird er gebraucht.
          gross.style.display = danach.style.display = z ? 'none' : '';
          bildHinweis.textContent = !z || z.hinweis !== 'side' ? '' : sprache === 'de'
            ? 'Side Couples tanzen dasselbe – das Bild zeigt die Top Couples.' : 'Side couples dance the same – the picture shows the top couples.';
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

        function zeichneListe() {
          let kopf = null;
          liste.replaceChildren();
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
          aktiv = -1;
        }

        function zeige() {
          if (laeuft && beat && ref !== null) {
            stelle = Math.max(0, Math.floor((jetzt() - ref) / beat));
            if (stelle >= fig.gesamt) { stelle = fig.gesamt; halt(); }
          }
          const fertig = stelle >= fig.gesamt, takt = Math.min(stelle + 1, fig.gesamt);
          const i = Tanz.schrittIn(fig, takt), s = fig.schritte[i], n = fig.schritte[i + 1];
          zaehler.textContent = fertig ? 'Figur beendet' : 'Takt ' + takt + ' von ' + fig.gesamt + ' · im Schritt ' + (takt - s.ab + 1) + ' von ' + s.takte;
          gross.textContent = (s.kopf ? lies(s.kopf).replace(/^\d+\.\s*/, '') + ' ' : '') + mitZahl(s);
          const bald = !fertig && n !== undefined && n.ab - takt <= 2;
          gross.classList.toggle('bald', bald);
          zaehler.classList.toggle('bald', bald); // der Zähler bleibt auch mit Bild sichtbar
          danach.textContent = n && !fertig ? 'Danach: ' + mitZahl(n) : '';
          tempoText.textContent = beat ? beat.toFixed(2) + ' s je Takt' : 'Tempo noch unbekannt';
          zeigeBild(takt);
          if (i !== aktiv) {
            aktiv = i;
            fig.zeilen.forEach((z, k) => z.classList.toggle('aktiv', k === i));
            if (laeuft) fig.zeilen[i].scrollIntoView({ behavior: 'smooth', block: tanzbilder ? 'end' : 'center' });
          }
        }

        function regle(t) {
          if (!mikro || !laeuft || ref === null || !beat || t - zuletztRegel < 0.5) return;
          zuletztRegel = t;
          const e = mikro.tracker.schritt(t, ref, beat);
          if (!e) { mikroText.textContent = 'Mikrofon: höre zu …'; return; }
          if (e.schwach) { mikroText.textContent = 'Mikrofon: kein klarer Takt – ich zähle gleichmäßig weiter.'; return; }
          beat = e.beat; ref = e.ref; merke(fig.rhythmus, beat);
          mikroText.textContent = 'Mikrofon: ' + (e.eingelernt ? 'folgt der Musik' : 'lernt den Takt') + ' (Signal ' + (e.guete > 0.45 ? 'gut' : 'schwach') + ')';
        }

        function schleife() {
          if (!laeuft) return;
          regle(jetzt());
          zeige();
          if (laeuft) bild = requestAnimationFrame(schleife);
        }
        function los() { laeuft = true; bildschirm(true); cancelAnimationFrame(bild); schleife(); }
        function halt() { laeuft = false; cancelAnimationFrame(bild); bildschirm(!!mikro); }

        // „Start“ auf der „1“: Takt 1 beginnt jetzt.
        function start() {
          tipps = [];
          if (!beat) { beat = 1.0; hinweis.textContent = mikro ? 'Tempo kommt vom Mikrofon.' : 'Tempo geschätzt – genauer mit „Mithören“ oder 5× tippen.'; }
          else hinweis.textContent = '';
          if (mikro) mikro.tracker.ohneTempo();
          ref = jetzt(); stelle = 0; aktiv = -1; los();
        }
        function tippe() {
          const t = jetzt();
          if (tipps.length && t - tipps[tipps.length - 1] > 3) tipps = [];
          tipps.push(t);
          if (tipps.length < 5) { hinweis.textContent = 'Tipp ' + tipps.length + ' von 5 – auf jede „1“.'; return; }
          beat = (tipps[4] - tipps[0]) / 4; ref = tipps[0]; tipps = []; aktiv = -1;
          merke(fig.rhythmus, beat); hinweis.textContent = ''; los();
        }
        function springe(takt) {
          if (!beat) { stelle = takt - 1; zeige(); return; }
          ref = jetzt() - (takt - 1) * beat; stelle = takt - 1; aktiv = -1;
          if (laeuft) zeige(); else los();
        }
        function schiebe(d) {
          if (ref !== null && beat) ref -= d * beat;
          stelle = Math.max(0, Math.min(fig.gesamt - 1, stelle + d));
          zeige();
        }
        function wechsle(i) {
          halt(); nr = i; fig = Tanz.figur(figuren[nr]);
          beat = gemerkt()[fig.rhythmus] || null; ref = null; stelle = 0; tipps = []; hinweis.textContent = '';
          zeichneListe(); zeige();
        }

        const sprachKnopf = button('', () => {
          sprache = sprache === 'de' ? 'en' : 'de';
          try { localStorage.setItem(SPRACHE, sprache); } catch (e) { /* nur Komfort */ }
          beschrifte(); zeichneListe(); zeige();
        });
        const beschrifte = () => { sprachKnopf.textContent = sprache === 'de' ? '🌐 Deutsch → English' : '🌐 English → Deutsch'; };
        beschrifte();

        const mikroKnopf = button('🎤 Mithören', () => { if (mikro) mikroAus(); else mikroAn(); });
        function mikroAus() {
          if (!mikro) return;
          mikro.stream.getTracks().forEach(s => s.stop()); mikro.ctx.close(); mikro = null;
          mikroKnopf.textContent = '🎤 Mithören'; mikroText.textContent = 'Mikrofon aus.'; bildschirm(laeuft);
        }
        function mikroAn() {
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { mikroText.textContent = 'Hier ist kein Mikrofon verfügbar.'; return; }
          mikroText.textContent = 'Mikrofon wird geöffnet …';
          navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(stream => {
            if (!liste.isConnected) { stream.getTracks().forEach(s => s.stop()); return; }
            const ctx = new (global.AudioContext || global.webkitAudioContext)(), n = 1024;
            const tracker = global.neuerTracker(n / ctx.sampleRate), anschlag = global.neuerAnschlag(n);
            const quelle = ctx.createMediaStreamSource(stream), knoten = ctx.createScriptProcessor(n, 1, 1), stumm = ctx.createGain();
            stumm.gain.value = 0;
            knoten.onaudioprocess = ev => tracker.fuettern(anschlag(ev.inputBuffer.getChannelData(0)), jetzt());
            quelle.connect(knoten); knoten.connect(stumm); stumm.connect(ctx.destination); ctx.resume();
            mikro = { stream, ctx, tracker, knoten };
            mikroKnopf.textContent = '🎤 Mithören aus'; mikroText.textContent = 'Mikrofon: höre zu. Auf der „1“ Start drücken.'; bildschirm(true);
          }).catch(() => { mikroText.textContent = 'Mikrofon nicht freigegeben.'; });
        }

        stopp();
        laufend = () => { laeuft = false; cancelAnimationFrame(bild); mikroAus(); bildschirm(false); };

        main.append(
          el('label', {}, 'Figur', wahl),
          zweisprachig ? sprachKnopf : '',
          // Die Knöpfe stehen über dem Kasten, damit die Bilder sie nicht nach unten schieben.
          el('div', { className: 'tanz-knoepfe' },
            button('▶ Start auf der „1“', start, 'primary'), button('⏹ Stopp', halt),
            button('Tippen', tippe), mikroKnopf,
            button('Takt −', () => schiebe(-1)), button('Takt +', () => schiebe(1))),
          hinweis, mikroText,
          el('div', { className: 'box tanz-kasten' + (tanzbilder ? ' mit-bild' : '') }, zaehler,
            tanzbilder ? bildFeld : '', tanzbilder ? bildHinweis : '', gross, danach, tempoText),
          liste);
        // Der Kasten mit dem aktuellen Schritt bleibt unter der Kopfzeile stehen.
        main.querySelector('.tanz-kasten').style.top = document.querySelector('header').offsetHeight + 'px';
        zeichneListe();
        zeige();
      }
    };
  }

  global.Tanzen = { ansicht, stopp };
})(this);
