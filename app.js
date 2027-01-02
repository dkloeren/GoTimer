'use strict';
const SPORTS = ['Klettern', 'Fitness', 'Sonstiges'];
const preset = (name, prep, work, rest, rounds) => ({ id: uid(), name, prep, work, rest, rounds });
const presets = () => [preset('Hangboard 7/3', 10, 7, 3, 6), preset('Tabata', 10, 20, 10, 8), preset('Satzpause 90 s', 0, 90, 0, 1), preset('4×4 Bouldern', 10, 240, 240, 4)];

// Zeiten werden aus Zeitstempeln berechnet: korrekt auch nach Hintergrund oder Neustart.
const state = (name, fallback) => Go.get(Go.key(name), fallback);
const put = (name, v) => Go.put(Go.key(name), v);
const idle = () => ({ start: null, before: 0, laps: [] });
const elapsed = s => s.before + (s.start ? Date.now() - s.start : 0);
const clock = (ms, tenths) => {
  const t = Math.floor(ms / 100), m = Math.floor(t / 600), s = Math.floor(t / 10) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` + (tenths ? ',' + t % 10 : '');
};

let audio, wake, lastPhase = '';
function beep(freq, long) {
  if (!audio) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = freq; g.gain.value = .4;
  o.connect(g).connect(audio.destination);
  o.start(); o.stop(audio.currentTime + (long ? .5 : .15));
}
// Kurze Töne in den letzten 3 Sekunden; beim Start eines Abschnitts noch nicht.
let lastTick = {};
function countdown(id, left) {
  const sec = Math.ceil(left);
  if (lastTick.id === id && sec < lastTick.sec && sec >= 1 && sec <= 3) beep(800);
  lastTick = { id, sec };
}
// Ton muss durch ein Antippen freigeschaltet werden (iOS).
function unlockAudio() {
  if (navigator.audioSession) navigator.audioSession.type = 'playback';
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  audio.resume();
}
const running = () => state('watch', idle()).start || state('interval', null)?.start;
async function keepAwake() {
  try {
    if (running() && (!wake || wake.released)) wake = await navigator.wakeLock?.request('screen');
    else if (!running()) await wake?.release();
  } catch { /* nicht unterstützt */ }
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && keepAwake());

function phaseAt(i) {
  let t = elapsed(i) / 1000;
  const p = i.preset;
  if (t < p.prep) return { kind: 'Bereit', cls: 'rest', left: p.prep - t, round: 1 };
  t -= p.prep;
  for (let r = 1; r <= p.rounds; r++) {
    if (t < p.work) return { kind: 'Los', cls: 'work', left: p.work - t, round: r };
    t -= p.work;
    if (r < p.rounds) {
      if (t < p.rest) return { kind: 'Pause', cls: 'rest', left: p.rest - t, round: r };
      t -= p.rest;
    }
  }
  return null;
}

function logSession(ms, note) {
  const sport = Go.get('sport', SPORTS[0]);
  Go.db.sessions.push({ id: uid(), date: today(), at: Date.now(), seconds: Math.round(ms / 1000), sport, note });
  Go.save();
}

const sportPicker = () => seg(SPORTS, Go.get('sport', SPORTS[0]), s => { Go.put('sport', s); Go.render(); });

function watchView() {
  const w = state('watch', idle());
  const set = v => { put('watch', v); keepAwake(); Go.render(); };
  return [
    h1('Stoppuhr'),
    sportPicker(),
    el('div', { className: 'stage' }, el('div', { className: 'clock', id: 'watch' }, clock(elapsed(w), true))),
    row(
      btn(w.start ? 'Stopp' : 'Start', () => set(w.start ? { ...w, start: null, before: elapsed(w) } : { ...w, start: Date.now() }), 'primary grow'),
      w.start ? btn('Runde', () => set({ ...w, laps: [elapsed(w), ...w.laps] }), 'grow') : btn('Zurück auf 0', () => set(idle()), 'grow')),
    !w.start && w.before > 999 ? btn('Als Session speichern', () => { logSession(elapsed(w), ''); put('watch', idle()); Go.render(); }) : null,
    w.laps.map((l, i) => card(`Runde ${w.laps.length - i}`, null, null, el('b', {}, clock(l - (w.laps[i + 1] || 0), true)))),
  ];
}

function intervalView() {
  const i = state('interval', null);
  if (!i) return [
    h1('Intervall'),
    sportPicker(),
    Go.db.presets.map(p => card(p.name, `${p.work} s Belastung · ${p.rest} s Pause · ${p.rounds} Runden`,
      () => { unlockAudio(); put('interval', { preset: p, start: Date.now(), before: 0 }); lastPhase = ''; keepAwake(); Go.render(); },
      del('Timer löschen', () => { ask(`Timer „${p.name}“ löschen?`, () => { Go.db.presets = Go.db.presets.filter(x => x !== p); Go.save(); Go.render(); }); }))),
    fold('Eigener Timer', form([
      input('name', { placeholder: 'Name', required: true }),
      el('div', { className: 'cols' },
        field('Vorlauf (s)', input('prep', { inputMode: 'numeric', value: '10' })),
        field('Runden', input('rounds', { inputMode: 'numeric', value: '6' })),
        field('Belastung (s)', input('work', { inputMode: 'numeric', value: '30' })),
        field('Pause (s)', input('rest', { inputMode: 'numeric', value: '30' }))),
    ], 'Speichern', v => {
      const n = x => Math.max(0, parseInt(x) || 0);
      Go.db.presets.push(preset(v.name, n(v.prep), n(v.work) || 1, n(v.rest), n(v.rounds) || 1)); Go.save(); Go.render();
    })),
    dim('Der Bildschirm bleibt an, solange ein Timer läuft. Bei gesperrtem iPhone gibt es keine Töne.'),
  ];
  const ph = phaseAt(i);
  const stop = () => { put('interval', null); keepAwake(); Go.render(); };
  return [
    h1(i.preset.name),
    el('div', { className: 'stage ' + (ph?.cls || ''), id: 'stage' },
      el('div', { className: 'word', id: 'phase' }, ph?.kind || 'Fertig'),
      el('div', { className: 'clock', id: 'left' }, clock(Math.ceil(ph?.left || 0) * 1000)),
      el('div', { className: 'dim', id: 'round' }, `Runde ${ph?.round || i.preset.rounds}/${i.preset.rounds}`)),
    row(
      ph ? btn(i.start ? 'Pause' : 'Weiter', () => {
        unlockAudio();
        put('interval', i.start ? { ...i, start: null, before: elapsed(i) } : { ...i, start: Date.now() });
        keepAwake(); Go.render();
      }, 'primary grow') : btn('Als Session speichern', () => { logSession(elapsed(i), i.preset.name); stop(); }, 'primary grow'),
      btn('Beenden', stop, 'grow')),
  ];
}

setInterval(() => {
  const $ = id => document.getElementById(id);
  const w = state('watch', idle());
  if ($('watch') && w.start) $('watch').textContent = clock(elapsed(w), true);
  const i = state('interval', null);
  if (!i?.start) return;
  const ph = phaseAt(i);
  const now = ph ? ph.kind + ph.round : 'end';
  if (now !== lastPhase) {
    if (lastPhase) ph ? beep(ph.kind === 'Los' ? 1000 : 600) : beep(1300, true);
    lastPhase = now;
    if (!ph) {
      put('interval', { ...i, start: null, before: elapsed(i) }); keepAwake();
      if (Go.tab() === 'interval') Go.render();
      return;
    }
    if ($('stage')) { $('stage').className = 'stage ' + ph.cls; $('phase').textContent = ph.kind; $('round').textContent = `Runde ${ph.round}/${i.preset.rounds}`; }
  }
  if (ph) countdown(now + i.preset.id, ph.left);
  if ($('left') && ph) $('left').textContent = clock(Math.ceil(ph.left) * 1000);
}, 100);

Go.start({
  name: 'GoTimer',
  version: '0.4.1',
  changelog: [['0.4.1', '2027-01-02', 'Die Ansicht lässt sich nicht mehr versehentlich zoomen.'], ['0.4.0', '2027-01-01', 'Sätze sind nach GoFit gezogen. Neues gemeinsames Design, „Sessions“ heisst „Verlauf“.'], ['0.3.1', '2027-01-01', 'Flachere Reiterleiste nur mit Symbolen.'], ['0.3.0', '2027-01-01', 'Sätze auf einem Bildschirm: ein Tipp pro Satz, Pause automatisch oder von Hand, Rückgängig.'], ['0.2.1', '2027-01-01', 'Countdown-Töne in den letzten 3 Sekunden.'], ['0.2.0', '2027-01-01', 'Neuer Reiter „Sätze“: Wiederholungen zählen, Pausen, eigene Einheiten, Kommentar, Spracheingabe.'], ['0.1.0', '2027-01-01', 'Erste Version: Stoppuhr mit Runden, Intervalltimer, Sessions je Sportart.']],
  empty: () => ({ presets: presets(), sessions: [], units: [], exercises: ['Klimmzüge', 'Pushups'] }),
  testData: () => ({ exercises: ['Klimmzüge', 'Pushups', 'Dips'], units: [], presets: [preset('Test: 3 s / 2 s', 3, 3, 2, 3), ...presets()], sessions: [
    ['Klettern', 5400, 1, 'Bouldern'], ['Fitness', 1800, 3, 'Ganzkörper'], ['Sonstiges', 600, 6, ''],
  ].map(([sport, seconds, ago, note]) => ({ id: uid(), sport, seconds, note, date: day(Date.now() - ago * 864e5), at: Date.now() - ago * 864e5 })) }),
  valid: d => isList(d.presets, p => isText(p.name) && [p.prep, p.work, p.rest, p.rounds].every(Number.isFinite))
    && isList(d.sessions, s => isText(s.date) && isText(s.sport) && Number.isFinite(s.seconds) && (!s.sets || isList(s.sets, x => isText(x.exercise))))
    && isList(d.units, u => isText(u.name) && Array.isArray(u.steps)) && Array.isArray(d.exercises) && d.exercises.every(isText),
  onModeChange: () => { lastPhase = ''; keepAwake(); },
  tabs: [['watch', 'timer', 'Stoppuhr'], ['interval', 'repeat', 'Intervall'], ['log', 'list', 'Verlauf']],
  views: {
    watch: watchView,
    interval: intervalView,
    log: () => [
      h1('Verlauf'),
      dim('Für GoClimb oder GoFit: unter „Mehr“ exportieren und dort übernehmen.'),
      [...Go.db.sessions].sort((a, b) => b.at - a.at).map(s => card(`${fmtDate(s.date)} · ${s.sport}`, s.note, null,
        el('b', {}, clock(s.seconds * 1000)),
        del('Session löschen', () => { ask('Session löschen?', () => { Go.db.sessions = Go.db.sessions.filter(x => x !== s); Go.save(); Go.render(); }); }))),
    ],
  },
});
