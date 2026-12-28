// Kurze Rufe je Tanz und Figur, ein Ruf je Bewegung: [Takte, wer, Ruf]. Entwurf, noch nicht von Bill geprüft.
// Das Vorspiel steht nicht hier; es ergibt sich aus der Taktzahl der Figur. Seitenwiederholungen sind ausgeschrieben.
// Ein einzelner Text in der Liste ist die Überschrift des Abschnitts, der darauf folgt.
// Bei „All“ wird nur der Ruf gesprochen. Abgeleitet aus den Study Notes (© William Lynch), darum nicht im Repository.
(function (global) {
  'use strict';
  const A = 'All', T = 'Tops', S = 'Sides';
  const paar = fn => ['Tops', ...fn(T), 'Sides', ...fn(S)];
  // dazu: was gleichzeitig passiert; wird angezeigt, aber nicht gesprochen.
  const r = (takte, wer, ruf, dazu) => [takte, wer, ruf, dazu || ''];

  // Ballyvourney Jig
  const bSlide = w => [r(4, w, 'slide in and back'), r(4, w, 'house across'), r(4, w, 'slide again'), r(4, w, 'house home')];
  const bHaus = w => [r(8, w, 'house'), r(8, w, 'square the house')];
  const ballyvourney = [
    paar(w => [r(8, w, 'house around'), r(8, w, 'square the house'), r(8, w, 'swing'), ...bSlide(w)]),
    paar(w => [...bHaus(w), r(8, w, 'gents cross and swing'), r(8, w, 'gents back, swing'), ...bSlide(w)]),
    paar(w => [...bHaus(w), r(14, w, 'double swing four'), r(2, w, 'fall back'), ...bSlide(w)]),
    paar(w => [...bHaus(w), r(8, w, 'gents swing left'), r(8, w, 'next lady'), r(8, w, 'next lady'), r(8, w, 'your own'), ...bSlide(w)]),
    ['Tops', ...bHaus(T), 'Half chain and full slide', r(8, A, 'half chain'), r(8, A, 'swing'), ...bSlide(A), 'Sides', ...bHaus(S),
      'Half chain and full slide', r(8, A, 'half chain'), r(8, A, 'swing'), ...bSlide(A), 'Finish', r(8, A, 'house around')]
  ];

  // Caledonian
  const vor = (w, dann) => [r(4, w, 'advance and retire'), r(4, w, dann)];
  const heim = r(8, A, 'advance, retire, dance at home');
  const kreis = [r(8, A, 'circle'), r(8, A, 'dance at home')];
  const haus = r(8, A, 'house around');
  const c1 = w => [...vor(w, 'house across'), ...vor(w, 'house home'), r(8, w, 'dance at home'), ...vor(w, 'house across'), ...vor(w, 'house home')];
  const c2 = w => [r(8, w, 'house around'), r(8, w, 'dance at home'), r(8, w, 'house around')];
  const c3a = w => [...vor(w, 'dance at home'), ...vor(w, 'house across'), ...vor(w, 'dance in place'), ...vor(w, 'house home')];
  const c3 = w => [...c3a(w), r(8, w, 'dance at home'), ...c3a(w)];
  const c4a = w => [r(8, w, 'house around'), ...vor(w, 'gents turn across'), r(8, w, 'house, new partners'), ...vor(w, 'gents turn back')];
  const c4 = w => [...c4a(w), r(8, w, 'house around'), r(8, w, 'dance at home'), ...c4a(w), r(8, w, 'house around')];
  const c5 = w => {
    const g = w === T ? 'Top gents' : 'Side gents';
    const weiter = [r(4, g, 'advance and retire'), r(4, g, 'on to the next lady', 'All ladies turn in place')], h = r(8, g, 'house around');
    return [r(8, g, 'house your own'), ...weiter, h, ...weiter, h, ...weiter, h, r(4, g, 'advance and retire'), r(4, g, 'back to your own', 'All ladies turn in place'), r(8, g, 'house your own')];
  };
  const viertel = [r(4, A, 'quarter house'), r(4, A, 'next place'), r(4, A, 'next place'), r(4, A, 'and home'), r(8, A, 'house around')];
  const wechsel = ruf => [r(4, A, ruf), r(4, A, 'ladies move on', 'Gents dance out and turn back')];
  const caledonian = [
    ['Opening', r(8, A, 'circle, advance and retire'), r(8, A, 'dance at home'), 'Tops', ...c1(T), 'All', heim, 'Sides', ...c1(S), 'Finish', heim, haus],
    ['Opening', ...kreis, 'Tops', ...c2(T), 'All', heim, 'Sides', ...c2(S), 'Finish', heim, haus],
    ['Opening', ...kreis, 'Tops', ...c3(T), 'All', heim, 'Sides', ...c3(S), 'Finish', heim, haus],
    ['Opening', ...kreis, 'Tops', ...c4(T), 'All', heim, 'Sides', ...c4(S), 'Finish', heim, haus],
    ['Opening', ...kreis, 'Tops', ...c5(T), 'All', heim, 'Sides', ...c5(S), 'Finish', heim, haus],
    ['Part 1', ...viertel, ...wechsel('changeover'), 'Part 2', ...viertel, ...wechsel('changeover'), 'Part 3', ...viertel,
      ...wechsel('changeover'), 'Part 4', ...viertel, ...wechsel('back to your own'), 'Part 5', ...viertel]
  ];

  // Connemara Reel
  const runde = [r(6, A, 'lead around'), r(2, A, 'ladies under'), r(6, A, 'lead back'), r(2, A, 'step it out')];
  const drei = w => [r(8, w, 'advance and retire'), r(8, w, 'house around'), r(8, w, 'swing')];
  // Figur 2: Zuerst tanzt ein Herr mit der Dame gegenüber, dann schwingt das ganze Paar von Paaren.
  const ruecken = (paarName, herrDame) => [r(8, A, herrDame + ', back to back', 'The other two wait'),
    r(8, A, 'those two swing'), r(24, paarName, 'swing')];
  // Figur 3: Das führende Paar beginnt allein, das Paar gegenüber kommt am Ende des Swing dazu.
  const garten = (fuehrt, kommt, beide) => [r(4, fuehrt, 'advance and retire'), r(4, fuehrt, 'advance and turn out'),
    r(6, fuehrt, 'swing'), r(2, kommt, 'dance in'), r(8, beide, 'swing four'), r(8, beide, 'ladies chain'), r(8, beide, 'swing')];
  const weiter = [r(6, A, 'circle'), r(2, A, 'ladies move on')];
  const polka = [r(8, A, 'polka round'), ...weiter];
  const eins = 'First gent, second lady', zwei = 'Second gent, first lady';
  const connemara = [
    ['Opening', ...runde, r(8, A, 'swing'), 'Tops', ...drei(T), 'Sides', ...drei(S), 'Tops chain', r(4, T, 'ladies chain'), r(4, T, 'ladies back'), r(8, T, 'swing'),
      'Sides chain', r(4, S, 'ladies chain'), r(4, S, 'ladies back'), r(8, S, 'swing'), 'Tops again', ...drei(T),
      'Sides again', r(8, S, 'advance and retire'), r(8, S, 'house around', 'Tops join in: face up, step it out'), r(8, A, 'swing')],
    ['Opening', ...runde, r(8, A, 'swing'), 'Tops: 1st gent + 2nd lady', ...ruecken(T, eins), 'Sides: 1st gent + 2nd lady', ...ruecken(S, eins),
      'Tops: 2nd gent + 1st lady', ...ruecken(T, zwei),
      'Sides: 2nd gent + 1st lady', r(8, A, zwei + ', back to back', 'The other two wait'), r(8, A, 'those two swing'), r(16, S, 'swing'), r(8, A, 'swing', 'Tops join in')],
    ['Opening', r(8, A, 'circle, advance and retire'), r(8, A, 'swing'),
      '1st tops lead', ...garten('First tops', 'Second tops', T), '1st sides lead', ...garten('First sides', 'Second sides', S),
      '2nd tops lead', ...garten('Second tops', 'First tops', T),
      '2nd sides lead', ...garten('Second sides', 'First sides', S).slice(0, -1), r(8, A, 'swing', 'Tops join in')],
    ['Opening', r(8, A, 'circle'), r(8, A, 'polka at home'), ...weiter, 'Round 1', ...polka, 'Round 2', ...polka,
      'Round 3', r(8, A, 'polka round'), r(6, A, 'circle'), r(2, A, 'on to your own'), 'Finish', r(8, A, 'polka to place'), r(8, A, 'swing')]
  ];

  // Hurry the Jug
  const rumpf = ['Body: quarter chain', r(8, A, 'quarter chain', 'Gents turn their 2nd corner lady'),
    'Body: crossover', r(8, A, 'top gents cross, sides follow', 'Gents turn the 2nd corner lady'),
    r(8, A, 'cross again', 'Then gents turn the 1st corner lady'),
    'Body: return chain', r(8, A, 'return chain'), r(8, A, 'chain back'),
    'Body: the Tilley', r(4, A, 'the Tilley', 'Tops with their 2nd corners'), r(4, A, 'turn your partner', 'Gents turn corner lady first'),
    'Body: change places', r(2, T, 'change', 'Sides dance at home'), r(2, S, 'change', 'Tops dance in place'),
    r(2, T, 'change back', 'Sides dance in place'), r(2, S, 'change back', 'Tops dance in place'),
    r(4, A, 'corners change', 'Tops with their 1st corners'), r(4, A, 'change back')];
  const h1 = w => [r(4, w, 'advance and retire'), r(4, w, 'cross over'), r(4, w, 'advance and retire'), r(4, w, 'cross back')];
  const h2 = g => [r(8, g, 'elbows'), r(8, g, 'swing')];
  const h3 = (w, ein) => [r(4, 'First ' + ein, 'through the arch', 'Second ' + ein + ' make the arch'),
    r(4, 'Second ' + ein, 'through the arch', 'First ' + ein + ' make the arch'), r(8, w, 'house around')];
  const runde16 = [r(8, A, 'lead around'), r(8, A, 'lead back')];
  const hurry = [
    runde16,
    rumpf,
    [...paar(h1), ...rumpf],
    ['Top gents', ...h2('Top gents'), 'Side gents', ...h2('Side gents'), ...rumpf],
    ['Tops', ...h3(T, 'tops'), 'Sides', ...h3(S, 'sides'), ...rumpf],
    ['Finish', ...runde16, r(8, A, 'swing')]
  ];

  const DATEN = { 'Ballyvourney Jig Set': ballyvourney, 'Caledonian Set': caledonian, 'Connemara Reel Set': connemara, 'Hurry the Jug': hurry };

  // Rufe der Figur (ab 0 gezählt) mit Einsatztakt; null, wenn es keine gibt oder die Takte nicht zur Figur passen.
  const Tz = typeof module !== 'undefined' ? require('./tanz.js') : global.Tanz;
  const rufe = (tanz, nr, fig) => Tz.rufliste(DATEN[tanz] && DATEN[tanz][nr], fig);

  const api = { rufe, DATEN };
  if (typeof module !== 'undefined') module.exports = api; else global.Rufe = api;
})(this);
