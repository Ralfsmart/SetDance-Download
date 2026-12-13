// Takterkennung aus dem Mikrofon (wird von baue.py in index.html eingesetzt).
// "beat" = Dauer eines Takts in Sekunden, "ref" = Zeitpunkt der "1" von Takt 1.
// Die "1" gibt der Tänzer vor; hier werden nur Tempo und Lage nachgeführt.

// Anschlagstärke je Tonfenster: Zuwachs im Spektrum gegenüber dem vorigen Fenster.
function neuerAnschlag(n) {
  const hann = new Float32Array(n), re = new Float32Array(n), im = new Float32Array(n);
  let alt = new Float32Array(n / 2);
  for (let i = 0; i < n; i++) hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n);
  return function (proben) {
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
    for (let k = 1; k < n / 8; k++) { // bis etwa 6 kHz
      neu[k] = Math.log(1 + 10 * Math.hypot(re[k], im[k]));
      if (neu[k] > alt[k]) summe += neu[k] - alt[k];
    }
    alt = neu;
    return summe;
  };
}

function neuerTracker(hop) {
  const BINS = 48, DAUER = 16, EINLAUF = 8;
  let env = [], zeit = [], vorlage = null, seit = null, meinRef = null, meinBeat = null, breit = false, zuvor = null;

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

  function schaetzeTakt(x, von, bis, weit) {
    const n = x.length, mittel = x.reduce((s, v) => s + v, 0) / n, merk = [];
    // leicht glätten, damit um ein Tonfenster versetzte Anschläge noch zusammenpassen
    const kern = [0.25, 0.6, 1, 0.6, 0.25];
    const y = Array.from(x, (_, i) => kern.reduce((s, g, j) => s + g * ((x[i + j - 2] || 0) - mittel), 0));
    const energie = y.reduce((s, v) => s + v * v, 0) / n;
    if (!(energie > 1e-9)) return { beat: null, guete: 0 };
    const acf = l => {
      if (merk[l] === undefined) {
        let s = 0;
        for (let i = l; i < n; i++) s += y[i] * y[i - l];
        merk[l] = s / (n - l) / energie;
      }
      return merk[l];
    };
    let beat = null, guete = 0;
    for (let p = von; p <= bis; p += 0.002) {
      let s = 0, g = 0;
      for (const k of [1, 2, 4, 8]) {
        const lag = k * p / hop;
        if (k * bis / hop > n * 0.7) break; // für alle Kandidaten dieselben Abstände
        const u = Math.floor(lag), f = lag - u;
        const w = weit ? 1 : k; // eng: lange Abstände sind genauer; weit: alle gleich, sonst Zufallstreffer
        s += w * (acf(u) * (1 - f) + acf(u + 1) * f); g += w;
      }
      if (g && s / g > guete) { guete = s / g; beat = p; }
    }
    return { beat, guete };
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
  function schritt(jetzt, ref, beat) {
    const ohneTempo = beat === null || breit;
    if (env.length < (ohneTempo ? 6 : 4) / hop) return null;
    // Hat jemand getippt, synchronisiert oder gestartet? Dann neu einlernen.
    const taktSprung = meinRef === null ? 1 : Math.abs((ref - meinRef) / meinBeat - Math.round((ref - meinRef) / meinBeat));
    if (seit === null || beat !== meinBeat || taktSprung > 0.02) { seit = jetzt; vorlage = null; }
    const x = bereinigt();
    const s = schaetzeTakt(x, ohneTempo ? 0.85 : beat * 0.94, ohneTempo ? 1.25 : beat * 1.06, ohneTempo);
    // Nur handeln, wenn das Signal deutlich ist und zweimal nacheinander dasselbe Tempo ergibt.
    const stetig = s.beat !== null && zuvor !== null && Math.abs(s.beat - zuvor) < 0.015 * s.beat;
    zuvor = s.beat;
    if (!stetig || s.guete < 0.28) { meinRef = ref; meinBeat = beat; return { ref, beat, guete: s.guete, schwach: true }; }
    let neuBeat, neuRef = ref;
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

  return { fuettern, schritt, leeren, ohneTempo() { breit = true; } };
}
