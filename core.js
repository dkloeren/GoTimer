'use strict';
// Gemeinsamer Kern der Go-Apps. Quelle: ActivityPWAs/_core, je App eine Kopie (_core/sync.sh).
const FORMAT = 'gosuite', FORMAT_VERSION = 1;
const ALL_APPS = ['GoTrip', 'GoClimb', 'GoFit', 'GoTimer', 'GoPick', 'GoPlay', 'GoJournal'];

const APP_COLORS = { GoTrip: '#4FC3D9', GoClimb: '#D6B98C', GoFit: '#B5D66B', GoTimer: '#7C9CFF', GoPick: '#B794F6', GoPlay: '#F48FC0', GoJournal: '#63D2B6' };

// Linien-Icons (24er-Raster, Strich 2, Farbe folgt dem Text)
const ICONS = {
  back: 'M15 18l-6-6 6-6', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', x: 'M18 6L6 18M6 6l12 12', check: 'M20 6L9 17l-5-5',
  play: 'M7 4l13 8-13 8z', pause: 'M8 5v14M16 5v14', skip: 'M5 5l10 7-10 7zM19 5v14', undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-4',
  more: 'M5 12h.01M12 12h.01M19 12h.01', list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  dumbbell: 'M7 12h10M7 6v12M17 6v12M3 9v6M21 9v6', chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  mic: 'M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3', star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.600l6.200-.900z',
  timer: 'M12 9v4l2 2M12 5a8 8 0 100 16 8 8 0 000-16zM9 2h6', repeat: 'M17 2l4 4-4 4M3 11v-1a4 4 0 014-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 01-4 4H3',
  info: 'M12 11v6M12 7h.01M12 2a10 10 0 100 20 10 10 0 000-20z', clock: 'M12 7v5l3 2M12 3a9 9 0 100 18 9 9 0 000-18z',
};
function icon(name) {
  const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' })) s.setAttribute(k, v);
  p.setAttribute('d', ICONS[name]); s.append(p);
  return s;
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const day = d => new Date(d).toLocaleDateString('sv');
const today = () => day(Date.now());
const fmtDate = s => s ? new Date(s + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' }) : '';
const isText = v => typeof v === 'string';
const isList = (v, ok) => Array.isArray(v) && v.every(x => x && typeof x === 'object' && isText(x.id) && (!ok || ok(x)));

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null) continue;
    k.startsWith('on') || k === 'className' || (k in n && k !== 'list') ? n[k] = v : n.setAttribute(k, v);
  }
  n.append(...kids.flat(Infinity).filter(c => c !== null && c !== false && c !== undefined));
  return n;
}
const btn = (label, onclick, cls = '') => el('button', { type: 'button', className: 'btn ' + cls, onclick }, label);
const del = (label, onclick) => el('button', { type: 'button', className: 'x', 'aria-label': label, onclick: e => { e.stopPropagation(); onclick(); } }, '×');
const h1 = t => el('h1', {}, t), h2 = t => el('h2', {}, t);
const dim = (...t) => el('div', { className: 'dim' }, ...t);
const row = (...k) => el('div', { className: 'row' }, ...k);
// Karte mit Titel + Unterzeile; optional anklickbar und mit Zusatzelementen rechts.
const card = (title, sub, onclick, ...right) => el('div', { className: 'card' + (onclick ? ' tap' : ''), onclick },
  el('div', { className: 'grow' }, el('div', {}, title), sub ? dim(sub) : null), ...right);
const seg = (options, active, onpick) => el('div', { className: 'seg' }, options.map(o =>
  el('button', { type: 'button', className: o === active ? 'on' : '', onclick: () => onpick(o) }, o)));

const input = (name, props = {}) => el('input', { name, 'aria-label': props.placeholder || name, ...props });
const select = (name, options, value) => {
  const s = el('select', { name, 'aria-label': name }, options.map(o => el('option', { value: o }, o)));
  if (value !== undefined) s.value = value;
  return s;
};
const field = (label, control) => el('label', { className: 'field' }, el('span', { className: 'dim' }, label), control);
// Formular: onSubmit erhält die Werte als Objekt.
function form(fields, submitLabel, onSubmit) {
  const f = el('form', { className: 'form', onsubmit: e => {
    e.preventDefault();
    const v = Object.fromEntries([...new FormData(f)].map(([k, x]) => [k, x.trim()]));
    onSubmit(v);
  } }, fields, el('button', { className: 'btn primary' }, submitLabel));
  return f;
}
// Einzeiliges Hinzufügen
function adder(placeholder, onAdd) {
  const i = el('input', { placeholder, 'aria-label': placeholder, enterKeyHint: 'done' });
  return el('form', { className: 'row', onsubmit: e => {
    e.preventDefault();
    const v = i.value.trim();
    if (v) onAdd(v);
  } }, el('div', { className: 'grow' }, i), el('button', { className: 'btn primary', 'aria-label': 'Hinzufügen' }, '+'));
}
// Aufklappbarer Block, z. B. für Eingabeformulare
const fold = (label, ...kids) => el('details', {}, el('summary', { className: 'btn primary' }, label), el('div', { className: 'form' }, kids));

