// Reiter „Sätze“: Übungen und Wiederholungen ohne Zeitdruck, mit optionaler Pause.
const SR = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const NUMBERS = (() => {
  const ones = ['null', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf', 'dreizehn', 'vierzehn', 'fünfzehn', 'sechzehn', 'siebzehn', 'achtzehn', 'neunzehn'];
  const map = new Map(ones.map((w, i) => [w, i]));
  map.set('ein', 1); map.set('eine', 1);
  ['zwanzig', 'dreißig', 'vierzig', 'fünfzig', 'sechzig', 'siebzig', 'achtzig', 'neunzig'].forEach((ten, t) => {
    map.set(ten, (t + 2) * 10);
    for (let i = 1; i < 10; i++) map.set((i === 1 ? 'ein' : ones[i]) + 'und' + ten, (t + 2) * 10 + i);
  });
  return map;
})();
const spokenNumber = text => {
  const digits = text.match(/\d+/);
  if (digits) return Number(digits[0]);
  return text.toLowerCase().split(/[^a-zäöüß]+/).map(w => NUMBERS.get(w)).find(n => n !== undefined);
};

// Spracheingabe per Browser. Scheitert sie (z. B. Home-Bildschirm-App), bleibt Tippen bzw. Tastatur-Diktat.
let recognition;
function listen(status, onText) {
  const fail = () => { status.textContent = 'Spracheingabe klappt hier nicht. Tippe ins Feld; zum Diktieren das 🎤 der Tastatur.'; };
  recognition?.abort();
  if (!SR()) return fail();
  if (navigator.audioSession) navigator.audioSession.type = 'auto';
  const r = recognition = new (SR())();
  r.lang = 'de-DE';
  let got = false;
  const timeout = setTimeout(() => r.abort(), 8000);
  r.onresult = e => { got = true; status.textContent = ''; onText(e.results[0][0].transcript); };
  r.onend = () => { clearTimeout(timeout); if (navigator.audioSession && recognition === r) navigator.audioSession.type = 'playback'; if (!got && recognition === r && status.isConnected) fail(); };
  status.textContent = 'Ich höre zu …';
  try { r.start(); } catch { fail(); }
}
const micButton = (label, status, onText, cls = '') => btn(label, () => listen(status, onText), cls);

const current = () => state('setsession', null);
const store = s => put('setsession', s);
const update = s => { store(s); recognition?.abort(); recognition = null; keepAwake(); Go.render(); };
const steps = unit => unit ? Array.from({ length: unit.rounds }, () => unit.steps).flat() : [];
const pauseLabel = sec => sec % 60 ? `${sec} s` : `${sec / 60} min`;
const stepLabel = s => s.type === 'pause' ? `Pause ${pauseLabel(s.sec)}` : s.name;
const autoPause = () => Go.get('autoPause', true);

// „Klimmzüge 8/7 · Pushups 20/18“
function summary(sets = []) {
  const m = new Map();
  sets.forEach(s => m.set(s.exercise, [...(m.get(s.exercise) || []), s.reps]));
  return [...m].map(([name, reps]) => `${name} ${reps.join('/')}`).join(' · ');
}

// Eine Zeile je Schritt; „Pause 2 min“ oder „Pause 90“ (Sekunden)
const parseSteps = text => text.split('\n').map(l => l.trim()).filter(Boolean).map(line => {
  const p = line.match(/^pause\s*(\d+)?\s*(min)?/i);
  return p ? { type: 'pause', sec: (Number(p[1]) || (p[2] ? 2 : 120)) * (p[2] && p[1] ? 60 : 1) } : { type: 'ex', name: line };
});

// Nächster Übungsschritt einer Einheit ab Position pos
const unitNext = (unit, pos) => steps(unit).slice(pos).find(x => x.type === 'ex')?.name;

// Freie Session: die Übung, die beim letzten Mal auf diese folgte; sonst wieder die erste
function rotation(sets, exercise) {
  for (let i = sets.length - 2; i >= 0; i--) if (sets[i].exercise === exercise) return sets[i + 1].exercise;
  return sets[0].exercise === exercise ? exercise : sets[0].exercise;
}

const defaultReps = (s, exercise) => {
  const all = [...Go.db.sessions.flatMap(x => x.sets || []), ...s.sets];
  return all.reverse().find(x => x.exercise === exercise)?.reps ?? 10;
};

function begin(unit) {
  unlockAudio();
  const exercise = unit ? unitNext(unit, 0) : Go.get('lastExercise', Go.db.exercises[0] || 'Klimmzüge');
  update({ started: Date.now(), unit, pos: 0, sets: [], comment: '', exercise });
}

function startPause(s, sec) {
  unlockAudio();
  window.speechSynthesis?.speak(new SpeechSynthesisUtterance('')); // Ansage im Klick freischalten (iOS)
  const last = s.sets.at(-1);
  if (last) last.rest = sec; // merkt sich den Rhythmus für die nächste Runde
  s.pauseEnd = Date.now() + sec * 1000;
  s.pending = null;
}

function saveSet(reps) {
  const s = current();
  const set = { id: uid(), exercise: s.exercise, reps: Math.max(0, reps), pos: s.pos };
  const before = [...s.sets].reverse().find(x => x.exercise === s.exercise);
  s.sets.push(set);
  s.reps = null; s.pauseEnd = null; s.pending = null;
  Go.put('lastExercise', s.exercise);
  if (s.unit) {
    const all = steps(s.unit);
    const at = all.findIndex((x, i) => i >= s.pos && x.type === 'ex');
    if (at >= 0 && all[at].name === s.exercise) {
      s.pos = at + 1;
      let sec = 0;
      while (all[s.pos]?.type === 'pause') sec += all[s.pos++].sec;
      if (sec && unitNext(s.unit, s.pos)) autoPause() ? startPause(s, sec) : s.pending = sec;
    }
    s.exercise = unitNext(s.unit, s.pos) || s.exercise;
  } else {
    if (before?.rest && autoPause()) startPause(s, before.rest);
    else if (before?.rest) s.pending = before.rest;
    s.exercise = rotation(s.sets, s.exercise);
  }
  update(s);
}

function undo() {
  const s = current(), last = s.sets.pop();
  if (!last) return;
  update({ ...s, exercise: last.exercise, reps: last.reps, pos: last.pos ?? s.pos, pauseEnd: null, pending: null });
}

function pickExercise() {
  const d = el('dialog', { onclose: () => d.remove() });
  const pick = name => {
    d.close();
    if (!Go.db.exercises.includes(name)) { Go.db.exercises.push(name); Go.save(); }
    update({ ...current(), exercise: name, reps: null });
  };
  d.append(el('p', {}, 'Übung wählen'), el('div', { className: 'form' },
    Go.db.exercises.map(name => btn(name, () => pick(name))),
    adder('Andere Übung', pick),
    btn('Abbrechen', () => d.close())));
  document.body.append(d); d.showModal();
}

function finish() {
  ask('Session beenden und speichern?', () => {
    const s = current();
    if (s.sets.length || s.comment) {
      Go.db.sessions.push({ id: uid(), date: day(s.started), at: s.started, seconds: Math.round((Date.now() - s.started) / 1000),
        sport: Go.get('sport', SPORTS[0]), note: [summary(s.sets), s.comment.trim()].filter(Boolean).join(' – '),
        sets: s.sets.map(({ id, exercise, reps }) => ({ id, exercise, reps })), comment: s.comment.trim() });
      Go.save();
    }
    store(null); keepAwake(); Go.go('log');
  });
}

function comments(s) {
  const status = el('div', { className: 'dim' });
  const area = el('textarea', { value: s.comment, placeholder: 'Kommentar zur Session …', 'aria-label': 'Kommentar', rows: 2,
    oninput: () => { s.comment = area.value; store({ ...current(), comment: area.value }); } });
  return [
    area,
    micButton('🎤 Kommentar sprechen', status, text => {
      area.value = [area.value, text].filter(Boolean).join(' ');
      store({ ...current(), comment: area.value });
    }),
    status,
  ];
}

const pauseLeft = s => clock(Math.max(0, Math.ceil((s.pauseEnd - Date.now()) / 1000)) * 1000);

function pauseBar(s) {
  if (s.pauseEnd) return el('div', { className: 'pausebar on' },
    el('b', { id: 'setpause' }, pauseLeft(s)),
    btn('+30 s', () => update({ ...current(), pauseEnd: current().pauseEnd + 30000 }), 'grow'),
    btn('Pause beenden', () => update({ ...current(), pauseEnd: null }), 'grow'));
  const options = [60, 120, 180];
  if (s.pending && !options.includes(s.pending)) options.push(s.pending);
  return el('div', { className: 'pausebar' }, el('span', { className: 'dim' }, 'Pause'),
    options.map(sec => btn(pauseLabel(sec), () => { const x = current(); startPause(x, sec); update(x); }, 'grow' + (sec === s.pending ? ' primary' : ''))));
}

function trainingView(s) {
  const done = s.unit && !unitNext(s.unit, s.pos);
  const reps = s.reps ?? defaultReps(s, s.exercise);
  const number = el('input', { className: 'count', inputMode: 'numeric', value: String(reps), 'aria-label': 'Wiederholungen', onfocus: () => number.select(),
    oninput: () => { if (number.value !== '') store({ ...current(), reps: parseInt(number.value) || 0 }); } });
  const change = n => { number.value = String(Math.max(0, (parseInt(number.value) || 0) + n)); store({ ...current(), reps: Number(number.value) }); };
  const value = () => parseInt(number.value) || 0;
  const status = el('div', { className: 'dim' });
  const after = s.unit ? unitNext(s.unit, s.pos + steps(s.unit).slice(s.pos).findIndex(x => x.type === 'ex') + 1) : null;
  const auto = el('input', { type: 'checkbox', className: 'check', checked: autoPause(), onchange: () => { Go.put('autoPause', auto.checked); Go.render(); } });
  return [
    pauseBar(s),
    row(btn(`${s.exercise} ▾`, pickExercise, 'grow exercise'), el('span', { className: 'dim' }, `Satz ${s.sets.filter(x => x.exercise === s.exercise).length + 1}`)),
    done ? dim('Einheit geschafft. Du kannst weitere Sätze eintragen oder beenden.') : after ? dim('Danach: ' + after) : null,
    row(btn('−', () => change(-1), 'step'), el('div', { className: 'grow' }, number), btn('+', () => change(1), 'step')),
    btn('✓ Satz fertig', () => saveSet(value()), 'primary huge'),
    row(micButton('🎤 Zahl sagen', status, text => {
      const n = spokenNumber(text);
      if (n === undefined) status.textContent = `Keine Zahl erkannt: „${text}“`;
      else saveSet(n);
    }, 'grow'), s.sets.length ? btn('↶ Rückgängig', undo, 'grow') : null),
    status,
    el('label', { className: 'card' }, auto, el('div', { className: 'grow' }, el('div', {}, 'Pause automatisch'),
      dim(s.unit ? 'Startet die Pausen der Einheit von selbst.' : 'Wiederholt deine Pausen aus der letzten Runde.'))),
    s.sets.length ? dim(summary(s.sets)) : null,
    comments(s),
    btn('Session beenden', finish),
    btn('Session verwerfen', () => ask('Alle Sätze dieser Session verwerfen?', () => update(null)), 'danger'),
  ];
}

function setsView() {
  const s = current();
  if (s) {
    s.exercise ||= Go.db.exercises[0] || 'Klimmzüge'; // Session aus 0.2.x
    return trainingView(s);
  }
  return [
    h1('Sätze'),
    sportPicker(),
    btn('▶ Freie Session starten', () => begin(null), 'primary'),
    h2('Einheiten'),
    Go.db.units.map(u => card(u.name, `${u.steps.map(stepLabel).join(', ')} × ${u.rounds}`, () => begin(u),
      del('Einheit löschen', () => ask(`Einheit „${u.name}“ löschen?`, () => { Go.db.units = Go.db.units.filter(x => x !== u); Go.save(); Go.render(); })))),
    fold('Neue Einheit', form([
      input('name', { placeholder: 'Name', required: true }),
      el('textarea', { name: 'steps', rows: 4, required: true, placeholder: 'Eine Zeile je Schritt:\nKlimmzüge\nPushups\nPause 2 min', 'aria-label': 'Schritte' }),
      field('Runden', input('rounds', { inputMode: 'numeric', value: '3' })),
    ], 'Speichern', v => {
      const list = parseSteps(v.steps);
      if (!list.length) return;
      list.filter(x => x.type === 'ex' && !Go.db.exercises.includes(x.name)).forEach(x => Go.db.exercises.push(x.name));
      Go.db.units.push({ id: uid(), name: v.name, steps: list, rounds: Math.min(20, Math.max(1, parseInt(v.rounds) || 1)) }); Go.save(); Go.render();
    })),
  ];
}

setInterval(() => {
  const s = current();
  if (!s?.pauseEnd) return;
  const left = (s.pauseEnd - Date.now()) / 1000;
  countdown(s.pauseEnd, left);
  const node = document.getElementById('setpause');
  if (left > 0) { if (node) node.textContent = pauseLeft(s); return; }
  beep(1300, true);
  store({ ...s, pauseEnd: null }); keepAwake();
  if (window.speechSynthesis && left > -5) {
    const say = new SpeechSynthesisUtterance('Weiter: ' + s.exercise);
    say.lang = 'de-DE';
    setTimeout(() => speechSynthesis.speak(say), 600);
  }
  // Nicht neu zeichnen, während getippt wird (Tastatur bliebe sonst nicht offen)
  if (Go.tab() === 'sets' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) Go.render();
  else if (node) node.textContent = 'Los!';
}, 200);
