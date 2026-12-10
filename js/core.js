/* Modular: reine Logik ohne Oberfläche.
   Zeit-Hilfen, Gruppen-Marker, Fahrten-Planer, Statistik, Vorschläge für Ziele und das Verstehen von Texteingaben.
   Läuft im Browser (window.ModularCore) und in Node (require) für Tests. */
(function (root) {
  'use strict';

  /* ---------- Zeit ---------- */
  const pad = n => String(n).padStart(2, '0');
  const addMin = (d, m) => new Date(d.getTime() + m * 60000);
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const minsOf = (a, b) => Math.round((b - a) / 60000);
  const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromKey = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
  const atMin = (day, min) => { const d = startOfDay(day); d.setMinutes(min); return d; };
  const at = (day, s) => atMin(day, toMin(s) || 0);
  const wd = d => (d.getDay() + 6) % 7; // 0 = Montag
  const weekStart = d => addDays(startOfDay(d), -wd(d));
  const byStart = (a, b) => a.start - b.start || a.end - b.end;
  const WD_LONG = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
  const WD_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const fmtDur = m => {
    m = Math.round(m);
    if (m < 60) return `${m} min`;
    if (m % 60 === 0) return `${m / 60} h`;
    if (m % 30 === 0) return `${(m / 60).toLocaleString('de-DE')} h`;
    return `${Math.floor(m / 60)} h ${m % 60} min`;
  };
  const fmtHours = m => {
    const h = m / 60;
    if (h === 0) return '0 h';
    if (h < 10 && Math.round(h * 10) % 10 !== 0) return `${(Math.round(h * 10) / 10).toLocaleString('de-DE')} h`;
    return `${Math.round(h)} h`;
  };
  const sumMin = list => list.reduce((s, x) => s + (x.minutes != null ? x.minutes : minsOf(x.start, x.end)), 0);

  /* ---------- Marker in der Terminbeschreibung ----------
     #modular g=<Gruppe> r=<main|before|after> t=<Baustein> j=<b|a|ba> b=<Min> a=<Min> o=<Min>
     j merkt sich, auf welcher Seite die Fahrt mit einem Nachbarn zusammengelegt wurde.
     b und a (nur am Termin selbst) merken sich die Fahrtminuten, falls es keinen Baustein gibt oder sie abweichen.
     o ist bei Serien der Abstand eines Teils zum Beginn des Termins, damit jedes Vorkommen seine Fahrten findet. */
  const MARK = /#modular((?:[ \t]+[a-z]=[^\s]*)+)/i;
  const normFlags = s => (String(s || '').includes('b') ? 'b' : '') + (String(s || '').includes('a') ? 'a' : '');
  function parseMark(desc) {
    const m = MARK.exec(plainDesc(desc));
    if (!m) return null;
    const f = {};
    m[1].trim().split(/\s+/).forEach(kv => { const i = kv.indexOf('='); if (i > 0) f[kv.slice(0, i).toLowerCase()] = kv.slice(i + 1); });
    const gid = String(f.g || '').toLowerCase(), role = String(f.r || '').toLowerCase();
    if (!/^[a-z0-9]+$/.test(gid) || !/^(main|before|after)$/.test(role)) return null;
    const num = v => /^-?\d{1,5}$/.test(String(v == null ? '' : v)) ? Number(v) : null;
    return { gid, role, tpl: String(f.t || '').toLowerCase().replace(/[^a-z0-9_-]/g, ''), j: normFlags(f.j), b: num(f.b), a: num(f.a), o: num(f.o) };
  }
  function markLine(meta) {
    const m = meta || {};
    let s = `#modular g=${m.gid} r=${m.role} t=${m.tpl || ''}`;
    if (m.j) s += ' j=' + normFlags(m.j);
    if (m.role === 'main' && m.b != null) s += ' b=' + Math.round(m.b);
    if (m.role === 'main' && m.a != null) s += ' a=' + Math.round(m.a);
    if (m.o) s += ' o=' + Math.round(m.o);
    return s;
  }
  const tagDesc = (name, meta) => `Geplant mit Modular (${name})\n${markLine(meta)}`;
  /* Felder im Marker ändern, alles andere in der Beschreibung bleibt */
  function withMeta(desc, patch) {
    const s = plainDesc(desc);
    const m = MARK.exec(s);
    const cur = parseMark(s);
    if (!m || !cur) return s;
    return s.slice(0, m.index) + markLine({ ...cur, ...patch }) + s.slice(m.index + m[0].length);
  }
  const withFlags = (desc, j) => withMeta(desc, { j });
  /* Marker an eine bestehende Beschreibung hängen (fremder Termin bekommt Fahrten) */
  function adoptDesc(desc, meta) {
    const s = plainDesc(desc).replace(/\s+$/, '');
    if (parseMark(s)) return withMeta(s, meta);
    return (s ? s + '\n\n' : '') + markLine(meta);
  }

  /* ---------- Info zum Termin ----------
     Steht in der Google-Beschreibung über dem Modular-Teil (Zeile "Geplant mit Modular (…)" und Marker).
     Google speichert Beschreibungen teils als HTML: Modular liest und schreibt reinen Text. */
  const looksHtml = s => /<\/?(br|p|div|a|b|i|u|em|strong|span|ul|ol|li|h[1-6])\b[^>]*>/i.test(s);
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  const ent = (m, e) => {
    if (e[0] !== '#') { const v = ENT[e.toLowerCase()]; return v != null ? v : m; }
    const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    try { return n > 0 ? String.fromCodePoint(n) : m; } catch { return m; }
  };
  function htmlText(html) {
    return String(html || '')
      .replace(/<a\b[^>]*?href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (m, href, inner) => {
        const t = inner.replace(/<[^>]+>/g, '').trim();
        const q = /^https:\/\/www\.google\.com\/url\?q=([^&]+)/.exec(href);
        const url = q ? decodeURIComponent(q[1]) : href;
        if (!t || /^(https?:\/\/|www\.)/i.test(t) || /^mailto:/i.test(url) || !/^https?:\/\//i.test(url)) return t || url;
        return `${t} (${url})`;
      })
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
      .replace(/<li\b[^>]*>/gi, '• ')
      .replace(/<[^>]+>/g, '')
      .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, ent);
  }
  function plainDesc(desc) {
    const s = String(desc || '');
    return (looksHtml(s) ? htmlText(s) : s).replace(/\r\n?/g, '\n');
  }
  const FOOT = /(^|\n)Geplant mit Modular \([^\n]*\)[ \t]*\n?$/;
  /* Modular-Teil einer Beschreibung: die Zeile "Geplant mit Modular (…)" direkt vor dem Marker und der Marker selbst */
  function footPos(s) {
    const m = MARK.exec(s);
    if (!m) return null;
    const f = FOOT.exec(s.slice(0, m.index));
    return { from: f ? f.index + f[1].length : m.index, to: m.index + m[0].length };
  }
  const tidy = t => String(t || '').replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
  /* Info eines Termins: die Beschreibung ohne Modular-Teil */
  function infoOf(desc) {
    let s = plainDesc(desc);
    const p = footPos(s);
    if (p) s = s.slice(0, p.from) + s.slice(p.to);
    return tidy(s);
  }
  /* Neue Info schreiben, der Modular-Teil bleibt unten erhalten */
  function withInfo(desc, info) {
    const s = plainDesc(desc);
    const text = tidy(info).slice(0, 4000);
    const p = footPos(s);
    if (!p) return text;
    return (text ? text + '\n\n' : '') + s.slice(p.from, p.to).trim();
  }
  /* Links in einer Info, nur http und https */
  function infoLinks(info) {
    const out = [];
    String(info || '').replace(/\bhttps?:\/\/[^\s<>"')\]]+/gi, u => { u = u.replace(/[.,;:!?]+$/, ''); if (!out.includes(u)) out.push(u); return u; });
    return out.slice(0, 5);
  }

  /* Serien: Gruppen-Kennung je Vorkommen, damit Hinfahrt, Termin und Rückfahrt eines Tages zusammenfinden */
  const stamp = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}`;
  const occGid = (gid, anchor) => `${gid}x${stamp(anchor)}`;
  const baseGid = gid => String(gid || '').replace(/x\d{12}$/, '');
  const rid = (n = 8) => {
    const abc = 'abcdefghijklmnopqrstuvwxyz0123456789';
    const c = (root.crypto && root.crypto.getRandomValues) ? root.crypto.getRandomValues(new Uint8Array(n)) : Array.from({ length: n }, () => Math.floor(Math.random() * 256));
    return Array.from(c, b => abc[b % 36]).join('');
  };

  /* ---------- Zeiten einer Gruppe ---------- */
  function layout(mainStart, mainMin, befores, afters) {
    const out = [];
    let cur = mainStart;
    for (let i = befores.length - 1; i >= 0; i--) {
      const s = addMin(cur, -befores[i].minutes);
      out.unshift({ ...befores[i], role: 'before', start: s, end: cur });
      cur = s;
    }
    const mainEnd = addMin(mainStart, mainMin);
    out.push({ role: 'main', start: mainStart, end: mainEnd, minutes: mainMin });
    cur = mainEnd;
    for (const a of afters) {
      const e = addMin(cur, a.minutes);
      out.push({ ...a, role: 'after', start: cur, end: e });
      cur = e;
    }
    return out;
  }

  /* Ort eines Termins: gleicher Ort im Baustein, sonst derselbe Baustein */
  function placeKey(location, tplId, title) {
    const l = String(location || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (l) return 'loc:' + l;
    if (tplId) return 'tpl:' + tplId;
    return 'title:' + String(title || '').trim().toLowerCase();
  }

  /* Gruppen aus Terminen bilden: gid -> {main, befores, afters} */
  function groupEvents(events) {
    const groups = new Map();
    for (const e of events) {
      if (!e || !e.meta) continue;
      let g = groups.get(e.meta.gid);
      if (!g) { g = { gid: e.meta.gid, main: null, befores: [], afters: [] }; groups.set(e.meta.gid, g); }
      if (e.meta.role === 'main') { if (!g.main) g.main = e; }
      else if (e.meta.role === 'before') g.befores.push(e);
      else g.afters.push(e);
    }
    for (const g of groups.values()) { g.befores.sort(byStart); g.afters.sort(byStart); }
    return groups;
  }

  /* ---------- Fahrten-Planer ----------
     Liegen zwei Bausteine am selben Ort so dicht hintereinander, dass sich der Weg nach Hause nicht lohnt,
     fällt die Rückfahrt des ersten und die Hinfahrt des zweiten weg. Wird die Lücke wieder groß oder einer
     gelöscht, kommen die Fahrten nach Vorlage zurück.
     events: Modular-Termine EINES Kalenders. days: Set mit Tagesschlüsseln, die geprüft werden.
     Ergebnis: Liste von Änderungen {op:'delete', key} | {op:'flags', key, flags} | {op:'create', ...} */
  function planTravel(events, templates, opts, days) {
    const o = { smart: true, homeMin: 60, ...(opts || {}) };
    const groups = groupEvents(events);
    const byDay = new Map();
    for (const g of groups.values()) {
      if (!g.main || g.main.allDay) continue;
      const k = dayKey(g.main.start);
      if (days && !days.has(k)) continue;
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k).push(g);
    }
    const ops = [];
    const tplOf = g => (templates && templates[g.main.meta.tpl]) || null;
    const flagsOf = g => g.main.meta.j || '';
    /* Welche Fahrten zurückkommen: aus dem Baustein, außer der Termin hat sich eigene Minuten gemerkt */
    const planned = (g, side) => {
      const t = tplOf(g), list = t ? (side === 'b' ? t.before : t.after) || [] : [];
      const own = side === 'b' ? g.main.meta.b : g.main.meta.a;
      if (own == null || (t && sumMin(list) === own)) return list;
      return own > 0 ? [{ title: side === 'b' ? 'Hinfahrt' : 'Rückfahrt', minutes: own, colorId: '8' }] : [];
    };
    const remOf = g => { const t = tplOf(g); return t ? t.reminder || 'default' : 'default'; };
    const outMin = g => g.afters.length ? sumMin(g.afters) : (flagsOf(g).includes('a') ? sumMin(planned(g, 'a')) : 0);
    const inMin = g => g.befores.length ? sumMin(g.befores) : (flagsOf(g).includes('b') ? sumMin(planned(g, 'b')) : 0);
    const place = g => placeKey(g.main.location, g.main.meta.tpl, g.main.title);
    for (const list of byDay.values()) {
      list.sort((a, b) => byStart(a.main, b.main));
      const joined = [];
      for (let i = 0; i < list.length - 1; i++) {
        const A = list[i], B = list[i + 1];
        let ok = false;
        if (o.smart && place(A) === place(B)) {
          const gap = Math.max(0, minsOf(A.main.end, B.main.start));
          const out = outMin(A), inn = inMin(B);
          ok = out + inn > 0 && gap < out + inn + o.homeMin;
        }
        joined.push(ok);
      }
      list.forEach((g, i) => {
        const wantB = !(i > 0 && joined[i - 1]);
        const wantA = !(i < list.length - 1 && joined[i]);
        const j = flagsOf(g);
        let fb = j.includes('b'), fa = j.includes('a');
        const rem = remOf(g);
        const name = g.main.title;
        if (!wantB) {
          if (g.befores.length) {
            g.befores.forEach(e => ops.push({ op: 'delete', key: e.key }));
            fb = true;
            if (rem !== 'none') ops.push({ op: 'reminder', key: g.main.key, reminder: rem });
          }
        } else if (fb) {
          const back = planned(g, 'b');
          if (!g.befores.length && back.length) {
            if (rem !== 'none') ops.push({ op: 'reminder', key: g.main.key, reminder: 'none' });
            let cur = g.main.start;
            for (let k = back.length - 1; k >= 0; k--) {
              const b = back[k], s = addMin(cur, -b.minutes);
              ops.push({ op: 'create', mainKey: g.main.key, gid: g.gid, tpl: g.main.meta.tpl, role: 'before', title: b.title, minutes: b.minutes, colorId: b.colorId || '8', start: s, end: cur, mainName: name, reminder: k === 0 ? rem : 'none' });
              cur = s;
            }
          }
          fb = false;
        }
        if (!wantA) {
          if (g.afters.length) { g.afters.forEach(e => ops.push({ op: 'delete', key: e.key })); fa = true; }
        } else if (fa) {
          const back = planned(g, 'a');
          if (!g.afters.length && back.length) {
            let cur = g.main.end;
            for (const a of back) {
              const e = addMin(cur, a.minutes);
              ops.push({ op: 'create', mainKey: g.main.key, gid: g.gid, tpl: g.main.meta.tpl, role: 'after', title: a.title, minutes: a.minutes, colorId: a.colorId || '8', start: cur, end: e, mainName: name, reminder: 'none' });
              cur = e;
            }
          }
          fa = false;
        }
        const nj = (fb ? 'b' : '') + (fa ? 'a' : '');
        if (nj !== j) ops.push({ op: 'flags', key: g.main.key, flags: nj });
      });
    }
    return ops;
  }

  /* ---------- Serien (RRULE nach RFC 5545, nur was Modular anbietet) ---------- */
  const RR_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
  const FREQS = ['daily', 'weekly', 'monthly', 'yearly'];
  const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  const joinDe = list => list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' und ' + list[list.length - 1];
  const fmtDate = d => `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`;

  /* Regel aufräumen: {freq, interval, days:[0..6], until:'YYYY-MM-DD'|null, count:n|null} */
  function normRule(r, start) {
    if (!r || !FREQS.includes(r.freq)) return null;
    const out = { freq: r.freq, interval: Math.max(1, Math.min(52, Math.round(Number(r.interval) || 1))), days: [], until: null, count: null };
    if (out.freq === 'weekly') {
      const ds = (Array.isArray(r.days) ? r.days : []).map(Number).filter(d => d >= 0 && d <= 6);
      out.days = Array.from(new Set(ds.length ? ds : (start ? [wd(start)] : [0]))).sort((a, b) => a - b);
    }
    if (r.until && /^\d{4}-\d{2}-\d{2}$/.test(String(r.until))) out.until = String(r.until);
    else if (r.until instanceof Date && !isNaN(r.until)) out.until = dayKey(r.until);
    else if (Number(r.count) >= 1) out.count = Math.min(730, Math.round(Number(r.count)));
    return out;
  }

  /* Liegt der Start nicht auf einem gewählten Wochentag, rückt er auf den nächsten passenden Tag */
  function alignStart(rule, start) {
    if (!rule || rule.freq !== 'weekly' || !rule.days.length || rule.days.includes(wd(start))) return start;
    for (let i = 1; i < 7; i++) { const d = addDays(start, i); if (rule.days.includes(wd(d))) return d; }
    return start;
  }

  const utcStamp = d => `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  /* dayShift: ein Teil, der am Vortag beginnt (Hinfahrt über Mitternacht), bekommt die Wochentage verschoben */
  function buildRRule(rule, opts) {
    const o = opts || {};
    const r = normRule(rule, o.start);
    if (!r) return null;
    const parts = ['FREQ=' + r.freq.toUpperCase()];
    if (r.interval > 1) parts.push('INTERVAL=' + r.interval);
    if (r.freq === 'weekly') {
      const sh = o.dayShift || 0;
      parts.push('BYDAY=' + Array.from(new Set(r.days.map(d => ((d + sh) % 7 + 7) % 7))).sort((a, b) => a - b).map(d => RR_DAYS[d]).join(','));
    }
    if (r.until) {
      const u = fromKey(r.until);
      parts.push('UNTIL=' + (o.allDay ? `${u.getFullYear()}${pad(u.getMonth() + 1)}${pad(u.getDate())}` : utcStamp(new Date(addDays(u, 1 + (o.dayShift > 0 ? o.dayShift : 0)).getTime() - 1000))));
    } else if (r.count) parts.push('COUNT=' + r.count);
    return 'RRULE:' + parts.join(';');
  }

  /* RRULE lesen (auch aus der Liste recurrence: ["RRULE:...", "EXDATE:..."]) */
  function parseRRule(src) {
    const line = (Array.isArray(src) ? src : [src]).map(String).find(l => /^RRULE:/i.test(l.trim()));
    if (!line) return null;
    const f = {};
    line.trim().slice(6).split(';').forEach(kv => { const [k, v] = kv.split('='); if (k && v) f[k.toUpperCase()] = v; });
    const freq = String(f.FREQ || '').toLowerCase();
    if (!FREQS.includes(freq)) return null;
    const r = { freq, interval: Number(f.INTERVAL) || 1, days: [], until: null, count: null, raw: line.trim() };
    if (f.BYDAY) r.days = f.BYDAY.split(',').map(x => RR_DAYS.indexOf(x.replace(/^[+-]?\d+/, '').toUpperCase())).filter(i => i >= 0);
    if (f.UNTIL) {
      const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/.exec(f.UNTIL);
      if (m) {
        const d = m[4] ? (m[7] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6])) : new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59);
        r.until = dayKey(d);
        r.untilAt = d;
      }
    }
    if (f.COUNT) r.count = Number(f.COUNT) || null;
    if (Object.keys(f).some(k => !/^(FREQ|INTERVAL|BYDAY|UNTIL|COUNT|WKST)$/.test(k)) || (freq !== 'weekly' && f.BYDAY)) r.complex = true;
    return r;
  }

  /* Deutsch lesbar: "Jeden Mo und Mi bis 31.3.2027" */
  function describeRule(rule, start) {
    const r = rule && rule.freq ? rule : null;
    if (!r) return '';
    if (r.complex) return 'Wiederholt sich';
    const n = r.interval || 1;
    let s;
    if (r.freq === 'daily') s = n === 1 ? 'Täglich' : `Alle ${n} Tage`;
    else if (r.freq === 'weekly') {
      const days = (r.days && r.days.length ? r.days : (start ? [wd(start)] : [])).slice().sort((a, b) => a - b);
      const names = days.length === 1 ? [WD_LONG[days[0]]] : days.map(d => WD_SHORT[d]);
      const all = days.length === 7, work = days.join() === '0,1,2,3,4';
      if (n === 1) s = all ? 'Täglich' : work ? 'Jeden Werktag' : `Jeden ${joinDe(names)}`;
      else s = `Alle ${n} Wochen am ${joinDe(names)}`;
    } else if (r.freq === 'monthly') { const d = start ? start.getDate() : ''; s = n === 1 ? `Jeden Monat am ${d}.` : `Alle ${n} Monate am ${d}.`; }
    else { const t = start ? `${start.getDate()}. ${MONTHS[start.getMonth()]}` : ''; s = n === 1 ? `Jedes Jahr am ${t}` : `Alle ${n} Jahre am ${t}`; }
    if (r.until) s += ` bis ${fmtDate(fromKey(r.until))}`;
    else if (r.count) s += `, ${r.count} Mal`;
    return s;
  }

  /* Vorkommen einer Serie im Zeitraum [from, to) berechnen (für die Demo und für Tests) */
  function expandRule(rule, start, durMs, from, to, limit) {
    const r = rule && rule.freq ? rule : null;
    if (!r) return start < to && new Date(+start + durMs) > from ? [start] : [];
    const out = [];
    const untilAt = r.untilAt || (r.until ? new Date(+addDays(fromKey(r.until), 1) - 1) : null);
    const n = Math.max(1, r.interval || 1);
    const max = limit || 3000;
    let count = 0, guard = 0;
    const push = d => {
      if (untilAt && d > untilAt) return false;
      if (r.count && count >= r.count) return false;
      count++;
      if (d < to && new Date(+d + durMs) > from) out.push(d);
      return d < to;
    };
    const time = d => { const x = new Date(d); x.setHours(start.getHours(), start.getMinutes(), start.getSeconds(), 0); return x; };
    if (r.freq === 'weekly') {
      const days = (r.days && r.days.length ? r.days : [wd(start)]).slice().sort((a, b) => a - b);
      for (let w = 0; guard++ < max; w += n) {
        const ws = addDays(weekStart(start), w * 7);
        let go = true;
        for (const d of days) {
          const x = time(addDays(ws, d));
          if (x < start) continue;
          if (!push(x)) { go = false; break; }
        }
        if (!go) break;
      }
    } else {
      for (let k = 0; guard++ < max; k += n) {
        let x;
        if (r.freq === 'daily') x = time(addDays(start, k));
        else {
          const y = start.getFullYear() + (r.freq === 'yearly' ? k : 0), mo = start.getMonth() + (r.freq === 'monthly' ? k : 0);
          x = new Date(y, mo, start.getDate(), start.getHours(), start.getMinutes(), start.getSeconds());
          if (x.getDate() !== start.getDate()) continue; // 31. oder 29. Februar fällt in kurzen Monaten aus
        }
        if (!push(x)) break;
      }
    }
    return out;
  }

  /* Nächstes Vorkommen ab einem Zeitpunkt (für Texteingabe: "jeden Montag" am Montagabend) */
  function nextOccurrence(rule, start, after) {
    const r = normRule(rule, start);
    if (!r) return start;
    const list = expandRule({ ...r, until: null, count: null }, start, 0, after, addDays(after, 800), 400);
    return list.find(d => d >= after) || start;
  }

  /* ---------- Überschneidungen ---------- */
  const overlaps = (a, b) => a.start < b.end && b.start < a.end;
  function busyIntervals(events, from, to) {
    const list = events.filter(e => e && !e.allDay && !e.free && e.end > from && e.start < to)
      .map(e => ({ start: e.start < from ? from : e.start, end: e.end > to ? to : e.end }))
      .sort(byStart);
    const out = [];
    for (const iv of list) {
      const last = out[out.length - 1];
      if (last && iv.start <= last.end) { if (iv.end > last.end) last.end = iv.end; }
      else out.push({ ...iv });
    }
    return out;
  }
  const isFree = (busy, s, e) => !busy.some(b => b.start < e && s < b.end);

  /* ---------- Statistik ---------- */
  function computeStats(events, from, to, opts) {
    const o = { awakeFrom: 7 * 60, awakeTo: 23 * 60, templates: {}, ...(opts || {}) };
    const days = [];
    for (let d = startOfDay(from); d < to; d = addDays(d, 1)) days.push(d);
    const clip = (e, a, b) => Math.max(0, minsOf(e.start > a ? e.start : a, e.end < b ? e.end : b));
    const timed = events.filter(e => e && !e.allDay && !e.pending && e.end > from && e.start < to);
    const byTpl = new Map();
    let planned = 0, travel = 0, other = 0;
    const perDay = days.map(d => ({ date: d, planned: 0, travel: 0, other: 0, free: 0, busy: 0 }));
    for (const e of timed) {
      const m = clip(e, from, to);
      if (!m) continue;
      const kind = e.meta ? (e.meta.role === 'main' ? 'planned' : 'travel') : (e.free ? null : 'other');
      if (!kind) continue;
      if (kind === 'planned') {
        planned += m;
        const t = o.templates[e.meta.tpl];
        const k = t ? 'tpl:' + t.id : 'title:' + e.title.toLowerCase();
        const cur = byTpl.get(k) || { key: k, tplId: t ? t.id : '', name: t ? t.name : e.title, colorId: (t && t.colorId) || e.colorId || '8', minutes: 0, count: 0 };
        cur.minutes += m; cur.count += 1; byTpl.set(k, cur);
      } else if (kind === 'travel') travel += m;
      else other += m;
      perDay.forEach(pd => { const dm = clip(e, pd.date, addDays(pd.date, 1)); if (dm) pd[kind] += dm; });
    }
    let free = 0, awake = 0;
    perDay.forEach(pd => {
      const a = atMin(pd.date, o.awakeFrom), b = atMin(pd.date, o.awakeTo);
      const busy = busyIntervals(timed, a, b);
      const bm = busy.reduce((s, iv) => s + minsOf(iv.start, iv.end), 0);
      pd.busy = bm; pd.free = Math.max(0, minsOf(a, b) - bm);
      free += pd.free; awake += minsOf(a, b);
    });
    const list = Array.from(byTpl.values()).sort((a, b) => b.minutes - a.minutes);
    return { from, to, planned, travel, other, free, awake, travelShare: planned + travel ? travel / (planned + travel) : 0, byTemplate: list, perDay };
  }

  /* ---------- Ziele ---------- */
  function goalProgress(goal, events, from, to) {
    const mains = events.filter(e => e && e.meta && e.meta.role === 'main' && e.meta.tpl === goal.tplId && !e.pending && e.start >= from && e.start < to);
    const minutes = mains.reduce((s, e) => s + minsOf(e.start, e.end), 0);
    const done = goal.kind === 'hours' ? minutes : mains.length;
    const target = goal.kind === 'hours' ? Math.round(goal.target * 60) : goal.target;
    return { done, target, minutes, count: mains.length, met: done >= target, mains };
  }

  /* Wunsch-Tageszeit: der Termin selbst soll in diesem Fenster liegen */
  const PREFER = { morning: [7 * 60, 12 * 60], midday: [11 * 60, 15 * 60], evening: [17 * 60, 21 * 60 + 30] };
  /* Freie Slots für ein Ziel in einer Woche finden.
     events: alle Termine (auch fremde) der Woche. Ergebnis: sortierte Vorschläge, höchstens einer pro Tag. */
  function suggestSlots(goal, tpl, events, weekFrom, now, opts) {
    const o = { homeMin: 60, smart: true, maxItems: 7, exclude: new Set(), ...(opts || {}) };
    if (!tpl) return { items: [], remaining: 0, progress: null };
    const weekTo = addDays(weekFrom, 7);
    const prog = goalProgress(goal, events, weekFrom, weekTo);
    let remaining = goal.kind === 'hours' ? Math.ceil(Math.max(0, prog.target - prog.done) / tpl.minutes) : Math.max(0, prog.target - prog.done);
    remaining = Math.min(remaining, o.maxItems);
    if (!remaining) return { items: [], remaining: 0, progress: prog };
    const before = sumMin(tpl.before || []), after = sumMin(tpl.after || []);
    const winFrom = toMin(goal.from) ?? 7 * 60, winTo = toMin(goal.to) ?? 21 * 60;
    const allowed = Array.isArray(goal.days) && goal.days.length ? goal.days : [0, 1, 2, 3, 4, 5, 6];
    const sessionDays = new Set(prog.mains.map(e => dayKey(e.start)));
    const busyAll = busyIntervals(events, addDays(weekFrom, -1), addDays(weekTo, 1));
    const myPlace = placeKey(tpl.location, tpl.id, tpl.name);
    const groups = groupEvents(events.filter(e => e && !e.allDay));
    const earliest = addMin(now, 30);
    const others = events.filter(e => e && !e.allDay && !e.free);
    const candidates = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(weekFrom, i);
      const key = dayKey(day);
      if (!allowed.includes(i) || sessionDays.has(key)) continue;
      if (addDays(day, 1) <= now) continue;
      const load = busyIntervals(events, atMin(day, 0), atMin(day, 24 * 60)).reduce((s, iv) => s + minsOf(iv.start, iv.end), 0);
      const same = Array.from(groups.values()).filter(g => g.main && dayKey(g.main.start) === key && placeKey(g.main.location, g.main.meta.tpl, g.main.title) === myPlace).sort((a, b) => byStart(a.main, b.main));
      const slots = [];
      for (let m = winFrom; m + tpl.minutes <= winTo; m += 15) {
        const s = atMin(day, m), e = addMin(s, tpl.minutes);
        if (s < earliest) continue;
        if (o.exclude.has(key + '@' + hhmm(s))) continue;
        let spanS = addMin(s, -before), spanE = addMin(e, after);
        let saves = false, idle = 0, busy = busyAll;
        if (o.smart && same.length) {
          /* Liegt ein Termin am selben Ort direkt davor oder danach, fallen die Fahrten dazwischen weg */
          const prev = same.filter(g => g.main.end <= s).pop();
          const next = same.find(g => g.main.start >= e);
          const skip = new Set();
          if (prev) {
            const out = sumMin(prev.afters), gap = minsOf(prev.main.end, s);
            if (out + before > 0 && gap < out + before + o.homeMin) { prev.afters.forEach(x => skip.add(x)); spanS = s; saves = true; idle += gap; }
          }
          if (next) {
            const inn = sumMin(next.befores), gap = minsOf(e, next.main.start);
            if (inn + after > 0 && gap < inn + after + o.homeMin) { next.befores.forEach(x => skip.add(x)); spanE = e; saves = true; idle += gap; }
          }
          if (skip.size) busy = busyIntervals(others.filter(x => !skip.has(x)), addDays(weekFrom, -1), addDays(weekTo, 1));
        }
        if (!isFree(busy, spanS, spanE)) continue;
        let score = 0;
        const mid = m + tpl.minutes / 2;
        if (PREFER[goal.prefer]) {
          const [a, b] = PREFER[goal.prefer];
          if (m < a) score += (a - m) / 60;
          if (m + tpl.minutes > b) score += (m + tpl.minutes - b) / 60;
        } else score += Math.abs(mid - 16 * 60) / 60 * 0.15;
        if (saves) score -= 2 - idle / 60 * 0.5;
        if (m % 60 === 0) score -= 0.2; else if (m % 30 === 0) score -= 0.1;
        score += load / 120 * 0.3;
        slots.push({ start: s, end: e, spanStart: spanS, spanEnd: spanE, score, saves, day, key, mid });
      }
      if (!slots.length) continue;
      slots.sort((a, b) => a.score - b.score || a.start - b.start);
      candidates.push(slots[0]);
    }
    const picked = [];
    const taken = new Set(sessionDays);
    const near = key => { const d = fromKey(key); return taken.has(dayKey(addDays(d, -1))) || taken.has(dayKey(addDays(d, 1))); };
    while (picked.length < remaining) {
      let best = null, bestScore = Infinity;
      for (const c of candidates) {
        if (taken.has(c.key)) continue;
        const sc = c.score + (goal.spread !== false && near(c.key) ? 3 : 0);
        if (sc < bestScore || (sc === bestScore && best && c.start < best.start)) { best = c; bestScore = sc; }
      }
      if (!best) break;
      taken.add(best.key);
      const reason = best.saves ? 'spart eine Fahrt' : best.mid < 12 * 60 ? 'vormittags frei' : best.mid < 17 * 60 ? 'nachmittags frei' : 'abends frei';
      picked.push({ goalId: goal.id, tplId: tpl.id, start: best.start, end: best.end, spanStart: best.spanStart, spanEnd: best.spanEnd, reason, key: best.key + '@' + hhmm(best.start) });
    }
    picked.sort(byStart);
    return { items: picked, remaining, progress: prog };
  }

  /* ---------- Texteingabe verstehen (ohne KI) ---------- */
  const WD_WORDS = [['montag', 'mo'], ['dienstag', 'di'], ['mittwoch', 'mi'], ['donnerstag', 'do'], ['freitag', 'fr'], ['samstag', 'sa'], ['sonntag', 'so']];
  const SYN = {
    studium: ['uni', 'vorlesung', 'vorlesungen', 'hochschule', 'hdm', 'studium', 'seminar', 'vl', 'campus'],
    gym: ['gym', 'fitness', 'fitnessstudio', 'training', 'trainieren', 'sport', 'pumpen', 'workout', 'krafttraining'],
    lernen: ['lernen', 'lernzeit', 'bib', 'bibliothek', 'büffeln'],
    arbeit: ['arbeit', 'arbeiten', 'job', 'werkstudent', 'büro', 'porsche']
  };
  const STOP = new Set(['am', 'um', 'von', 'bis', 'ab', 'ich', 'habe', 'hab', 'noch', 'dann', 'mit', 'zum', 'zur', 'und', 'uhr', 'für', 'fuer', 'ein', 'eine', 'einen', 'termin', 'in', 'im', 'an', 'der', 'die', 'das', 'den', 'dem', 'gehe', 'geh', 'gehen', 'muss', 'will', 'möchte', 'bitte', 'trag', 'trage', 'ein', 'plane', 'planen', 'mal', 'auch', 'so', 'gegen', 'danach', 'anschließend', 'später', 'stunde', 'stunden', 'std', 'min', 'minuten', 'h', 'nächste', 'nächsten', 'nächster', 'woche', 'diese', 'diesen', 'kommenden', 'kommende', 'morgens', 'vormittags', 'mittags', 'nachmittags', 'abends', 'früh', 'heute', 'morgen', 'übermorgen', 'halbe', 'anderthalb', 'eineinhalb', 'zwei', 'drei', 'halb', 'viertel', 'dreiviertel', 'nach', 'vor', 'tag', 'tagen', 'jeweils', 'immer',
    'jeden', 'jede', 'jedes', 'jeder', 'zum', 'vom', 'einschließlich', 'inklusive', 'wöchentlich', 'täglich', 'monatlich', 'jährlich', 'alle', 'wochen', 'ganztags', 'ganztägig']);
  const NUMWORD = { eine: 1, einer: 1, ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 };

  function matchTemplate(text, templates) {
    const words = text.toLowerCase().match(/[a-zäöüß0-9]+/g) || [];
    let best = null, bestLen = 0;
    for (const t of templates) {
      const name = t.name.toLowerCase();
      const parts = name.match(/[a-zäöüß0-9]+/g) || [name];
      if (parts.every(p => words.includes(p)) && name.length > bestLen) { best = t; bestLen = name.length; }
      else if (!best && words.some(w => w.length >= 4 && (w.startsWith(parts[0]) || parts[0].startsWith(w)) && Math.min(w.length, parts[0].length) >= 4)) { best = t; bestLen = 1; }
    }
    if (best) return { tpl: best, words: best.name.toLowerCase().match(/[a-zäöüß0-9]+/g) || [] };
    for (const [key, syns] of Object.entries(SYN)) {
      const hit = syns.find(s => words.includes(s));
      if (!hit) continue;
      const t = templates.find(x => x.name.toLowerCase() === key || x.id === key);
      if (t) return { tpl: t, words: [hit] };
    }
    return null;
  }

  function nextWeekday(now, idx, forceNext) {
    const today = startOfDay(now);
    let diff = (idx - wd(today) + 7) % 7;
    if (forceNext) diff = diff === 0 ? 7 : diff;
    return addDays(today, diff);
  }

  const WORDNUM = { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6 };
  const dateFrom = (m, ctx) => {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : ctx.now.getFullYear();
    let d = new Date(y, Number(m[2]) - 1, Number(m[1]));
    if (!m[3] && d < addDays(startOfDay(ctx.now), -1)) d = new Date(y + 1, Number(m[2]) - 1, Number(m[1]));
    return d;
  };

  function parseSegment(seg, ctx) {
    let s = ' ' + seg.toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ') + ' ';
    const out = { date: null, start: null, end: null, minutes: null, tpl: null, title: '', partOfDay: null, repeat: null, allDay: false, endDate: null };
    const cut = re => { const m = re.exec(s); if (m) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return m; };
    let m;
    /* Ganztags */
    if (cut(/\s(?:ganztags|ganztägig|den\s+ganzen\s+tag|ganzer\s+tag)\s/)) out.allDay = true;
    /* Wiederholung: "jeden Montag", "montags", "wöchentlich", "alle 2 Wochen", "jeden Monat", "jedes Jahr" */
    let rep = null;
    if (cut(/\s(?:jeden|jede[ns]?)\s+tag\s|\stäglich\s/)) rep = { freq: 'daily' };
    else if ((m = cut(/\salle\s+(\d+|zwei|drei|vier|fünf|sechs)\s+wochen\s/))) rep = { freq: 'weekly', interval: /^\d+$/.test(m[1]) ? Number(m[1]) : WORDNUM[m[1]] };
    else if ((m = cut(/\salle\s+(\d+|zwei|drei|vier|sechs)\s+monate\s/))) rep = { freq: 'monthly', interval: /^\d+$/.test(m[1]) ? Number(m[1]) : WORDNUM[m[1]] };
    else if (cut(/\s(?:jede|jeder)\s+woche\s|\swöchentlich\s/)) rep = { freq: 'weekly' };
    else if (cut(/\s(?:jeden|jedes)\s+monat\s|\smonatlich\s/)) rep = { freq: 'monthly' };
    else if (cut(/\sjedes\s+jahr\s|\sjährlich\s/)) rep = { freq: 'yearly' };
    if (/§r[0-6,]+§/.test(s)) { s = s.replace('§r', '§t'); rep = { ...(rep && rep.freq === 'weekly' ? rep : {}), freq: 'weekly' }; }
    if ((m = /\sjeden\s+(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\s/.exec(s))) {
      s = s.replace(/\sjeden\s+(?=(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\s)/, ' ');
      rep = { ...(rep && rep.freq === 'weekly' ? rep : {}), freq: 'weekly' };
    } else if (/\s(montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags)\s/.test(s)) rep = { ...(rep && rep.freq === 'weekly' ? rep : {}), freq: 'weekly' };
    /* Enddatum: "bis zum 31.3." (bei Serien das Ende, sonst mehrtägig) */
    let untilDate = null;
    if ((m = cut(/\sbis\s+(?:zum\s+|einschließlich\s+|inklusive\s+)?(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?=[\s,])/))) untilDate = dateFrom(m, ctx);
    /* Datum */
    const nextWeek = /\s(nächste|kommende)n?\s+woche\s/.test(s);
    const dayList = /§t([0-6,]+)§/.exec(s);
    if (dayList) {
      cut(/§t[0-6,]+§/);
      if (nextWeek) cut(/\s(nächste|kommende)n?\s+woche\s/);
      /* Eine Liste meint eine Woche: diese, wenn der erste Tag noch kommt, sonst die nächste */
      const idx = dayList[1].split(',').map(Number);
      let base = weekStart(ctx.now);
      if (nextWeek || idx[0] < wd(ctx.now)) base = addDays(base, 7);
      let add = 0;
      out.dates = idx.map((i, k) => { if (k && i < idx[k - 1]) add += 7; return addDays(base, i + add); });
      out.date = out.dates[0];
    } else if ((m = cut(/\sin\s+(\d+|einem|zwei|drei|vier|fünf|sechs|sieben)\s+tag(?:en)?\s/))) {
      const n = /^\d+$/.test(m[1]) ? Number(m[1]) : { einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7 }[m[1]];
      out.date = addDays(startOfDay(ctx.now), n);
    } else if ((m = cut(/\sin\s+einer\s+woche\s/))) out.date = addDays(startOfDay(ctx.now), 7);
    else if ((m = cut(/\s(?:vom\s+|ab\s+(?:dem\s+)?|am\s+)?(\d{1,2})\.(\d{1,2})\.(\d{2,4})?(?=[\s,])/))) {
      out.date = dateFrom(m, ctx);
    } else if ((m = cut(/\sübermorgen\s/))) out.date = addDays(startOfDay(ctx.now), 2);
    else if ((m = cut(/\smorgen(?!s)\s/))) out.date = addDays(startOfDay(ctx.now), 1);
    else if ((m = cut(/\sheute\s/))) out.date = startOfDay(ctx.now);
    else {
      if (nextWeek) cut(/\s(nächste|kommende)n?\s+woche\s/);
      for (let i = 0; i < 7 && !out.date; i++) {
        const [long, short] = WD_WORDS[i];
        const re = new RegExp(`\\s(?:(nächste[nr]?|kommende[nr]?|diese[nr]?)\\s+)?(?:${long}s?|${short}\\.(?=\\s)|${short}(?=\\s+\\d))\\s`);
        if ((m = cut(re))) {
          const force = !!(m[1] && /nächst|kommend/.test(m[1]));
          let d = nextWeekday(ctx.now, i, force);
          if (nextWeek) { d = addDays(weekStart(ctx.now), 7 + i); }
          out.date = d;
        }
      }
      if (!out.date && /^\s(mo|di|mi|do|fr|sa)\s/.test(s)) {
        const i = WD_WORDS.findIndex(w => s.startsWith(' ' + w[1] + ' '));
        cut(new RegExp(`^\\s${WD_WORDS[i][1]}\\s`));
        out.date = nextWeekday(ctx.now, i, false);
      }
      if (!out.date && nextWeek) out.date = addDays(weekStart(ctx.now), 7);
    }
    /* Uhrzeit */
    const T = '(\\d{1,2})(?:[:.](\\d{2}))?';
    const okT = (h, mi) => h != null && Number(h) <= 24 && Number(mi || 0) < 60;
    if ((m = cut(/\s(?:um\s+|ab\s+|gegen\s+)?(halb|viertel\s+nach|viertel\s+vor|dreiviertel)\s+(\d{1,2})(?=[\s,])/)) && Number(m[2]) <= 24) {
      const h = Number(m[2]) * 60;
      out.start = /^halb/.test(m[1]) ? h - 30 : /nach/.test(m[1]) ? h + 15 : h - 15;
    } else if ((m = cut(new RegExp(`\\s(?:von\\s+|zwischen\\s+)?${T}\\s*(?:uhr\\s*)?(?:-|bis|und)\\s*${T}\\s*(?:uhr)?(?=[\\s,])`))) && okT(m[1], m[2]) && okT(m[3], m[4])) {
      out.start = Number(m[1]) * 60 + Number(m[2] || 0);
      out.end = Number(m[3]) * 60 + Number(m[4] || 0);
      if (out.end <= out.start && out.end + 12 * 60 > out.start) out.end += 12 * 60;
    } else if ((m = cut(new RegExp(`\\s(?:um|ab|gegen|von)\\s+${T}\\s*(?:uhr)?(?=[\\s,])`))) && okT(m[1], m[2])) {
      out.start = Number(m[1]) * 60 + Number(m[2] || 0);
    } else if ((m = cut(new RegExp(`\\s(\\d{1,2})[:.](\\d{2})\\s*(?:uhr)?(?=[\\s,])`))) && okT(m[1], m[2])) {
      out.start = Number(m[1]) * 60 + Number(m[2]);
    } else if ((m = cut(/\s(\d{1,2})\s*uhr(?=[\s,])/)) && okT(m[1], 0)) {
      out.start = Number(m[1]) * 60;
    }
    /* Dauer */
    if ((m = cut(/\s(?:für\s+)?(\d+(?:[.,]\d+)?)\s*(h|std\.?|stunden?|min\.?|minuten?)(?=[\s,])/))) {
      const v = Number(m[1].replace(',', '.'));
      out.minutes = Math.round(/^min/.test(m[2]) ? v : v * 60);
    } else if ((m = cut(/\s(?:für\s+)?(anderthalb|eineinhalb)\s+stunden?\s/))) out.minutes = 90;
    else if ((m = cut(/\s(?:für\s+)?(?:eine\s+)?halbe\s+stunde\s/))) out.minutes = 30;
    else if ((m = cut(/\s(?:für\s+)?(eine|einer|ein|zwei|drei|vier|fünf|sechs)\s+stunden?\s/))) out.minutes = NUMWORD[m[1]] * 60;
    /* Nackte Zahl als Uhrzeit, z. B. "Gym 18" */
    if (out.start == null && (m = cut(/\s(?:um\s+)?([5-9]|1\d|2[0-3])(?=[\s,])/))) out.start = Number(m[1]) * 60;
    /* Tageszeit als Hinweis */
    if ((m = /\s(früh|morgens|vormittags|mittags|nachmittags|abends)\s/.exec(s))) out.partOfDay = m[1];
    if (out.start != null && out.start < 12 * 60 && out.partOfDay && /nachmittags|abends/.test(out.partOfDay) && out.start < 12 * 60) {
      out.start += 12 * 60; if (out.end != null && out.end < out.start) out.end += 12 * 60;
    }
    if (out.start == null && out.partOfDay) out.start = { früh: 8 * 60, morgens: 8 * 60, vormittags: 9 * 60, mittags: 12 * 60, nachmittags: 15 * 60, abends: 18 * 60 }[out.partOfDay];
    /* Baustein */
    const mt = matchTemplate(s, ctx.templates);
    if (mt) { out.tpl = mt.tpl; mt.words.forEach(w => { s = s.replace(new RegExp(`\\s${w}\\w*\\s`), ' '); }); }
    /* Titel: alles, was übrig bleibt, ohne Füllwörter am Rand ("Treffen mit Erik" bleibt ganz) */
    const left = (s.match(/[a-zäöüß0-9-]+/gi) || []).filter(w => !/^\d+$/.test(w) && w !== '-');
    let i0 = left.findIndex(w => !STOP.has(w)), i1 = left.length - 1;
    while (i1 >= 0 && STOP.has(left[i1])) i1--;
    if (!out.tpl && i0 >= 0) {
      const want = left.slice(i0, i1 + 1);
      const orig = seg.match(/[A-Za-zÄÖÜäöüß0-9-]+/g) || [];
      const words = [];
      let k = 0;
      for (const w of orig) { if (k < want.length && w.toLowerCase() === want[k]) { words.push(w); k++; } }
      out.title = (words.length === want.length ? words : want).join(' ');
      out.title = out.title.charAt(0).toUpperCase() + out.title.slice(1);
    }
    /* Serie oder mehrtägig */
    if (rep) {
      if (out.dates && rep.freq === 'weekly') {
        rep.days = out.dates.map(wd);
        const t0 = startOfDay(ctx.now);
        for (let i = 0; i < 7; i++) { const d = addDays(t0, i); if (rep.days.includes(wd(d))) { out.date = d; break; } }
        out.dates = null;
      }
      else if (rep.freq === 'weekly' && out.date) rep.days = [wd(out.date)];
      if (untilDate) rep.until = dayKey(untilDate);
      out.repeat = rep;
    } else if (untilDate) {
      if (!out.date) out.date = startOfDay(ctx.now);
      if (untilDate > out.date) { out.endDate = untilDate; if (out.start == null) out.allDay = true; }
    }
    if (out.allDay) { out.start = null; out.end = null; }
    return out;
  }

  function parseText(text, ctx) {
    const c = { now: ctx.now || new Date(), templates: ctx.templates || [] };
    let raw = String(text || '').replace(/[–—]/g, '-').trim();
    if (!raw) return { items: [], unclear: [] };
    /* Tagesbereiche und Tageslisten in ein Kürzel verwandeln: "Mo bis Fr", "Mo-Fr", "Mo, Mi und Fr" */
    const WDN = '(montags?|dienstags?|mittwochs?|donnerstags?|freitags?|samstags?|sonntags?|mo|di|mi|do|fr|sa|so)\\.?';
    const idxOf = w => WD_WORDS.findIndex(([l, sh]) => w.toLowerCase().replace(/\.$/, '').replace(/s$/, '') === l || w.toLowerCase().replace(/\.$/, '') === sh);
    /* Mehrzahl ("montags und mittwochs") heißt: jede Woche */
    const plural = s => /[a-zäöü]{4,}s$/i.test(s.trim()) && !/^(mo|di|mi|do|fr|sa|so)$/i.test(s.trim());
    raw = raw.replace(new RegExp(`\\b${WDN}\\s*(?:-|bis)\\s*${WDN}(?![a-zäöüß])`, 'gi'), (all, a, b) => {
      const i = idxOf(a), j = idxOf(b);
      if (i < 0 || j < 0 || i === j) return all;
      const list = [];
      for (let k = i; ; k = (k + 1) % 7) { list.push(k); if (k === j) break; }
      return ` §${plural(a) || plural(b) ? 'r' : 't'}${list.join(',')}§ `;
    });
    raw = raw.replace(new RegExp(`\\b${WDN}((?:\\s*(?:,|/|und)\\s*${WDN.replace('(', '(?:')})+)(?![a-zäöüß])`, 'gi'), all => {
      const words = all.split(/\s*(?:,|\/|\bund\b)\s*/i).map(x => x.trim()).filter(Boolean);
      const list = words.map(idxOf);
      if (list.some(i => i < 0) || words.every(w => /^so\.?$/i.test(w))) return all;
      return ` §${words.some(plural) ? 'r' : 't'}${Array.from(new Set(list)).join(',')}§ `;
    });
    const parts = [];
    raw.split(/,(?!\d)|;|\n|\s+(?=(?:und\s+)?(?:danach|dann|anschließend|anschliessend|im anschluss|später)\b)/i).forEach(p => {
      const t = p.trim();
      if (!t) return;
      const after = /^(?:und\s+)?(danach|dann|anschließend|anschliessend|im anschluss|später)\b/i.test(t);
      const body = t.replace(/^(?:und\s+)?(danach|dann|anschließend|anschliessend|im anschluss|später)\b\s*/i, '');
      /* "Gym und Lernen" nur trennen, wenn rechts etwas Eigenes steht */
      const und = body.split(/\s+und\s+/i);
      const range = und.some((u, i) => i > 0 && /\d\s*(uhr)?$/i.test(und[i - 1].trim()) && /^\d/.test(u.trim()));
      if (und.length > 1 && !range && und.slice(1).every(u => matchTemplate(' ' + u.toLowerCase() + ' ', c.templates) || /\d/.test(u))) {
        und.forEach((u, i) => parts.push({ text: u, after: i === 0 ? after : !/\d/.test(u) }));
      } else parts.push({ text: body, after });
    });
    const items = [], unclear = [];
    let lastDate = null;
    for (const p of parts) {
      const r = parseSegment(p.text, c);
      if (!r.tpl && !r.title) { if (r.date && !items.length) { lastDate = r.date; continue; } if (r.date && items.length) { items[items.length - 1].date = dayKey(r.date); continue; } unclear.push(p.text); continue; }
      /* Ein einzelnes Wort ohne Zeit, Tag oder Dauer ist eher ein Tippfehler als ein Termin */
      if (!r.tpl && r.start == null && !r.date && !r.dates && !r.minutes && !p.after && !r.repeat && !r.allDay) { unclear.push(p.text.trim()); continue; }
      const dates = r.dates || [r.date || lastDate];
      lastDate = dates[dates.length - 1] || lastDate;
      let minutes = r.minutes || (r.start != null && r.end != null ? r.end - r.start : null) || (r.tpl ? r.tpl.minutes : 60);
      const allDay = r.allDay || !!(r.tpl && r.tpl.allDay && r.start == null);
      dates.forEach((date, k) => items.push({
        tplId: r.tpl ? r.tpl.id : null,
        title: r.tpl ? r.tpl.name : r.title,
        date: date ? dayKey(date) : null,
        start: allDay ? null : r.start != null ? `${pad(Math.floor(r.start / 60) % 24)}:${pad(r.start % 60)}` : null,
        minutes: Math.max(5, Math.min(1440, minutes)),
        after: !allDay && k === 0 && p.after && r.start == null,
        allDay,
        endDate: r.endDate ? dayKey(r.endDate) : null,
        repeat: r.repeat ? normRule(r.repeat, date || null) : null,
        source: 'local'
      }));
    }
    return resolveItems(items, { ...c, unclear });
  }

  /* Fehlende Daten auffüllen: Datum vom Vorgänger, "danach" startet nach dem Ende inklusive Fahrt */
  function resolveItems(items, ctx) {
    const now = ctx.now || new Date();
    const tpls = {};
    (ctx.templates || []).forEach(t => { tpls[t.id] = t; });
    const out = [];
    let prev = null;
    for (const it of items) {
      const x = { ...it, warn: [] };
      const t = x.tplId ? tpls[x.tplId] : null;
      if (!x.date && prev) x.date = prev.date;
      if (!x.start && x.after && prev && prev.start) {
        const pt = prev.tplId ? tpls[prev.tplId] : null;
        const endMin = toMin(prev.start) + prev.minutes + (pt ? sumMin(pt.after || []) : 0);
        const nt = t ? sumMin(t.before || []) : 0;
        let sm = endMin + nt;
        sm = Math.ceil(sm / 15) * 15;
        if (sm < 24 * 60) x.start = `${pad(Math.floor(sm / 60))}:${pad(sm % 60)}`;
      }
      if (!x.date) {
        const sm = toMin(x.start);
        x.date = dayKey(sm != null && atMin(now, sm) < now && !x.repeat ? addDays(startOfDay(now), 1) : startOfDay(now));
      }
      x.allDay = !!x.allDay;
      if (x.allDay) { x.start = null; x.after = false; }
      if (x.endDate && (!x.allDay || x.endDate <= x.date)) x.endDate = null;
      /* Serien beginnen beim nächsten Vorkommen, das noch nicht vorbei ist */
      if (x.repeat) {
        x.repeat = normRule(x.repeat, fromKey(x.date));
        const st = x.allDay ? fromKey(x.date) : x.start ? at(fromKey(x.date), x.start) : null;
        if (st && x.repeat) {
          const first = alignStart(x.repeat, st);
          const nx = nextOccurrence(x.repeat, first, x.allDay ? startOfDay(now) : now);
          x.date = dayKey(nx);
        }
      }
      if (!x.start && !x.allDay) x.warn.push('Uhrzeit fehlt');
      if (x.start && at(fromKey(x.date), x.start) < now) x.warn.push('liegt in der Vergangenheit');
      if (x.allDay && fromKey(x.date) < startOfDay(now)) x.warn.push('liegt in der Vergangenheit');
      out.push(x);
      prev = x;
    }
    return { items: out, unclear: ctx.unclear || [] };
  }

  /* ---------- Texteingabe mit KI ---------- */
  function buildPrompt(text, ctx) {
    const now = ctx.now || new Date();
    const days = [];
    for (let i = 0; i < 15; i++) {
      const d = addDays(startOfDay(now), i);
      days.push(`${WD_LONG[wd(d)]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} = ${dayKey(d)}${i === 0 ? ' (heute)' : i === 1 ? ' (morgen)' : ''}`);
    }
    const tpls = (ctx.templates || []).map(t => {
      const b = sumMin(t.before || []), a = sumMin(t.after || []);
      return `- id "${t.id}": ${t.name}, ${t.minutes} min${t.location ? ', Ort ' + t.location : ''}${b ? `, ${b} min Fahrt davor` : ''}${a ? `, ${a} min Fahrt danach` : ''}`;
    }).join('\n');
    return `Du wandelst eine kurze deutsche Notiz in Kalendereinträge für einen Wochenplaner um.

Jetzt: ${WD_LONG[wd(now)]}, ${dayKey(now)}, ${hhmm(now)} Uhr.
Die nächsten Tage:
${days.join('\n')}

Bausteine des Nutzers (Vorlagen mit fester Dauer und Fahrtzeit):
${tpls || '(keine)'}

Regeln:
- Ordne jeden Eintrag einem Baustein zu, wenn er gemeint ist. Uni, Vorlesung oder Hochschule bedeuten den Baustein für Studium, Fitness oder Training den für Gym und so weiter. Sonst tplId null und ein kurzer Titel.
- date im Format YYYY-MM-DD aus der Liste oben. Ohne Datumsangabe gilt das Datum des vorherigen Eintrags, beim ersten Eintrag heute.
- start im Format HH:MM in 24 Stunden. "10 bis 14" heißt start 10:00 und minutes 240. "abends" ohne Uhrzeit heißt 18:00, "morgens" 08:00, "mittags" 12:00, "nachmittags" 15:00.
- minutes ist die Dauer des Termins selbst ohne Fahrt. Ohne Angabe nimm die Dauer des Bausteins, sonst 60.
- Werden mehrere Tage genannt (zum Beispiel Mo bis Fr oder Mo, Mi und Fr), gib für jeden Tag einen eigenen Eintrag aus.
- Steht "danach", "dann" oder "anschließend" ohne eigene Uhrzeit, setze after auf true und start auf null. Die App rechnet die Zeit dann selbst aus.
- Wiederholt sich etwas ("jeden Montag", "montags", "wöchentlich", "jeden Tag", "alle 2 Wochen", "jeden Monat", "jährlich"), gib dafür nur EINEN Eintrag mit repeat aus. date ist dann das erste Vorkommen ab heute. repeat hat die Form {"freq":"weekly","interval":1,"days":["MO","WE"],"until":null,"count":null}. freq ist daily, weekly, monthly oder yearly. days nur bei weekly, mit MO TU WE TH FR SA SU. until ist der letzte Tag als YYYY-MM-DD, wenn ein Ende genannt wird ("bis zum 31.3."), count die Anzahl, wenn eine genannt wird. Ohne Wiederholung ist repeat null.
- "ganztags", "den ganzen Tag" oder ganze Tage wie Urlaub bekommen allDay true und start null. Geht es über mehrere Tage ("Urlaub vom 24. bis 31.12."), ist date der erste und endDate der letzte Tag als YYYY-MM-DD.
- Erfinde nichts dazu. Was du nicht verstehst, kommt als kurzer Text in unclear.

Antworte nur mit JSON in genau dieser Form:
{"items":[{"tplId":"studium","title":"Studium","date":"2026-01-15","start":"10:00","minutes":240,"after":false,"allDay":false,"endDate":null,"repeat":null}],"unclear":[]}

Notiz:
"""${String(text).slice(0, 2000)}"""`;
  }

  function normalizeAI(data, ctx) {
    const tpls = {};
    (ctx.templates || []).forEach(t => { tpls[t.id] = t; });
    const list = data && Array.isArray(data.items) ? data.items : Array.isArray(data) ? data : [];
    const items = [];
    for (const r of list.slice(0, 30)) {
      if (!r || typeof r !== 'object') continue;
      const tplId = r.tplId != null && tpls[String(r.tplId)] ? String(r.tplId) : null;
      const title = String(r.title || (tplId ? tpls[tplId].name : '') || '').trim().slice(0, 80);
      if (!tplId && !title) continue;
      const date = /^\d{4}-\d{2}-\d{2}$/.test(String(r.date || '')) ? String(r.date) : null;
      const st = /^(\d{1,2}):(\d{2})$/.exec(String(r.start || ''));
      const start = st && Number(st[1]) < 24 && Number(st[2]) < 60 ? `${pad(Number(st[1]))}:${st[2]}` : null;
      let minutes = Math.round(Number(r.minutes));
      if (!(minutes >= 5 && minutes <= 1440)) minutes = tplId ? tpls[tplId].minutes : 60;
      const allDay = r.allDay === true;
      const endDate = allDay && /^\d{4}-\d{2}-\d{2}$/.test(String(r.endDate || '')) ? String(r.endDate) : null;
      let repeat = null;
      if (r.repeat && typeof r.repeat === 'object') {
        const days = (Array.isArray(r.repeat.days) ? r.repeat.days : []).map(x => typeof x === 'number' ? x : RR_DAYS.indexOf(String(x).toUpperCase().slice(0, 2))).filter(x => x >= 0 && x <= 6);
        repeat = normRule({ freq: String(r.repeat.freq || '').toLowerCase(), interval: r.repeat.interval, days, until: r.repeat.until, count: r.repeat.count }, date ? fromKey(date) : null);
      }
      items.push({ tplId, title: tplId ? tpls[tplId].name : title, date, start: allDay ? null : start, minutes, after: !allDay && !!r.after && !start, allDay, endDate, repeat, source: 'ki' });
    }
    const unclear = Array.isArray(data && data.unclear) ? data.unclear.map(String).filter(Boolean).slice(0, 5) : [];
    return resolveItems(items, { ...ctx, unclear });
  }

  /* ---------- Fahrzeit schätzen lassen (ohne Karten, Claude schätzt aus Erfahrung) ---------- */
  const MODES = { transit: 'Bus und Bahn', car: 'Auto', bike: 'Fahrrad', walk: 'zu Fuß' };
  const cleanPlace = s => String(s || '').replace(/["“”„\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
  function buildTravelPrompt(from, to, mode) {
    return `Schätze die übliche Reisezeit für eine einfache Strecke, so wie jemand sie aus Erfahrung kennt. Du hast keine Karte, rechne mit deinem Wissen über die Orte.

Von: "${cleanPlace(from)}"
Nach: "${cleanPlace(to)}"
Verkehrsmittel: ${MODES[mode] || MODES.transit}

Rechne mit normalem Verkehr an einem Werktag, von Tür zu Tür: Fußwege zur Haltestelle, Umstiege und Wartezeit bei Bus und Bahn, Parkplatzsuche beim Auto. Ohne zusätzlichen Puffer.
Sind die Orte ohne Land angegeben, liegen sie wahrscheinlich in Deutschland.

Antworte nur mit JSON in genau dieser Form:
{"minutes":35,"summary":"S1 nach Stuttgart Hbf, dann U-Bahn, etwa 35 Minuten","known":true}
summary ist ein kurzer deutscher Satz mit dem Weg. Kennst du einen der Orte nicht sicher, setze known auf false und gib trotzdem deine beste Schätzung oder null.`;
  }
  /* Aufrunden auf 5 Minuten */
  /* Fahrzeit ohne Claude: aus Luftlinie und Straßenroute (OpenStreetMap) mit Faustregeln je Verkehrsmittel.
     d = { straightKm, roadKm, carMin, from, to } */
  const distKm = (a, b) => {
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  };
  const kmText = km => km < 10 ? String(Math.round(km * 10) / 10).replace('.', ',') : String(Math.round(km));
  function travelFromRoute(d, mode) {
    const s = Number(d.straightKm) || 0;
    const road = Number(d.roadKm) > 0 ? Number(d.roadKm) : s * 1.3;
    const car = Number(d.carMin) > 0 ? Number(d.carMin) : null;
    const walkKm = Math.min(road, s * 1.35);
    const where = d.from && d.to ? `Von ${d.from} nach ${d.to}: ` : '';
    if (s < 0.05) return { minutes: null, raw: null, summary: 'Start und Ziel liegen am selben Ort.', known: false };
    let raw, how, known = true;
    if (mode === 'car') {
      raw = car != null ? car * 1.15 + 5 : road / 45 * 60 + 8;
      how = car != null ? `${kmText(road)} km Straße, ohne Verkehr ${Math.round(car)} min, dazu etwas Verkehr und Parken` : `etwa ${kmText(road)} km Straße`;
    } else if (mode === 'bike') {
      raw = road / 15 * 60 + 3; how = `${kmText(road)} km mit etwa 15 km/h`;
    } else if (mode === 'walk') {
      raw = walkKm / 4.8 * 60; how = `${kmText(walkKm)} km zu Fuß`;
    } else if (s < 1.2) {
      raw = walkKm / 4.8 * 60; how = `nur ${kmText(walkKm)} km, zu Fuß gerechnet`;
    } else {
      /* Bus und Bahn: Wege zur Haltestelle und Warten, in der Stadt etwa 28 km/h, auf langen Strecken schneller */
      raw = 12 + Math.min(road, 30) / 28 * 60 + Math.max(0, road - 30) / 70 * 60;
      how = `${kmText(road)} km, grob aus der Entfernung geschätzt`; known = false;
    }
    if (!(raw > 0) || raw > 24 * 60) return { minutes: null, raw: null, summary: 'Die Strecke ist zu weit für eine Schätzung.', known: false };
    return { minutes: Math.max(5, Math.min(600, Math.ceil(raw / 5) * 5)), raw: Math.round(raw), summary: `${where}${how}.`, known };
  }

  function normalizeTravel(data) {
    const raw = Number(data && data.minutes);
    if (!(raw > 0 && raw < 24 * 60)) return { minutes: null, raw: null, summary: String((data && data.summary) || '').slice(0, 200), known: false };
    return { minutes: Math.max(5, Math.min(600, Math.ceil(raw / 5) * 5)), raw: Math.round(raw), summary: String((data && data.summary) || '').slice(0, 200), known: data.known !== false };
  }

  const MC = {
    pad, addMin, addDays, minsOf, startOfDay, dayKey, fromKey, hhmm, toMin, atMin, at, wd, weekStart, byStart, fmtDur, fmtHours, sumMin,
    WD_LONG, WD_SHORT, MONTHS, MARK, parseMark, markLine, tagDesc, withFlags, withMeta, adoptDesc, normFlags, rid, occGid, baseGid, stamp, joinDe,
    htmlText, plainDesc, infoOf, withInfo, infoLinks,
    layout, placeKey, groupEvents, planTravel, overlaps, busyIntervals, isFree,
    RR_DAYS, normRule, alignStart, buildRRule, parseRRule, describeRule, expandRule, nextOccurrence, utcStamp,
    computeStats, goalProgress, suggestSlots, parseText, resolveItems, buildPrompt, normalizeAI, matchTemplate,
    MODES, buildTravelPrompt, normalizeTravel, travelFromRoute, distKm
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = MC;
  else root.ModularCore = MC;
})(typeof window !== 'undefined' ? window : globalThis);
