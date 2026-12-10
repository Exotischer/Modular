/* Modular: modularer Kalender mit Bausteinen, Fahrtzeiten und Google-Kalender-Sync.
   Diese Datei: Zustand, Kalenderansicht, Schreib-Pipeline mit Rückgängig, Bausteine, Termine, Einstellungen.
   Ziele, Wochenvorlagen, Statistik und Texteingabe liegen in features.js. */
(() => {
  'use strict';
  const C = window.ModularCore;
  const B = window.ModularBackends;
  const CFG = window.MODULAR_CONFIG || {};
  const FC = window.FullCalendar;
  const { pad, addMin, addDays, minsOf, dayKey, fromKey, hhmm, fmtDur, layout, parseMark, tagDesc, withFlags, withMeta, rid, weekStart, sumMin, startOfDay } = C;

  /* ---------- Hilfen ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const clone = o => JSON.parse(JSON.stringify(o));
  const fmtTime = hhmm;
  const fmtDay = d => d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
  const isoWeek = d => {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
    const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return Math.ceil(((t - y0) / 86400000 + 1) / 7);
  };
  const timeout = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise(r => setTimeout(() => r(null), ms))]);
  const phoneMQ = window.matchMedia('(max-width: 759px)');
  const isPhone = () => phoneMQ.matches;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } }
  };

  const ICON = {
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    minus: '<svg viewBox="0 0 24 24"><path d="M6 12h12"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M6 14l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M6 10l6 6 6-6"/></svg>',
    grip: '<svg viewBox="0 0 24 24"><circle cx="9" cy="6" r="1.4"/><circle cx="15" cy="6" r="1.4"/><circle cx="9" cy="12" r="1.4"/><circle cx="15" cy="12" r="1.4"/><circle cx="9" cy="18" r="1.4"/><circle cx="15" cy="18" r="1.4"/></svg>',
    repeat: '<svg viewBox="0 0 24 24"><path d="M4 11V9a3 3 0 0 1 3-3h11"/><path d="M15 3l3 3-3 3"/><path d="M20 13v2a3 3 0 0 1-3 3H6"/><path d="M9 21l-3-3 3-3"/></svg>',
    route: '<svg viewBox="0 0 24 24"><circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/></svg>',
    note: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 12h7M9 16h5"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    unlock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.6-1.7"/></svg>',
    blocks: '<svg viewBox="0 0 24 24"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>'
  };

  /* Google-Kalender-Farben (colorId 1 bis 11) */
  const COLORS = [
    ['1', 'Lavendel', '#7986cb'], ['2', 'Salbei', '#33b679'], ['3', 'Weintraube', '#8e24aa'], ['4', 'Flamingo', '#e67c73'],
    ['5', 'Banane', '#f6bf26'], ['6', 'Mandarine', '#f4511e'], ['7', 'Pfau', '#039be5'], ['8', 'Graphit', '#616161'],
    ['9', 'Heidelbeere', '#3f51b5'], ['10', 'Basilikum', '#0b8043'], ['11', 'Tomate', '#d50000']
  ];
  const COLOR = Object.fromEntries(COLORS.map(([id, name, h]) => [id, { id, name, hex: h }]));
  const hex = id => (COLOR[id] || COLOR['8']).hex;
  /* Farben ganzer Google-Kalender: Termine ohne eigene Farbe zeigt Google in der Farbe ihres Kalenders */
  const CAL_COLORS = [
    ['Radicchio', '#ad1457'], ['Kirschblüte', '#d81b60'], ['Tomate', '#d50000'], ['Flamingo', '#e67c73'], ['Mandarine', '#f4511e'], ['Kürbis', '#ef6c00'],
    ['Mango', '#f09300'], ['Banane', '#f6bf26'], ['Zitrone', '#e4c441'], ['Avocado', '#c0ca33'], ['Pistazie', '#7cb342'], ['Basilikum', '#0b8043'],
    ['Salbei', '#33b679'], ['Eukalyptus', '#009688'], ['Pfau', '#039be5'], ['Kobalt', '#4285f4'], ['Heidelbeere', '#3f51b5'], ['Lavendel', '#7986cb'],
    ['Glyzinie', '#b39ddb'], ['Amethyst', '#9e69af'], ['Weintraube', '#8e24aa'], ['Kakao', '#795548'], ['Birke', '#a79b8e'], ['Graphit', '#616161']
  ];
  const CAL_DEFAULT = '#039be5';
  /* Die Google-Schnittstelle meldet Kalenderfarben noch in der alten Palette */
  const CAL_LEGACY = {
    '#ac725e': '#795548', '#d06b64': '#e67c73', '#f83a22': '#d50000', '#fa573c': '#f4511e', '#ff7537': '#ef6c00', '#ffad46': '#f09300',
    '#42d692': '#009688', '#16a765': '#0b8043', '#7bd148': '#7cb342', '#b3dc6c': '#c0ca33', '#fbe983': '#e4c441', '#fad165': '#f6bf26',
    '#92e1c0': '#33b679', '#9fe1e7': '#039be5', '#9fc6e7': '#4285f4', '#4986e7': '#3f51b5', '#9a9cff': '#7986cb', '#b99aff': '#b39ddb',
    '#c2c2c2': '#616161', '#cabdbf': '#a79b8e', '#cca6ac': '#ad1457', '#f691b2': '#d81b60', '#cd74e6': '#8e24aa', '#a47ae2': '#9e69af'
  };
  const HEX6 = /^#[0-9a-f]{6}$/i;
  const calColorName = h => { const c = CAL_COLORS.find(x => x[1] === String(h).toLowerCase()); return c ? c[0] : 'eigene Farbe'; };
  const textOn = h => {
    const n = parseInt(h.slice(1), 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
    return (.2126 * ch[0] + .7152 * ch[1] + .0722 * ch[2]) > .3 ? '#15120f' : '#ffffff';
  };

  const REMINDERS = [['default', 'Wie im Google Kalender'], ['none', 'Keine'], ['5', '5 min vorher'], ['10', '10 min vorher'], ['15', '15 min vorher'], ['30', '30 min vorher'], ['60', '1 h vorher'], ['120', '2 h vorher']];
  const MAIN_DUR = [15, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 270, 300, 330, 360, 420, 480, 540, 600, 660, 720];
  const BUF_DUR = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180];

  const DEFAULT_TEMPLATES = () => [
    { id: 'gym', name: 'Gym', minutes: 120, colorId: '11', location: '', reminder: 'default', before: [], after: [], order: 0 },
    { id: 'studium', name: 'Studium', minutes: 240, colorId: '7', location: '', reminder: 'default', before: [{ title: 'Hinfahrt', minutes: 90, colorId: '8' }], after: [{ title: 'Rückfahrt', minutes: 90, colorId: '8' }], order: 1 },
    { id: 'lernen', name: 'Lernen', minutes: 90, colorId: '5', location: '', reminder: 'none', before: [], after: [], order: 2 },
    { id: 'arbeit', name: 'Arbeit', minutes: 240, colorId: '9', location: '', reminder: 'default', before: [], after: [], order: 3 }
  ];
  const DEFAULT_SETTINGS = () => ({ seeded: false, targetCal: '', hidden: [], shown: [], smart: true, homeMin: 60, ai: true, travelFrom: '', travelMode: 'transit', calColors: {} });

  /* ---------- Zustand ---------- */
  const state = {
    locked: false,
    mode: 'boot', cal: null, prefs: null, auth: null, connected: false,
    calendars: [], events: [], byKey: new Map(), src: null, sugSrc: null, range: null,
    templates: DEFAULT_TEMPLATES(), templatesUnsaved: true, prefsConfirmed: false, persisting: false,
    weekplans: [], goals: [], settings: DEFAULT_SETTINGS(),
    armed: null, dragging: false, renderPending: false, sorting: false, search: '',
    writing: 0, needsRefetch: false, loading: 0, fetchTok: 0, lastSync: null,
    issues: { mis: [], orphans: [] }, issuesHidden: false, notices: new Map(),
    desktop: null, sample: null, dictation: null, fc: null, gen: 0, cache: new Map(),
    masters: new Map(), autoTried: new Set()
  };
  let F = null; // Funktionen aus features.js

  /* ---------- Bausteine ---------- */
  const COLOR_OK = id => !!COLOR[String(id)];
  function normTpl(t) {
    const n = (x, d) => Math.max(5, Math.min(1440, Math.round(Number(x) || d)));
    const buf = b => ({ title: String((b && b.title) || 'Fahrt').slice(0, 80), minutes: n(b && b.minutes, 30), colorId: COLOR_OK(b && b.colorId) ? String(b.colorId) : '8' });
    const allDay = t.allDay === true;
    return {
      id: String(t.id), name: String(t.name || 'Baustein').slice(0, 80), minutes: n(t.minutes, 60),
      colorId: COLOR_OK(t.colorId) ? String(t.colorId) : '9', location: String(t.location || '').slice(0, 200),
      reminder: REMINDERS.some(r => r[0] === String(t.reminder)) ? String(t.reminder) : 'default',
      before: allDay ? [] : (Array.isArray(t.before) ? t.before : []).slice(0, 4).map(buf),
      after: allDay ? [] : (Array.isArray(t.after) ? t.after : []).slice(0, 4).map(buf),
      allDay, days: Math.max(1, Math.min(31, Math.round(Number(t.days) || 1))),
      order: Number(t.order) || 0
    };
  }
  const tplDurText = t => t.allDay ? (t.days > 1 ? `${t.days} Tage` : 'ganztags') : fmtDur(t.minutes);
  const tplSegs = t => t.allDay ? [['m', 1, hex(t.colorId)]] : [...t.before.map(b => ['b', b.minutes, hex(b.colorId)]), ['m', t.minutes, hex(t.colorId)], ...t.after.map(a => ['b', a.minutes, hex(a.colorId)])];
  const barHtml = segs => segs.map(([k, m, c]) => `<i class="${k}" style="--c:${c};flex:${m} 1 0"></i>`).join('');
  /* Suche ohne Groß- und Kleinschreibung und ohne Akzente */
  const fold = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');
  const tplMatches = (t, q) => !q || fold([t.name, t.location, ...t.before.map(b => b.title), ...t.after.map(a => a.title)].join(' ')).includes(q);
  const tplById = id => state.templates.find(t => t.id === id);
  const templatesMap = () => Object.fromEntries(state.templates.map(t => [t.id, t]));
  const sortTpl = list => list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'de'));

  /* ---------- Termine ---------- */
  const calById = id => state.calendars.find(c => c.id === id) || null;
  /* Farbe eines Kalenders: selbst gewählt, sonst von Google gemeldet, sonst Pfau */
  function calHex(calId) {
    const set = state.settings.calColors && state.settings.calColors[calId];
    if (set && HEX6.test(set)) return set.toLowerCase();
    const c = calById(calId);
    const g = c && c.color ? String(c.color).toLowerCase() : '';
    return CAL_LEGACY[g] || (HEX6.test(g) ? g : CAL_DEFAULT);
  }
  /* Farbe eines Termins wie in Google: eigene Farbe, sonst die des Kalenders */
  const evHex = e => e.colorId && COLOR[e.colorId] ? hex(e.colorId) : calHex(e.calId);
  /* Ursprünglicher Termin eines Serien-Vorkommens: aus originalStartTime, sonst aus der Kennung (_YYYYMMDDTHHMMSSZ) */
  function origOf(raw, fallback) {
    const o = raw.originalStartTime;
    if (o && o.dateTime) { const d = new Date(o.dateTime); if (!isNaN(d)) return d; }
    if (o && o.date) return fromKey(o.date);
    const m = /_(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z)?$/.exec(raw.id || '');
    if (m) return m[4] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(+m[1], +m[2] - 1, +m[3]);
    return fallback;
  }
  function norm(raw, cal) {
    if (!raw || raw.status === 'cancelled' || !raw.start || !raw.id) return null;
    const allDay = !!raw.start.date && !raw.start.dateTime;
    const start = allDay ? fromKey(raw.start.date) : new Date(raw.start.dateTime);
    let end = allDay ? fromKey((raw.end || raw.start).date) : new Date((raw.end || raw.start).dateTime);
    if (isNaN(start) || isNaN(end)) return null;
    if (allDay && end <= start) end = addDays(start, 1);
    /* Eigene Termine darf Modular ändern, Einladungen anderer nicht */
    const org = raw.organizer;
    const own = !!cal.writable && (!org || !!org.self || org.email === cal.id);
    const m = parseMark(raw.description);
    const meta = m && own && !(allDay && m.role !== 'main') ? { ...m } : null;
    let series = null;
    if (raw.recurringEventId) {
      const orig = origOf(raw, start);
      series = { id: raw.recurringEventId, orig };
      if (meta) meta.gid = C.occGid(meta.gid, addMin(orig, -(meta.o || 0)));
    }
    return {
      key: cal.id + '::' + raw.id, id: raw.id, calId: cal.id, calName: cal.name, title: raw.summary || '(ohne Titel)',
      start, end, allDay, colorId: raw.colorId ? String(raw.colorId) : '', location: raw.location || '',
      link: /^https:\/\//.test(raw.htmlLink || '') ? raw.htmlLink : '', free: raw.transparency === 'transparent', meta, raw, own, series,
      info: C.infoOf(raw.description)
    };
  }
  const membersOf = e => state.events.filter(x => x.meta && x.calId === e.calId && x.meta.gid === e.meta.gid);
  const byStart = C.byStart;
  const isMonth = () => !!state.fc && state.fc.view.type === 'dayGridMonth';

  function analyze(members) {
    const main = members.find(e => e.meta.role === 'main');
    const befores = members.filter(e => e.meta.role === 'before').sort(byStart);
    const afters = members.filter(e => e.meta.role === 'after').sort(byStart);
    if (!main) return { orphan: true, members, befores, afters };
    const lay = layout(main.start, minsOf(main.start, main.end),
      befores.map(e => ({ ev: e, minutes: minsOf(e.start, e.end) })), afters.map(e => ({ ev: e, minutes: minsOf(e.start, e.end) })));
    lay.forEach(p => { if (p.role === 'main') p.ev = main; });
    const misaligned = lay.some(p => +p.ev.start !== +p.start || +p.ev.end !== +p.end);
    return { main, befores, afters, members, expected: lay, misaligned };
  }

  function reminderOf(e) {
    const r = (e.raw && e.raw.reminders) || null;
    if (r) return r.useDefault ? 'default' : (r.overrides && r.overrides[0] ? String(r.overrides[0].minutes) : 'none');
    if (e.raw && Array.isArray(e.raw.overrideReminders) && e.raw.overrideReminders[0]) return String(e.raw.overrideReminders[0].minutes);
    if (e.raw && e.raw.useDefaultReminders === false) return 'none';
    return 'default';
  }
  function bodyFrom(e) {
    return { summary: e.title, start: e.start, end: e.end, allDay: !!e.allDay, description: (e.raw && e.raw.description) || '', location: e.location || '', colorId: e.colorId || '', reminder: reminderOf(e) };
  }

  function computeClashes() {
    const timed = state.events.filter(e => !e.allDay && !e.free && !hiddenCal(e.calId)).sort(byStart);
    timed.forEach(e => { e.clash = false; });
    for (let i = 0; i < timed.length; i++) {
      const a = timed[i];
      for (let j = i + 1; j < timed.length && timed[j].start < a.end; j++) {
        const b = timed[j];
        if (a.meta && b.meta && a.calId === b.calId && a.meta.gid === b.meta.gid) continue;
        if (a.meta) a.clash = true;
        if (b.meta) b.clash = true;
      }
    }
  }
  function clashWith(list) {
    list = list.filter(e => !e.allDay);
    const keys = new Set(list.map(e => e.key));
    const gids = new Set(list.filter(e => e.meta).map(e => e.meta.gid));
    return state.events.find(o => !keys.has(o.key) && !o.allDay && !o.free && !hiddenCal(o.calId) && !(o.meta && gids.has(o.meta.gid))
      && list.some(e => o.start < e.end && e.start < o.end)) || null;
  }
  function computeIssues() {
    const v = state.fc.view, vs = v.activeStart, ve = v.activeEnd;
    const groups = new Map();
    state.events.forEach(e => { if (e.meta && !e.pending) { const k = e.calId + '|' + e.meta.gid; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); } });
    const mis = [], orphans = [];
    for (const members of groups.values()) {
      if (!members.some(m => m.end > vs && m.start < ve)) continue;
      const a = analyze(members);
      if (a.orphan) orphans.push(...members); else if (a.misaligned) mis.push(a);
    }
    state.issues = { mis, orphans };
  }

  /* ---------- Kalender-Auswahl ---------- */
  /* Der Google-Kalender "Kalenderwochen" doppelt nur die KW-Anzeige: standardmäßig aus, lässt sich einschalten */
  const hiddenByDefault = id => /#weeknum@/.test(id);
  const hiddenCal = id => id !== targetId() && ((state.settings.hidden || []).includes(id) || (hiddenByDefault(id) && !(state.settings.shown || []).includes(id)));
  function targetCal() {
    const w = state.calendars.filter(c => c.writable);
    return w.find(c => c.id === state.settings.targetCal) || w.find(c => c.primary) || w[0] || null;
  }
  const targetId = () => { const t = targetCal(); return t ? t.id : ''; };
  const shownCalendars = () => state.calendars.filter(c => !hiddenCal(c.id));
  const sortCals = list => list.sort((a, b) => (b.primary - a.primary) || (b.writable - a.writable) || a.name.localeCompare(b.name, 'de'));

  /* ---------- Anzeige ---------- */
  function toFc(e) {
    const cls = [];
    let c = '', t = '';
    if (e.meta) {
      c = evHex(e); t = textOn(c);
      cls.push('m-ev', e.meta.role === 'main' ? 'm-main' : 'm-buf');
      if (e.meta.role === 'main' && e.meta.j) cls.push('j-' + e.meta.j);
    } else {
      cls.push('x-ev');
      /* Fremde Termine bleiben schlicht, außer sie haben eine eigene Farbe */
      if (e.colorId && COLOR[e.colorId]) { c = hex(e.colorId); t = textOn(c); cls.push('x-col'); }
    }
    if (e.clash) cls.push('clash');
    if (e.pending) cls.push('pending');
    if (e.series) cls.push('is-series');
    /* Modular-Termine und eigene Termine lassen sich ziehen, Einladungen anderer nicht */
    /* Gesperrt: nichts lässt sich ziehen oder in der Länge ändern, Antippen öffnet den Termin weiter */
    const editable = !state.locked && !e.pending && (!!e.meta || !!e.own);
    return {
      id: e.key, title: e.title, start: e.start, end: e.end, allDay: e.allDay, classNames: cls,
      editable, startEditable: editable, durationEditable: editable && (!e.meta || e.meta.role === 'main'),
      extendedProps: { c, t, gid: e.meta ? e.meta.gid : '', rep: !!e.series, info: e.info ? e.info.split('\n').find(l => l.trim()) || '' : '' }
    };
  }

  function render() {
    if (!state.fc) return;
    if (state.dragging) { state.renderPending = true; return; }
    computeClashes();
    computeIssues();
    state.byKey = new Map(state.events.map(e => [e.key, e]));
    /* In der Monatsansicht nur die Termine selbst, Fahrten würden die Tage zustellen */
    const month = isMonth();
    const list = state.events.filter(e => !hiddenCal(e.calId) && !(month && e.meta && e.meta.role !== 'main')).map(toFc);
    state.fcList = list;
    const ghosts = F ? F.ghostEvents().filter(g => !month || g.extendedProps.role === 'main') : [];
    state.fc.batchRendering(() => {
      if (state.src) state.src.remove();
      state.src = state.fc.addEventSource(list);
      if (state.sugSrc) state.sugSrc.remove();
      state.sugSrc = ghosts.length ? state.fc.addEventSource(ghosts) : null;
    });
    renderIssues();
    renderTemplates();
    if (F) F.renderSide();
  }

  /* Nur neu zeichnen, wenn sich etwas geändert hat, damit laufendes Ziehen und Fokus erhalten bleiben */
  const setHtml = (el, html) => { if (el && el.__html !== html) { el.innerHTML = html; el.__html = html; } };
  function renderTemplates() {
    const box = $('#tpls');
    if (state.sorting) return;
    $('#tray').classList.toggle('few', state.templates.length < 6);
    if (!state.templates.length) {
      setHtml(box, '<p class="empty">Noch keine Bausteine. Lege mit „Neu“ deinen ersten an.</p>');
      return;
    }
    const q = fold(state.search.trim());
    const list = state.templates.filter(t => tplMatches(t, q));
    if (!list.length) {
      setHtml(box, `<div class="empty">Kein Baustein passt zu „${esc(state.search.trim())}“.<button class="btn small ghost" type="button" data-newtpl>Als neuen Baustein anlegen</button></div>`);
      return;
    }
    const sortable = !q && list.length > 1;
    setHtml(box, list.map(t => {
      const on = state.armed && state.armed.id === t.id;
      const parts = [...t.before.map(b => `${esc(b.title)} ${fmtDur(b.minutes)} davor`), ...t.after.map(a => `${esc(a.title)} ${fmtDur(a.minutes)} danach`)];
      const sub = t.allDay ? (t.location ? esc(t.location) : 'ohne Uhrzeit') : parts.length ? parts.join(' · ') : (t.location ? esc(t.location) : 'ohne Fahrt');
      const badge = F ? F.tplBadge(t) : null;
      return `<div class="tpl${on ? ' on' : ''}${sortable ? ' has-grip' : ''}" data-id="${esc(t.id)}" role="button" tabindex="0" aria-pressed="${on}" aria-label="${esc(t.name)} platzieren">
        ${sortable ? `<button class="grip" type="button" data-grip="${esc(t.id)}" aria-label="${esc(t.name)} verschieben, Pfeiltasten oder ziehen" title="Ziehen zum Sortieren">${ICON.grip}</button>` : ''}
        <div class="tpl-top"><span class="tpl-name">${esc(t.name)}</span>${badge ? `<span class="goal-badge${badge.met ? ' met' : ''}" title="${esc(badge.title)}">${esc(badge.text)}</span>` : ''}<span class="tpl-dur">${tplDurText(t)}</span></div>
        <div class="tpl-sub">${sub}</div>
        <div class="bar" aria-hidden="true">${barHtml(tplSegs(t))}</div>
        <button class="icon edit" type="button" data-edit="${esc(t.id)}" aria-label="${esc(t.name)} bearbeiten">${ICON.edit}</button>
      </div>`;
    }).join(''));
  }

  function updateTitle() {
    const v = state.fc.view, s = v.currentStart, e = addDays(v.currentEnd, -1);
    const ph = isPhone();
    const mon = d => d.toLocaleDateString('de-DE', { month: ph ? 'short' : 'long' });
    let txt, wk = 'KW ' + isoWeek(s);
    if (v.type === 'dayGridMonth') {
      txt = s.toLocaleDateString('de-DE', { month: 'long' });
      if (s.getFullYear() !== new Date().getFullYear() || !ph) txt += ' ' + s.getFullYear();
      wk = '';
    } else if (dayKey(s) === dayKey(e)) txt = s.toLocaleDateString('de-DE', { weekday: ph ? 'short' : 'long', day: 'numeric', month: ph ? 'short' : 'long' });
    else if (s.getMonth() === e.getMonth()) txt = `${s.getDate()}. bis ${e.getDate()}. ${mon(e)}`;
    else txt = `${s.getDate()}. ${mon(s)} bis ${e.getDate()}. ${mon(e)}`;
    if (v.type !== 'dayGridMonth' && e.getFullYear() !== new Date().getFullYear()) txt += ' ' + e.getFullYear();
    $('#rangeText').textContent = txt;
    $('#week').textContent = wk;
    $$('#views button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v.type)));
  }

  function setStatus(extra) {
    const el = $('#status'), txt = $('#statusText');
    let cls = '', t = '';
    if (state.writing) { cls = 'busy'; t = extra || 'Speichert'; }
    else if (state.loading) { cls = 'busy'; t = 'Lädt'; }
    else if (!state.connected) { cls = state.mode === 'boot' ? 'busy' : 'err'; t = state.mode === 'boot' ? 'Verbindet' : 'Nicht verbunden'; }
    else if (state.mode === 'demo') { cls = 'ok'; t = 'Demo im Browser'; }
    else { cls = 'ok'; t = 'Google Kalender' + (state.lastSync ? ' · aktualisiert ' + fmtTime(state.lastSync) : ''); }
    el.className = 'status ' + cls; txt.textContent = t;
    $('#refresh').classList.toggle('spin', !!(state.loading || state.writing || state.mode === 'boot'));
  }

  /* Hinweiszeile: zeigt die wichtigste Meldung */
  const NOTICE_ORDER = ['conn', 'sug', 'issues', 'demo', 'info'];
  function notice(key, text, acts = [], kind = '') { state.notices.set(key, { text, acts, kind }); renderNotice(); }
  function clearNotice(key) { if (state.notices.delete(key)) renderNotice(); }
  function renderNotice() {
    const el = $('#notice');
    const key = NOTICE_ORDER.find(k => state.notices.has(k));
    if (!key) { if (!el.hidden) { el.hidden = true; el.innerHTML = ''; if (state.fc) requestAnimationFrame(() => state.fc.updateSize()); } return; }
    const n = state.notices.get(key);
    el.className = 'notice' + (n.kind ? ' ' + n.kind : '');
    el.innerHTML = `<p></p><div class="acts">${n.acts.map((a, i) => `<button class="btn small${a.primary ? '' : ' ghost'}" type="button" data-a="${i}">${esc(a.label)}</button>`).join('')}</div>
      <button class="icon" type="button" data-x aria-label="Hinweis schließen">${ICON.close}</button>`;
    $('p', el).textContent = n.text;
    $$('[data-a]', el).forEach(b => b.onclick = () => n.acts[+b.dataset.a].fn());
    $('[data-x]', el).onclick = () => {
      if (key === 'issues') state.issuesHidden = true;
      if (key === 'sug' && F) { F.clearSuggestions(); return; }
      clearNotice(key);
    };
    el.hidden = false;
    if (state.fc) requestAnimationFrame(() => state.fc.updateSize());
  }
  function renderIssues() {
    const { mis, orphans } = state.issues;
    if (state.issuesHidden || (!mis.length && !orphans.length)) { clearNotice('issues'); return; }
    const parts = [];
    if (mis.length) parts.push(mis.length === 1 ? `Bei „${mis[0].main.title}“ passen die Fahrten nicht mehr zum Termin.` : `Bei ${mis.length} Bausteinen passen die Fahrten nicht mehr zum Termin.`);
    if (orphans.length) parts.push(orphans.length === 1 ? `„${orphans[0].title}“ gehört zu keinem Termin mehr.` : `${orphans.length} Fahrten gehören zu keinem Termin mehr.`);
    const acts = [];
    if (mis.length) acts.push({ label: 'Fahrten anpassen', primary: true, fn: repairAll });
    if (orphans.length) acts.push({ label: orphans.length === 1 ? 'Fahrt löschen' : 'Fahrten löschen', fn: () => deleteEvents(orphans.slice(), orphans.length === 1 ? 'Fahrt gelöscht' : 'Fahrten gelöscht') });
    const why = mis.length && orphans.length ? 'verschoben oder gelöscht' : mis.length ? 'verschoben' : 'gelöscht';
    notice('issues', `${parts.join(' ')} Das passiert, wenn etwas direkt in Google Kalender ${why} wurde.`, acts);
  }

  /* Toasts mit Rückgängig */
  function toast(text, opts = {}) {
    const box = $('#toasts');
    while (box.children.length > (isPhone() ? 0 : 1)) box.firstChild.remove();
    const el = document.createElement('div');
    el.className = 'toast' + (opts.warn ? ' warn' : '');
    el.innerHTML = '<p></p>';
    $('p', el).textContent = text;
    if (opts.undo) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Rückgängig';
      b.onclick = () => { el.remove(); opts.undo(); };
      el.appendChild(b);
    }
    box.appendChild(el);
    if (!opts.sticky) setTimeout(() => el.remove(), opts.undo ? 9000 : 5000);
    return el;
  }
  function progressToast(label) {
    const el = toast(label + ' …', { sticky: true });
    return {
      set(n, total) { const p = $('p', el); if (p) p.textContent = `${label}: ${n} von ${total}`; },
      close() { el.remove(); }
    };
  }

  /* ---------- Verbindung ---------- */
  async function connect() {
    const hasClaude = !!(window.claude && typeof window.claude.use === 'function');
    if (hasClaude) {
      setStatus();
      const mcp = await timeout(window.claude.use('mcp'), 20000);
      if (mcp) {
        const [db, user] = await Promise.all([timeout(window.claude.use('db'), 10000), timeout(window.claude.use('user'), 10000)]);
        let uid = null;
        try { uid = user ? await user.id() : null; } catch { uid = null; }
        state.desktop = timeout(window.claude.use('desktop'), 10000);
        timeout(window.claude.use('sample'), 12000).then(s => { state.sample = s || null; if (F) F.onCapabilities(); });
        timeout(window.claude.use('dictation'), 12000).then(d => { state.dictation = d || null; if (F) F.onCapabilities(); });
        return start(B.claudeCalendar(mcp), db && uid ? B.dbPrefs(db, uid) : B.localPrefs('claude'), 'claude');
      }
      notice('demo', 'Google Kalender ist in dieser Ansicht nicht erreichbar. Du siehst die Demo, deine Termine bleiben nur in diesem Browser.', [], '');
      return start(B.localCalendar(), B.localPrefs('demo'), 'demo');
    }
    if (CFG.googleClientId) {
      state.auth = B.googleAuth(CFG.googleClientId);
      state.mode = 'google';
      if (state.auth.has()) { const cal = B.googleCalendar(state.auth); return start(cal, B.drivePrefs(cal.api), 'google'); }
      showGate();
      setStatus();
      return;
    }
    notice('demo', 'Demo: Termine bleiben in diesem Browser. In Claude geöffnet nutzt Modular deinen echten Google Kalender.', [], '');
    return start(B.localCalendar(), B.localPrefs('demo'), 'demo');
  }

  async function start(cal, prefs, mode) {
    state.cal = cal; state.prefs = prefs; state.mode = mode;
    state.cache.clear(); state.range = null; state.gen++;
    $('#gate').hidden = true;
    prefs.start(onPrefs);
    if (F) F.onCapabilities();
    if (await loadCalendars()) refetch();
  }

  function showGate() {
    const g = $('#gate');
    g.innerHTML = `<div><h3>Mit Google verbinden</h3><p>Modular liest und schreibt deine Termine direkt in deinem Google Kalender. Deine Bausteine liegen in einem versteckten App-Ordner in deinem Google Drive.</p>
      <button class="btn accent" type="button" id="signin">Mit Google anmelden</button></div>`;
    g.hidden = false;
    $('#signin').onclick = signIn;
  }
  async function signIn() {
    try {
      await state.auth.signIn();
      const cal = B.googleCalendar(state.auth);
      clearNotice('conn');
      if (state.cal && state.cal.kind === 'google' && state.prefs) { state.cal = cal; if (await loadCalendars()) refetch(); }
      else start(cal, B.drivePrefs(cal.api), 'google');
    } catch (e) { toast(e.message || 'Anmeldung fehlgeschlagen.', { warn: true }); }
  }

  async function readRetry(fn) {
    try { return await fn(); }
    catch (e) {
      if (e && e.retryable) { await sleep((e.retryAfterMs || 700) + Math.random() * 800); return fn(); }
      throw e;
    }
  }

  async function loadCalendars() {
    state.loading++; setStatus();
    try {
      const cals = await readRetry(() => state.cal.listCalendars());
      state.calendars = sortCals(cals.filter(c => c && c.id));
      state.connected = true;
      clearNotice('conn');
      return true;
    } catch (e) { connError(e); return false; }
    finally { state.loading--; setStatus(); }
  }

  const FATAL = ['server_not_connected', 'needs_reauth', 'not_in_manifest', 'blocked_by_policy', 'held_export', 'not_granted', 'capability_disabled', 'capability_removed', 'selection_required'];
  function connError(e) {
    if (e && e.code === 'user_changed') return;
    state.connected = false;
    const acts = [];
    if (e && e.action === 'approve') acts.push({ label: 'Zugriff erlauben', primary: true, fn: reconnect });
    else if (e && e.action === 'signin') acts.push({ label: 'Mit Google anmelden', primary: true, fn: signIn });
    else acts.push({ label: 'Erneut versuchen', primary: true, fn: reconnect });
    if (state.mode === 'claude' && e && FATAL.includes(e.code)) acts.push({ label: 'Demo ansehen', fn: switchToDemo });
    notice('conn', (e && e.message) || 'Keine Verbindung zum Kalender.', acts, 'warn');
    setStatus();
  }
  async function reconnect() {
    if (state.mode === 'google' && state.auth && !state.auth.has()) return signIn();
    if (await loadCalendars()) refetch({ force: true });
  }
  function switchToDemo() {
    clearNotice('conn');
    if (state.prefs && state.prefs.stop) state.prefs.stop();
    state.events = []; state.calendars = [];
    notice('demo', 'Demo: Termine bleiben in diesem Browser.', []);
    start(B.localCalendar(), B.localPrefs('demo'), 'demo');
  }

  /* Bausteine, Wochenvorlagen, Ziele und Einstellungen aus der Ablage */
  function onPrefs(u) {
    if (!u) return;
    if (u.error) { notice('info', 'Gespeicherte Bausteine konnten nicht geladen werden. Änderungen bleiben eventuell nicht erhalten.', [], 'warn'); return; }
    if (u.slow) { if (!state.prefsConfirmed) notice('info', 'Deine gespeicherten Bausteine sind gerade nicht erreichbar. Du siehst eventuell einen älteren Stand.', []); return; }
    if (u.confirmed) clearNotice('info');
    state.prefsConfirmed = !!u.confirmed;
    const prevHidden = JSON.stringify([state.settings.hidden || [], state.settings.shown || []]);
    const prevTarget = state.settings.targetCal;
    const prevColors = JSON.stringify(state.settings.calColors || {});
    if (u.settings) state.settings = { ...DEFAULT_SETTINGS(), ...u.settings, hidden: Array.isArray(u.settings.hidden) ? u.settings.hidden.map(String) : [], shown: Array.isArray(u.settings.shown) ? u.settings.shown.map(String) : [],
      calColors: u.settings.calColors && typeof u.settings.calColors === 'object' ? Object.fromEntries(Object.entries(u.settings.calColors).filter(([, v]) => HEX6.test(String(v)))) : {} };
    if (JSON.stringify(state.settings.calColors) !== prevColors && state.fc) render();
    if (!state.persisting) {
      const list = Array.isArray(u.templates) ? u.templates.filter(t => t && t.id).map(normTpl) : null;
      if (list && list.length) { state.templates = sortTpl(list); state.templatesUnsaved = false; }
      else if (list && u.confirmed && state.settings.seeded) { state.templates = []; state.templatesUnsaved = false; }
      else if (state.templatesUnsaved || !state.templates.length) { state.templates = DEFAULT_TEMPLATES(); state.templatesUnsaved = true; }
    }
    if (Array.isArray(u.weekplans)) state.weekplans = u.weekplans.filter(p => p && p.id);
    if (Array.isArray(u.goals)) state.goals = u.goals.filter(g => g && g.id);
    if (state.armed) state.armed = tplById(state.armed.id) || null;
    renderTemplates();
    if (F) F.renderSide();
    const typing = document.activeElement && $('#sheet').contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox';
    if (['settings', 'manage', 'goals', 'plans'].includes(state.sheetKind) && !typing) refreshOpenSheet();
    if (JSON.stringify([state.settings.hidden || [], state.settings.shown || []]) !== prevHidden || state.settings.targetCal !== prevTarget) { if (state.calendars.length) refetch(); }
  }

  async function persistTemplate(t) {
    const i = state.templates.findIndex(x => x.id === t.id);
    if (i >= 0) state.templates[i] = t; else state.templates.push(t);
    sortTpl(state.templates);
    renderTemplates();
    try {
      if (state.templatesUnsaved && state.prefsConfirmed) {
        state.templatesUnsaved = false; state.settings.seeded = true;
        state.persisting = true;
        try { await state.prefs.persistAll(state.templates, state.settings); } finally { state.persisting = false; }
      } else {
        state.templatesUnsaved = false;
        await state.prefs.saveTemplate(t);
        if (!state.settings.seeded) { state.settings.seeded = true; await state.prefs.saveSettings(state.settings); }
      }
    } catch (e) { toast('Baustein konnte nicht gespeichert werden.', { warn: true }); }
  }
  async function removeTemplate(id) {
    state.templates = state.templates.filter(t => t.id !== id);
    if (state.armed && state.armed.id === id) arm(null);
    renderTemplates();
    try {
      if (state.templatesUnsaved && state.prefsConfirmed) {
        state.templatesUnsaved = false; state.settings.seeded = true;
        state.persisting = true;
        try { await state.prefs.persistAll(state.templates, state.settings); } finally { state.persisting = false; }
      } else {
        await state.prefs.deleteTemplate(id);
        if (!state.settings.seeded) { state.settings.seeded = true; await state.prefs.saveSettings(state.settings); }
      }
    } catch { toast('Löschen konnte nicht gespeichert werden.', { warn: true }); }
  }
  async function saveSettings() {
    try { await state.prefs.saveSettings(state.settings); } catch { toast('Einstellung konnte nicht gespeichert werden.', { warn: true }); }
  }
  async function saveListItem(kind, item) {
    const list = state[kind];
    const i = list.findIndex(x => x.id === item.id);
    if (i >= 0) list[i] = item; else list.push(item);
    if (F) F.renderSide();
    try { await state.prefs.saveItem(kind, item); return true; } catch { toast('Speichern hat nicht geklappt.', { warn: true }); return false; }
  }
  async function deleteListItem(kind, id) {
    state[kind] = state[kind].filter(x => x.id !== id);
    if (F) F.renderSide();
    try { await state.prefs.deleteItem(kind, id); } catch { toast('Löschen hat nicht geklappt.', { warn: true }); }
  }

  /* ---------- Laden ----------
     Termine liegen wochenweise im Zwischenspeicher. Geladen wird die Ansicht plus je eine Woche davor und danach,
     so steht die nächste Woche sofort da und frische Daten kommen im Hintergrund. */
  let refetchTimer = null;
  const refetchSoon = (ms = 1200) => { clearTimeout(refetchTimer); refetchTimer = setTimeout(() => refetch(), ms); };
  const FRESH_MS = 45000, NEAR_MS = 300000, CACHE_MAX = 60;
  const calsKey = cals => cals.map(c => c.id).join(',');
  const chunkKey = (ck, w) => ck + '|' + dayKey(w);
  const weekList = (from, to) => { const out = []; for (let w = weekStart(from); w < to; w = addDays(w, 7)) out.push(w); return out; };
  /* Immer ganze Wochen laden, damit Ziele und Statistik stimmen */
  const windowOf = (start, end) => ({ from: addDays(weekStart(start), -7), to: addDays(weekStart(addDays(end, -1)), 14) });
  function loadRange() { const v = state.fc.view; return windowOf(v.activeStart, v.activeEnd); }
  const inWeek = (e, w, we) => (e.end > w || +e.start === +w) && e.start < we;

  const inflight = new Map();
  /* Wochen holen, die fehlen oder älter als maxAge sind: eine Abfrage je Kalender für die ganze Spanne */
  function ensureWeeks(cals, weeks, maxAge) {
    const ck = calsKey(cals), now = Date.now(), wait = [], need = [];
    for (const w of weeks) {
      const k = chunkKey(ck, w), c = state.cache.get(k);
      if (c && !c.partial && now - c.at < maxAge) continue;
      if (inflight.has(k)) wait.push(inflight.get(k)); else need.push(w);
    }
    if (need.length) {
      const from = need[0], to = addDays(need[need.length - 1], 7), gen = state.gen;
      const span = weekList(from, to).map(w => chunkKey(ck, w));
      const p = Promise.allSettled(cals.map(c => readRetry(() => state.cal.listEvents(c.id, from, to)))).then(res => {
        const evs = [], fails = [], seen = new Set();
        res.forEach((r, i) => {
          if (r.status === 'fulfilled') (r.value || []).forEach(raw => { const n = norm(raw, cals[i]); if (n && !seen.has(n.key)) { seen.add(n.key); evs.push(n); } });
          else fails.push({ cal: cals[i], err: r.reason });
        });
        if (fails.length === cals.length) throw fails[0].err;
        /* Wurde inzwischen gespeichert, ist die Antwort womöglich veraltet und kommt nicht in den Speicher */
        const stale = state.gen !== gen || state.writing > 0;
        if (!stale) {
          const at = Date.now();
          for (let w = from; w < to; w = addDays(w, 7)) {
            const k = chunkKey(ck, w), we = addDays(w, 7);
            state.cache.delete(k);
            state.cache.set(k, { ck, w, at, partial: fails.length > 0, events: evs.filter(e => inWeek(e, w, we)) });
          }
          while (state.cache.size > CACHE_MAX) state.cache.delete(state.cache.keys().next().value);
        }
        return { evs, fails, stale };
      });
      span.forEach(k => inflight.set(k, p));
      const done = () => span.forEach(k => { if (inflight.get(k) === p) inflight.delete(k); });
      p.then(done, done);
      wait.push(p);
    }
    return Promise.all(wait);
  }
  function fromCache(ck, weeks) {
    const out = [], seen = new Set();
    for (const w of weeks) {
      const c = state.cache.get(chunkKey(ck, w));
      if (!c) return null;
      c.events.forEach(e => { if (!seen.has(e.key)) { seen.add(e.key); out.push(e); } });
    }
    return out;
  }
  /* Zusammenhängende Wochen aus dem Speicher, die mindestens die ganze Ansicht abdecken */
  function cachedSpan(ck, weeks, view) {
    const has = w => state.cache.has(chunkKey(ck, w));
    let i0 = weeks.findIndex(w => +w === +view[0]);
    if (i0 < 0 || !view.every(has)) return null;
    let i1 = i0 + view.length - 1;
    while (i0 > 0 && has(weeks[i0 - 1])) i0--;
    while (i1 < weeks.length - 1 && has(weeks[i1 + 1])) i1++;
    return weeks.slice(i0, i1 + 1);
  }
  function showWeeks(ck, list, partial) {
    const evs = fromCache(ck, list);
    if (!evs) return false;
    state.events = evs;
    state.range = { from: list[0], to: addDays(list[list.length - 1], 7), ck, partial };
    render(); if (F) F.onEventsLoaded();
    return true;
  }

  async function refetch(opts = {}) {
    if (!state.cal || !state.calendars.length || !state.fc) return;
    if (state.writing) { state.needsRefetch = true; return; }
    const v = state.fc.view;
    const { from, to } = loadRange();
    const cals = shownCalendars(), ck = calsKey(cals);
    const weeks = weekList(from, to), view = weekList(v.activeStart, v.activeEnd);
    const tok = ++state.fetchTok;
    /* Schon geladene Wochen sofort zeigen, frische Daten kommen im Hintergrund */
    const span = cachedSpan(ck, weeks, view);
    if (span) {
      const r = state.range;
      const same = r && !r.partial && r.ck === ck && +r.from === +span[0] && +r.to === +addDays(span[span.length - 1], 7);
      if (!same) showWeeks(ck, span, span.length < weeks.length);
    }
    const maxAge = opts.force ? 0 : FRESH_MS, now = Date.now();
    const fresh = w => { const c = state.cache.get(chunkKey(ck, w)); return c && !c.partial && now - c.at < maxAge; };
    if (span && span.length === weeks.length && weeks.every(fresh)) { prefetchSoon(); return; }
    state.loading++; setStatus();
    let res;
    try { res = await ensureWeeks(cals, weeks, maxAge); }
    catch (e) { if (tok === state.fetchTok) connError(e); return; }
    finally { state.loading--; setStatus(); }
    if (tok !== state.fetchTok) return;
    /* Wurde inzwischen gespeichert, ist diese Antwort veraltet */
    if (state.writing || res.some(r => r.stale)) { state.needsRefetch = true; if (!state.writing) refetchSoon(250); return; }
    if (!showWeeks(ck, weeks, false)) { refetchSoon(300); return; }
    state.lastSync = new Date(); state.connected = true;
    clearNotice('conn'); setStatus();
    const fails = Array.from(new Map(res.flatMap(r => r.fails).map(f => [f.cal.id, f])).values());
    if (fails.length) toast(`${fails.map(f => f.cal.name).join(', ')} konnte nicht geladen werden.`);
    setTimeout(autoTravel, 0);
    prefetchSoon();
  }

  /* Nächste und vorige Ansicht im Hintergrund vorladen, damit auch der zweite Klick nicht wartet */
  let preTimer = 0;
  function prefetchSoon() { clearTimeout(preTimer); preTimer = setTimeout(prefetchNear, 700); }
  async function prefetchNear() {
    if (!state.fc || !state.cal || !state.connected || state.writing || document.visibilityState === 'hidden') return;
    const v = state.fc.view, cals = shownCalendars();
    const shift = n => {
      if (v.type === 'dayGridMonth') {
        const m = new Date(v.currentStart.getFullYear(), v.currentStart.getMonth() + n, 1);
        const me = new Date(m.getFullYear(), m.getMonth() + 1, 1);
        return windowOf(m, me);
      }
      const len = Math.max(1, Math.round((v.activeEnd - v.activeStart) / 864e5));
      return windowOf(addDays(v.activeStart, n * len), addDays(v.activeEnd, n * len));
    };
    for (const n of [1, -1]) {
      if (state.writing || !state.connected) return;
      const { from, to } = shift(n);
      try { await ensureWeeks(cals, weekList(from, to), NEAR_MS); } catch { return; }
    }
  }

  /* Nach dem Speichern: die geladenen Wochen aus dem aktuellen Stand neu füllen und beim nächsten Blick auffrischen.
     Serien und Änderungen außerhalb der geladenen Wochen betreffen auch andere Wochen, die fliegen raus. */
  function syncCache(plan) {
    const r = state.range;
    if (!r) { state.cache.clear(); return; }
    const wide = plan.creates.some(c => c.series) || plan.updates.some(u => u.ev.stub) || plan.deletes.some(d => d.ev.stub);
    const out = d => !!d && (d < r.from || d >= r.to);
    const elsewhere = wide || plan.creates.some(c => out(c.body.start) || out(addMin(c.body.end, -1)))
      || plan.updates.some(u => out(u.ev.start) || out(u.patch.start) || (u.patch.end && out(addMin(u.patch.end, -1)))) || plan.deletes.some(d => out(d.ev.start));
    for (const [k, c] of Array.from(state.cache)) {
      if (c.ck === r.ck && c.w >= r.from && c.w < r.to) {
        const we = addDays(c.w, 7);
        c.events = state.events.filter(e => !e.pending && inWeek(e, c.w, we));
        c.at = 0;
      } else if (elsewhere) state.cache.delete(k);
    }
  }

  /* Termine eines Zeitraums holen, ohne die Ansicht zu verändern (für Statistik und Vorschläge) */
  async function fetchRange(from, to) {
    if (state.range && !state.range.partial && state.range.from <= from && state.range.to >= to) return state.events.filter(e => !e.pending && e.end > from && e.start < to);
    const cals = shownCalendars(), ck = calsKey(cals), weeks = weekList(from, to);
    const res = await ensureWeeks(cals, weeks, NEAR_MS);
    const out = [], seen = new Set();
    const add = e => { if (!e.pending && e.end > from && e.start < to && !seen.has(e.key)) { seen.add(e.key); out.push(e); } };
    weeks.forEach(w => { const c = state.cache.get(chunkKey(ck, w)); if (c) c.events.forEach(add); });
    res.forEach(r => r.evs.forEach(add));
    return out;
  }

  /* ---------- Schreib-Pipeline ----------
     Ein Plan sammelt alle Änderungen: neue Termine, geänderte und gelöschte.
     finalize() lässt den Fahrten-Planer drüberlaufen, commit() zeigt sofort an, schreibt nach Google
     und baut aus dem Erledigten einen Gegen-Plan fürs Rückgängigmachen. */
  const newPlan = () => ({ creates: [], updates: [], deletes: [], extra: [] });
  /* Marker aus einer neuen Beschreibung lesen, Serien behalten ihre Kennung je Vorkommen */
  function metaFor(e, desc) {
    const m = parseMark(desc);
    if (!m) return null;
    if (e.meta) return { ...m, gid: e.meta.gid };
    return e.series ? { ...m, gid: C.occGid(m.gid, addMin(e.series.orig, -(m.o || 0))) } : m;
  }
  /* Platzhalter für einen Termin, der nicht in der Liste steht (z. B. der Kopf einer Serie) */
  const stub = (calId, id, title, extra = {}) => ({ key: calId + '::' + id, id, calId, calName: '', title: title || '', start: null, end: null, allDay: false, colorId: '', location: '', meta: null, raw: {}, own: true, series: null, stub: true, info: '', ...extra });

  function tempFrom(body, cal, meta, extra = {}) {
    const k = 'tmp-' + rid(6);
    return {
      key: cal.id + '::' + k, id: k, calId: cal.id, calName: cal.name, title: body.summary, start: body.start, end: body.end,
      allDay: !!body.allDay, colorId: body.colorId || '', location: body.location || '', link: '', free: false, pending: true, own: true,
      meta: meta ? { j: '', ...meta } : null, raw: { description: body.description || '' }, series: null, info: C.infoOf(body.description), ...extra
    };
  }

  /* Fahrten, die sich der Termin merken muss: ohne Baustein immer, mit Baustein nur wenn sie abweichen */
  function ownTravel(tpl, side, list) {
    const sum = sumMin(list || []);
    if (!tpl) return sum > 0 ? sum : null;
    return sum === sumMin(side === 'b' ? tpl.before : tpl.after) ? null : sum;
  }

  /* Einen Baustein (oder einen eigenen Termin) mit seinen Fahrten zum Plan hinzufügen.
     spec: {tpl, title, minutes, start, colorId, location, allDay, days, before, after, repeat, info} */
  function addGroup(plan, cal, spec) {
    const tpl = spec.tpl || null;
    const gid = rid(8);
    const tplId = tpl ? tpl.id : '';
    const name = tpl ? tpl.name : (spec.title || 'Termin');
    const allDay = spec.allDay !== undefined && spec.allDay !== null ? !!spec.allDay : !!(tpl && tpl.allDay);
    let rule = spec.repeat ? C.normRule(spec.repeat, spec.start) : null;
    let start = allDay ? startOfDay(spec.start) : spec.start;
    if (rule) start = C.alignStart(rule, start);
    const befores = allDay ? [] : spec.before !== undefined ? spec.before : (tpl ? tpl.before : []);
    const afters = allDay ? [] : spec.after !== undefined ? spec.after : (tpl ? tpl.after : []);
    const pieces = allDay
      ? [{ role: 'main', start, end: addDays(start, Math.max(1, spec.days || (tpl && tpl.days) || 1)) }]
      : layout(start, spec.minutes || (tpl ? tpl.minutes : 60), befores, afters);
    const mainStart = start;
    const shown = rule ? C.occGid(gid, mainStart) : gid;
    pieces.forEach((p, i) => {
      const main = p.role === 'main';
      const meta = { gid, role: p.role, tpl: tplId };
      if (main) { meta.b = ownTravel(tpl, 'b', befores); meta.a = ownTravel(tpl, 'a', afters); }
      if (rule && !main) meta.o = minsOf(mainStart, p.start);
      const body = {
        summary: main ? (spec.title || name) : p.title, start: p.start, end: p.end, allDay,
        colorId: main ? (spec.colorId || (tpl ? tpl.colorId : '9')) : (p.colorId || '8'),
        location: main ? (spec.location != null ? spec.location : (tpl ? tpl.location : '')) : '',
        description: main && spec.info ? C.withInfo(tagDesc(name, meta), spec.info) : tagDesc(name, meta),
        reminder: i === 0 ? (tpl ? tpl.reminder : (spec.reminder || 'default')) : 'none'
      };
      if (rule) {
        const shift = Math.round((startOfDay(p.start) - startOfDay(mainStart)) / 864e5);
        body.recurrence = [C.buildRRule(rule, { start: mainStart, allDay, dayShift: shift })];
      }
      plan.creates.push({ cal, body, series: !!rule, temp: tempFrom(body, cal, { ...meta, gid: shown }, rule ? { series: { id: '', orig: p.start }, rule } : {}) });
    });
    return gid;
  }

  /* Änderungen des Fahrten-Planers in den Plan übernehmen */
  function applyOps(plan, ops, cal, idx) {
    const { byKey, delKeys, updMap, createByKey } = idx;
    for (const op of ops) {
      if (op.op === 'delete') {
        const c = createByKey.get(op.key);
        if (c) { plan.creates.splice(plan.creates.indexOf(c), 1); createByKey.delete(op.key); continue; }
        const ev = byKey.get(op.key);
        if (!ev || delKeys.has(op.key)) continue;
        const u = updMap.get(op.key);
        if (u) { plan.updates.splice(plan.updates.indexOf(u), 1); updMap.delete(op.key); }
        plan.deletes.push({ ev }); delKeys.add(op.key);
      } else if (op.op === 'flags' || op.op === 'reminder') {
        const c = createByKey.get(op.key);
        if (c) {
          if (op.op === 'flags') { c.body.description = withFlags(c.body.description, op.flags); c.temp.meta = { ...c.temp.meta, j: op.flags }; c.temp.raw.description = c.body.description; }
          else c.body.reminder = op.reminder;
          continue;
        }
        const ev = byKey.get(op.key);
        if (!ev) continue;
        let u = updMap.get(op.key);
        if (!u) { u = { ev, patch: {} }; plan.updates.push(u); updMap.set(op.key, u); }
        if (op.op === 'flags') u.patch.description = withFlags(u.patch.description != null ? u.patch.description : ((ev.raw && ev.raw.description) || ''), op.flags);
        else u.patch.reminder = op.reminder;
      } else if (op.op === 'create') {
        const body = { summary: op.title, start: op.start, end: op.end, colorId: op.colorId, location: '', description: tagDesc(op.mainName, { gid: op.gid, role: op.role, tpl: op.tpl }), reminder: op.reminder };
        const c = { cal, body, temp: tempFrom(body, cal, { gid: op.gid, role: op.role, tpl: op.tpl }) };
        plan.creates.push(c); createByKey.set(c.temp.key, c);
      }
    }
  }

  function finalize(plan) {
    const s = state.settings;
    const byKey = new Map(state.events.map(e => [e.key, e]));
    const delKeys = new Set(plan.deletes.map(d => d.ev.key));
    const updMap = new Map(plan.updates.map(u => [u.ev.key, u]));
    const createByKey = new Map(plan.creates.map(c => [c.temp.key, c]));
    const byCal = new Map();
    const touch = (calId, d) => { if (!d) return; if (!byCal.has(calId)) byCal.set(calId, new Set()); byCal.get(calId).add(dayKey(d)); };
    plan.creates.forEach(c => touch(c.cal.id, c.body.start));
    plan.updates.forEach(u => { touch(u.ev.calId, u.ev.start); touch(u.ev.calId, u.patch.start); });
    plan.deletes.forEach(d => touch(d.ev.calId, d.ev.start));
    (plan.extra || []).forEach(x => x.days.forEach(k => touch(x.calId, fromKey(k))));
    const tplMap = templatesMap();
    for (const [calId, days] of byCal) {
      const cal = calById(calId);
      if (!cal || !cal.writable) continue;
      const virt = [];
      for (const e of state.events) {
        if (e.calId !== calId || e.pending || delKeys.has(e.key)) continue;
        const u = updMap.get(e.key);
        const nm = u && u.patch.description != null ? metaFor(e, u.patch.description) : null;
        if (!e.meta && !nm) continue;
        if (u) virt.push({ ...e, start: u.patch.start || e.start, end: u.patch.end || e.end, title: u.patch.summary != null ? u.patch.summary : e.title, location: u.patch.location != null ? u.patch.location : e.location, meta: nm || e.meta });
        else virt.push(e);
      }
      /* Neue Serien bleiben außen vor: ihre Vorkommen legt Modular nach dem Speichern zusammen */
      plan.creates.forEach(c => { if (c.cal.id === calId && c.temp.meta && !c.series) virt.push(c.temp); });
      const ops = C.planTravel(virt, tplMap, { smart: s.smart !== false, homeMin: Number(s.homeMin) || 60 }, days);
      applyOps(plan, ops, cal, { byKey, delKeys, updMap, createByKey });
    }
    return plan;
  }

  /* Tage der Ansicht mit je einem Tag Rand: nur dort plant Modular von selbst um */
  function viewDays() {
    const v = state.fc.view, out = [];
    for (let d = addDays(v.activeStart, -1); d < addDays(v.activeEnd, 1); d = addDays(d, 1)) out.push(dayKey(d));
    return out;
  }
  /* Serien-Vorkommen beim Laden: Fahrten zusammenlegen oder ergänzen, wie beim Eintragen einzelner Termine.
     Nur an Tagen mit Serien, denn einzelne Termine plant Modular schon beim Speichern. */
  function autoTravel() {
    if (state.settings.smart === false || state.writing || !state.range || !state.connected) return;
    const cal = targetCal();
    if (!cal) return;
    const evs = state.events.filter(e => e.calId === cal.id && e.meta && !e.pending && !e.allDay);
    if (!evs.some(e => e.series)) return;
    /* Fahrten eines Serien-Vorkommens, die nicht mehr am Termin anliegen, rücken wieder heran */
    const fix = newPlan();
    state.issues.mis.filter(g => g.members.some(m => m.series) && g.members.every(m => m.calId === cal.id))
      .forEach(g => g.expected.forEach(p => { if (+p.ev.start !== +p.start || +p.ev.end !== +p.end) fix.updates.push({ ev: p.ev, patch: { start: p.start, end: p.end } }); }));
    if (fix.updates.length) {
      const fsig = 'fix|' + fix.updates.map(u => u.ev.key + +u.patch.start).sort().join('|');
      if (!state.autoTried.has(fsig)) { state.autoTried.add(fsig); commit(fix, 'Fahrten wieder an den Termin gerückt', { noUndo: true }); return; }
    }
    const days = new Set(viewDays());
    const ops = C.planTravel(evs, templatesMap(), { smart: true, homeMin: Number(state.settings.homeMin) || 60 }, days);
    if (!ops.length) return;
    const byKey = new Map(evs.map(e => [e.key, e]));
    const mains = new Map(evs.filter(e => e.meta.role === 'main').map(e => [e.meta.gid, e]));
    const evOf = op => byKey.get(op.key || op.mainKey);
    const dayOf = op => { const e = evOf(op); const m = e && mains.get(e.meta.gid); return m ? dayKey(m.start) : ''; };
    const seriesDays = new Set(ops.filter(op => { const e = evOf(op); return e && (e.series || evs.some(x => x.meta.gid === e.meta.gid && x.series)); }).map(dayOf));
    const sel = ops.filter(op => seriesDays.has(dayOf(op)));
    const sig = sel.map(op => `${op.op}:${op.key || op.mainKey}:${op.flags || ''}:${op.role || ''}`).sort().join('|');
    if (!sel.length || state.autoTried.has(sig)) return;
    state.autoTried.add(sig);
    const plan = newPlan();
    applyOps(plan, sel, cal, { byKey: new Map(state.events.map(e => [e.key, e])), delKeys: new Set(), updMap: new Map(), createByKey: new Map() });
    const label = plan.deletes.length && !plan.creates.length ? 'Fahrten zusammengelegt, die Termine liegen am selben Ort dicht hintereinander'
      : plan.creates.length && !plan.deletes.length ? 'Fahrten ergänzt' : 'Fahrten angepasst';
    commit(plan, label, { noUndo: true });
  }

  function applyLocal(ev, patch) {
    if (patch.start) ev.start = patch.start;
    if (patch.end) ev.end = patch.end;
    if (patch.allDay !== undefined) ev.allDay = !!patch.allDay;
    if (patch.summary != null) ev.title = patch.summary;
    if (patch.location != null) ev.location = patch.location;
    if (patch.colorId !== undefined && (patch.colorId || canClearColor())) ev.colorId = patch.colorId ? String(patch.colorId) : '';
    if (patch.description != null) {
      ev.raw = { ...(ev.raw || {}), description: patch.description };
      ev.info = C.infoOf(patch.description);
      const m = metaFor(ev, patch.description);
      if (m) ev.meta = m;
    }
    if (patch.reminder != null) { const r = patch.reminder; ev.raw = { ...(ev.raw || {}), reminders: r === 'default' ? { useDefault: true } : r === 'none' ? { useDefault: false } : { useDefault: false, overrides: [{ method: 'popup', minutes: Number(r) }] } }; }
  }

  function inversePlan(done) {
    const plan = newPlan();
    const byKey = new Map(state.events.map(e => [e.key, e]));
    for (const c of done.created) {
      let ev = c.key ? byKey.get(c.key) : null;
      if (!ev && c.gid) ev = state.events.find(e => e.calId === c.calId && e.meta && e.meta.gid === c.gid && e.meta.role === c.role && +e.start === +c.start && !e.pending);
      /* Serien stehen nicht als einzelner Termin in der Liste: direkt über ihre Kennung löschen */
      if (!ev && c.id) ev = stub(c.calId, c.id, c.title || 'Serie');
      if (ev && !ev.pending) plan.deletes.push({ ev });
    }
    for (const u of done.updated) {
      const ev = byKey.get(u.key);
      if (!ev) continue;
      const patch = {};
      u.fields.forEach(f => { patch[f] = u.prev[f]; });
      plan.updates.push({ ev, patch });
    }
    for (const d of done.deleted) {
      const cal = calById(d.calId);
      if (cal) plan.creates.push({ cal, body: d.body, temp: tempFrom(d.body, cal, parseMark(d.body.description)) });
    }
    return plan;
  }

  async function commit(plan, label, opts = {}) {
    const total = plan.creates.length + plan.updates.length + plan.deletes.length;
    if (!total) { if (opts.emptyLabel) toast(opts.emptyLabel); return true; }
    if (!state.connected || !state.cal) { toast('Keine Verbindung zum Kalender.', { warn: true }); return false; }
    state.gen++;
    /* Wurde im Hintergrund neu geladen, während ein Fenster offen war, gilt der aktuelle Stand des Termins */
    plan.updates.forEach(u => { const cur = state.events.find(e => e.key === u.ev.key); if (cur) u.ev = cur; });
    const prev = new Map();
    plan.updates.forEach(u => prev.set(u.ev.key, { start: u.ev.start, end: u.ev.end, allDay: !!u.ev.allDay, summary: u.ev.title, location: u.ev.location || '', description: (u.ev.raw && u.ev.raw.description) || '', reminder: reminderOf(u.ev), colorId: u.ev.colorId || '' }));
    plan.updates.forEach(u => applyLocal(u.ev, u.patch));
    const del = new Set(plan.deletes.map(d => d.ev.key));
    state.events = state.events.filter(e => !del.has(e.key));
    plan.creates.forEach(c => state.events.push(c.temp));
    render();
    const clash = opts.checkClash ? clashWith(plan.creates.filter(c => c.temp.meta && c.temp.meta.role === 'main').map(c => c.temp)) : null;
    const prog = total > 4 ? progressToast(opts.progressLabel || 'Trage ein') : null;
    const done = { created: [], updated: [], deleted: [] };
    let n = 0, err = null;
    const tick = () => { n++; if (prog) prog.set(n, total); setStatus(`Speichert ${n} von ${total}`); };
    state.writing++; setStatus();
    try {
      for (const c of plan.creates) {
        const raw = await state.cal.createEvent(c.cal.id, c.body);
        const ne = raw ? norm(raw, c.cal) : null;
        const i = state.events.indexOf(c.temp);
        if (ne && i >= 0) state.events[i] = ne;
        done.created.push(ne ? { key: ne.key, id: ne.id, calId: c.cal.id, title: ne.title } : { calId: c.cal.id, gid: c.temp.meta && c.temp.meta.gid, role: c.temp.meta && c.temp.meta.role, start: c.body.start });
        tick(); render();
      }
      for (const u of plan.updates) {
        await state.cal.updateEvent(u.ev.calId, u.ev.id, u.patch);
        /* Beim Zurücknehmen muss eine Zeitänderung wissen, ob der Termin ganztags war */
        const fields = Object.keys(u.patch);
        if ((fields.includes('start') || fields.includes('end')) && !fields.includes('allDay') && prev.get(u.ev.key).allDay) fields.push('allDay');
        done.updated.push({ key: u.ev.key, prev: prev.get(u.ev.key), fields });
        tick();
      }
      for (const d of plan.deletes) {
        await state.cal.deleteEvent(d.ev.calId, d.ev.id);
        done.deleted.push({ calId: d.ev.calId, body: bodyFrom(d.ev) });
        tick();
      }
    } catch (e) { err = e; }
    finally {
      state.writing--;
      if (prog) prog.close();
      setStatus();
    }
    state.gen++;
    const temps = new Set(plan.creates.map(c => c.temp));
    state.events = state.events.filter(e => !temps.has(e));
    syncCache(plan);
    render();
    const any = done.created.length + done.updated.length + done.deleted.length;
    const undo = opts.noUndo || !any ? null : () => commit(inversePlan(done), 'Rückgängig gemacht', { noUndo: true });
    if (err) {
      if (FATAL.concat(['auth']).includes(err.code)) connError(err);
      toast(((err && err.message) || 'Speichern hat nicht geklappt.').replace(/([^.!?])\s*$/, '$1.') + (any ? ' Ein Teil wurde schon eingetragen.' : ''), { warn: true, undo });
      state.needsRefetch = false; refetchSoon(300);
      return false;
    }
    if (label) toast(clash ? `${label}. Überschneidet sich mit „${clash.title}“.` : label, { warn: !!clash, undo });
    if (F) F.onCommitted(plan);
    state.needsRefetch = false;
    state.masters.clear();
    /* Neue Serien erscheinen erst nach dem Laden mit allen Vorkommen */
    refetchSoon(plan.creates.some(c => c.series) ? 400 : 1200);
    return true;
  }

  /* ---------- Aktionen ---------- */
  function placeItems(specs, label, opts = {}) {
    const cal = targetCal();
    if (!state.connected || !cal) { toast(state.connected ? 'Kein Kalender gefunden, in den Modular schreiben darf.' : 'Keine Verbindung zum Kalender.', { warn: true }); return Promise.resolve(false); }
    const plan = newPlan();
    specs.forEach(sp => addGroup(plan, cal, sp));
    finalize(plan);
    return commit(plan, label, { checkClash: true, progressLabel: opts.progressLabel });
  }
  const round15 = d => new Date(Math.round(d.getTime() / 900000) * 900000);
  function placeTemplate(t, at, opts = {}) {
    const allDay = !!(t.allDay || opts.allDay);
    const what = opts.repeat ? `${t.name} als Serie eingetragen` : `${t.name} eingetragen`;
    return placeItems([{ tpl: t, start: allDay ? startOfDay(at) : round15(at), minutes: t.minutes, allDay, days: opts.days || t.days, repeat: opts.repeat || null, info: opts.info || '' }], what);
  }

  /* Ganztägige Termine bleiben beim Verschieben ganztags */
  const timePatch = (e, start, end) => e.allDay ? { start, end, allDay: true } : { start, end };
  function shiftPlan(list, delta) {
    const plan = newPlan();
    list.forEach(m => plan.updates.push({ ev: m, patch: timePatch(m, new Date(+m.start + delta), new Date(+m.end + delta)) }));
    return plan;
  }
  const onlyThis = e => e.series ? ' (nur dieser Termin der Serie)' : '';
  function moveGroup(e, delta) {
    const members = membersOf(e);
    const main = members.find(m => m.meta.role === 'main') || e;
    const plan = finalize(shiftPlan(members, delta));
    return commit(plan, (members.length > 1 ? `${main.title} mit Fahrten verschoben` : `${main.title} verschoben`) + onlyThis(main));
  }
  function moveForeign(e, start, end) {
    const plan = newPlan();
    plan.updates.push({ ev: e, patch: timePatch(e, start, end) });
    return commit(plan, `${e.title} verschoben` + onlyThis(e));
  }
  function resizeMain(e, newEnd) {
    const d = newEnd - e.end;
    const plan = newPlan();
    plan.updates.push({ ev: e, patch: e.allDay ? { start: e.start, end: newEnd, allDay: true } : { end: newEnd } });
    if (e.meta) membersOf(e).filter(m => m.meta.role === 'after').forEach(m => plan.updates.push({ ev: m, patch: { start: new Date(+m.start + d), end: new Date(+m.end + d) } }));
    const len = e.allDay ? (Math.round((newEnd - e.start) / 864e5) === 1 ? 'einen Tag' : `${Math.round((newEnd - e.start) / 864e5)} Tage`) : fmtDur(minsOf(e.start, newEnd));
    return commit(e.meta ? finalize(plan) : plan, `${e.title} dauert jetzt ${len}` + onlyThis(e));
  }

  /* ---------- Serien ---------- */
  /* Kopf einer Serie holen (Beginn, Regel), kurz zwischengespeichert */
  async function getMaster(calId, id) {
    const k = calId + '::' + id;
    if (state.masters.has(k)) return state.masters.get(k);
    if (!state.cal.getEvent) throw new Error('Serien lassen sich hier nicht als Ganzes ändern.');
    const p = readRetry(() => state.cal.getEvent(calId, id)).then(raw => {
      if (!raw || !raw.start) throw new Error('Serie nicht gefunden.');
      const allDay = !!raw.start.date && !raw.start.dateTime;
      return { raw, id: raw.id || id, calId, allDay, start: allDay ? fromKey(raw.start.date) : new Date(raw.start.dateTime), end: allDay ? fromKey(raw.end.date) : new Date(raw.end.dateTime), rule: C.parseRRule(raw.recurrence || []) };
    });
    state.masters.set(k, p);
    p.catch(() => state.masters.delete(k));
    return p;
  }
  /* Alle Serien hinter einer Gruppe: aus den geladenen Wochen, auch wenn ein Teil hier gerade fehlt */
  function seriesOfGroup(main) {
    const base = C.baseGid(main.meta ? main.meta.gid : '');
    const pool = [state.events, ...Array.from(state.cache.values()).map(c => c.events)].flat();
    const out = new Map();
    const add = e => { if (e.series && e.series.id && !out.has(e.series.id)) out.set(e.series.id, { id: e.series.id, role: e.meta ? e.meta.role : 'main', calId: e.calId, sample: e }); };
    if (!main.meta) { add(main); return Array.from(out.values()); }
    pool.forEach(e => { if (e.calId === main.calId && e.meta && C.baseGid(e.meta.gid) === base) add(e); });
    return Array.from(out.values());
  }
  function deleteSeries(main) {
    const list = seriesOfGroup(main);
    if (!list.length) return Promise.resolve(false);
    const plan = newPlan();
    list.forEach(s => plan.deletes.push({ ev: stub(s.calId, s.id, s.role === 'main' ? main.title : s.sample.title) }));
    /* Einzeln wiederhergestellte Fahrten dieser Serie gehören auch weg */
    if (main.meta) {
      const base = C.baseGid(main.meta.gid);
      state.events.filter(e => e.calId === main.calId && e.meta && !e.series && C.baseGid(e.meta.gid) === base && e.meta.gid !== base).forEach(e => plan.deletes.push({ ev: e }));
    }
    const keys = new Set(list.map(s => s.id));
    const label = `Serie „${main.title}“ gelöscht`;
    state.events = state.events.filter(e => !(e.series && keys.has(e.series.id)));
    render();
    return commit(plan, label, { noUndo: true });
  }
  /* Alle Termine einer Serie ändern: Uhrzeit, Dauer, Titel, Ort. Jeder Teil verschiebt sich um so viel wie dieses Vorkommen. */
  async function updateSeriesAll(changes, label) {
    const plan = newPlan();
    /* Neuer Beginn des Termins selbst: daran messen Hin- und Rückfahrt ihren Abstand (o im Marker) */
    const mc = changes.find(c => c.ev.meta && c.ev.meta.role === 'main');
    const mainStart = mc ? (mc.start || mc.ev.start) : null;
    try {
      for (const ch of changes) {
        const m = await getMaster(ch.ev.calId, ch.ev.series.id);
        const patch = {};
        if (mainStart && ch.ev.meta && ch.ev.meta.role !== 'main' && ch.description === undefined) {
          const pm = parseMark(m.raw.description);
          const no = minsOf(mainStart, ch.start || ch.ev.start);
          if (pm && pm.o !== no) patch.description = withMeta(m.raw.description, { o: no });
        }
        if (ch.start || ch.end) {
          const ds = ch.start ? ch.start - ch.ev.start : 0;
          const len = (ch.end || ch.ev.end) - (ch.start || ch.ev.start);
          const ns = new Date(+m.start + ds);
          if (ds || len !== ch.ev.end - ch.ev.start) Object.assign(patch, timePatch(m, ns, new Date(+ns + len)));
        }
        ['summary', 'location', 'description', 'reminder', 'colorId'].forEach(f => { if (ch[f] !== undefined) patch[f] = ch[f]; });
        const masterUpd = Object.keys(patch).length ? { ev: stub(m.calId, m.id, ch.ev.title, { start: m.start, end: m.end, allDay: m.allDay, raw: m.raw }), patch } : null;
        /* Ein schon einzeln geändertes Vorkommen folgt der Serie nicht von selbst: es bekommt die Änderung direkt, und zwar vor dem Kopf der Serie */
        const exc = +ch.ev.start !== +ch.ev.series.orig || (ch.ev.end - ch.ev.start) !== (m.end - m.start) || (m.raw.summary || '') !== ch.ev.title || (m.raw.location || '') !== (ch.ev.location || '') || (ch.colorId !== undefined && String(m.raw.colorId || '') !== (ch.ev.colorId || ''));
        if (exc) {
          const ip = {};
          if (ch.start) ip.start = ch.start;
          if (ch.end) ip.end = ch.end;
          if (ip.start || ip.end) Object.assign(ip, timePatch(ch.ev, ip.start || ch.ev.start, ip.end || ch.ev.end));
          ['summary', 'location', 'colorId'].forEach(f => { if (ch[f] !== undefined) ip[f] = ch[f]; });
          if (ch.description !== undefined && (!ch.ev.meta || ch.ev.meta.role === 'main')) ip.description = ch.ev.meta ? withMeta(ch.description, { o: ch.ev.meta.o }) : ch.description;
          if (Object.keys(ip).length) plan.updates.unshift({ ev: ch.ev, patch: ip });
        }
        if (masterUpd) plan.updates.push(masterUpd);
      }
    } catch (e) { toast((e && e.message) || 'Serie konnte nicht geladen werden.', { warn: true }); return false; }
    if (!plan.updates.length) { toast('Nichts geändert'); return true; }
    return commit(plan, label, { noUndo: true });
  }
  function deleteEvents(list, label) {
    const plan = newPlan();
    list.forEach(ev => plan.deletes.push({ ev }));
    return commit(finalize(plan), label);
  }
  function repairAll() {
    const plan = newPlan();
    state.issues.mis.forEach(g => g.expected.forEach(p => { if (+p.ev.start !== +p.start || +p.ev.end !== +p.end) plan.updates.push({ ev: p.ev, patch: { start: p.start, end: p.end } }); }));
    const n = state.issues.mis.length;
    return commit(finalize(plan), n === 1 ? 'Fahrten angepasst' : `${n} Bausteine angepasst`);
  }
  /* Fahrten in der geladenen Zeitspanne neu durchrechnen, z. B. nach Änderung der Einstellung */
  function recalcTravel() {
    const cal = targetCal();
    if (!cal || !state.range) return;
    const days = viewDays();
    const plan = newPlan();
    plan.extra.push({ calId: cal.id, days });
    return commit(finalize(plan), 'Fahrten neu berechnet', { emptyLabel: 'Fahrten passen schon' });
  }

  /* ---------- Platzieren per Antippen ---------- */
  function arm(t) {
    state.armed = t || null;
    $('#armed').hidden = !t;
    $('#calWrap').classList.toggle('arming', !!t);
    if (t) {
      $('#armedSw').style.setProperty('--c', hex(t.colorId));
      $('#armedText').textContent = isMonth() ? `${t.name}: ${isPhone() ? 'tippe' : 'klicke'} auf einen Tag` : t.allDay ? `${t.name}: ${isPhone() ? 'tippe' : 'klicke'} auf einen Tag` : `${t.name}: ${isPhone() ? 'tippe' : 'klicke'} auf die Startzeit`;
    }
    renderTemplates();
  }

  /* ---------- Sheets ---------- */
  function openSheet(kind, html, mount, opts = {}) {
    const s = $('#sheet');
    s.classList.toggle('wide', !!opts.wide);
    state.sheetKind = kind; state.sheetMount = () => { s.oninput = s.onchange = null; s.innerHTML = html(); if (mount) mount(s); bindClose(s); };
    state.sheetMount();
    s.hidden = false; $('#sheetBg').hidden = false; document.body.classList.add('sheet-open');
    s.scrollTop = 0;
    const f = s.querySelector('[autofocus]');
    if (f && !isPhone()) f.focus(); else s.focus({ preventScroll: true });
  }
  function refreshOpenSheet() { if (!$('#sheet').hidden && state.sheetMount) { const y = $('#sheet').scrollTop; state.sheetMount(); $('#sheet').scrollTop = y; } }
  function bindClose(s) { $$('[data-close]', s).forEach(b => b.onclick = closeSheet); }
  function closeSheet() {
    const s = $('#sheet');
    s.oninput = s.onchange = null; s.hidden = true; $('#sheetBg').hidden = true; document.body.classList.remove('sheet-open');
    s.innerHTML = ''; state.sheetKind = null; state.sheetMount = null;
    if (F) F.onSheetClosed();
  }
  const head = (title, sub) => `<div class="sheet-head"><div><h3 id="sheetTitle">${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ''}</div>
    <button class="icon close" type="button" data-close aria-label="Schließen">${ICON.close}</button></div>`;
  const optList = (list, val, fmt) => {
    const vals = list.includes(val) ? list : list.concat([val]).sort((a, b) => a - b);
    return vals.map(v => `<option value="${v}"${v === val ? ' selected' : ''}>${esc(fmt(v))}</option>`).join('');
  };

  /* ---------- Bausteine für Dialoge ---------- */
  const BUF_OPTS = [0, 5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180];
  const bufOpts = val => optList(BUF_OPTS, Number(val) || 0, v => v ? fmtDur(v) : 'keine');
  const daysBetween = (a, b) => Math.round((fromKey(b) - fromKey(a)) / 864e5);
  const lastDay = e => dayKey(addDays(e.end, -1));
  const fmtSpan = e => {
    if (!e.allDay) return `${fmtDay(e.start)} · ${fmtTime(e.start)} bis ${fmtTime(e.end)}`;
    const n = Math.round((e.end - e.start) / 864e5);
    return n > 1 ? `${fmtDay(e.start)} bis ${fmtDay(addDays(e.end, -1))} · ganztags` : `${fmtDay(e.start)} · ganztags`;
  };
  /* Farbe eines Termins: die elf Google-Farben. Ohne eigene Farbe zeigt Google die Farbe des Kalenders. */
  /* Über den Claude-Connector lässt sich eine Farbe nicht zurücksetzen, mit Google direkt schon */
  const canClearColor = () => !!state.cal && state.cal.kind !== 'claude';
  function colorRow(id, cur, calId, opts = {}) {
    const has = !!(cur && COLOR[cur]);
    const calName = calColorName(calHex(calId));
    const clear = opts.clear !== false && canClearColor();
    const calSw = clear ? `<label class="calsw" style="--c:${calHex(calId)}" title="Kalenderfarbe (${esc(calName)})"><input type="radio" name="${id}" value=""${has ? '' : ' checked'} aria-label="Kalenderfarbe ${esc(calName)}"></label>` : '';
    const note = has ? esc(COLOR[cur].name) : clear ? `Kalenderfarbe (${esc(calName)})` : `Noch keine eigene Farbe, in Google gilt die Kalenderfarbe (${esc(calName)}).`;
    return `<div class="field colrow"><span class="lbl" id="${id}L">Farbe</span>
      <div class="swatches${clear ? ' with-cal' : ''}" role="radiogroup" aria-labelledby="${id}L">${calSw}${COLORS.map(([cid, name, h]) => `<label style="--c:${h}" title="${name}"><input type="radio" name="${id}" value="${cid}"${cid === cur ? ' checked' : ''} aria-label="${name}"></label>`).join('')}</div>
      <p class="note" id="${id}N">${note}</p></div>`;
  }
  const readColor = (s, id) => { const c = s.querySelector(`input[name="${id}"]:checked`); return c ? c.value : ''; };
  function bindColor(s, id, onPick) {
    $$(`input[name="${id}"]`, s).forEach(r => r.onchange = () => {
      if (!r.checked) return;
      const n = $('#' + id + 'N', s); if (n) n.textContent = r.value ? COLOR[r.value].name : r.closest('label').title;
      if (onPick) onPick(r.value);
    });
  }
  /* Info-Feld: mehrzeiliger Text zum Termin, Links darin sind darunter klickbar */
  const hostOf = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return u; } };
  const linksHtml = info => { const l = C.infoLinks(info); return `<p class="ilinks"${l.length ? '' : ' hidden'}>${l.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(hostOf(u))}</a>`).join('')}</p>`; };
  const infoField = (id, val, ph) => `<div class="field info"><label for="${id}">Info</label><textarea id="${id}" rows="2" maxlength="4000" placeholder="${esc(ph || 'optional, z. B. Raum, Zugangscode oder Link')}">${esc(val)}</textarea>${linksHtml(val)}</div>`;
  function bindInfo(s, id) {
    const ta = $('#' + id, s);
    if (!ta) return;
    const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.min(220, ta.scrollHeight + 2) + 'px'; };
    ta.addEventListener('input', fit);
    ta.addEventListener('change', () => { const p = ta.parentElement.querySelector('.ilinks'); if (p) p.outerHTML = linksHtml(ta.value); });
    requestAnimationFrame(fit);
  }
  const linkify = t => esc(t).replace(/\bhttps?:\/\/[^\s<>"')\]]+/gi, u => { const c = u.replace(/[.,;:!?]+$/, ''); return `<a href="${c}" target="_blank" rel="noopener noreferrer">${c}</a>${u.slice(c.length)}`; });
  const setOpt = (sel, v) => { if (!sel) return; if (![...sel.options].some(o => Number(o.value) === v)) { const o = document.createElement('option'); o.value = v; o.textContent = v ? fmtDur(v) : 'keine'; sel.appendChild(o); } sel.value = String(v); };

  /* Wiederholen: Auswahl, Wochentage, Ende. read() liefert die Regel oder null. */
  const FREQ_OPTS = [['', 'Nie'], ['daily', 'Täglich'], ['weekly', 'Wöchentlich'], ['biweekly', 'Alle 2 Wochen'], ['monthly', 'Monatlich'], ['yearly', 'Jährlich']];
  function repeatUI(p) {
    const st = { freq: '', days: null, touched: false, end: 'never', until: '', count: 10 };
    let getStart = () => new Date();
    let host = null;
    const weekly = () => st.freq === 'weekly' || st.freq === 'biweekly';
    const read = () => {
      if (!st.freq) return null;
      const s = getStart();
      return C.normRule({
        freq: weekly() ? 'weekly' : st.freq, interval: st.freq === 'biweekly' ? 2 : 1,
        days: weekly() ? (st.days && st.days.length ? st.days : [C.wd(s)]) : [],
        until: st.end === 'until' && st.until ? st.until : null, count: st.end === 'count' ? st.count : null
      }, s);
    };
    const html = () => `<div class="rep">
      <div class="rep-row"><label for="${p}Freq">${ICON.repeat}<span>Wiederholen</span></label>
        <select id="${p}Freq">${FREQ_OPTS.map(([v, l]) => `<option value="${v}"${v === st.freq ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="rep-more" id="${p}More" hidden>
        <div class="days small" id="${p}Days" role="group" aria-label="Wochentage">${C.WD_SHORT.map((d, i) => `<label><input type="checkbox" data-rday="${i}"><span>${d}</span></label>`).join('')}</div>
        <div class="rep-end"><select id="${p}End" aria-label="Ende der Serie"><option value="never">Ohne Ende</option><option value="until">Endet am</option><option value="count">Endet nach</option></select>
          <input type="date" id="${p}Until" aria-label="Letzter Tag der Serie" hidden>
          <span class="rep-count" id="${p}CountWrap" hidden><input type="number" id="${p}Count" min="1" max="730" inputmode="numeric" aria-label="Anzahl Termine"><span>Terminen</span></span></div>
        <p class="note" id="${p}Desc"></p>
      </div></div>`;
    const q = id => host && host.querySelector('#' + p + id);
    function refresh() {
      if (!host || !q('Freq')) return;
      const start = getStart();
      if (!st.touched || !st.days || !st.days.length) st.days = [C.wd(start)];
      q('More').hidden = !st.freq;
      q('Days').hidden = !weekly();
      $$('[data-rday]', host).forEach(cb => { cb.checked = st.days.includes(+cb.dataset.rday); });
      q('End').value = st.end;
      q('Until').hidden = st.end !== 'until';
      q('CountWrap').hidden = st.end !== 'count';
      if (st.end === 'until' && !st.until) st.until = dayKey(addDays(start, 90));
      q('Until').value = st.until; q('Until').min = dayKey(start);
      q('Count').value = st.count;
      const r = read();
      let txt = r ? C.describeRule(r, C.alignStart(r, start)) : '';
      if (r) { const f = C.alignStart(r, start); if (dayKey(f) !== dayKey(start)) txt = txt.replace(/\.?$/, '.') + ` Beginnt am ${fmtDay(f)}`; }
      q('Desc').textContent = txt ? txt.replace(/\.?$/, '.') : '';
    }
    function bind(s, startFn) {
      host = s; getStart = startFn;
      q('Freq').onchange = () => { st.freq = q('Freq').value; refresh(); };
      $$('[data-rday]', s).forEach(cb => cb.onchange = () => {
        const d = +cb.dataset.rday;
        const set = new Set(st.days || []);
        if (cb.checked) set.add(d); else if (set.size > 1) set.delete(d); else cb.checked = true;
        st.days = Array.from(set).sort((a, b) => a - b); st.touched = true; refresh();
      });
      q('End').onchange = () => { st.end = q('End').value; refresh(); };
      q('Until').onchange = () => { st.until = q('Until').value; refresh(); };
      q('Count').oninput = () => { const n = Math.round(Number(q('Count').value)); if (n >= 1 && n <= 730) { st.count = n; refresh(); } };
      refresh();
    }
    return { html, bind, read, refresh };
  }

  /* Fahrzeit schätzen: Start und Ziel eingeben, Claude schätzt ohne Karte und rundet auf 5 Minuten auf */
  const SAMPLE_ERR = {
    not_granted: 'Claude darf hier nicht schätzen.', sampling_disabled: 'Claude ist für dieses Konto hier nicht verfügbar.',
    rate_limited: 'Claude ist gerade ausgelastet. Versuch es gleich nochmal.', invalid_json: 'Claudes Antwort war unklar. Versuch es nochmal.',
    refused: 'Claude wollte das nicht schätzen.',
    osm_offline: 'OpenStreetMap ist gerade nicht erreichbar. Versuch es später oder trag die Minuten selbst ein.',
    osm_busy: 'OpenStreetMap ist gerade ausgelastet. Versuch es in einer Minute nochmal.',
    osm_failed: 'Die Berechnung hat nicht geklappt. Versuch es nochmal oder trag die Minuten selbst ein.'
  };
  /* Fahrzeit: in Claude schätzt Claude. Ohne Claude (eigene Web-App) rechnet Modular mit OpenStreetMap:
     Ortssuche über Nominatim, Straßenroute über den OSRM-Server. Beide wollen höchstens eine Anfrage pro Sekunde,
     deshalb merkt sich Modular gefundene Orte. */
  const canRoute = () => state.mode !== 'claude' && typeof fetch === 'function';
  const travelBy = () => state.sample ? 'claude' : canRoute() ? 'osm' : '';
  const geoMem = (() => { const m = ls.get('modular.geo', {}); return m && typeof m === 'object' ? m : {}; })();
  const geoMiss = new Set();
  let lastGeo = 0;
  async function geocode(q, near) {
    const k = fold(q).replace(/\s+/g, ' ').trim();
    if (geoMem[k]) return geoMem[k];
    if (geoMiss.has(k)) return null;
    const wait = lastGeo + 1100 - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastGeo = Date.now();
    const p = new URLSearchParams({ q, format: 'jsonv2', limit: '1', 'accept-language': 'de' });
    if (near) p.set('viewbox', [near.lon - 1.2, near.lat + 0.8, near.lon + 1.2, near.lat - 0.8].map(x => x.toFixed(3)).join(','));
    let r;
    try { r = await fetch('https://nominatim.openstreetmap.org/search?' + p, { headers: { Accept: 'application/json' } }); } catch { throw { code: 'osm_offline' }; }
    if (r.status === 429) throw { code: 'osm_busy' };
    if (!r.ok) throw { code: 'osm_failed' };
    const j = await r.json().catch(() => null);
    const f = Array.isArray(j) && j[0];
    const hit = f && isFinite(f.lat) && isFinite(f.lon) ? { lat: Number(f.lat), lon: Number(f.lon), name: String(f.name || String(f.display_name || '').split(',')[0] || q).slice(0, 60) } : null;
    if (!hit) { geoMiss.add(k); return null; }
    geoMem[k] = hit;
    const keys = Object.keys(geoMem);
    if (keys.length > 60) delete geoMem[keys[0]];
    ls.set('modular.geo', geoMem);
    return hit;
  }
  async function routeOSM(from, to, mode) {
    const a = await geocode(from);
    if (!a) return { minutes: null, raw: null, summary: `„${from}“ habe ich nicht gefunden. Schreib den Ort genauer, zum Beispiel mit Stadt.`, known: false };
    const b = await geocode(to, a);
    if (!b) return { minutes: null, raw: null, summary: `„${to}“ habe ich nicht gefunden. Schreib das Ziel genauer, zum Beispiel mit Straße oder Stadt.`, known: false };
    const straightKm = C.distKm(a, b);
    let roadKm = null, carMin = null;
    if (straightKm > 0.3 && straightKm < 1500) {
      try {
        const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${a.lon.toFixed(5)},${a.lat.toFixed(5)};${b.lon.toFixed(5)},${b.lat.toFixed(5)}?overview=false&alternatives=false&steps=false`);
        const j = r.ok ? await r.json().catch(() => null) : null;
        const rt = j && j.code === 'Ok' && j.routes && j.routes[0];
        if (rt) { roadKm = rt.distance / 1000; carMin = rt.duration / 60; }
      } catch { /* ohne Route rechnet Modular mit der Luftlinie */ }
    }
    return C.travelFromRoute({ straightKm, roadKm, carMin, from: a.name, to: b.name }, mode);
  }
  async function estimateTravel(from, to, mode) {
    if (state.sample) {
      const data = await state.sample.json(C.buildTravelPrompt(from, to, mode), { modelTier: 'default' });
      return C.normalizeTravel(data);
    }
    if (canRoute()) return routeOSM(from, to, mode);
    throw { code: 'not_granted' };
  }
  function travelUI(p, opts) {
    const available = () => !!travelBy();
    const mem = { open: false, out: '', from: null, to: '' };
    const osm = () => travelBy() === 'osm';
    const html = () => available() ? `<details class="est" id="${p}Est"${mem.open ? ' open' : ''}>
        <summary>${ICON.route}<span>${esc(osm() ? (opts.label || 'Fahrzeit schätzen lassen').replace(/schätzen lassen$/, 'berechnen lassen') : (opts.label || 'Fahrzeit von Claude schätzen lassen'))}</span></summary>
        <div class="est-grid">
          <input id="${p}From" maxlength="120" placeholder="Start, z. B. Köngen" value="${esc(mem.from != null ? mem.from : state.settings.travelFrom || '')}" aria-label="Start">
          <input id="${p}To" maxlength="120" placeholder="Ziel, z. B. HdM Stuttgart" value="${esc(mem.to)}" aria-label="Ziel">
          <select id="${p}Mode" aria-label="Verkehrsmittel">${Object.entries(C.MODES).map(([k, l]) => `<option value="${k}"${k === (state.settings.travelMode || 'transit') ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <button class="btn small" type="button" id="${p}Go">${osm() ? 'Berechnen' : 'Schätzen'}</button>
        </div>
        <p class="note" id="${p}Out" aria-live="polite">${esc(mem.out || (osm() ? 'Aus der Strecke bei OpenStreetMap berechnet und auf 5 Minuten aufgerundet. Bus und Bahn sind nur grob geschätzt.' : 'Ohne Karte: Claude schätzt aus Erfahrung und rundet auf 5 Minuten auf.'))}</p>
        ${osm() ? '<p class="note osmc">Kartendaten <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap-Mitwirkende</a></p>' : ''}
      </details>` : '';
    function bind(s) {
      const d = s.querySelector('#' + p + 'Est');
      if (!d) return;
      const q = id => s.querySelector('#' + p + id);
      const fillTo = () => { if (!q('To').value.trim() && opts.to) q('To').value = opts.to() || ''; };
      d.addEventListener('toggle', () => { mem.open = d.open; if (d.open && !mem.out) { fillTo(); (q('From').value ? q('To') : q('From')).focus(); } });
      const say = t => { mem.out = t; q('Out').textContent = t; };
      const go = async () => {
        fillTo();
        const from = q('From').value.trim(), to = q('To').value.trim(), mode = q('Mode').value;
        mem.from = from; mem.to = to;
        if (!from || !to) { (from ? q('To') : q('From')).focus(); say('Gib Start und Ziel ein.'); return; }
        const btn = q('Go');
        const by = travelBy();
        btn.disabled = true; btn.classList.add('busy'); btn.textContent = by === 'osm' ? 'Rechnet …' : 'Schätzt …';
        say(by === 'osm' ? `Suche ${from} und ${to} bei OpenStreetMap …` : `Claude schätzt ${C.MODES[mode]} von ${from} nach ${to} …`);
        try {
          const r = await estimateTravel(from, to, mode);
          if (!r.minutes) { say(r.summary ? `Keine Schätzung: ${r.summary}` : 'Die Strecke ist unbekannt. Trag die Minuten selbst ein.'); return; }
          const exact = r.raw && r.raw !== r.minutes ? ` (geschätzt ${r.raw} min, aufgerundet)` : '';
          say(`Etwa ${fmtDur(r.minutes)} ${C.MODES[mode]}${exact}. ${r.summary || ''}${r.known ? '' : ' Unsicher, bitte prüfen.'}`.trim());
          state.settings.travelFrom = from; state.settings.travelMode = mode; saveSettings();
          opts.onResult(r.minutes, r);
        } catch (e) {
          const code = (e && e.code) || '';
          if (code === 'not_granted' || code === 'sampling_disabled') state.sample = null;
          if (code !== 'cancelled') say(SAMPLE_ERR[code] || 'Schätzen hat nicht geklappt. Versuch es nochmal oder trag die Minuten selbst ein.');
        } finally { const b2 = $('#' + p + 'Go'); if (b2) { b2.disabled = false; b2.classList.remove('busy'); b2.textContent = osm() ? 'Berechnen' : 'Schätzen'; } }
      };
      q('Go').onclick = go;
      [q('From'), q('To')].forEach(i => i.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } });
    }
    return { html, bind };
  }

  /* ---------- Termin eines Bausteins (oder eigener Modular-Termin) ---------- */
  function openEventSheet(e) {
    if (e.pending) return;
    if (!e.meta) return openForeignSheet(e);
    const members = membersOf(e);
    const g = analyze(members);
    if (g.orphan) return openOrphanSheet(g);
    const main = g.main;
    const tpl = tplById(main.meta.tpl);
    const pieces = [...g.befores, main, ...g.afters];
    const j = main.meta.j || '';
    const series = !!main.series;
    const cal = calById(main.calId);
    const w = {
      title: main.title, loc: main.location || '', allDay: main.allDay, date: dayKey(main.start), time: main.allDay ? '09:00' : fmtTime(main.start),
      dur: main.allDay ? (tpl && !tpl.allDay ? tpl.minutes : 60) : minsOf(main.start, main.end), endDate: main.allDay ? lastDay(main) : dayKey(main.start),
      buf: {}, addB: 0, addA: 0, scope: 'this', confirmDel: false, ruleText: '', info: main.info || '', colorId: main.colorId || ''
    };
    const rep = repeatUI('r');
    /* Geschätzte Fahrzeit: vorhandene Fahrten anpassen, sonst Hin- und Rückfahrt neu anlegen */
    const setTravel = m => {
      sync();
      if (g.befores.length) w.buf[g.befores[0].key] = m; else if (!j.includes('b')) w.addB = m;
      if (g.afters.length) w.buf[g.afters[0].key] = m; else if (!j.includes('a')) w.addA = m;
      refreshOpenSheet();
      toast(`Fahrt auf ${fmtDur(m)} gesetzt. Speichern nicht vergessen.`);
    };
    const trv = travelUI('et', { to: () => (w.loc || '').trim() || main.title, onResult: setTravel });
    const bufMin = p => w.buf[p.key] != null ? w.buf[p.key] : minsOf(p.start, p.end);
    const travelOf = side => {
      const list = side === 'b' ? g.befores : g.afters;
      if (list.length) return list.map(p => ({ title: p.title, minutes: bufMin(p), colorId: p.colorId || '8' }));
      const add = side === 'b' ? w.addB : w.addA;
      if (add) return [{ title: side === 'b' ? 'Hinfahrt' : 'Rückfahrt', minutes: add, colorId: '8' }];
      if (j.includes(side)) { const own = side === 'b' ? main.meta.b : main.meta.a; if (own != null) return own ? [{ title: side === 'b' ? 'Hinfahrt' : 'Rückfahrt', minutes: own, colorId: '8' }] : []; return tpl ? (side === 'b' ? tpl.before : tpl.after) : []; }
      return [];
    };
    function sync() {
      const s = $('#sheet');
      const v = id => { const el = $('#' + id, s); return el ? el.value : null; };
      if (v('fTitle') != null) w.title = v('fTitle');
      if (v('fLoc') != null) w.loc = v('fLoc');
      if (v('fInfo') != null) w.info = v('fInfo');
      const ad = $('#fAll', s); if (ad) w.allDay = ad.checked;
      if (v('fDate')) w.date = v('fDate');
      if (v('fTime')) w.time = v('fTime');
      if (v('fDur')) w.dur = Number(v('fDur'));
      if (v('fEnd')) w.endDate = v('fEnd');
      $$('[data-buf]', s).forEach(i => { const n = Math.round(Number(i.value)); if (n >= 5 && n <= 600) w.buf[i.dataset.buf] = n; });
      $$('[data-newbuf]', s).forEach(i => { const n = Math.round(Number(i.value)); if (n >= 5 && n <= 600) { if (i.dataset.newbuf === 'b') w.addB = n; else w.addA = n; } });
      const sc = s.querySelector('input[name=scope]:checked'); if (sc) w.scope = sc.value;
    }
    const startAt = () => w.allDay ? fromKey(w.date) : C.at(fromKey(w.date), w.time || '09:00');
    const row = p => {
      const isMain = p === main, c = evHex(p), m = isMain ? minsOf(p.start, p.end) : bufMin(p);
      return `<li><span class="k${isMain ? '' : ' b'}" style="--c:${c}"></span>
        <div><b>${esc(p.title)}</b><div class="t">${fmtTime(p.start)} bis ${fmtTime(p.end)}</div></div>
        ${isMain ? `<span class="t">${fmtDur(m)}</span>` : `<div class="bufctl"><label class="t">Minuten <input type="number" min="5" max="600" step="5" inputmode="numeric" data-buf="${esc(p.key)}" value="${m}" aria-label="Dauer ${esc(p.title)} in Minuten"></label>
          <button class="icon" type="button" data-rmbuf="${esc(p.key)}" aria-label="${esc(p.title)} entfernen">${ICON.trash}</button></div>`}</li>`;
    };
    const newRow = side => `<li class="newbuf"><span class="k b" style="--c:${hex('8')}"></span><div><b>${side === 'b' ? 'Hinfahrt' : 'Rückfahrt'}</b><div class="t">kommt beim Speichern dazu</div></div>
      <div class="bufctl"><label class="t">Minuten <input type="number" min="5" max="600" step="5" inputmode="numeric" data-newbuf="${side}" value="${side === 'b' ? w.addB : w.addA}" aria-label="${side === 'b' ? 'Hinfahrt' : 'Rückfahrt'} in Minuten"></label>
      <button class="icon" type="button" data-dropnew="${side}" aria-label="${side === 'b' ? 'Hinfahrt' : 'Rückfahrt'} doch nicht">${ICON.trash}</button></div></li>`;
    const addBtn = side => `<li class="addbuf"><button class="linkbtn" type="button" data-addbuf="${side}">${ICON.plus}<span>${side === 'b' ? 'Hinfahrt hinzufügen' : 'Rückfahrt hinzufügen'}</span></button></li>`;
    const joinRow = side => `<li class="joined"><span class="k b" style="--c:${hex('8')}"></span><div><b>${side === 'b' ? 'Keine Hinfahrt' : 'Keine Rückfahrt'}</b><div class="t">${side === 'b' ? 'Du bist vom Termin davor schon dort' : 'Du bleibst für den nächsten Termin dort'}</div></div><span></span></li>`;
    const timeline = () => {
      const top = j.includes('b') ? joinRow('b') : g.befores.length ? '' : w.addB ? newRow('b') : addBtn('b');
      const bottom = j.includes('a') ? joinRow('a') : g.afters.length ? '' : w.addA ? newRow('a') : addBtn('a');
      return top + pieces.map(row).join('') + bottom;
    };
    const sub = () => fmtSpan(main) + (!main.allDay && pieces.length > 1 ? ` · mit Fahrt ${fmtTime(pieces[0].start)} bis ${fmtTime(pieces[pieces.length - 1].end)}` : '');
    const html = () => `${head(main.title, sub())}
      ${g.misaligned ? `<div class="callout"><p>Die Fahrten passen nicht mehr zu diesem Termin.</p><button class="btn small" type="button" id="fix">Anpassen</button></div>` : ''}
      ${series ? `<div class="callout soft serie"><p>${ICON.repeat}<span><b id="serDesc">${esc(w.ruleText || 'Teil einer Serie')}</b><br><small>Das Ende einer Serie änderst du in Google Kalender.</small></span></p>
        <div class="scope" role="radiogroup" aria-label="Änderungen gelten für"><label><input type="radio" name="scope" value="this"${w.scope === 'this' ? ' checked' : ''}><span>Nur dieser Termin</span></label><label><input type="radio" name="scope" value="all"${w.scope === 'all' ? ' checked' : ''}><span>Alle Termine der Serie</span></label></div></div>` : ''}
      ${main.allDay || w.allDay ? '' : `<section><ul class="timeline">${timeline()}</ul>
        ${pieces.length > 1 || j ? '<p class="note">Verschiebst du den Termin, wandern die Fahrten mit. Liegt ein Termin am selben Ort direkt davor oder danach, legt Modular die Fahrten zusammen.</p>' : ''}
        ${trv.html()}</section>`}
      <section>
        <div class="grid2">
          <div class="field"><label for="fTitle">Titel</label><input id="fTitle" value="${esc(w.title)}" maxlength="120"></div>
          <div class="field"><label for="fLoc">Ort</label><input id="fLoc" value="${esc(w.loc)}" maxlength="200" placeholder="optional"></div>
        </div>
        ${colorRow('fCol', w.colorId, main.calId)}
        ${infoField('fInfo', w.info)}
        <label class="switch"><input type="checkbox" id="fAll"${w.allDay ? ' checked' : ''}><span>Ganztags${w.allDay ? '' : ', Fahrten fallen dann weg'}</span></label>
        ${w.allDay ? `<div class="grid2">
          <div class="field"><label for="fDate">Von</label><input id="fDate" type="date" value="${w.date}"></div>
          <div class="field"><label for="fEnd">Bis</label><input id="fEnd" type="date" value="${w.endDate < w.date ? w.date : w.endDate}" min="${w.date}"></div></div>`
        : `<div class="grid3">
          <div class="field"><label for="fDate">Datum</label><input id="fDate" type="date" value="${w.date}"></div>
          <div class="field"><label for="fTime">Beginn</label><input id="fTime" type="time" step="300" value="${w.time}"></div>
          <div class="field"><label for="fDur">Dauer</label><select id="fDur">${optList(MAIN_DUR, w.dur, fmtDur)}</select></div>
        </div>`}
        ${series ? '' : rep.html()}
      </section>
      <section><h4>Kopieren</h4>
        <div class="inline"><input type="date" id="cDate" value="${dayKey(addDays(main.start, 1))}" aria-label="Kopieren auf diesen Tag"><button class="btn small ghost" type="button" id="cGo">Auf diesen Tag kopieren</button></div>
        <p class="note" style="margin-top:0">${main.allDay ? 'Gleiche Dauer in Tagen.' : 'Gleiche Uhrzeit und Dauer, die Fahrten kommen mit.'}</p></section>
      <div class="foot">
        ${w.confirmDel && series ? `<span class="ask">Was löschen?</span><button class="btn danger" type="button" id="delOne">Nur diesen Termin</button><button class="btn danger" type="button" id="delAll">Ganze Serie</button><span class="spacer"></span><button class="btn ghost" type="button" id="delNo">Abbrechen</button>`
        : `<button class="btn danger" type="button" id="del">Löschen</button>
        <span class="spacer"></span>
        ${main.link ? `<a class="btn ghost" href="${esc(main.link)}" target="_blank" rel="noopener">In Google öffnen</a>` : ''}
        <button class="btn accent" type="button" id="save">Speichern</button>`}
      </div>`;
    openSheet('event', html, s => {
      if (series && !w.ruleText) getMaster(main.calId, main.series.id).then(m => {
        w.ruleText = m.rule ? C.describeRule(m.rule, m.start) : 'Teil einer Serie';
        const el = $('#serDesc'); if (el && state.sheetKind === 'event') el.textContent = w.ruleText;
      }).catch(() => { });
      const fix = $('#fix', s);
      if (fix) fix.onclick = () => { closeSheet(); commit(finalize({ ...newPlan(), updates: g.expected.filter(p => +p.ev.start !== +p.start || +p.ev.end !== +p.end).map(p => ({ ev: p.ev, patch: { start: p.start, end: p.end } })) }), 'Fahrten angepasst'); };
      if (!series) rep.bind(s, () => { sync(); return startAt(); });
      trv.bind(s);
      bindInfo(s, 'fInfo');
      bindColor(s, 'fCol', v => { w.colorId = v; });
      $('#fAll', s).onchange = () => { sync(); if (w.allDay && w.endDate < w.date) w.endDate = w.date; refreshOpenSheet(); };
      const fd = $('#fDate', s); if (fd) fd.onchange = () => { sync(); if (w.allDay && w.endDate < w.date) { w.endDate = w.date; const fe = $('#fEnd', s); if (fe) { fe.value = w.date; fe.min = w.date; } } rep.refresh(); };
      $$('[data-addbuf]', s).forEach(b => b.onclick = () => { sync(); if (b.dataset.addbuf === 'b') w.addB = 30; else w.addA = 30; refreshOpenSheet(); const i = $(`[data-newbuf="${b.dataset.addbuf}"]`); if (i) i.focus(); });
      $$('[data-dropnew]', s).forEach(b => b.onclick = () => { sync(); if (b.dataset.dropnew === 'b') w.addB = 0; else w.addA = 0; refreshOpenSheet(); });
      const del = $('#del', s);
      if (del) del.onclick = () => {
        if (series) { sync(); w.confirmDel = true; refreshOpenSheet(); return; }
        closeSheet(); deleteEvents(members, pieces.length > 1 ? `${main.title} und Fahrten gelöscht` : `${main.title} gelöscht`);
      };
      const d1 = $('#delOne', s); if (d1) d1.onclick = () => { closeSheet(); deleteEvents(members, `${main.title} gelöscht (nur dieser Termin der Serie)`); };
      const da = $('#delAll', s); if (da) da.onclick = () => { closeSheet(); deleteSeries(main); };
      const dn = $('#delNo', s); if (dn) dn.onclick = () => { w.confirmDel = false; refreshOpenSheet(); };
      $('#cGo', s).onclick = () => {
        sync();
        const d = $('#cDate', s).value;
        if (!d) { toast('Wähle einen Tag.', { warn: true }); return; }
        const start = main.allDay ? fromKey(d) : C.at(fromKey(d), fmtTime(main.start));
        closeSheet();
        const v = state.fc.view;
        if (start < v.activeStart || start >= v.activeEnd) state.fc.gotoDate(start);
        placeItems([{ tpl, title: tpl && main.title === tpl.name ? undefined : main.title, start, minutes: minsOf(main.start, main.end), allDay: main.allDay, days: Math.round((main.end - main.start) / 864e5),
          colorId: main.colorId, location: main.location, before: travelOf('b'), after: travelOf('a'), info: main.info || '' }], `${main.title} auf ${fmtDay(start)} kopiert`);
      };
      $$('[data-rmbuf]', s).forEach(b => b.onclick = () => {
        const ev = state.byKey.get(b.dataset.rmbuf);
        if (!ev) return;
        closeSheet();
        /* Ohne Baustein merkt sich der Termin, dass diese Seite keine Fahrt mehr hat */
        const plan = { ...newPlan(), deletes: [{ ev }] };
        const side = ev.meta.role === 'before' ? 'b' : 'a';
        const rest = (side === 'b' ? g.befores : g.afters).filter(x => x !== ev);
        const own = ownTravel(tpl, side, rest.map(x => ({ minutes: minsOf(x.start, x.end) })));
        const cur = side === 'b' ? main.meta.b : main.meta.a;
        if (own !== cur || (tpl && !rest.length)) plan.updates.push({ ev: main, patch: { description: withMeta(main.raw.description, { [side]: tpl && !rest.length ? 0 : own }) } });
        commit(plan, `${ev.title} entfernt` + onlyThis(main));
      });
      const save = $('#save', s);
      if (save) save.onclick = () => saveEvent();
    });

    function saveEvent() {
      const s = $('#sheet');
      sync();
      if (!w.date || (!w.allDay && (!w.time || !w.dur))) { toast('Bitte Datum, Beginn und Dauer ausfüllen.', { warn: true }); return; }
      if (w.allDay && w.endDate < w.date) { toast('Das Ende liegt vor dem Beginn.', { warn: true }); return; }
      const ns = startAt();
      const title = w.title.trim() || main.title;
      const loc = w.loc.trim();
      const before = travelOf('b'), after = travelOf('a');
      const newRule = series ? null : rep.read();
      const days = w.allDay ? daysBetween(w.date, w.endDate) + 1 : undefined;
      const info = w.info.trim(), infoChanged = info !== (main.info || '');
      const colorId = w.colorId !== (main.colorId || '') ? w.colorId : undefined;
      /* Beschreibung mit neuen Fahrtminuten und neuer Info, nur wenn sich etwas ändert */
      const descFor = (b, a) => {
        const cur = (main.raw && main.raw.description) || '';
        let d = b !== main.meta.b || a !== main.meta.a ? withMeta(cur, { b, a }) : cur;
        if (infoChanged) d = C.withInfo(d, info);
        return d !== cur ? d : undefined;
      };
      /* Alle Termine der Serie: Uhrzeit, Dauer, Titel und Ort */
      if (series && w.scope === 'all') {
        if (w.allDay !== main.allDay) { toast('Ganztags lässt sich nur für einzelne Termine umstellen.', { warn: true }); return; }
        if (w.date !== dayKey(main.start) || (w.allDay && w.endDate !== lastDay(main))) { toast('Für alle Termine der Serie gehen Uhrzeit, Dauer, Titel und Ort. Den Tag änderst du für einen einzelnen Termin.', { warn: true }); return; }
        if (w.addB || w.addA) { toast('Neue Fahrten kommen nur zu einem einzelnen Termin dazu.', { warn: true }); return; }
        const lay = w.allDay ? [{ role: 'main', ev: main, start: ns, end: addDays(fromKey(w.endDate), 1) }]
          : layout(ns, w.dur, g.befores.map(b => ({ ev: b, minutes: bufMin(b) })), g.afters.map(a => ({ ev: a, minutes: bufMin(a) })));
        if (!w.allDay) lay.forEach(p => { if (p.role === 'main') p.ev = main; });
        const changes = lay.filter(p => p.ev && p.ev.series).map(p => {
          const ch = { ev: p.ev };
          if (+p.start !== +p.ev.start) ch.start = p.start;
          if (+p.end !== +p.ev.end) ch.end = p.end;
          if (p.role === 'main') {
            if (title !== main.title) ch.summary = title;
            if (loc !== (main.location || '')) ch.location = loc;
            const d = descFor(ownTravel(tpl, 'b', before), ownTravel(tpl, 'a', after));
            if (d !== undefined) ch.description = d;
            if (colorId !== undefined) ch.colorId = colorId;
          }
          return ch;
        });
        closeSheet();
        updateSeriesAll(changes, `Alle Termine von „${title}“ geändert`);
        return;
      }
      /* Ganztags umstellen oder zur Serie machen: neu anlegen */
      if (w.allDay !== main.allDay || newRule) {
        const plan = newPlan();
        members.forEach(m => plan.deletes.push({ ev: m }));
        addGroup(plan, cal, { tpl, title: tpl && title === tpl.name ? undefined : title, start: ns, minutes: w.dur, allDay: w.allDay, days, location: loc, colorId: w.colorId, before, after, repeat: newRule, info });
        closeSheet();
        commit(finalize(plan), newRule ? `${title} als Serie gespeichert` : w.allDay ? `${title} ist jetzt ganztags` : `${title} hat jetzt eine Uhrzeit`);
        return;
      }
      const plan = newPlan();
      const mainPatch = {};
      if (title !== main.title) mainPatch.summary = title;
      if (loc !== (main.location || '')) mainPatch.location = loc;
      if (main.allDay) {
        const ne = addDays(fromKey(w.endDate), 1);
        if (+ns !== +main.start || +ne !== +main.end) Object.assign(mainPatch, { start: ns, end: ne, allDay: true });
      } else {
        const bl = g.befores.length ? g.befores.map(b => ({ ev: b, minutes: bufMin(b) })) : w.addB ? [{ ev: null, minutes: w.addB, title: 'Hinfahrt' }] : [];
        const al = g.afters.length ? g.afters.map(a => ({ ev: a, minutes: bufMin(a) })) : w.addA ? [{ ev: null, minutes: w.addA, title: 'Rückfahrt' }] : [];
        const lay = layout(ns, w.dur, bl, al);
        lay.forEach(p => {
          if (p.role === 'main') { if (+p.start !== +main.start) mainPatch.start = p.start; if (+p.end !== +main.end) mainPatch.end = p.end; return; }
          if (p.ev) {
            const patch = {};
            if (+p.start !== +p.ev.start) patch.start = p.start;
            if (+p.end !== +p.ev.end) patch.end = p.end;
            if (Object.keys(patch).length) plan.updates.push({ ev: p.ev, patch });
            return;
          }
          const body = { summary: p.title, start: p.start, end: p.end, colorId: '8', location: '', description: tagDesc(tpl ? tpl.name : title, { gid: main.meta.gid, role: p.role, tpl: main.meta.tpl }), reminder: 'none' };
          plan.creates.push({ cal, body, temp: tempFrom(body, cal, { gid: main.meta.gid, role: p.role, tpl: main.meta.tpl }) });
        });
      }
      const d = main.allDay ? descFor(main.meta.b, main.meta.a) : descFor(ownTravel(tpl, 'b', before), ownTravel(tpl, 'a', after));
      if (d !== undefined) mainPatch.description = d;
      if (colorId !== undefined) mainPatch.colorId = colorId;
      if (Object.keys(mainPatch).length) plan.updates.push({ ev: main, patch: mainPatch });
      closeSheet();
      commit(finalize(plan), `${title} gespeichert` + onlyThis(main), { emptyLabel: 'Nichts geändert' });
    }
  }

  /* Klick auf freie Zeit: Baustein oder eigenen Termin dort eintragen, auch ganztags oder als Serie */
  function openQuickAdd(at, opts = {}) {
    const st = { allDay: !!opts.allDay, date: dayKey(at), time: fmtTime(at), end: dayKey(at), q: '' };
    const rep = repeatUI('qr');
    const trv = travelUI('qt', {
      to: () => ($('#qLoc') && $('#qLoc').value.trim()) || ($('#qTitle') && $('#qTitle').value.trim()) || '',
      onResult: m => { setOpt($('#qB'), m); setOpt($('#qA'), m); }
    });
    const pre = opts.tpl || null;
    openSheet('quick', () => `${head(pre ? `${pre.name} eintragen` : 'Was steht an?', '')}
      <div class="qbar">
        <input type="date" id="qDate" value="${st.date}" aria-label="Datum">
        <input type="time" id="qTime" step="300" value="${st.time}" aria-label="Beginn"${st.allDay ? ' hidden' : ''}>
        <span class="qend" id="qEndWrap"${st.allDay ? '' : ' hidden'}><span>bis</span><input type="date" id="qEnd" value="${st.end}" min="${st.date}" aria-label="Letzter Tag"></span>
        <label class="qchk"><input type="checkbox" id="qAll"${st.allDay ? ' checked' : ''}><span>Ganztags</span></label>
      </div>
      ${rep.html()}
      ${state.templates.length ? `<div class="qpick${pre ? ' open' : ''}" id="qPick">
        <button type="button" class="qpick-btn" id="qPickBtn" aria-expanded="${pre ? 'true' : 'false'}" aria-controls="qPickPanel">${ICON.blocks}<span>${pre ? esc(pre.name) : 'Bausteine'}</span><small>${state.templates.length}</small><i aria-hidden="true">${ICON.chev}</i></button>
        <div class="qpick-panel" id="qPickPanel"${pre ? '' : ' hidden'}>
          <input class="qsearch" id="qSearch" type="search" placeholder="Baustein suchen" aria-label="Baustein suchen" autocomplete="off">
          <div class="qgrid">${state.templates.map(t => `<button type="button" class="qa${pre && pre.id === t.id ? ' pre' : ''}" data-qa="${esc(t.id)}"><b>${esc(t.name)}</b><small>${tplDurText(t)}${t.before.length + t.after.length ? ' + Fahrt' : ''}</small>
            <span class="bar" aria-hidden="true">${barHtml(tplSegs(t))}</span></button>`).join('')}</div>
          <p class="note qnone" id="qNone" hidden>Kein Baustein passt. Trag ihn unten als eigenen Termin ein.</p>
        </div></div>` : ''}
      <section class="qownsec"><h4>Eigener Termin</h4>
        <div class="qown"><input id="qTitle" maxlength="120" placeholder="Titel, z. B. Zahnarzt" aria-label="Titel"><select id="qDur" aria-label="Dauer"${st.allDay ? ' hidden' : ''}>${optList(MAIN_DUR, 60, fmtDur)}</select></div>
        <div class="qown2"><input id="qLoc" maxlength="200" placeholder="Ort (optional)" aria-label="Ort">
          <span class="qtravel" id="qTravel"${st.allDay ? ' hidden' : ''}><label>Hinfahrt <select id="qB">${bufOpts(0)}</select></label><label>Rückfahrt <select id="qA">${bufOpts(0)}</select></label></span></div>
        <textarea class="qinfo" id="qInfo" rows="1" maxlength="4000" placeholder="Info (optional), z. B. Raum oder Link" aria-label="Info"></textarea>
        ${colorRow('qCol', '9', targetId(), { clear: false })}
        <div id="qEst"${st.allDay ? ' hidden' : ''}>${trv.html()}</div></section>
      <div class="foot"><span class="hintline">${state.templates.length ? 'Ein Baustein trägt sich mit einem Klick ein.' : ''}</span><span class="spacer"></span><button class="btn accent" type="button" id="qAdd">Eigenen Termin eintragen</button></div>`, s => {
      const day = () => fromKey($('#qDate', s).value || st.date);
      const allDay = () => $('#qAll', s).checked;
      const startAt = () => allDay() ? day() : C.at(day(), $('#qTime', s).value || st.time);
      const days = () => Math.max(1, daysBetween(dayKey(day()), $('#qEnd', s).value || dayKey(day())) + 1);
      const setSub = () => { const p = $('.sheet-head p', s); const txt = fmtDay(day()); if (p) p.textContent = txt; else $('.sheet-head>div', s).insertAdjacentHTML('beforeend', `<p>${esc(txt)}</p>`); };
      setSub();
      rep.bind(s, startAt);
      trv.bind(s);
      bindInfo(s, 'qInfo');
      bindColor(s, 'qCol');
      const qInfo = () => $('#qInfo', s).value.trim();
      $('#qDate', s).onchange = () => { const e = $('#qEnd', s); if (e.value < $('#qDate', s).value) e.value = $('#qDate', s).value; e.min = $('#qDate', s).value; setSub(); rep.refresh(); };
      $('#qTime', s).onchange = () => rep.refresh();
      $('#qAll', s).onchange = () => {
        const on = allDay();
        $('#qTime', s).hidden = on; $('#qEndWrap', s).hidden = !on; $('#qDur', s).hidden = on; $('#qTravel', s).hidden = on; $('#qEst', s).hidden = on;
        rep.refresh();
      };
      /* Bausteine stecken in einem Aufklappmenü mit Suche */
      const qs = $('#qSearch', s), pb = $('#qPickBtn', s), panel = $('#qPickPanel', s);
      const visible = () => $$('[data-qa]', s).filter(b => !b.hidden);
      const setOpen = on => {
        if (!pb) return;
        panel.hidden = !on; pb.setAttribute('aria-expanded', String(on)); $('#qPick', s).classList.toggle('open', on);
        if (on && !isPhone()) qs.focus();
      };
      if (pb) pb.onclick = () => setOpen(panel.hidden);
      if (qs) {
        qs.oninput = () => {
          const q = fold(qs.value.trim());
          $$('[data-qa]', s).forEach(b => { const t = tplById(b.dataset.qa); b.hidden = !!t && !tplMatches(t, q); });
          $('#qNone', s).hidden = visible().length > 0;
        };
        qs.onkeydown = ev => {
          if (ev.key === 'Escape') { ev.stopPropagation(); if (qs.value) { qs.value = ''; qs.oninput(); } else { setOpen(false); pb.focus(); } }
          else if (ev.key === 'Enter') { ev.preventDefault(); const v = visible(); if (v.length && (qs.value.trim() || v.length === 1)) v[0].click(); }
          else if (ev.key === 'ArrowDown') { const v = visible(); if (v.length) { ev.preventDefault(); v[0].focus(); } }
        };
      }
      $$('[data-qa]', s).forEach(b => b.onclick = () => {
        const t = tplById(b.dataset.qa); if (!t) return;
        const st0 = startAt(), ad = allDay() || t.allDay, r = rep.read(), n = allDay() ? days() : t.days;
        const inf = qInfo();
        closeSheet();
        placeTemplate(t, st0, { allDay: ad, repeat: r, days: n, info: inf });
      });
      const own = () => {
        const title = $('#qTitle', s).value.trim();
        if (!title) { $('#qTitle', s).focus(); toast('Gib dem Termin einen Titel.', { warn: true }); return; }
        const ad = allDay(), b = Number($('#qB', s).value) || 0, a = Number($('#qA', s).value) || 0, r = rep.read();
        const spec = { tpl: null, title, start: startAt(), minutes: Number($('#qDur', s).value) || 60, allDay: ad, days: ad ? days() : undefined, location: $('#qLoc', s).value.trim(),
          before: !ad && b ? [{ title: 'Hinfahrt', minutes: b, colorId: '8' }] : [], after: !ad && a ? [{ title: 'Rückfahrt', minutes: a, colorId: '8' }] : [], repeat: r, info: qInfo(), colorId: readColor(s, 'qCol') || '9' };
        closeSheet();
        placeItems([spec], r ? `${title} als Serie eingetragen` : `${title} eingetragen`);
      };
      $('#qAdd', s).onclick = own;
      $('#qTitle', s).onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); own(); } };
      const p = s.querySelector('.qa.pre'); if (p && !isPhone()) p.focus();
    });
  }

  /* Termine, die nicht aus Modular kommen: eigene lassen sich ändern, löschen und mit Fahrten versehen */
  function openForeignSheet(e) {
    if (!e.own) {
      const why = !calById(e.calId) || !calById(e.calId).writable ? 'Dieser Kalender ist nur zum Lesen freigegeben.' : 'Das ist eine Einladung. Ändern kann sie nur, wer eingeladen hat.';
      openSheet('foreign', () => `${head(e.title, fmtSpan(e))}
        <dl class="kv"><dt>Kalender</dt><dd>${esc(e.calName)}</dd>${e.location ? `<dt>Ort</dt><dd>${esc(e.location)}</dd>` : ''}${e.info ? `<dt>Info</dt><dd class="ro-info">${linkify(e.info)}</dd>` : ''}</dl>
        <p class="note">${why} Modular zeigt den Termin, damit du siehst, wo noch Platz ist.</p>
        <div class="foot"><span class="spacer"></span>${e.link ? `<a class="btn ghost" href="${esc(e.link)}" target="_blank" rel="noopener">In Google Kalender öffnen</a>` : ''}<button class="btn" type="button" data-close>Fertig</button></div>`);
      return;
    }
    const series = !!e.series;
    const cal = calById(e.calId);
    const w = {
      title: e.title, loc: e.location || '', allDay: e.allDay, date: dayKey(e.start), time: e.allDay ? '09:00' : fmtTime(e.start),
      dur: e.allDay ? 60 : minsOf(e.start, e.end), endDate: e.allDay ? lastDay(e) : dayKey(e.start), b: 0, a: 0, scope: 'this', confirmDel: false, ruleText: '', info: e.info || '', colorId: e.colorId || ''
    };
    const trv = travelUI('ft', { to: () => (w.loc || '').trim() || e.title, onResult: m => { sync(); w.b = m; w.a = m; setOpt($('#fB'), m); setOpt($('#fA'), m); } });
    function sync() {
      const s = $('#sheet');
      const v = id => { const el = $('#' + id, s); return el ? el.value : null; };
      if (v('fTitle') != null) w.title = v('fTitle');
      if (v('fLoc') != null) w.loc = v('fLoc');
      if (v('fInfo') != null) w.info = v('fInfo');
      const ad = $('#fAll', s); if (ad) w.allDay = ad.checked;
      if (v('fDate')) w.date = v('fDate');
      if (v('fTime')) w.time = v('fTime');
      if (v('fDur')) w.dur = Number(v('fDur'));
      if (v('fEnd')) w.endDate = v('fEnd');
      if (v('fB') != null) w.b = Number(v('fB')) || 0;
      if (v('fA') != null) w.a = Number(v('fA')) || 0;
      const sc = s.querySelector('input[name=scope]:checked'); if (sc) w.scope = sc.value;
    }
    const html = () => `${head(e.title, fmtSpan(e))}
      ${series ? `<div class="callout soft serie"><p>${ICON.repeat}<span><b id="serDesc">${esc(w.ruleText || 'Teil einer Serie')}</b><br><small>Das Ende einer Serie änderst du in Google Kalender.</small></span></p>
        <div class="scope" role="radiogroup" aria-label="Änderungen gelten für"><label><input type="radio" name="scope" value="this"${w.scope === 'this' ? ' checked' : ''}><span>Nur dieser Termin</span></label><label><input type="radio" name="scope" value="all"${w.scope === 'all' ? ' checked' : ''}><span>Alle Termine der Serie</span></label></div></div>` : ''}
      <section>
        <div class="grid2">
          <div class="field"><label for="fTitle">Titel</label><input id="fTitle" value="${esc(w.title)}" maxlength="200"></div>
          <div class="field"><label for="fLoc">Ort</label><input id="fLoc" value="${esc(w.loc)}" maxlength="200" placeholder="optional"></div>
        </div>
        ${colorRow('fCol', w.colorId, e.calId)}
        ${infoField('fInfo', w.info)}
        <label class="switch"><input type="checkbox" id="fAll"${w.allDay ? ' checked' : ''}><span>Ganztags</span></label>
        ${w.allDay ? `<div class="grid2">
          <div class="field"><label for="fDate">Von</label><input id="fDate" type="date" value="${w.date}"></div>
          <div class="field"><label for="fEnd">Bis</label><input id="fEnd" type="date" value="${w.endDate < w.date ? w.date : w.endDate}" min="${w.date}"></div></div>`
        : `<div class="grid3">
          <div class="field"><label for="fDate">Datum</label><input id="fDate" type="date" value="${w.date}"></div>
          <div class="field"><label for="fTime">Beginn</label><input id="fTime" type="time" step="300" value="${w.time}"></div>
          <div class="field"><label for="fDur">Dauer</label><select id="fDur">${optList(MAIN_DUR, w.dur, fmtDur)}</select></div>
        </div>`}
      </section>
      ${w.allDay ? '' : `<section><h4>Fahrt dazu</h4>
        <div class="qtravel wide"><label>Hinfahrt <select id="fB">${bufOpts(w.b)}</select></label><label>Rückfahrt <select id="fA">${bufOpts(w.a)}</select></label></div>
        ${trv.html()}
        <p class="note">Mit Fahrt kümmert sich Modular um den Termin: Verschiebst du ihn, wandern die Fahrten mit.</p></section>`}
      <dl class="kv"><dt>Kalender</dt><dd>${esc(e.calName)}</dd></dl>
      <div class="foot">
        ${w.confirmDel && series ? `<span class="ask">Was löschen?</span><button class="btn danger" type="button" id="delOne">Nur diesen Termin</button><button class="btn danger" type="button" id="delAll">Ganze Serie</button><span class="spacer"></span><button class="btn ghost" type="button" id="delNo">Abbrechen</button>`
        : `<button class="btn danger" type="button" id="del">${w.confirmDel ? 'Wirklich löschen?' : 'Löschen'}</button><span class="spacer"></span>
        ${e.link ? `<a class="btn ghost" href="${esc(e.link)}" target="_blank" rel="noopener">In Google öffnen</a>` : ''}
        <button class="btn accent" type="button" id="save">Speichern</button>`}
      </div>`;
    openSheet('foreign', html, s => {
      if (series && !w.ruleText) getMaster(e.calId, e.series.id).then(m => {
        w.ruleText = m.rule ? C.describeRule(m.rule, m.start) : 'Teil einer Serie';
        const el = $('#serDesc'); if (el && state.sheetKind === 'foreign') el.textContent = w.ruleText;
      }).catch(() => { });
      trv.bind(s);
      bindInfo(s, 'fInfo');
      bindColor(s, 'fCol', v => { w.colorId = v; });
      $('#fAll', s).onchange = () => { sync(); if (w.endDate < w.date) w.endDate = w.date; refreshOpenSheet(); };
      const fd = $('#fDate', s); if (fd) fd.onchange = () => { sync(); const fe = $('#fEnd', s); if (fe && fe.value < fd.value) { fe.value = fd.value; fe.min = fd.value; } };
      const del = $('#del', s);
      if (del) del.onclick = () => {
        sync();
        if (!w.confirmDel) { w.confirmDel = true; refreshOpenSheet(); return; }
        closeSheet(); deleteEvents([e], `${e.title} gelöscht`);
      };
      const d1 = $('#delOne', s); if (d1) d1.onclick = () => { closeSheet(); deleteEvents([e], `${e.title} gelöscht (nur dieser Termin der Serie)`); };
      const da = $('#delAll', s); if (da) da.onclick = () => { closeSheet(); deleteSeries(e); };
      const dn = $('#delNo', s); if (dn) dn.onclick = () => { w.confirmDel = false; refreshOpenSheet(); };
      const sv = $('#save', s); if (sv) sv.onclick = () => saveForeign();
    });

    async function saveForeign() {
      sync();
      if (!w.date || (!w.allDay && (!w.time || !w.dur))) { toast('Bitte Datum, Beginn und Dauer ausfüllen.', { warn: true }); return; }
      if (w.allDay && w.endDate < w.date) { toast('Das Ende liegt vor dem Beginn.', { warn: true }); return; }
      const title = w.title.trim() || e.title, loc = w.loc.trim();
      const ns = w.allDay ? fromKey(w.date) : C.at(fromKey(w.date), w.time);
      const ne = w.allDay ? addDays(fromKey(w.endDate), 1) : addMin(ns, w.dur);
      const b = w.allDay ? 0 : w.b, a = w.allDay ? 0 : w.a;
      const timeChanged = +ns !== +e.start || +ne !== +e.end || w.allDay !== e.allDay;
      const info = w.info.trim(), infoChanged = info !== (e.info || '');
      const raw0 = (e.raw && e.raw.description) || '';
      const colorId = w.colorId !== (e.colorId || '') ? w.colorId : undefined;
      if (series && w.scope === 'all') {
        if (w.allDay !== e.allDay) { toast('Ganztags lässt sich nur für einzelne Termine umstellen.', { warn: true }); return; }
        if (w.date !== dayKey(e.start) || (w.allDay && w.endDate !== lastDay(e))) { toast('Für alle Termine der Serie gehen Uhrzeit, Dauer, Titel und Ort. Den Tag änderst du für einen einzelnen Termin.', { warn: true }); return; }
        const ch = { ev: e };
        if (timeChanged) { ch.start = ns; ch.end = ne; }
        if (title !== e.title) ch.summary = title;
        if (loc !== (e.location || '')) ch.location = loc;
        if (infoChanged) ch.description = C.withInfo(raw0, info);
        if (colorId !== undefined) ch.colorId = colorId;
        closeSheet();
        if (!b && !a) { updateSeriesAll([ch], `Alle Termine von „${title}“ geändert`); return; }
        /* Fahrten für die ganze Serie: Termin bekommt den Marker, Hin- und Rückfahrt werden eigene Serien */
        let m;
        try { m = await getMaster(e.calId, e.series.id); } catch (err) { toast((err && err.message) || 'Serie konnte nicht geladen werden.', { warn: true }); return; }
        if (!m.raw.recurrence || !m.raw.recurrence.length) { toast('Diese Serie lässt sich nicht erweitern.', { warn: true }); return; }
        const gid = rid(8);
        ch.description = C.adoptDesc(infoChanged ? C.withInfo(m.raw.description || '', info) : (m.raw.description || ''), { gid, role: 'main', tpl: '', b: b || null, a: a || null });
        const ok = await updateSeriesAll([ch], null);
        if (!ok) return;
        const plan = newPlan();
        /* Fahrten beginnen bei diesem Termin, vergangene Termine brauchen keine. Mit fester Anzahl muss die Zählung zum Kopf passen. */
        const fromHere = !(m.rule && m.rule.count);
        const ms = fromHere ? ns : new Date(+m.start + (ch.start ? ch.start - e.start : 0));
        const me = new Date(+ms + (ne - ns));
        const add = (role, s0, e0, o) => {
          const body = { summary: role === 'before' ? 'Hinfahrt' : 'Rückfahrt', start: s0, end: e0, colorId: '8', location: '', reminder: 'none', recurrence: m.raw.recurrence.slice(), description: tagDesc(title, { gid, role, tpl: '', o }) };
          plan.creates.push({ cal, body, series: true, temp: tempFrom(body, cal, { gid, role, tpl: '' }) });
        };
        if (b) add('before', addMin(ms, -b), ms, -b);
        if (a) add('after', me, addMin(me, a), minsOf(ms, me));
        commit(plan, `Alle Termine von „${title}“ haben jetzt Fahrten`, { noUndo: true });
        return;
      }
      const plan = newPlan();
      const patch = {};
      if (title !== e.title) patch.summary = title;
      if (loc !== (e.location || '')) patch.location = loc;
      if (timeChanged) Object.assign(patch, { start: ns, end: ne, allDay: w.allDay });
      if (timeChanged && w.allDay === e.allDay && !w.allDay) delete patch.allDay;
      if (infoChanged) patch.description = C.withInfo(raw0, info);
      if (colorId !== undefined) patch.colorId = colorId;
      if (b || a) {
        /* Der Termin wird zu einem Modular-Termin mit Fahrten */
        const gid = rid(8);
        const shown = e.series ? C.occGid(gid, e.series.orig) : gid;
        patch.description = C.adoptDesc(patch.description != null ? patch.description : raw0, { gid, role: 'main', tpl: '', b: b || null, a: a || null });
        const add = (role, s0, e0) => {
          const body = { summary: role === 'before' ? 'Hinfahrt' : 'Rückfahrt', start: s0, end: e0, colorId: '8', location: '', reminder: 'none', description: tagDesc(title, { gid: shown, role, tpl: '' }) };
          plan.creates.push({ cal, body, temp: tempFrom(body, cal, { gid: shown, role, tpl: '' }) });
        };
        if (b) add('before', addMin(ns, -b), ns);
        if (a) add('after', ne, addMin(ne, a));
      }
      if (Object.keys(patch).length) plan.updates.push({ ev: e, patch });
      closeSheet();
      const label = b || a ? `${title} hat jetzt Fahrten` : `${title} gespeichert`;
      commit(b || a ? finalize(plan) : plan, label + onlyThis(e), { emptyLabel: 'Nichts geändert' });
    }
  }

  function openOrphanSheet(g) {
    const list = g.members.sort(byStart);
    openSheet('orphan', () => `${head(list[0].title, `${fmtDay(list[0].start)} · ${fmtTime(list[0].start)} bis ${fmtTime(list[list.length - 1].end)}`)}
      <div class="callout"><p>Der Termin zu dieser Fahrt existiert nicht mehr. Vermutlich wurde er direkt in Google Kalender gelöscht.</p></div>
      <div class="foot"><span class="spacer"></span><button class="btn ghost" type="button" data-close>Behalten</button><button class="btn danger" type="button" id="del">Löschen</button></div>`, s => {
      $('#del', s).onclick = () => { closeSheet(); deleteEvents(list, list.length === 1 ? 'Fahrt gelöscht' : 'Fahrten gelöscht'); };
    });
  }

  const nextOrder = () => Math.max(-1, ...state.templates.map(t => t.order)) + 1;
  function openTemplateSheet(src, asCopy) {
    const isNew = !src || !!asCopy;
    const w = clone(src || { id: 't' + rid(7), name: '', minutes: 60, colorId: '9', location: '', reminder: 'default', before: [], after: [], allDay: false, days: 1, order: Math.max(-1, ...state.templates.map(t => t.order)) + 1 });
    w.allDay = !!w.allDay; w.days = w.days || 1;
    let confirmDel = false;
    /* Geschätzte Fahrzeit füllt die erste Hin- und Rückfahrt oder legt sie an */
    const trv = travelUI('tt', {
      label: 'Fahrzeit für diesen Baustein schätzen lassen',
      to: () => (w.location || '').trim() || w.name,
      onResult: m => {
        tsync();
        if (w.before.length) w.before[0].minutes = m; else w.before.push({ title: 'Hinfahrt', minutes: m, colorId: '8' });
        if (w.after.length) w.after[0].minutes = m; else w.after.push({ title: 'Rückfahrt', minutes: m, colorId: '8' });
        refreshOpenSheet();
      }
    });
    let tsync = () => { };
    const rowHtml = (kind, b, i) => `<div class="row">
        <input value="${esc(b.title)}" data-k="${kind}" data-i="${i}" data-f="title" maxlength="80" aria-label="Bezeichnung">
        <select data-k="${kind}" data-i="${i}" data-f="minutes" aria-label="Dauer">${optList(BUF_DUR, b.minutes, fmtDur)}</select>
        <button class="icon" type="button" data-rm="${kind}" data-i="${i}" aria-label="${esc(b.title)} entfernen">${ICON.minus}</button></div>`;
    const preview = () => {
      if (w.allDay) return `<div class="bar" style="height:14px">${barHtml([['m', 1, hex(w.colorId)]])}</div><p class="note">${w.days > 1 ? `Ganztags über ${w.days} Tage` : 'Ganztags'}, ohne Uhrzeit und ohne Fahrt.</p>`;
      const segs = [...w.before.map(b => ['b', b.minutes, hex(b.colorId)]), ['m', w.minutes, hex(w.colorId)], ...w.after.map(a => ['b', a.minutes, hex(a.colorId)])];
      const total = segs.reduce((s, x) => s + x[1], 0);
      return `<div class="bar" style="height:14px">${segs.map(([k, m, c]) => `<i class="${k}" style="--c:${c};flex:${m} 1 0"></i>`).join('')}</div>
        <p class="note">Insgesamt ${fmtDur(total)}${segs.length > 1 ? `, davon ${fmtDur(w.minutes)} ${esc(w.name || 'Termin')}` : ''}.</p>`;
    };
    openSheet('template', () => `${head(asCopy === true ? 'Kopie bearbeiten' : isNew ? 'Neuer Baustein' : 'Baustein bearbeiten', asCopy === true ? 'Wird erst beim Speichern angelegt' : '')}
      <section>
        <div class="field"><label for="tName">Name</label><input id="tName" value="${esc(w.name)}" maxlength="80" placeholder="z. B. Gym" ${isNew ? 'autofocus' : ''}></div>
        <label class="switch"><input type="checkbox" id="tAll"${w.allDay ? ' checked' : ''}><span>Ganztägig, ohne Uhrzeit (z. B. Urlaub oder Klausurphase)</span></label>
        <div class="grid2">
          ${w.allDay ? `<div class="field"><label for="tDays">Dauer</label><select id="tDays">${optList(Array.from({ length: 14 }, (_, i) => i + 1), w.days, v => v === 1 ? '1 Tag' : v + ' Tage')}</select></div>`
          : `<div class="field"><label for="tDur">Dauer</label><select id="tDur">${optList(MAIN_DUR, w.minutes, fmtDur)}</select></div>`}
          <div class="field"><label for="tRem">Erinnerung</label><select id="tRem">${REMINDERS.map(([v, l]) => `<option value="${v}"${v === w.reminder ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        </div>
        <div class="field"><span class="lbl">Farbe in Google Kalender</span>
          <div class="swatches" role="radiogroup" aria-label="Farbe">${COLORS.map(([id, name, h]) => `<label style="--c:${h}" title="${name}"><input type="radio" name="tCol" value="${id}"${id === w.colorId ? ' checked' : ''} aria-label="${name}"></label>`).join('')}</div></div>
        <div class="field"><label for="tLoc">Ort</label><input id="tLoc" value="${esc(w.location)}" maxlength="200" placeholder="optional, z. B. HdM">
          ${w.allDay ? '' : '<p class="note">Bausteine mit gleichem Ort teilen sich die Fahrt, wenn sie direkt hintereinander liegen.</p>'}</div>
        ${w.allDay ? '' : trv.html()}
      </section>
      ${w.allDay ? '' : `<section><h4>Davor</h4><div class="rows" id="rowsB">${w.before.map((b, i) => rowHtml('before', b, i)).join('')}</div>
        <button class="btn small ghost addrow" type="button" data-add="before">Zeit davor hinzufügen</button></section>
      <section><h4>Danach</h4><div class="rows" id="rowsA">${w.after.map((b, i) => rowHtml('after', b, i)).join('')}</div>
        <button class="btn small ghost addrow" type="button" data-add="after">Zeit danach hinzufügen</button>
        ${w.reminder !== 'none' && w.before.length ? '<p class="note">Die Erinnerung kommt vor dem ersten Teil, also vor der Zeit davor.</p>' : ''}</section>`}
      <section id="prev">${preview()}</section>
      <div class="foot">
        ${isNew ? '' : `<button class="btn danger" type="button" id="del">${confirmDel ? 'Wirklich löschen?' : 'Löschen'}</button><button class="btn ghost" type="button" id="dup">Duplizieren</button>`}
        <span class="spacer"></span>
        <button class="btn ghost" type="button" data-close>Abbrechen</button>
        <button class="btn accent" type="button" id="save">Speichern</button>
      </div>`, s => {
      const dup = $('#dup', s);
      if (dup) dup.onclick = () => { sync(); openTemplateSheet({ ...clone(w), id: 't' + rid(7), name: (w.name.trim() || 'Baustein') + ' Kopie', order: nextOrder() }, true); };
      const sync = tsync = () => {
        w.name = $('#tName', s).value; w.reminder = $('#tRem', s).value;
        w.allDay = $('#tAll', s).checked;
        if ($('#tDur', s)) w.minutes = Number($('#tDur', s).value);
        if ($('#tDays', s)) w.days = Number($('#tDays', s).value);
        w.location = $('#tLoc', s).value; const c = s.querySelector('input[name=tCol]:checked'); if (c) w.colorId = c.value;
        $$('[data-f]', s).forEach(i => { const r = w[i.dataset.k][+i.dataset.i]; if (r) r[i.dataset.f] = i.dataset.f === 'minutes' ? Number(i.value) : i.value; });
      };
      s.oninput = s.onchange = ev => { if (ev && ev.target && ev.target.closest && ev.target.closest('.est')) return; sync(); $('#prev', s).innerHTML = preview(); };
      $('#tAll', s).addEventListener('change', () => { sync(); refreshOpenSheet(); });
      trv.bind(s);
      $$('[data-add]', s).forEach(b => b.onclick = () => {
        sync();
        const k = b.dataset.add;
        if (w[k].length >= 4) return;
        w[k].push({ title: k === 'before' ? 'Hinfahrt' : 'Rückfahrt', minutes: 30, colorId: '8' });
        refreshOpenSheet();
      });
      $$('[data-rm]', s).forEach(b => b.onclick = () => { sync(); w[b.dataset.rm].splice(+b.dataset.i, 1); refreshOpenSheet(); });
      const del = $('#del', s);
      if (del) del.onclick = () => {
        if (!confirmDel) { confirmDel = true; del.textContent = 'Wirklich löschen?'; return; }
        closeSheet(); removeTemplate(w.id); toast(`Baustein „${w.name || src.name}“ gelöscht`);
      };
      $('#save', s).onclick = () => {
        sync();
        if (!w.name.trim()) { $('#tName', s).focus(); toast('Gib dem Baustein einen Namen.', { warn: true }); return; }
        w.name = w.name.trim();
        w.before = w.before.map(b => ({ ...b, title: (b.title || '').trim() || 'Hinfahrt' }));
        w.after = w.after.map(b => ({ ...b, title: (b.title || '').trim() || 'Rückfahrt' }));
        const t = normTpl(w);
        closeSheet();
        persistTemplate(t);
        toast(isNew ? `Baustein „${t.name}“ angelegt` : `Baustein „${t.name}“ gespeichert`);
      };
    });
  }

  function tplListHtml(canSort) {
    if (!state.templates.length) return '<p class="note">Noch keine Bausteine.</p>';
    const n = state.templates.length;
    return `<div class="mlist" id="mlist">${state.templates.map((t, i) => `<div class="mrow">${canSort && n > 1 ? `<button class="grip" type="button" data-grip="${esc(t.id)}" aria-label="${esc(t.name)} verschieben, Pfeiltasten oder ziehen" title="Ziehen zum Sortieren">${ICON.grip}</button>` : ''}<button type="button" data-tpl="${esc(t.id)}"><i style="--c:${hex(t.colorId)}"></i><span>${esc(t.name)}</span><small>${tplDurText(t)}${t.before.length + t.after.length ? ' + Fahrt' : ''}</small></button>
      ${canSort ? `<button class="icon" type="button" data-up="${i}" aria-label="${esc(t.name)} nach oben"${i === 0 ? ' disabled' : ''}>${ICON.up}</button><button class="icon" type="button" data-down="${i}" aria-label="${esc(t.name)} nach unten"${i === n - 1 ? ' disabled' : ''}>${ICON.down}</button>` : ''}</div>`).join('')}</div>`;
  }
  /* Reihenfolge der Bausteine ändern und speichern: Baustein von Stelle i an Stelle j */
  async function reorderTemplates(i, j) {
    const n = state.templates.length;
    if (i === j || i < 0 || j < 0 || i >= n || j >= n) return;
    const list = state.templates.slice();
    const [t] = list.splice(i, 1);
    list.splice(j, 0, t);
    const changed = [];
    list.forEach((x, k) => { if (x.order !== k) { x.order = k; changed.push(x); } });
    state.templates = list;
    renderTemplates();
    if (['manage', 'settings'].includes(state.sheetKind)) refreshOpenSheet();
    try {
      if (state.templatesUnsaved && state.prefsConfirmed) {
        state.templatesUnsaved = false; state.settings.seeded = true; state.persisting = true;
        try { await state.prefs.persistAll(state.templates, state.settings); } finally { state.persisting = false; }
      } else {
        state.templatesUnsaved = false;
        state.persisting = true;
        try { for (const x of changed) await state.prefs.saveTemplate(clone(x)); } finally { state.persisting = false; }
        if (!state.settings.seeded) { state.settings.seeded = true; await state.prefs.saveSettings(state.settings); }
      }
    } catch { toast('Reihenfolge konnte nicht gespeichert werden.', { warn: true }); }
  }
  const moveTemplate = (i, dir) => reorderTemplates(i, i + dir);

  /* Sortieren durch Ziehen am Griff: funktioniert mit Maus, Finger und Pfeiltasten.
     ids() liefert die Reihenfolge der Einträge, onMove(von, nach) speichert. */
  function sortable(box, opts) {
    const itemSel = opts.item, handleSel = opts.handle;
    /* Der Griff darf das Ziehen in den Kalender nicht auslösen */
    ['mousedown', 'touchstart'].forEach(t => box.addEventListener(t, ev => { if (ev.target.closest(handleSel)) ev.stopPropagation(); }, { passive: true }));
    box.addEventListener('keydown', ev => {
      const h = ev.target.closest(handleSel);
      if (!h || !/^Arrow(Up|Down|Left|Right)$/.test(ev.key)) return;
      ev.preventDefault(); ev.stopPropagation();
      const items = $$(itemSel, box), i = items.indexOf(h.closest(itemSel));
      const j = i + (/Up|Left/.test(ev.key) ? -1 : 1);
      if (i < 0 || j < 0 || j >= items.length) return;
      const id = h.dataset.grip;
      Promise.resolve(opts.onMove(i, j)).then(() => { const n = box.querySelector(`${handleSel}[data-grip="${CSS.escape(id)}"]`); if (n) n.focus(); });
    });
    box.addEventListener('pointerdown', ev => {
      const h = ev.target.closest(handleSel);
      if (!h || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      const item = h.closest(itemSel);
      const items = $$(itemSel, box);
      const from = items.indexOf(item);
      if (from < 0 || items.length < 2) return;
      ev.preventDefault();
      try { h.setPointerCapture(ev.pointerId); } catch { }
      const horiz = opts.horizontal && opts.horizontal();
      const rects = items.map(x => x.getBoundingClientRect());
      const size = horiz ? rects[from].width : rects[from].height;
      const gap = items.length > 1 ? Math.max(0, horiz ? rects[1].left - rects[0].right : rects[1].top - rects[0].bottom) : 0;
      const p0 = horiz ? ev.clientX : ev.clientY;
      let to = from, moved = false;
      state.sorting = true;
      item.classList.add('lifting');
      box.classList.add('sorting');
      const move = e => {
        const d = (horiz ? e.clientX : e.clientY) - p0;
        if (Math.abs(d) > 3) moved = true;
        item.style.transform = horiz ? `translateX(${d}px)` : `translateY(${d}px)`;
        const mid = r => horiz ? r.left + r.width / 2 : r.top + r.height / 2;
        const c = mid(rects[from]) + d;
        /* Neue Stelle: so viele andere Einträge liegen davor */
        to = rects.reduce((n, r, k) => n + (k !== from && c > mid(r) ? 1 : 0), 0);
        items.forEach((x, k) => {
          if (x === item) return;
          let s = 0;
          if (from < to && k > from && k <= to) s = -(size + gap);
          if (to < from && k >= to && k < from) s = size + gap;
          x.style.transform = s ? (horiz ? `translateX(${s}px)` : `translateY(${s}px)`) : '';
        });
      };
      const end = () => {
        h.removeEventListener('pointermove', move);
        h.removeEventListener('pointerup', end);
        h.removeEventListener('pointercancel', end);
        items.forEach(x => { x.style.transform = ''; });
        item.classList.remove('lifting');
        box.classList.remove('sorting');
        state.sorting = false;
        if (moved && to !== from) opts.onMove(from, to);
        else if (opts.after) opts.after();
      };
      h.addEventListener('pointermove', move);
      h.addEventListener('pointerup', end);
      h.addEventListener('pointercancel', end);
    });
  }
  function bindTplList(s) {
    $$('[data-tpl]', s).forEach(b => b.onclick = () => { const t = tplById(b.dataset.tpl); if (t) openTemplateSheet(t); });
    const ml = $('#mlist', s);
    if (ml && !ml.__sortable) { ml.__sortable = true; sortable(ml, { item: '.mrow', handle: '[data-grip]', onMove: (i, j) => reorderTemplates(i, j) }); }
  }

  function openManageSheet() {
    openSheet('manage', () => `${head('Bausteine', 'Antippen zum Bearbeiten, Pfeile zum Sortieren')}${tplListHtml(true)}
      <div class="foot"><span class="spacer"></span><button class="btn accent" type="button" id="new">Neuer Baustein</button></div>`, s => {
      bindTplList(s);
      $$('[data-up]', s).forEach(b => b.onclick = () => moveTemplate(+b.dataset.up, -1));
      $$('[data-down]', s).forEach(b => b.onclick = () => moveTemplate(+b.dataset.down, 1));
      $('#new', s).onclick = () => openTemplateSheet(null);
    });
  }

  function openSettings() {
    const modeText = {
      claude: 'Modular nutzt deine Google-Kalender-Verbindung in Claude. Es ist nichts weiter einzurichten.',
      google: 'Modular ist direkt mit deinem Google-Konto verbunden.',
      demo: 'Demo-Modus: Termine bleiben nur in diesem Browser.',
      boot: 'Verbindet gerade.'
    }[state.mode] || '';
    const store = state.prefs ? (state.prefs.kind === 'db' ? 'Bausteine, Ziele und Wochenvorlagen liegen in deinem Claude-Konto und sind auf Handy und PC gleich.'
      : state.prefs.kind === 'drive' ? 'Bausteine, Ziele und Wochenvorlagen liegen in einem versteckten App-Ordner in deinem Google Drive.'
        : 'Bausteine, Ziele und Wochenvorlagen liegen nur in diesem Browser.') : '';
    const writable = state.calendars.filter(c => c.writable);
    const tid = targetId();
    const hasModular = state.calendars.some(c => /^modular$/i.test(c.name));
    const st = state.settings;
    const tcal = targetCal(), tcol = tcal ? calHex(tcal.id) : '';
    const homeOpts = [[0, '0 min'], [30, '30 min'], [60, '1 h'], [90, '1,5 h'], [120, '2 h'], [180, '3 h']];
    openSheet('settings', () => `${head('Einstellungen')}
      <section><h4>Verbindung</h4><p class="note" style="margin-top:0">${esc(modeText)} ${esc(store)}</p>
        <div class="btnrow">
          ${state.mode === 'google' ? '<button class="btn small ghost" type="button" id="signout">Abmelden</button>' : ''}
          ${state.mode === 'demo' ? '<button class="btn small ghost" type="button" id="resetDemo">Demo zurücksetzen</button>' : ''}
          <span id="desk"></span>
        </div></section>
      <section><h4>Smarte Fahrten</h4>
        <label class="switch"><input type="checkbox" id="sSmart"${st.smart !== false ? ' checked' : ''}><span>Fahrten zusammenlegen, wenn zwei Bausteine am selben Ort dicht hintereinander liegen</span></label>
        <div class="field" style="margin-top:10px"><label for="sHome">Heimfahrt lohnt sich ab so viel Zeit zu Hause</label><select id="sHome"${st.smart === false ? ' disabled' : ''}>${homeOpts.map(([v, l]) => `<option value="${v}"${Number(st.homeMin) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        <p class="note">Beispiel: Vorlesung bis 12 Uhr, die nächste ab 14 Uhr. Mit je 1,5 h Fahrt wärst du nur eine Stunde zu Hause, also bleibst du dort und Modular trägt nur eine Hin- und eine Rückfahrt ein.</p>
        <button class="btn small ghost" type="button" id="recalc">Fahrten dieser Woche neu berechnen</button></section>
      ${state.mode === 'claude' ? `<section><h4>Texteingabe</h4>
        <label class="switch"><input type="checkbox" id="sAi"${st.ai !== false ? ' checked' : ''}${state.sample ? '' : ' disabled'}><span>Claude versteht die Texteingabe</span></label>
        <p class="note">${state.sample ? 'Das nutzt dein Claude-Kontingent. Ausgeschaltet versteht Modular einfache Sätze auch selbst.' : 'Hier gerade nicht verfügbar. Modular versteht einfache Sätze auch selbst.'}</p></section>` : ''}
      ${state.calendars.length ? `<section><h4>Neue Bausteine landen in</h4>
        <div class="field"><select id="sTarget" aria-label="Zielkalender">${writable.map(c => `<option value="${esc(c.id)}"${c.id === tid ? ' selected' : ''}>${esc(c.name)}${c.primary ? ' (Hauptkalender)' : ''}</option>`).join('')}</select></div>
        ${hasModular ? '' : state.cal && state.cal.canCreateCalendar ? '<button class="btn small ghost" type="button" id="mkCal">Eigenen Kalender „Modular“ anlegen</button>'
          : state.mode === 'claude' ? '<p class="note">Tipp: Lege in Google Kalender einen eigenen Kalender namens „Modular“ an und wähle ihn hier aus. Dann kannst du alle geplanten Blöcke in Google mit einem Klick ein- und ausblenden.</p>' : ''}
      </section>
      ${tcal ? `<section><h4>Kalenderfarbe</h4>
        <div class="swatches cal" role="radiogroup" aria-label="Farbe von ${esc(tcal.name)} in Google">${CAL_COLORS.map(([n, h]) => `<label style="--c:${h}" title="${n}"><input type="radio" name="sCalCol" value="${h}"${h === tcol ? ' checked' : ''} aria-label="${n}"></label>`).join('')}</div>
        <p class="note">Gewählt: <b id="calColName">${esc(calColorName(tcol))}</b>. Termine ohne eigene Farbe zeigt Google in der Farbe des Kalenders. ${state.mode === 'claude' && !(st.calColors || {})[tcal.id] ? 'Über Claude kommt diese Farbe nicht mit, wähle sie hier so wie in Google.' : 'Stell sie hier so ein wie in Google.'}</p></section>` : ''}
      <section><h4>Angezeigte Kalender</h4><div class="checks">${state.calendars.map(c => `<label><input type="checkbox" data-cal="${esc(c.id)}"${hiddenCal(c.id) ? '' : ' checked'}${c.id === tid ? ' disabled' : ''}><span>${esc(c.name)}</span>${c.id === tid ? '<small>Ziel</small>' : c.writable ? '' : '<small>nur lesen</small>'}</label>`).join('')}</div>
        <p class="note">Termine aus anderen Kalendern erscheinen grau, damit du siehst, wo noch Platz ist.</p></section>` : ''}
      <section><h4>Bausteine</h4>${tplListHtml(true)}<button class="btn small ghost addrow" type="button" id="new">Neuer Baustein</button></section>
      <div class="foot"><span class="spacer"></span><button class="btn" type="button" data-close>Fertig</button></div>`, s => {
      bindTplList(s);
      $$('[data-up]', s).forEach(b => b.onclick = () => moveTemplate(+b.dataset.up, -1));
      $$('[data-down]', s).forEach(b => b.onclick = () => moveTemplate(+b.dataset.down, 1));
      $('#new', s).onclick = () => openTemplateSheet(null);
      const so = $('#signout', s); if (so) so.onclick = () => { state.auth.signOut(); location.reload(); };
      const rd = $('#resetDemo', s); if (rd) rd.onclick = () => { if (state.cal.reset) state.cal.reset(); state.cache.clear(); state.range = null; closeSheet(); refetch({ force: true }); toast('Demo zurückgesetzt'); };
      const sm = $('#sSmart', s); sm.onchange = () => { state.settings.smart = sm.checked; saveSettings(); refreshOpenSheet(); recalcTravel(); };
      const sh = $('#sHome', s); sh.onchange = () => { state.settings.homeMin = Number(sh.value); saveSettings(); recalcTravel(); };
      $('#recalc', s).onclick = () => recalcTravel();
      const ai = $('#sAi', s); if (ai) ai.onchange = () => { state.settings.ai = ai.checked; saveSettings(); };
      const stg = $('#sTarget', s); if (stg) stg.onchange = () => { state.settings.targetCal = stg.value; saveSettings(); refreshOpenSheet(); refetch(); };
      $$('input[name=sCalCol]', s).forEach(r => r.onchange = () => {
        if (!r.checked || !tcal) return;
        state.settings.calColors = { ...(state.settings.calColors || {}), [tcal.id]: r.value };
        const nm = $('#calColName', s); if (nm) nm.textContent = calColorName(r.value);
        saveSettings(); render();
      });
      $$('[data-cal]', s).forEach(cb => cb.onchange = () => {
        const id = cb.dataset.cal, h = new Set(state.settings.hidden || []), sh = new Set(state.settings.shown || []);
        if (cb.checked) { h.delete(id); if (hiddenByDefault(id)) sh.add(id); } else { h.add(id); sh.delete(id); }
        state.settings.hidden = Array.from(h); state.settings.shown = Array.from(sh); saveSettings(); render(); refetch();
      });
      const mk = $('#mkCal', s); if (mk) mk.onclick = async () => {
        mk.disabled = true;
        try {
          const c = await state.cal.createCalendar('Modular');
          state.calendars = sortCals(state.calendars.concat([c]));
          state.settings.targetCal = c.id; saveSettings(); refreshOpenSheet(); refetch();
          toast('Kalender „Modular“ angelegt');
        } catch (e) { mk.disabled = false; toast(e.message || 'Hat nicht geklappt.', { warn: true }); }
      };
      desktopButton($('#desk', s));
    });
  }

  async function desktopButton(slot) {
    if (!slot || !state.desktop) return;
    try {
      const d = await state.desktop;
      if (!d || !d.install || typeof d.install.state !== 'function') return;
      const st = await d.install.state();
      if (st === 'available') { slot.innerHTML = '<button class="btn small ghost" type="button">Als Desktop-App installieren</button>'; slot.firstChild.onclick = () => d.install.request(); }
      else if (st === 'installed' && typeof d.install.open === 'function') { slot.innerHTML = '<button class="btn small ghost" type="button">Desktop-App öffnen</button>'; slot.firstChild.onclick = () => d.install.open(); }
    } catch { /* nicht verfügbar */ }
  }

  /* Mehr-Menü (vor allem am Handy) */
  function openMenu() {
    const items = [
      ['type', 'Eintippen', 'Termine als Satz eingeben'],
      ['goals', 'Ziele', 'Wie oft pro Woche und passende freie Zeiten'],
      ['plans', 'Wochenvorlagen', 'Typische Woche speichern und einfügen'],
      ['stats', 'Statistik', 'Wofür deine Woche draufgeht'],
      ['manage', 'Bausteine', 'Vorlagen anlegen und bearbeiten'],
      ['settings', 'Einstellungen', 'Kalender, Fahrten, Verbindung']
    ];
    openSheet('menu', () => `${head('Mehr')}<div class="menu">${items.map(([k, t, d]) => `<button type="button" data-go="${k}"><b>${t}</b><small>${d}</small></button>`).join('')}</div>`, s => {
      $$('[data-go]', s).forEach(b => b.onclick = () => {
        const k = b.dataset.go;
        if (k === 'manage') openManageSheet();
        else if (k === 'settings') openSettings();
        else if (F) F.open(k);
      });
    });
  }

  /* Uhrzeit unter dem Finger: Tagesspalte über x, Zeitzeile über y, auf 15 Minuten genau */
  function timeAtPoint(x, y) {
    const col = $$('.fc-timegrid-col[data-date]').find(c => { const r = c.getBoundingClientRect(); return x >= r.left && x < r.right; });
    const lane = $$('.fc-timegrid-slot-lane[data-time]').find(l => { const r = l.getBoundingClientRect(); return y >= r.top && y < r.bottom; });
    if (!col || !lane) return null;
    const r = lane.getBoundingClientRect();
    let d = C.at(fromKey(col.dataset.date), lane.dataset.time.slice(0, 5));
    if (y - r.top > r.height / 2) d = addMin(d, 15);
    return d;
  }

  /* Termine sperren: gilt nur für dieses Gerät, damit am Handy nichts aus Versehen verrutscht */
  function setLocked(on, quiet) {
    state.locked = !!on;
    ls.set('modular.locked', state.locked);
    const b = $('#lockBtn');
    if (b) {
      b.innerHTML = state.locked ? ICON.lock : ICON.unlock;
      b.classList.toggle('on', state.locked);
      b.setAttribute('aria-pressed', String(state.locked));
      const label = state.locked ? 'Termine entsperren' : 'Termine sperren';
      b.setAttribute('aria-label', label); b.title = label;
    }
    if (state.fc) render();
    if (!quiet) toast(state.locked ? 'Termine gesperrt. Ziehen verschiebt nichts mehr, Antippen öffnet sie weiter.' : 'Termine entsperrt. Du kannst sie wieder ziehen.');
  }

  /* Darstellung eines Termins, gilt für den Kalender und die Vorschau beim Wischen */
  const evContent = arg => {
    const p = arg.event.extendedProps;
    const rep = (p.rep ? `<i class="repi" aria-label="Serie">${ICON.repeat}</i>` : '') + (p.info ? `<i class="repi" aria-label="mit Info">${ICON.note}</i>` : '');
    if (p.sug) return { html: `<div class="ev"><b>${esc(arg.event.title)}</b><span>${p.role === 'main' ? 'Vorschlag · ' + fmtTime(arg.event.start) : fmtTime(arg.event.start)}</span></div>` };
    const e = state.byKey.get(arg.event.id);
    if (arg.event.allDay) return { html: `<div class="ev"><b>${esc(arg.event.title)}${rep}</b></div>` };
    if (arg.view.type === 'dayGridMonth') return { html: `<div class="ev mev"><i class="dot" aria-hidden="true"></i><span class="tm">${fmtTime(arg.event.start)}</span><b>${esc(arg.event.title)}</b>${rep}</div>` };
    const m = arg.event.end ? minsOf(arg.event.start, arg.event.end) : 0;
    const loc = e && e.location && m >= 75 ? `<span>${esc(e.location)}</span>` : '';
    const inf = p.info && m >= (loc ? 90 : 75) ? `<span class="evinfo">${esc(p.info)}</span>` : '';
    return { html: `<div class="ev"><b>${esc(arg.event.title)}</b><span>${fmtTime(arg.event.start)}${m ? ' · ' + fmtDur(m) : ''}${rep}</span>${loc}${inf}</div>` };
  };
  const evMount = info => {
    const p = info.event.extendedProps;
    if (p.c) { info.el.style.setProperty('--c', p.c); info.el.style.setProperty('--t', p.t || '#fff'); }
    if (p.gid) info.el.dataset.g = p.gid;
    const e = state.byKey.get(info.event.id);
    if (e) info.el.title = (e.allDay ? `${e.title}, ganztags` : `${e.title}, ${fmtTime(e.start)} bis ${fmtTime(e.end)}${e.series ? ', Serie' : ''}`) + (e.info ? '\n' + e.info.slice(0, 300) : '');
  };

  /* ---------- Kalender ---------- */
  /* Anzeige-Einstellungen, die der Kalender und die Vorschau beim Wischen teilen */
  const fcDisplay = () => ({
    locale: 'de', timeZone: 'local', firstDay: 1, headerToolbar: false, height: '100%',
    views: {
      dayGridMonth: { fixedWeekCount: false, dayMaxEvents: true, weekNumbers: true, weekText: 'KW', dayHeaderFormat: { weekday: 'short' }, displayEventEnd: false }
    },
    slotDuration: '00:30:00', snapDuration: '00:15:00', slotEventOverlap: true,
    slotLabelFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
    eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
    dayHeaderFormat: { weekday: 'short', day: 'numeric' },
    allDayText: 'ganztags', nowIndicator: true, expandRows: false,
    eventContent: evContent, eventDidMount: evMount
  });
  function initCalendar() {
    const now = new Date();
    const savedView = ls.get('modular.view', null);
    const view = ['timeGridDay', 'timeGridWeek', 'dayGridMonth'].includes(savedView) ? savedView : (isPhone() ? 'timeGridDay' : 'timeGridWeek');
    let hoverG = '';
    const hot = (g, on) => { if (g) $$(`.fc-event[data-g="${g}"]`).forEach(el => el.classList.toggle('hot', on)); };
    /* Tag in der Monatsansicht angeklickt: Eintragen mit sinnvoller Uhrzeit */
    const dayAt = d => { const n = new Date(); return dayKey(d) === dayKey(n) ? round15(addMin(n, 60 - n.getMinutes() % 60)) : C.at(d, '09:00'); };
    const fc = new FC.Calendar($('#cal'), {
      ...fcDisplay(), initialView: view,
      scrollTime: `${pad(Math.max(6, Math.min(now.getHours() - 4, 12)))}:00:00`,
      stickyHeaderDates: true,
      editable: true, droppable: true, eventResizableFromStart: false,
      longPressDelay: 350, eventLongPressDelay: 350, selectLongPressDelay: 350,
      navLinks: true, navLinkDayClick: d => fc.changeView('timeGridDay', d),
      moreLinkClick: 'popover', moreLinkContent: arg => `+${arg.num} weitere`,
      /* Ganztägige bleiben ganztags, Termine mit Uhrzeit bleiben bei einer Uhrzeit (in der Monatsansicht wandern sie tageweise) */
      eventAllow: (info, ev) => !ev || isMonth() || !!info.allDay === !!ev.allDay,
      eventMouseEnter: info => { hoverG = info.event.extendedProps.gid; hot(hoverG, true); },
      eventMouseLeave: () => { hot(hoverG, false); hoverG = ''; },
      eventClick: info => {
        info.jsEvent.preventDefault();
        const p = info.event.extendedProps;
        if (p.sug) { if (F) F.onGhostClick(p.sug); return; }
        if (state.armed && !info.event.allDay && !isMonth()) {
          /* Im Platzier-Modus zählt die angetippte Uhrzeit, auch wenn dort schon etwas liegt */
          const at = timeAtPoint(info.jsEvent.clientX, info.jsEvent.clientY);
          if (at) { const t = state.armed; arm(null); placeTemplate(t, at); return; }
        }
        const e = state.byKey.get(info.event.id);
        if (e) openEventSheet(e);
      },
      eventDragStart: () => { state.dragging = true; },
      eventDragStop: () => { state.dragging = false; if (state.renderPending) { state.renderPending = false; setTimeout(render, 0); } },
      eventResizeStart: () => { state.dragging = true; },
      eventResizeStop: () => { state.dragging = false; if (state.renderPending) { state.renderPending = false; setTimeout(render, 0); } },
      eventDrop: info => {
        const e = state.byKey.get(info.event.id);
        if (!e || (!e.meta && !e.own) || !!info.event.allDay !== !!e.allDay) {
          info.revert();
          if (e && (e.meta || e.own) && !!info.event.allDay !== !!e.allDay) toast('Ganztags stellst du im Termin um: antippen und „Ganztags“ wählen.');
          return;
        }
        const delta = info.event.start - e.start;
        if (!delta) return;
        if (e.meta) moveGroup(e, delta);
        else moveForeign(e, new Date(+e.start + delta), new Date(+e.end + delta));
      },
      eventResize: info => {
        const e = state.byKey.get(info.event.id);
        if (!e || (!e.own && !e.meta) || (e.meta && e.meta.role !== 'main')) { info.revert(); return; }
        if (+info.event.end !== +e.end) resizeMain(e, info.event.end);
      },
      drop: info => {
        const t = tplById(info.draggedEl.dataset.id);
        if (!t) return;
        arm(null);
        if (t.allDay) { placeTemplate(t, info.date, { allDay: true }); return; }
        /* Monatsansicht: Uhrzeit fehlt noch. Ganztags-Zeile: bewusst ganztags. */
        if (isMonth()) { openQuickAdd(dayAt(info.date), { tpl: t }); return; }
        if (info.allDay) { placeTemplate(t, info.date, { allDay: true }); return; }
        placeTemplate(t, info.date);
      },
      dateClick: info => {
        if (isMonth()) {
          const t = state.armed;
          if (t) { arm(null); if (t.allDay) placeTemplate(t, info.date); else openQuickAdd(dayAt(info.date), { tpl: t }); return; }
          openQuickAdd(dayAt(info.date));
          return;
        }
        if (info.allDay) {
          const t = state.armed;
          if (t) { arm(null); placeTemplate(t, info.date, { allDay: true }); return; }
          openQuickAdd(C.at(info.date, '09:00'), { allDay: true });
          return;
        }
        let at = info.date;
        const lane = info.jsEvent && document.querySelector(`.fc-timegrid-slot-lane[data-time="${fmtTime(at)}:00"]`);
        if (lane) { const r = lane.getBoundingClientRect(); if (info.jsEvent.clientY - r.top > r.height / 2) at = addMin(at, 15); }
        if (!state.armed) { openQuickAdd(at); return; }
        const t = state.armed;
        arm(null);
        placeTemplate(t, at);
      },
      datesSet: () => {
        updateTitle(); ls.set('modular.view', fc.view.type);
        $('#calWrap').classList.toggle('month', isMonth());
        if (state.armed) arm(state.armed);
        if (state.cal) {
          /* Schon geladen: sofort zeigen. refetch holt nur, was fehlt oder älter als 45 Sekunden ist. */
          const r = loadRange();
          if (state.range && state.range.from <= r.from && state.range.to >= r.to) { render(); if (F) F.onEventsLoaded(); }
          refetch();
        }
      }
    });
    state.fc = fc;
    fc.render();
    let rz = 0;
    new ResizeObserver(() => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => fc.updateSize()); }).observe($('#cal'));
    new FC.Draggable($('#tpls'), {
      itemSelector: '.tpl', longPressDelay: 380,
      eventData: el => {
        const t = tplById(el.dataset.id);
        if (!t) return { create: false };
        const c = hex(t.colorId);
        const base = { title: t.name, create: false, classNames: ['m-ev', 'm-main'], extendedProps: { c, t: textOn(c), gid: '' } };
        return t.allDay ? { ...base, allDay: true, duration: { days: t.days || 1 } } : { ...base, duration: { minutes: t.minutes } };
      }
    });
  }

  /* ---------- Bedienung ---------- */
  function bindUI() {
    $('#prev').onclick = () => state.fc.prev();
    $('#next').onclick = () => state.fc.next();
    $('#today').onclick = () => state.fc.today();
    $$('#views button').forEach(b => b.onclick = () => state.fc.changeView(b.dataset.view));
    $('#refresh').onclick = () => { if (!state.connected && state.cal) reconnect(); else refetch({ force: true }); };
    $('#lockBtn').onclick = () => setLocked(!state.locked);
    setLocked(ls.get('modular.locked', false) === true, true);
    $('#openSettings').onclick = openSettings;
    $('#openMenu').onclick = openMenu;
    $('#openStats').onclick = () => F && F.open('stats');
    $('#openType').onclick = () => F && F.open('type');
    $('#newTpl').onclick = () => openTemplateSheet(null);
    $('#trayMore').onclick = openManageSheet;
    /* Suche über den Bausteinen */
    const search = $('#tplSearch');
    search.oninput = () => { state.search = search.value; renderTemplates(); };
    search.onkeydown = ev => {
      if (ev.key === 'Escape' && search.value) { ev.stopPropagation(); search.value = ''; state.search = ''; renderTemplates(); return; }
      if (ev.key === 'Enter') {
        ev.preventDefault();
        const q = fold(search.value.trim());
        const hits = state.templates.filter(t => tplMatches(t, q));
        if (hits.length === 1) arm(hits[0]);
        else if (!hits.length && search.value.trim()) openTemplateSheet({ id: 't' + rid(7), name: search.value.trim(), minutes: 60, colorId: '9', location: '', reminder: 'default', before: [], after: [], order: nextOrder() }, 'new');
      }
    };
    sortable($('#tpls'), { item: '.tpl', handle: '[data-grip]', horizontal: isPhone, onMove: (i, j) => reorderTemplates(i, j), after: () => renderTemplates() });
    $('#disarm').onclick = () => arm(null);
    $('#sheetBg').onclick = closeSheet;
    const tpls = $('#tpls');
    tpls.addEventListener('click', ev => {
      if (ev.target.closest('[data-grip]')) return;
      const nt = ev.target.closest('[data-newtpl]');
      if (nt) { openTemplateSheet({ id: 't' + rid(7), name: state.search.trim(), minutes: 60, colorId: '9', location: '', reminder: 'default', before: [], after: [], order: nextOrder() }, 'new'); return; }
      const ed = ev.target.closest('[data-edit]');
      if (ed) { ev.stopPropagation(); const t = tplById(ed.dataset.edit); if (t) openTemplateSheet(t); return; }
      const card = ev.target.closest('.tpl');
      if (!card) return;
      const t = tplById(card.dataset.id);
      arm(state.armed && t && state.armed.id === t.id ? null : t);
    });
    tpls.addEventListener('keydown', ev => {
      if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList.contains('tpl')) { ev.preventDefault(); ev.target.click(); }
    });
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { if (!$('#sheet').hidden) closeSheet(); else if (state.armed) arm(null); return; }
      if (!$('#sheet').hidden || /INPUT|SELECT|TEXTAREA/.test((ev.target && ev.target.tagName) || '') || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      if (ev.key === 'ArrowLeft') state.fc.prev();
      else if (ev.key === 'ArrowRight') state.fc.next();
      else if (ev.key === 't' || ev.key === 'h') state.fc.today();
      else if (ev.key === '/' && !isPhone()) { ev.preventDefault(); $('#tplSearch').focus(); }
    });
    bindSwipe();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.connected && (!state.lastSync || Date.now() - state.lastSync > 20000)) refetch({ force: true });
    });
    setInterval(() => { if (document.visibilityState === 'visible' && state.connected && !state.writing && !state.sheetKind) refetch({ force: true }); }, 300000);
    phoneMQ.addEventListener('change', () => { updateTitle(); if (state.armed) arm(state.armed); });
  }

  /* Wischen am Handy: der Kalender folgt dem Finger. In Tag und Woche schiebt sich der Nachbartag schon
     beim Ziehen herein, zwei halbe Tage stehen nebeneinander. Bewegt werden nur die Inhalte der Tage,
     Uhrzeiten und Raster bleiben stehen. Die Vorschau ist eine zweite, stille FullCalendar-Ansicht. */
  let peek = null;
  function peekCal() {
    if (peek) return peek;
    const el = document.createElement('div');
    el.className = 'peek'; el.setAttribute('aria-hidden', 'true');
    $('#calWrap').appendChild(el);
    peek = new FC.Calendar(el, { ...fcDisplay(), initialView: state.fc.view.type, editable: false, selectable: false, navLinks: false, stickyHeaderDates: false });
    peek.render();
    return peek;
  }
  /* Vorschau des Nachbarn in Richtung dir (1 = vor, -1 = zurück) genau über den Kalender legen */
  function showPeek(dir, colsW) {
    const p = peekCal(), v = state.fc.view, cal = $('#cal'), el = p.el;
    Object.assign(el.style, { top: cal.offsetTop + 'px', left: cal.offsetLeft + 'px', width: cal.offsetWidth + 'px', height: cal.offsetHeight + 'px' });
    const len = Math.max(1, Math.round((v.activeEnd - v.activeStart) / 864e5));
    p.batchRendering(() => {
      if (p.view.type !== v.type) p.changeView(v.type);
      p.gotoDate(addDays(v.activeStart, dir * len));
      p.removeAllEventSources();
      p.addEventSource(state.fcList || []);
    });
    p.updateSize();
    /* Ganztags-Zeile gleich hoch wie unten, dann liegen die Stunden genau übereinander */
    const ms = cal.querySelector('.fc-scroller-liquid-absolute'), ps = el.querySelector('.fc-scroller-liquid-absolute');
    if (ms && ps) ps.scrollTop = ms.scrollTop + (ps.getBoundingClientRect().top - ms.getBoundingClientRect().top);
    el.style.setProperty('--px', (dir * colsW) + 'px');
    el.classList.add('on');
    return dir;
  }
  const hidePeek = () => { if (peek) peek.el.classList.remove('on'); };

  function bindSwipe() {
    const wrap = $('#calWrap'), cal = $('#cal');
    const reduce = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    let sx = 0, sy = 0, st = 0, dx = 0, mode = 'off', busy = false, W = 0, colsW = 0, usePeek = false, peekDir = 0, last = [];
    const set = v => wrap.style.setProperty('--sx', Math.round(v) + 'px');
    const end = () => { wrap.classList.remove('swipe', 'swipe-anim'); wrap.style.removeProperty('--sx'); hidePeek(); busy = false; };
    const snapBack = () => { busy = true; wrap.classList.add('swipe-anim'); set(0); setTimeout(end, 210); };
    const syncScroll = () => {
      if (!usePeek || !peekDir || !peek) return;
      const ms = cal.querySelector('.fc-scroller-liquid-absolute'), ps = peek.el.querySelector('.fc-scroller-liquid-absolute');
      if (ms && ps) ps.scrollTop = ms.scrollTop + (ps.getBoundingClientRect().top - ms.getBoundingClientRect().top);
    };
    cal.addEventListener('scroll', syncScroll, true);
    wrap.addEventListener('touchstart', e => {
      mode = 'off';
      if (busy || e.touches.length > 1 || state.dragging || !state.fc || !$('#sheet').hidden) return;
      if (e.target.closest && e.target.closest('.cmd, .fc-event-resizer, .fc-popover')) return;
      const t = e.touches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); dx = 0; mode = ''; last = [[st, sx]];
    }, { passive: true });
    wrap.addEventListener('touchmove', e => {
      if (mode === 'off' || mode === 'v') return;
      if (e.touches.length > 1 || state.dragging) { if (mode === 'h') snapBack(); mode = 'off'; return; }
      const t = e.touches[0], mx = t.clientX - sx, my = t.clientY - sy;
      if (!mode) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        /* Langes Drücken gehört FullCalendar (Termin ziehen, Zeit markieren), Wischen beginnt sofort */
        if (Date.now() - st > 300 || Math.abs(mx) < Math.abs(my) * 1.2) { mode = 'v'; return; }
        mode = 'h'; W = cal.clientWidth || 1;
        /* FullCalendar würde nach langem Drücken einen Termin ziehen oder eine Zeit markieren.
           Ein Scroll-Ereignis sagt ihm, dass diese Berührung keine solche Geste ist. */
        try { window.dispatchEvent(new Event('scroll')); } catch { /* egal */ }
        const cols = cal.querySelectorAll('.fc-timegrid-cols .fc-timegrid-col:not(.fc-timegrid-axis)');
        usePeek = cols.length > 0;
        if (usePeek) { const r0 = cols[0].getBoundingClientRect(), r1 = cols[cols.length - 1].getBoundingClientRect(); colsW = Math.round(r1.right - r0.left); }
        else colsW = W;
        const ax = cal.querySelector('.fc-timegrid-cols .fc-timegrid-axis, .fc-col-header .fc-timegrid-axis');
        wrap.style.setProperty('--ax', (ax ? Math.round(ax.getBoundingClientRect().width) : 0) + 'px');
        peekDir = 0;
        wrap.classList.add('swipe');
      }
      dx = mx;
      if (usePeek) {
        const want = dx < 0 ? 1 : dx > 0 ? -1 : peekDir;
        if (want && want !== peekDir) { try { peekDir = showPeek(want, colsW); } catch { usePeek = false; hidePeek(); } }
      }
      set(dx);
      const now = Date.now(); last.push([now, t.clientX]); while (last.length > 2 && now - last[0][0] > 120) last.shift();
    }, { passive: true });
    wrap.addEventListener('touchend', () => {
      if (mode !== 'h') { mode = 'off'; return; }
      mode = 'off';
      const [t0, x0] = last[0], [t1, x1] = last[last.length - 1];
      const v = (x1 - x0) / Math.max(1, t1 - t0);
      const go = (Math.abs(dx) > W * 0.22 && Math.sign(v) !== -Math.sign(dx)) || (Math.abs(dx) > 30 && Math.abs(v) > 0.45 && Math.sign(v) === Math.sign(dx));
      if (!go) return snapBack();
      const dir = dx < 0 ? 1 : -1;
      const nav = () => dir > 0 ? state.fc.next() : state.fc.prev();
      if (reduce.matches) { end(); nav(); return; }
      busy = true;
      wrap.classList.add('swipe-anim');
      if (usePeek && peekDir === dir) {
        /* Beide Hälften gleiten an ihr Ziel, dann übernimmt der echte Kalender den neuen Tag an genau der Stelle */
        set(-dir * colsW);
        setTimeout(() => { wrap.classList.remove('swipe-anim'); nav(); end(); }, 210);
        return;
      }
      set(-dir * W);
      setTimeout(() => {
        wrap.classList.remove('swipe-anim'); set(dir * W * 0.6); hidePeek();
        nav();
        requestAnimationFrame(() => requestAnimationFrame(() => { wrap.classList.add('swipe-anim'); set(0); setTimeout(end, 230); }));
      }, 150);
    }, { passive: true });
    wrap.addEventListener('touchcancel', () => { if (mode === 'h') snapBack(); mode = 'off'; }, { passive: true });
  }

  function registerSW() {
    try {
      if ('serviceWorker' in navigator && !window.claude && location.protocol === 'https:' && window.top === window) navigator.serviceWorker.register('sw.js').catch(() => { });
    } catch { /* egal */ }
  }

  /* Schnittstelle für features.js */
  const api = {
    state, C, $, $$, esc, hex, textOn, ICON, setHtml, COLORS, MAIN_DUR, fmtDay, fmtTime, isoWeek, isPhone, clone, optList,
    toast, notice, clearNotice, openSheet, closeSheet, refreshOpenSheet, head, render, refetch, fetchRange, loadRange,
    targetCal, tplById, templatesMap, placeItems, saveListItem, deleteListItem, saveSettings, openTemplateSheet,
    viewWeek: () => weekStart(state.fc.view.currentStart)
  };

  function boot() {
    if (!FC || !B || !C) { document.body.textContent = 'Modular konnte nicht geladen werden.'; return; }
    F = window.ModularFeatures ? window.ModularFeatures(api) : null;
    initCalendar();
    bindUI();
    renderTemplates();
    if (F) F.renderSide();
    updateTitle();
    setStatus();
    registerSW();
    connect();
  }

  window.__modular = { state, layout, analyze, norm, finalize, newPlan, addGroup, commit, placeItems, _quick: openQuickAdd, autoTravel };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
