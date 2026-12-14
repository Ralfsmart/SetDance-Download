// Takterkennung aus dem Mikrofon (wird von baue.py in index.html eingesetzt).
// "beat" = Dauer eines Takts in Sekunden, "ref" = Zeitpunkt der "1" von Takt 1.
// Die "1" gibt der Tänzer vor; hier werden nur Tempo und Lage nachgeführt.

// Anschlagstärke je Tonblock: Zuwachs im Spektrum gegenüber dem vorigen Fenster.
// Je Block zwei halb überlappende Fenster, sonst geht ein Anschlag am Fensterrand fast unter,
// und aus diesem Auf und Ab entsteht ein Schein-Takt (etwa 7/6 oder 5/6).
function neuerAnschlag(n) {
  const hann = new Float32Array(n), re = new Float32Array(n), im = new Float32Array(n);
  let alt = new Float32Array(n / 2);
  const block = new Float32Array(n), halb = new Float32Array(n), rest = new Float32Array(n / 2);
  for (let i = 0; i < n; i++) hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
  function fenster(proben) {
    for (let i = 0; i < n; i++) { re[i] = proben[i] * hann[i]; im[i] = 0; }
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { const t = re[i]; re[i] = re[j]; re[j] = t; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const w = -2 * Math.PI / len;
      for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(w * k), s = Math.sin(w * k), a = i + k, b = a + len / 2;
        const xr = re[b] * c - im[b] * s, xi = re[b] * s + im[b] * c;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
    let summe = 0;
    const neu = new Float32Array(n / 2);
    for (let k = 1; k < n / 3; k++) { // bis etwa 16 kHz: Die Höhen zeigen den Takt am deutlichsten
      neu[k] = Math.log(1 + 10 * Math.hypot(re[k], im[k]));
      if (neu[k] > alt[k]) summe += neu[k] - alt[k];
    }
    alt = neu;
    return summe;
  }
  return function (proben) {
    block.set(proben);
    halb.set(rest); halb.set(block.subarray(0, n / 2), n / 2);
    rest.set(block.subarray(n / 2));
    return fenster(halb) + fenster(block);
  };
}

// Übliche Dauer eines Takts in Sekunden. Weniger als Faktor 2, sonst sind Takt und halber Takt nicht zu trennen.
function bereich(rhythmus) {
  const r = String(rhythmus || '').toLowerCase();
  if (r.includes('hornpipe')) return [1.1, 1.65];
  if (r.includes('polka') || r.includes('slide')) return [0.75, 1.15];
  if (r.includes('jig')) return [0.83, 1.33];
  return [0.88, 1.33]; // Reel
}

function neuerTracker(hop) {
  // NACHSUCHEN: so viele erfolglose Regelschritte (rund 8 s), dann gilt das bekannte Tempo als verdächtig.
  const BINS = 48, DAUER = 16, EINLAUF = 8, NACHSUCHEN = 16;
  let fehl = 0;
  let env = [], zeit = [], vorlage = null, seit = null, meinRef = null, meinBeat = null, breit = false, sicher = false, zuvor = null;

  function leeren() { env = []; zeit = []; vorlage = null; seit = null; }

  function fuettern(wert, t) {
    if (zeit.length) {
      const soll = zeit[zeit.length - 1] + hop;
      if (Math.abs(t - soll) > 0.3) leeren(); // Pause oder Sprung
      else t = soll + 0.05 * (t - soll);
    }
    env.push(wert); zeit.push(t);
    if (env.length > DAUER / hop) { env.shift(); zeit.shift(); }
  }

  // Anschläge ohne gleitenden Mittelwert (Lautstärkeschwankungen raus)
  function bereinigt() {
    const n = env.length, h = Math.round(0.4 / hop), x = new Float32Array(n), cum = [0];
    for (let i = 0; i < n; i++) cum.push(cum[i] + env[i]);
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - h), b = Math.min(n, i + h + 1);
      x[i] = Math.max(0, env[i] - (cum[b] - cum[a]) / (b - a));
    }
    return x;
  }

  // Wie gut wiederholen sich die Anschläge mit der Periode p?
  function periodik(x) {
    const n = x.length, mittel = x.reduce((s, v) => s + v, 0) / n, merk = [];
    // leicht glätten, damit um ein Tonfenster versetzte Anschläge noch zusammenpassen
    const kern = [0.25, 0.6, 1, 0.6, 0.25];
    const y = Array.from(x, (_, i) => kern.reduce((s, g, j) => s + g * ((x[i + j - 2] || 0) - mittel), 0));
    const energie = y.reduce((s, v) => s + v * v, 0) / n;
    if (!(energie > 1e-9)) return null;
    const acf = l => {
      if (merk[l] === undefined) {
        let s = 0;
        for (let i = l; i < n; i++) s += y[i] * y[i - l];
        merk[l] = s / (n - l) / energie;
      }
      return merk[l];
    };
    // Auch die ungeraden Vielfachen zählen: ein 3/4- oder 3/2-Takt passt bei 2p oder 4p, aber nicht bei p und 3p.
    // "anzahl" ist für alle verglichenen Kandidaten gleich.
    return (p, anzahl) => {
      let s = 0;
      for (let k = 1; k <= anzahl; k++) {
        const lag = k * p / hop, u = Math.floor(lag), f = lag - u;
        s += acf(u) * (1 - f) + acf(u + 1) * f;
      }
      return s / anzahl;
    };
  }

  // Bestes Tempo zwischen "von" und "bis". "unklar": am Rand, oder ein anderes Tempo passt fast so gut oder besser.
  function schaetzeTakt(x, von, bis, rhythmus, frei, vertraut) {
    const nichts = { beat: null, guete: 0, unklar: true };
    const wert = periodik(x);
    if (!wert) return nichts;
    const weitVon = Math.min(von, 0.55), weitBis = Math.max(bis, 1.7);
    const anzahl = Math.max(2, Math.min(6, Math.floor(x.length * hop * 0.7 / weitBis)));
    const alle = [];
    for (let p = weitVon; p <= weitBis; p += 0.002) alle.push([p, wert(p, anzahl)]);
    let beat = null, guete = 0;
    for (let p = von; p <= bis; p += 0.002) {
      const s = wert(p, anzahl);
      if (s > guete) { guete = s; beat = p; }
    }
    if (beat === null) return nichts;
    const [ueblichVon, ueblichBis] = bereich(rhythmus);
    // Ohne bekanntes Tempo: wiederholt sich die Musik auch nach 2/3, ist "beat" vermutlich der 1,5-fache Takt.
    const unklar = beat < von + 0.004 || beat > bis - 0.004 || (frei && wert(beat * 2 / 3, anzahl) > 0.9 * guete) || alle.some(([p, s]) => {
      const v = p / beat;
      if (Math.abs(v - 1) < 0.08) return false;
      // Innerhalb des Suchbereichs muss der Sieger deutlich vorn liegen.
      if (p >= von && p <= bis) return s > 0.96 * guete;
      // Das Doppelte und die Hälfte passen immer und sagen nichts aus.
      if ([0.5, 2, 3].some(f => Math.abs(v - f) < 0.04 * f)) return false;
      // Hat der Tänzer das Tempo getippt, sind 2/3 und 4/3 davon Schrittmuster, kein anderer Takt.
      if (vertraut && (Math.abs(v - 2 / 3) < 0.03 || Math.abs(v - 4 / 3) < 0.05)) return false;
      // Außerhalb: eine deutlich bessere Periode heißt, der wahre Takt liegt wohl woanders.
      return s > (!frei ? 1.06 : p >= ueblichVon && p <= ueblichBis ? 0.96 : 1.03) * guete;
    });
    return { beat, guete, unklar };
  }

  // Wo im Takt liegen die Anschläge der letzten 8 Sekunden?
  function profil(x, ref, beat) {
    const p = new Float32Array(BINS), ab = zeit[zeit.length - 1] - 8;
    for (let i = 0; i < x.length; i++) {
      if (zeit[i] < ab) continue;
      let ph = ((zeit[i] - ref) / beat) % 1;
      if (ph < 0) ph += 1;
      const pos = ph * BINS, u = Math.floor(pos) % BINS, f = pos - Math.floor(pos);
      p[u] += x[i] * (1 - f); p[(u + 1) % BINS] += x[i] * f;
    }
    const m = p.reduce((s, v) => s + v, 0) / BINS;
    return p.map(v => v - m);
  }

  // Ein Regelschritt (etwa zweimal je Sekunde). Gibt neues {ref, beat, guete} zurück.
  function schritt(jetzt, ref, beat, rhythmus) {
    // Von außen neu gesetztes Tempo bekommt wieder seine Chance.
    if (meinBeat !== null && beat !== meinBeat) fehl = 0;
    // Bleibt die enge Suche erfolglos, war das gemerkte Tempo wohl falsch: im ganzen Bereich suchen.
    const ohneTempo = beat === null || breit || fehl >= NACHSUCHEN;
    if (env.length < (ohneTempo ? 10 : 5) / hop) return null;
    // Hat jemand getippt, synchronisiert oder gestartet? Dann neu einlernen.
    const taktSprung = meinRef === null ? 1 : Math.abs((ref - meinRef) / meinBeat - Math.round((ref - meinRef) / meinBeat));
    if (seit === null || beat !== meinBeat || taktSprung > 0.02) { seit = jetzt; vorlage = null; }
    const x = bereinigt();
    const [von, bis] = ohneTempo ? bereich(rhythmus) : [beat * 0.92, beat * 1.08];
    const s = schaetzeTakt(x, von, bis, rhythmus, ohneTempo, sicher && !ohneTempo);
    // Nur handeln, wenn das Signal deutlich ist und zweimal nacheinander dasselbe Tempo ergibt.
    const stetig = s.beat !== null && zuvor !== null && Math.abs(s.beat - zuvor) < 0.015 * s.beat;
    zuvor = s.unklar ? null : s.beat;
    if (!stetig || s.unklar || s.guete < 0.28) { fehl++; meinRef = ref; meinBeat = beat; return { ref, beat, guete: s.guete, schwach: true }; }
    let neuBeat, neuRef = ref;
    if (!breit && fehl >= NACHSUCHEN && Math.abs(s.beat / beat - 1) > 0.08) { vorlage = null; seit = jetzt; }
    fehl = 0;
    if (vorlage === null) { // Einlauf: die getippte "1" bleibt stehen, nur das Tempo wird genauer
      neuBeat = s.beat;
      if (jetzt - seit >= EINLAUF) vorlage = profil(x, neuRef, neuBeat);
    } else {
      neuBeat = beat + 0.2 * (s.beat - beat);
      neuRef = jetzt - (jetzt - ref) / beat * neuBeat; // Position bleibt, Tempo ändert sich
      const p = profil(x, neuRef, neuBeat);
      let best = 0, bw = -Infinity;
      for (let v = -5; v <= 5; v++) {
        let w = 0;
        for (let i = 0; i < BINS; i++) w += p[(i + v + BINS) % BINS] * vorlage[i];
        if (w > bw) { bw = w; best = v; }
      }
      neuRef += 0.25 * best / BINS * neuBeat;
      for (let i = 0; i < BINS; i++) vorlage[i] = 0.97 * vorlage[i] + 0.03 * p[(i + best + BINS) % BINS];
    }
    if (vorlage !== null) breit = false; // bis zum Ende des Einlaufs breit suchen
    meinRef = neuRef; meinBeat = neuBeat;
    return { ref: neuRef, beat: neuBeat, guete: s.guete, schwach: false, eingelernt: vorlage !== null };
  }

  return { fuettern, schritt, leeren, ohneTempo() { breit = true; }, mitTempo(vomTaenzer) { breit = false; sicher = !!vomTaenzer; } };
}
