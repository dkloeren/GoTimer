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
const micButton = (label, status, onText) => btn(label, () => listen(status, onText));

const current = () => state('setsession', null);
const store = s => put('setsession', s);
const update = s => { store(s); recognition?.abort(); recognition = null; keepAwake(); Go.render(); };
const steps = unit => unit ? Array.from({ length: unit.rounds }, () => unit.steps).flat() : [];
const pauseLabel = sec => sec % 60 ? `${sec} s` : `${sec / 60} min`;
const stepLabel = s => s.type === 'pause' ? `Pause ${pauseLabel(s.sec)}` : s.name;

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

function begin(unit) {
  unlockAudio();
  update({ started: Date.now(), unit, pos: 0, mode: 'choose', sets: [], comment: '' });
}
const startPause = (s, sec) => { unlockAudio(); const next = steps(s.unit)[s.pos]; update({ ...s, pos: next?.type === 'pause' ? s.pos + 1 : s.pos, mode: 'pause', pauseEnd: Date.now() + sec * 1000 }); };
const startSet = (s, exercise) => { unlockAudio(); update({ ...s, mode: 'set', exercise }); };

function finish(s) {
  const done = () => {
    if (s.sets.length || s.comment) {
      Go.db.sessions.push({ id: uid(), date: day(s.started), at: s.started, seconds: Math.round((Date.now() - s.started) / 1000),
        sport: Go.get('sport', SPORTS[0]), note: [summary(s.sets), s.comment.trim()].filter(Boolean).join(' – '), sets: s.sets, comment: s.comment.trim() });
      Go.save();
    }
    store(null); keepAwake(); Go.go('log');
  };
  ask('Session beenden und speichern?', done);
}

function comments(s) {
  const status = el('div', { className: 'dim' });
  const area = el('textarea', { value: s.comment, placeholder: 'Kommentar zur Session …', 'aria-label': 'Kommentar', rows: 3,
    oninput: () => { s.comment = area.value; store(s); } });
  return [
    h2('Kommentar'), area,
    micButton('🎤 Kommentar sprechen', status, text => { s.comment = [s.comment, text].filter(Boolean).join(' '); area.value = s.comment; store(s); }),
    status,
  ];
}

function countView(s) {
  const last = [...s.sets].reverse().find(x => x.exercise === s.exercise);
  const field = el('input', { className: 'count', inputMode: 'numeric', value: String(last?.reps ?? 10), 'aria-label': 'Wiederholungen', onfocus: () => field.select() });
  const status = el('div', { className: 'dim' });
  const change = n => { field.value = String(Math.max(0, (parseInt(field.value) || 0) + n)); };
  const save = () => {
    const next = steps(s.unit)[s.pos];
    const hit = next?.type === 'ex' && next.name === s.exercise;
    update({ ...s, mode: 'choose', pos: hit ? s.pos + 1 : s.pos, sets: [...s.sets, { id: uid(), exercise: s.exercise, reps: Math.max(0, parseInt(field.value) || 0) }] });
  };
  return [
    h1(s.exercise),
    dim('Wie viele Wiederholungen?'),
    el('form', { className: 'form', onsubmit: e => { e.preventDefault(); save(); } },
      row(btn('−', () => change(-1), 'step'), el('div', { className: 'grow' }, field), btn('+', () => change(1), 'step')),
      micButton('🎤 Anzahl ansagen', status, text => {
        const n = spokenNumber(text);
        if (n === undefined) status.textContent = `Keine Zahl erkannt: „${text}“`;
        else field.value = String(n);
      }),
      status,
      el('button', { className: 'btn primary' }, 'Speichern')),
    btn('Abbrechen', () => update({ ...s, mode: 'choose' })),
  ];
}

function setsView() {
  const s = current();
  if (!s) return [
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
  if (s.mode === 'count') return countView(s);
  if (s.mode === 'set') return [
    h1(s.exercise),
    el('button', { className: 'stage work', onclick: () => {
      update({ ...s, mode: 'count' });
      document.querySelector('input.count')?.focus(); // noch im Klick, damit iOS das Nummernfeld öffnet
    } }, el('div', { className: 'word' }, 'Fertig'), dim('Tippen, wenn der Satz geschafft ist')),
    btn('Abbrechen', () => update({ ...s, mode: 'choose' })),
  ];
  const all = steps(s.unit), next = all[s.pos];
  if (s.mode === 'pause') return [
    h1('Pause'),
    el('div', { className: 'stage rest' }, el('div', { className: 'clock', id: 'setpause' }, clock(Math.max(0, Math.ceil((s.pauseEnd - Date.now()) / 1000)) * 1000))),
    next ? dim('Danach: ' + stepLabel(next)) : null,
    row(btn('+30 s', () => update({ ...s, pauseEnd: s.pauseEnd + 30000 }), 'grow'), btn('Weiter', () => update({ ...s, mode: 'choose' }), 'primary grow')),
    comments(s),
  ];
  return [
    h1(s.unit ? s.unit.name : 'Freie Session'),
    next ? btn(`▶ Nächster Schritt: ${stepLabel(next)}`, () => next.type === 'pause' ? startPause(s, next.sec) : startSet(s, next.name), 'primary')
      : s.unit ? dim('Alle Schritte der Einheit erledigt.') : null,
    h2('Übung'),
    el('div', { className: 'cols' }, Go.db.exercises.map(name => btn(name, () => startSet(s, name)))),
    adder('Andere Übung', name => {
      if (!Go.db.exercises.includes(name)) { Go.db.exercises.push(name); Go.save(); }
      startSet(s, name);
    }),
    h2('Pause'),
    row([60, 120, 180].map(sec => btn(pauseLabel(sec), () => startPause(s, sec), 'grow'))),
    s.sets.length ? h2(`Sätze (${s.sets.length})`) : null,
    [...s.sets].reverse().map(x => card(`${x.exercise} · ${x.reps}`, null, null,
      del('Satz löschen', () => update({ ...s, sets: s.sets.filter(y => y !== x) })))),
    comments(s),
    btn('Session beenden', () => finish(s), 'primary'),
    btn('Session verwerfen', () => ask('Alle Sätze dieser Session verwerfen?', () => update(null)), 'danger'),
  ];
}

setInterval(() => {
  const s = current();
  if (s?.mode !== 'pause') return;
  const left = Math.ceil((s.pauseEnd - Date.now()) / 1000);
  const node = document.getElementById('setpause');
  countdown(s.pauseEnd, (s.pauseEnd - Date.now()) / 1000);
  if (left > 0) { if (node) node.textContent = clock(left * 1000); return; }
  beep(1300, true);
  store({ ...s, mode: 'choose' }); keepAwake();
  if (Go.tab() === 'sets') { const typing = document.activeElement?.tagName === 'TEXTAREA'; if (!typing) Go.render(); }
}, 200);