// Knopf nur mit Icon; label ist der Text für Screenreader.
const ibtn = (name, label, onclick, cls = '') => el('button', { type: 'button', className: 'btn icononly ' + cls, 'aria-label': label, title: label, onclick }, icon(name));
// Feste Leiste über den Reitern: links Zurück/Rückgängig, rechts breit die Hauptaktion.
const actionbar = (...k) => el('div', { className: 'actionbar' }, ...k);
// Gedrückt halten (500 ms). Ein normaler Tipp bleibt unverändert.
function hold(node, fn) {
  let t, x, y, fired = false;
  const stop = () => clearTimeout(t);
  node.addEventListener('pointerdown', e => { fired = false; x = e.clientX; y = e.clientY; t = setTimeout(() => { fired = true; fn(); }, 500); });
  node.addEventListener('pointermove', e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => node.addEventListener(n, stop));
  node.addEventListener('contextmenu', e => e.preventDefault());
  node.addEventListener('click', e => { if (fired) { e.stopImmediatePropagation(); e.preventDefault(); fired = false; } }, true);
  node.classList.add('holdable');
  return node;
}
// Blatt von unten. build(close, redraw) liefert den Inhalt.
function sheet(title, build, onClose) {
  const body = el('div', { className: 'form' });
  const d = el('dialog', { className: 'sheet', onclose: () => { d.remove(); onClose?.(); } },
    el('div', { className: 'row' }, el('h1', { className: 'grow' }, title), ibtn('x', 'Schliessen', () => d.close())), body);
  const redraw = () => { const y = d.scrollTop; body.replaceChildren(...[build(() => d.close(), redraw)].flat(Infinity).filter(Boolean)); d.scrollTop = y; };
  redraw(); document.body.append(d); d.showModal();
  return d;
}
let toastTimer;
function toast(text, onUndo) {
  document.getElementById('toast')?.remove();
  clearTimeout(toastTimer);
  const t = el('div', { id: 'toast', role: 'status' }, el('span', { className: 'grow' }, text),
    onUndo ? btn('Rückgängig', () => { t.remove(); onUndo(); }) : null);
  ([...document.querySelectorAll('dialog[open]')].at(-1) || document.body).append(t);
  toastTimer = setTimeout(() => t.remove(), 5000);
}
const debounce = (fn, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
// Zwei Listen über feste ids zusammenführen; bei gleicher id gewinnt das neuere updatedAt.
function mergeById(mine = [], theirs = []) {
  const m = new Map(mine.map(x => [x.id, x]));
  theirs.forEach(x => { const old = m.get(x.id); if (!old || (x.updatedAt || 0) > (old.updatedAt || 0)) m.set(x.id, x); });
  return [...m.values()];
}

// Eigene Dialoge statt alert/confirm (in der Artefakt-Ansicht gesperrt)
function dialog(text, actions) {
  const d = el('dialog', { onclose: () => d.remove() }, el('p', {}, text), row(actions.map(([label, cls, fn]) => btn(label, () => { d.close(); fn?.(); }, 'grow ' + cls))));
  document.body.append(d); d.showModal();
}
const say = text => dialog(text, [['OK', 'primary']]);
const ask = (text, onYes) => dialog(text, [['Abbrechen', ''], ['OK', 'primary', onYes]]);

const Go = {
  start(cfg) {
    // Alle Apps liegen unter derselben github.io-Adresse, deshalb eigener Präfix.
    const K = cfg.name.toLowerCase() + '.';
    const get = (k, fallback) => { try { return JSON.parse(localStorage.getItem(K + k)) ?? fallback; } catch { return fallback; } };
    const put = (k, v) => {
      try { localStorage.setItem(K + k, JSON.stringify(v)); }
      catch { say('Speichern fehlgeschlagen: Gerätespeicher voll? Bitte exportieren.'); }
    };
    let testMode = get('testmode', !!window.GO_ARTIFACT); // Artefakt startet mit Testdaten
    const key = k => (testMode ? 'test.' : '') + k;
    const tabs = [...cfg.tabs, ['mehr', 'more', 'Mehr']];
    document.documentElement.style.setProperty('--accent', APP_COLORS[cfg.name] || '#7C9CFF');
    // Ältere Datenstände auf den heutigen Aufbau bringen (Laden, Import, Sicherung)
    const migrate = d => cfg.migrate ? cfg.migrate(d) : d;
    let tab = tabs[0][0], lastScreen = '';

    // Fehlende Felder aus älteren Versionen ergänzen
    const load = () => { Go.db = migrate({ ...cfg.empty(), ...(get(key('data'), null) || (testMode ? cfg.testData() : cfg.empty())) }); };
    const save = () => { put(key('data'), Go.db); put(key('changedAt'), Date.now()); snapshot(); };

    // Höchstens eine Sicherung pro Tag (bei Änderungen), 7 tägliche + 4 wöchentliche.
    const week = d => { const x = new Date(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return day(x); };
    function snapshot(force) {
      let snaps = get(key('snapshots'), []);
      const now = Date.now();
      if (!force) snaps = snaps.filter(s => s.forced || day(s.at) !== day(now));
      snaps.unshift({ at: now, forced: !!force, data: structuredClone(Go.db) });
      const weeks = new Set();
      snaps = snaps.filter((s, i) => {
        const w = week(s.at), firstOfWeek = !weeks.has(w) && weeks.size < 4;
        if (firstOfWeek) weeks.add(w);
        return i < 7 || firstOfWeek;
      });
      // Bei vollem Speicher lieber ältere Sicherungen verwerfen als das Speichern zu stören.
      while (snaps.length) {
        try { localStorage.setItem(K + key('snapshots'), JSON.stringify(snaps)); return; } catch { snaps.pop(); }
      }
    }
    const backupDue = () => {
      const changed = get(key('changedAt'), 0), exported = get(key('exportedAt'), 0);
      return changed > exported && Date.now() - (exported || get(key('firstUse'), Date.now())) > 7 * 864e5;
    };

    async function exportData() {
      const payload = { format: FORMAT, formatVersion: FORMAT_VERSION, app: cfg.name, appVersion: cfg.version, exportedAt: new Date().toISOString(), test: testMode, data: Go.db };
      const name = `${cfg.name}_${today()}${testMode ? '_TEST' : ''}.json`;
      const file = new File([JSON.stringify(payload, null, 2)], name, { type: 'application/json' });
      if (window.GO_ARTIFACT) {
        const downloads = await window.claude?.use('downloads');
        if (!downloads) return say('Export ist in dieser Ansicht nicht verfügbar.');
        try { await downloads.save({ filename: name, data: await file.text() }); } catch { return; }
      } else
      // iPhone: Teilen-Menü ("In Dateien sichern" -> iCloud Drive). Sonst normaler Download.
      if (navigator.canShare?.({ files: [file] })) {
        try { await navigator.share({ files: [file] }); } catch { return; }
      } else {
        const a = el('a', { href: URL.createObjectURL(file), download: name });
        a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }
      put(key('exportedAt'), Date.now()); render();
    }

    // Liest eine gosuite-Datei der angegebenen App; wirft bei Fehlern.
    async function readFile(file, app) {
      const p = JSON.parse(await file.text());
      if (p.format !== FORMAT || p.app !== app) throw new Error(`Keine ${app}-Datei.`);
      if (p.formatVersion > FORMAT_VERSION) throw new Error('Datei stammt aus einer neueren Version. Bitte App aktualisieren.');
      if (!p.data || typeof p.data !== 'object') throw new Error('Datei ist beschädigt.');
      return p;
    }
    const filePicker = (label, cls, onFile) => {
      const f = el('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
        if (!f.files[0]) return;
        try { await onFile(f.files[0]); } catch (e) { say('Import fehlgeschlagen: ' + e.message); }
        f.value = '';
      } });
      return [btn(label, () => f.click(), cls), f];
    };
    const replaceData = data => { Go.db = data; put(key('data'), data); put(key('changedAt'), Date.now()); Go.open = null; render(); };
    async function importData(file) {
      const p = await readFile(file, cfg.name);
      let data;
      try { data = migrate({ ...cfg.empty(), ...p.data }); } catch { throw new Error('Datei ist beschädigt.'); }
      if (!cfg.valid(data)) throw new Error('Datei ist beschädigt.');
      const what = p.test && !testMode ? 'TESTDATEN' : 'Import';
      const replace = () => { snapshot(true); replaceData(data); };
      dialog(`${what} vom ${p.exportedAt?.slice(0, 10)}: ${cfg.merge ? 'zusammenführen oder alles ersetzen?' : 'aktuelle Daten ersetzen?'}`, [
        ['Abbrechen', ''],
        ...(cfg.merge ? [['Ersetzen', 'danger', replace], ['Zusammenführen', 'primary', () => { snapshot(true); replaceData(cfg.merge(structuredClone(Go.db), data)); }]] : [['Ersetzen', 'primary', replace]]),
      ]);
    }

    // Versionen der Schwester-Apps, sobald sie unter derselben Adresse veröffentlicht sind.
    async function loadOthers(box) {
      const found = await Promise.all(ALL_APPS.filter(n => n !== cfg.name).map(async name => {
        try { const r = await fetch(`../${name}/version.json`); return r.ok ? `${name} ${(await r.json()).version}` : null; }
        catch { return null; }
      }));
      box.textContent = found.filter(Boolean).join(' · ') || 'Noch keine veröffentlicht.';
    }

    function mehr() {
      const exported = get(key('exportedAt'), 0);
      const others = dim('Wird geprüft …');
      if (!window.GO_ARTIFACT) loadOthers(others);
      return [
        h1('Mehr'),
        el('div', { className: 'card' + (backupDue() || !exported ? ' warn' : '') }, el('div', { className: 'grow' },
          dim('Letztes Backup'), el('b', { className: 'backupdate' }, exported ? new Date(exported).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : 'noch nie'))),
        dim('Am iPhone „In Dateien sichern“ → iCloud Drive wählen.'),
        filePicker('Importieren', '', importData),
        cfg.settings?.(),
        h2('Sicherungen in der App'),
        get(key('snapshots'), []).map(s => card(new Date(s.at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' }), null, null,
          btn('Laden', () => {
            ask('Aktuelle Daten durch diese Sicherung ersetzen?', () => { snapshot(true); replaceData(migrate({ ...cfg.empty(), ...structuredClone(s.data) })); });
          }))),
        h2('Testen'),
        btn(testMode ? 'Testmodus beenden' : 'Testmodus starten (mit Testdaten)', () => {
          testMode = !testMode; put('testmode', testMode); Go.open = null; load(); cfg.onModeChange?.(); render();
        }),
        testMode ? btn('Testdaten zurücksetzen', () => { Go.db = migrate(cfg.testData()); Go.open = null; save(); cfg.onModeChange?.(); render(); }) : null,
        h2('Version ' + cfg.version),
        cfg.changelog.map(([v, date, text]) => dim(`${v} (${date}): ${text}`)),
        window.GO_ARTIFACT ? null : [h2('Andere Go-Apps'), others],
        actionbar(btn('Backup exportieren', exportData, 'primary grow')),
      ];
    }

    function render() {
      const view = document.getElementById('view');
      const screen = tab + Go.open, y = view.scrollTop;
      const nodes = (tab === 'mehr' ? mehr() : cfg.views[tab]()).flat(Infinity).filter(Boolean);
      if (backupDue()) nodes.unshift(el('button', { className: 'card warn', onclick: exportData }, '💾 Letzte Sicherung ist über 7 Tage her. Jetzt exportieren'));
      const isBar = n => n.classList?.contains('actionbar');
      view.replaceChildren(...nodes.filter(n => !isBar(n)));
      bar.replaceChildren(...nodes.filter(isBar).flatMap(n => [...n.childNodes]));
      bar.hidden = !bar.childNodes.length;
      view.scrollTop = screen === lastScreen ? y : 0;
      lastScreen = screen;
      document.getElementById('testbanner').hidden = !testMode;
      document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    }

    const bar = el('div', { id: 'bar', hidden: true });
    document.getElementById('tabs').before(bar);
    // Löschen und Ähnliches wirkt sofort und lässt sich 5 s lang zurücknehmen.
    const change = (label, fn) => {
      const before = structuredClone(Go.db);
      fn(); save(); render();
      toast(label, () => { Go.db = before; save(); render(); });
    };
    Object.assign(Go, { db: null, open: null, change, save, render, get, put, key, readFile, filePicker, go: t => { tab = t; Go.open = null; render(); }, tab: () => tab });
    document.getElementById('tabs').replaceChildren(...tabs.map(([id, pic, label]) =>
      el('button', { 'data-tab': id, 'aria-label': label, title: label, onclick: () => Go.go(id) }, ICONS[pic] ? icon(pic) : el('b', {}, pic))));
    load();
    if (!get(key('firstUse'), 0)) put(key('firstUse'), Date.now());
    render();
    navigator.storage?.persist?.();
    if (!window.GO_ARTIFACT && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  },
};
// Kein Zoom mit zwei Fingern; iOS beachtet die Viewport-Angabe allein nicht immer.
['gesturestart', 'gesturechange'].forEach(n => document.addEventListener(n, e => e.preventDefault(), { passive: false }));
