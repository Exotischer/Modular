/* Modular: Speicher-Schichten.
   Drei Kalender-Quellen mit gleicher Schnittstelle:
   - claudeCalendar: Google Kalender über die Verbindung in Claude (läuft als Artifact, ohne Setup)
   - googleCalendar: Google Kalender direkt per Google-Login (eigenständige Web-App, z. B. GitHub Pages)
   - localCalendar:  Demo im Browser
   Dazu drei Ablagen für Bausteine und Einstellungen: dbPrefs (Claude), drivePrefs (Google Drive), localPrefs. */
window.ModularBackends = (() => {
  'use strict';

  const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin'; } catch { return 'Europe/Berlin'; } })();
  const pad = n => String(n).padStart(2, '0');
  const localISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
  const dateOnly = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const MC = () => window.ModularCore;

  class BackendError extends Error {
    constructor(code, message, extra = {}) {
      super(message);
      this.code = code;
      this.retryable = !!extra.retryable;
      this.retryAfterMs = extra.retryAfterMs || 0;
      this.action = extra.action || null;
    }
  }

  const arr = (p, ...keys) => {
    if (Array.isArray(p)) return p;
    for (const k of keys) if (p && Array.isArray(p[k])) return p[k];
    return [];
  };
  const pickEvent = p => {
    if (!p || typeof p !== 'object') return null;
    if (p.id && (p.start || p.summary !== undefined)) return p;
    for (const k of ['event', 'createdEvent', 'updatedEvent', 'result']) if (p[k] && p[k].id) return p[k];
    return null;
  };
  const systemCal = id => /#(holiday|weeknum|contacts|other)@/.test(id) || /@group\.v\.calendar\.google\.com$/.test(id) || /#.*@import\./.test(id);

  /* ---------- Claude: Google Kalender über die Verbindung ---------- */
  const SERVER = 'Google Calendar';

  function mcpError(err) {
    const code = (err && err.code) || 'upstream_error';
    const msg = {
      server_not_connected: 'Google Kalender ist in Claude nicht verbunden. Füge ihn in den Claude-Einstellungen unter Connectors hinzu.',
      needs_reauth: 'Die Verbindung zu Google Kalender ist abgelaufen. Verbinde ihn in den Claude-Einstellungen unter Connectors neu.',
      selection_required: 'Du hast mehrere Google-Kalender-Verbindungen. Wähle in Claude aus, welche diese Seite nutzen soll.',
      not_in_manifest: 'Google Kalender ist für diese Seite ausgeschaltet.',
      blocked_by_policy: 'Diese Kalender-Funktion ist hier nicht verfügbar.',
      approval_required: 'Modular braucht deine Erlaubnis für Google Kalender.',
      consent_required: 'Modular braucht deine Erlaubnis für Google Kalender.',
      server_unavailable: 'Google Kalender antwortet gerade nicht.',
      upstream_error: 'Google Kalender antwortet gerade nicht.',
      rate_limited: 'Kurz zu viele Anfragen. Gleich nochmal versuchen.',
      response_too_large: 'Zu viele Termine auf einmal. Wähle eine kürzere Ansicht.',
      not_granted: 'Verbindungen sind in dieser Ansicht nicht verfügbar.',
      capability_disabled: 'Verbindungen sind in dieser Ansicht nicht verfügbar.',
      capability_removed: 'Verbindungen sind in dieser Ansicht nicht verfügbar.',
      held_export: (err && err.message) || 'Verbindungen sind für diese Seite hier nicht verfügbar.',
      tool_error: 'Google hat die Anfrage abgelehnt.' + (err && err.message && err.message.length < 200 ? ' ' + err.message : ''),
      bad_request: 'Die Anfrage an Google Kalender war fehlerhaft.',
      transform_error: 'Die Anfrage an Google Kalender war fehlerhaft.',
      cancelled: 'Abgebrochen.',
      user_changed: 'Das Konto hat gewechselt. Die Seite lädt neu.'
    }[code] || 'Google Kalender antwortet gerade nicht.';
    const action = (code === 'approval_required' || code === 'consent_required') ? 'approve'
      : (code === 'server_unavailable' || code === 'upstream_error' || code === 'rate_limited') ? 'retry' : null;
    return new BackendError(code, msg, { retryable: !!(err && err.retryable), retryAfterMs: err && err.retryAfterMs, action });
  }

  function claudeCalendar(mcp) {
    const call = async (tool, input) => {
      let r;
      try { r = await mcp.callTool(SERVER, tool, input, { cache: false }); }
      catch (err) { throw mcpError(err); }
      let p = r && r.payload !== undefined ? r.payload : r;
      if (typeof p === 'string') { try { p = JSON.parse(p); } catch { /* Text bleibt Text */ } }
      return p;
    };
    const reminderFields = (input, rem) => {
      if (rem === 'default' || rem === undefined || rem === null) input.useDefaultReminders = true;
      else if (rem === 'none') input.useDefaultReminders = false;
      else input.overrideReminders = [{ method: 'popup', minutes: Number(rem) }];
    };
    return {
      kind: 'claude',
      label: 'Google Kalender über Claude',
      canCreateCalendar: false,
      async listCalendars() {
        const p = await call('list_calendars', { pageSize: 250 });
        return arr(p, 'calendars', 'items').map(c => ({
          id: c.id,
          name: c.summaryOverride || c.summary || c.id,
          primary: !!c.primary || (!systemCal(c.id) && c.summary === c.id),
          writable: c.accessRole ? (c.accessRole === 'owner' || c.accessRole === 'writer') : !systemCal(c.id),
          color: c.backgroundColor || ''
        }));
      },
      async listEvents(calId, from, to) {
        let out = [], token = null;
        for (let i = 0; i < 6; i++) {
          const input = { calendarId: calId, startTime: localISO(from), endTime: localISO(to), timeZone: TZ, pageSize: 250 };
          if (token) input.pageToken = token;
          const p = await call('list_events', input);
          out = out.concat(arr(p, 'events', 'items'));
          token = p && p.nextPageToken;
          if (!token) break;
        }
        return out;
      },
      async createEvent(calId, ev) {
        const input = { calendarId: calId, summary: ev.summary, notificationLevel: 'NONE' };
        if (ev.allDay) { input.allDay = true; input.startTime = dateOnly(ev.start) + 'T00:00:00'; input.endTime = dateOnly(ev.end) + 'T00:00:00'; }
        else { input.startTime = localISO(ev.start); input.endTime = localISO(ev.end); input.timeZone = TZ; }
        if (ev.recurrence && ev.recurrence.length) input.recurrenceData = ev.recurrence.slice();
        if (ev.description) input.description = ev.description;
        if (ev.location) input.location = ev.location;
        if (ev.colorId) input.colorId = String(ev.colorId);
        reminderFields(input, ev.reminder);
        return pickEvent(await call('create_event', input));
      },
      async getEvent(calId, id) {
        return pickEvent(await call('get_event', { calendarId: calId, eventId: id }));
      },
      async updateEvent(calId, id, patch) {
        const input = { calendarId: calId, eventId: id, notificationLevel: 'NONE' };
        if (patch.allDay && patch.start && patch.end) { input.allDay = true; input.startTime = dateOnly(patch.start) + 'T00:00:00'; input.endTime = dateOnly(patch.end) + 'T00:00:00'; }
        else {
          if (patch.allDay === false) input.allDay = false;
          if (patch.start) { input.startTime = localISO(patch.start); input.timeZone = TZ; }
          if (patch.end) { input.endTime = localISO(patch.end); input.timeZone = TZ; }
        }
        if (patch.summary !== undefined) input.summary = patch.summary;
        if (patch.location !== undefined) input.location = patch.location;
        /* Leere Farbe lässt sich über den Connector nicht sicher zurücksetzen, dann bleibt sie */
        if (patch.colorId) input.colorId = String(patch.colorId);
        if (patch.description !== undefined) input.description = patch.description;
        if (patch.reminder !== undefined) reminderFields(input, patch.reminder);
        return pickEvent(await call('update_event', input));
      },
      async deleteEvent(calId, id) {
        await call('delete_event', { calendarId: calId, eventId: id, notificationLevel: 'NONE' });
      }
    };
  }

  /* ---------- Google direkt (eigenständige Web-App) ---------- */
  const API = 'https://www.googleapis.com/calendar/v3';
  const SCOPES = 'https://www.googleapis.com/auth/calendar https://www.googleapis.com/auth/drive.appdata';
  const TOKEN_KEY = 'modular.google.token.v1';

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error('Skript nicht geladen: ' + src));
      document.head.appendChild(s);
    });
  }

  function googleAuth(clientId) {
    let token = null, exp = 0, client = null;
    try {
      const saved = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
      if (saved && saved.exp > Date.now() + 60000) { token = saved.token; exp = saved.exp; }
    } catch { /* kein Speicher */ }
    const store = () => { try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp })); } catch { } };
    async function ensureClient() {
      if (!(window.google && google.accounts && google.accounts.oauth2)) await loadScript('https://accounts.google.com/gsi/client');
      if (!client) client = google.accounts.oauth2.initTokenClient({ client_id: clientId, scope: SCOPES, callback: () => { } });
      return client;
    }
    return {
      has: () => !!token && Date.now() < exp - 60000,
      token: () => token,
      async signIn() {
        const c = await ensureClient();
        return new Promise((res, rej) => {
          c.callback = r => {
            if (r && r.access_token) { token = r.access_token; exp = Date.now() + (Number(r.expires_in) || 3600) * 1000; store(); res(); }
            else rej(new BackendError('auth', 'Anmeldung abgebrochen.', { action: 'signin' }));
          };
          c.error_callback = () => rej(new BackendError('auth', 'Anmeldung abgebrochen.', { action: 'signin' }));
          c.requestAccessToken({ prompt: '' });
        });
      },
      signOut() {
        try { if (token && window.google) google.accounts.oauth2.revoke(token, () => { }); } catch { }
        token = null; exp = 0; try { localStorage.removeItem(TOKEN_KEY); } catch { }
      }
    };
  }

  function googleFetcher(auth) {
    return async function api(method, url, body, opts = {}) {
      if (!auth.has()) throw new BackendError('auth', 'Bitte mit Google anmelden.', { action: 'signin' });
      const headers = { Authorization: 'Bearer ' + auth.token() };
      let payload;
      if (body !== undefined) {
        if (opts.raw) { payload = body; headers['Content-Type'] = opts.contentType; }
        else { payload = JSON.stringify(body); headers['Content-Type'] = 'application/json'; }
      }
      let r;
      try { r = await fetch(url, { method, headers, body: payload }); }
      catch { throw new BackendError('offline', 'Keine Verbindung zu Google.', { retryable: true, action: 'retry' }); }
      if (r.status === 401) { auth.signOut(); throw new BackendError('auth', 'Deine Google-Anmeldung ist abgelaufen.', { action: 'signin' }); }
      if (!r.ok) {
        let msg = '';
        try { msg = (await r.json()).error.message; } catch { }
        const transient = r.status >= 500 || r.status === 429;
        throw new BackendError(transient ? 'server_unavailable' : 'tool_error', (transient ? 'Google antwortet gerade nicht.' : 'Google hat abgelehnt.') + (msg ? ' ' + msg : ''), { retryable: transient, action: transient ? 'retry' : null });
      }
      if (r.status === 204) return null;
      const text = await r.text();
      try { return text ? JSON.parse(text) : null; } catch { return text; }
    };
  }

  function googleCalendar(auth) {
    const api = googleFetcher(auth);
    const enc = encodeURIComponent;
    const when = d => ({ dateTime: d.toISOString(), timeZone: TZ });
    const reminders = rem => (rem === 'default' || rem == null) ? { useDefault: true }
      : rem === 'none' ? { useDefault: false, overrides: [] }
        : { useDefault: false, overrides: [{ method: 'popup', minutes: Number(rem) }] };
    return {
      kind: 'google',
      label: 'Google Kalender (eigene Anmeldung)',
      canCreateCalendar: true,
      api,
      async listCalendars() {
        const p = await api('GET', `${API}/users/me/calendarList?maxResults=250`);
        return arr(p, 'items').map(c => ({
          id: c.id, name: c.summaryOverride || c.summary || c.id, primary: !!c.primary,
          writable: c.accessRole === 'owner' || c.accessRole === 'writer', color: c.backgroundColor || ''
        }));
      },
      async listEvents(calId, from, to) {
        let out = [], token = '';
        for (let i = 0; i < 6; i++) {
          const q = `timeMin=${enc(from.toISOString())}&timeMax=${enc(to.toISOString())}&singleEvents=true&orderBy=startTime&maxResults=250${token ? '&pageToken=' + enc(token) : ''}`;
          const p = await api('GET', `${API}/calendars/${enc(calId)}/events?${q}`);
          out = out.concat(arr(p, 'items'));
          token = p && p.nextPageToken;
          if (!token) break;
        }
        return out;
      },
      async createEvent(calId, ev) {
        const body = { summary: ev.summary, start: ev.allDay ? { date: dateOnly(ev.start) } : when(ev.start), end: ev.allDay ? { date: dateOnly(ev.end) } : when(ev.end), reminders: reminders(ev.reminder) };
        if (ev.recurrence && ev.recurrence.length) body.recurrence = ev.recurrence.slice();
        if (ev.description) body.description = ev.description;
        if (ev.location) body.location = ev.location;
        if (ev.colorId) body.colorId = String(ev.colorId);
        return api('POST', `${API}/calendars/${enc(calId)}/events?sendUpdates=none`, body);
      },
      async getEvent(calId, id) {
        return api('GET', `${API}/calendars/${enc(calId)}/events/${enc(id)}`);
      },
      async updateEvent(calId, id, patch) {
        const body = {};
        const day = d => ({ date: dateOnly(d), dateTime: null, timeZone: null });
        const at = d => ({ ...when(d), date: null });
        if (patch.start) body.start = patch.allDay ? day(patch.start) : at(patch.start);
        if (patch.end) body.end = patch.allDay ? day(patch.end) : at(patch.end);
        if (patch.summary !== undefined) body.summary = patch.summary;
        if (patch.location !== undefined) body.location = patch.location;
        /* null setzt bei Google auf die Kalenderfarbe zurück */
        if (patch.colorId !== undefined) body.colorId = patch.colorId ? String(patch.colorId) : null;
        if (patch.description !== undefined) body.description = patch.description;
        if (patch.reminder !== undefined) body.reminders = reminders(patch.reminder);
        return api('PATCH', `${API}/calendars/${enc(calId)}/events/${enc(id)}?sendUpdates=none`, body);
      },
      async deleteEvent(calId, id) {
        await api('DELETE', `${API}/calendars/${enc(calId)}/events/${enc(id)}?sendUpdates=none`);
      },
      async createCalendar(name) {
        const c = await api('POST', `${API}/calendars`, { summary: name, timeZone: TZ });
        return { id: c.id, name: c.summary, primary: false, writable: true };
      }
    };
  }

  /* ---------- Demo im Browser ---------- */
  const DEMO_KEY = 'modular.demo.events.v1';
  const localRem = r => (r === 'default' || r == null) ? { useDefault: true } : r === 'none' ? { useDefault: false } : { useDefault: false, overrides: [{ method: 'popup', minutes: Number(r) }] };
  /* Die Demo verhält sich wie Google: Serien werden zu Vorkommen aufgelöst, einzelne Vorkommen
     lassen sich ändern oder löschen (Ausnahmen), ganztägige Termine haben ein Datum statt einer Uhrzeit. */
  function localCalendar() {
    let mem = null;
    const load = () => {
      if (mem) return mem;
      try { mem = JSON.parse(localStorage.getItem(DEMO_KEY) || 'null'); } catch { mem = null; }
      if (!Array.isArray(mem)) { mem = seed(); save(); }
      return mem;
    };
    const save = () => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(mem)); } catch { } };
    const id = () => 'd' + Math.random().toString(36).slice(2, 10);
    const fromDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
    const startOf = o => o.allDay ? fromDay(o.start) : new Date(o.start);
    const endOf = o => o.allDay ? fromDay(o.end) : new Date(o.end);
    const occKey = (d, allDay) => allDay ? dateOnly(d).replace(/-/g, '') : MC().utcStamp(d);
    const res = (o, extra = {}) => ({
      id: o.id, status: 'confirmed', summary: o.summary, description: o.description || '', location: o.location || '',
      colorId: o.colorId || undefined, htmlLink: '',
      start: o.allDay ? { date: o.start } : { dateTime: o.start }, end: o.allDay ? { date: o.end } : { dateTime: o.end },
      reminders: o.reminders || { useDefault: true },
      ...(o.recurrence ? { recurrence: o.recurrence.slice() } : {}),
      organizer: { self: true },
      ...extra
    });
    const stamp = (d, allDay) => allDay ? dateOnly(d) : d.toISOString();
    /* Vorkommen einer Serie, Ausnahmen eingerechnet */
    function instances(o, from, to) {
      const rule = MC().parseRRule(o.recurrence);
      const s0 = startOf(o), dur = endOf(o) - s0;
      const out = [];
      const pad2 = 40 * 864e5;
      for (const d of MC().expandRule(rule, s0, dur, new Date(+from - pad2), new Date(+to + pad2), 5000)) {
        const key = occKey(d, o.allDay);
        const ex = o.ex && o.ex[key];
        if (ex && ex.cancelled) continue;
        const inst = { ...o, ...(ex || {}), id: `${o.id}_${key}`, recurrence: undefined };
        if (!ex || !ex.start) { inst.start = stamp(d, o.allDay); inst.end = stamp(new Date(+d + dur), o.allDay); }
        const s = startOf(inst), e = endOf(inst);
        if (e > from && s < to) out.push(res(inst, { recurringEventId: o.id, originalStartTime: o.allDay ? { date: dateOnly(d) } : { dateTime: d.toISOString() } }));
      }
      return out;
    }
    const split = eid => { const i = String(eid).indexOf('_'); return i > 0 ? [eid.slice(0, i), eid.slice(i + 1)] : [eid, null]; };
    function apply(o, patch) {
      if (patch.allDay !== undefined || patch.start) {
        const allDay = patch.allDay !== undefined ? !!patch.allDay : !!o.allDay;
        if (patch.start) o.start = stamp(patch.start, allDay);
        if (patch.end) o.end = stamp(patch.end, allDay);
        o.allDay = allDay;
      } else if (patch.end) o.end = stamp(patch.end, !!o.allDay);
      if (patch.summary !== undefined) o.summary = patch.summary;
      if (patch.location !== undefined) o.location = patch.location;
      if (patch.colorId !== undefined) o.colorId = patch.colorId || undefined;
      if (patch.description !== undefined) o.description = patch.description;
      if (patch.reminder !== undefined) o.reminders = localRem(patch.reminder);
    }
    function seed() {
      const now = new Date();
      const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
      const at = (day, h, m = 0) => { const d = new Date(monday); d.setDate(d.getDate() + day); d.setHours(h, m, 0, 0); return d; };
      const mk = (summary, s, e, extra = {}) => ({ id: id(), summary, start: s.toISOString(), end: e.toISOString(), ...extra });
      const g = 'demo1', g2 = 'demo2';
      const tag = (name, gid, role, t) => `Geplant mit Modular (${name})\n#modular g=${gid} r=${role} t=${t}`;
      return [
        mk('Teammeeting', at(1, 9), at(1, 10, 30)),
        mk('Zahnarzt', at(3, 16), at(3, 17)),
        mk('Abendessen mit Freunden', at(4, 19), at(4, 22)),
        mk('Fußballtraining', at(1, 19), at(1, 20, 30), { recurrence: ['RRULE:FREQ=WEEKLY;BYDAY=TU'] }),
        mk('Hinfahrt', at(2, 8, 30), at(2, 10), { colorId: '8', description: tag('Studium', g, 'before', 'studium') }),
        mk('Studium', at(2, 10), at(2, 14), { colorId: '7', description: tag('Studium', g, 'main', 'studium') }),
        mk('Rückfahrt', at(2, 14), at(2, 15, 30), { colorId: '8', description: tag('Studium', g, 'after', 'studium') }),
        mk('Gym', at(4, 17), at(4, 19), { colorId: '11', description: tag('Gym', g2, 'main', 'gym') })
      ];
    }
    return {
      kind: 'local',
      label: 'Demo im Browser',
      canCreateCalendar: false,
      async listCalendars() { return [{ id: 'demo', name: 'Mein Kalender (Demo)', primary: true, writable: true }]; },
      async listEvents(calId, from, to) {
        const out = [];
        for (const o of load()) {
          if (o.recurrence) out.push(...instances(o, from, to));
          else if (endOf(o) > from && startOf(o) < to) out.push(res(o));
        }
        return out.sort((a, b) => new Date(a.start.dateTime || a.start.date) - new Date(b.start.dateTime || b.start.date));
      },
      async getEvent(calId, eid) {
        const [mid, key] = split(eid);
        const o = load().find(x => x.id === mid);
        if (!o) throw new BackendError('tool_error', 'Termin nicht gefunden.');
        if (!key) return res(o);
        const hit = instances(o, new Date(2000, 0, 1), new Date(2100, 0, 1)).find(x => x.id === eid);
        if (!hit) throw new BackendError('tool_error', 'Termin nicht gefunden.');
        return hit;
      },
      async createEvent(calId, ev) {
        const o = {
          id: id(), summary: ev.summary, allDay: !!ev.allDay, start: stamp(ev.start, !!ev.allDay), end: stamp(ev.end, !!ev.allDay),
          description: ev.description || '', location: ev.location || '', colorId: ev.colorId || undefined,
          reminders: localRem(ev.reminder)
        };
        if (ev.recurrence && ev.recurrence.length) { o.recurrence = ev.recurrence.slice(); o.ex = {}; }
        load().push(o); save();
        return res(o);
      },
      async updateEvent(calId, eid, patch) {
        const [mid, key] = split(eid);
        const o = load().find(x => x.id === mid);
        if (!o) throw new BackendError('tool_error', 'Termin nicht gefunden.');
        if (key && o.recurrence) {
          /* Ein Vorkommen ändern: als Ausnahme merken */
          const cur = await this.getEvent(calId, eid);
          const ex = { ...(o.ex[key] || {}) };
          if (!ex.start) { ex.start = cur.start.dateTime || cur.start.date; ex.end = cur.end.dateTime || cur.end.date; ex.allDay = !!o.allDay; }
          apply(ex, patch);
          o.ex[key] = ex; save();
          return this.getEvent(calId, eid);
        }
        apply(o, patch);
        save();
        return res(o);
      },
      async deleteEvent(calId, eid) {
        const [mid, key] = split(eid);
        const o = load().find(x => x.id === mid);
        if (key && o && o.recurrence) { o.ex[key] = { cancelled: true }; save(); return; }
        mem = load().filter(x => x.id !== eid); save();
      },
      reset() { mem = seed(); save(); }
    };
  }

  /* ---------- Ablagen für Bausteine, Wochenvorlagen, Ziele und Einstellungen ---------- */
  const clone = o => JSON.parse(JSON.stringify(o));
  const KINDS = ['templates', 'weekplans', 'goals'];
  /* Gemeinsame Schnittstelle:
     start(cb) meldet {templates, weekplans, goals, settings, confirmed}
     saveItem(kind, item), deleteItem(kind, id), saveSettings(s), persistAll(templates, settings) */
  const withAliases = p => Object.assign(p, {
    saveTemplate: t => p.saveItem('templates', t),
    deleteTemplate: id => p.deleteItem('templates', id)
  });

  function localPrefs(ns) {
    const key = k => `modular.${ns}.${k}.v1`;
    const mem = {};
    const read = k => { try { return JSON.parse(localStorage.getItem(key(k)) || 'null'); } catch { return null; } };
    const write = (k, v) => { try { localStorage.setItem(key(k), JSON.stringify(v)); return true; } catch { return false; } };
    return withAliases({
      kind: 'local',
      synced: false,
      start(cb) {
        KINDS.forEach(k => { mem[k] = read(k); });
        mem.settings = read('settings');
        setTimeout(() => cb({ templates: mem.templates || [], weekplans: mem.weekplans || [], goals: mem.goals || [], settings: mem.settings, confirmed: true }), 0);
      },
      async saveItem(kind, it) { mem[kind] = (mem[kind] || []).filter(x => x.id !== it.id).concat([clone(it)]); write(kind, mem[kind]); },
      async deleteItem(kind, id) { mem[kind] = (mem[kind] || []).filter(x => x.id !== id); write(kind, mem[kind]); },
      async saveSettings(st) { mem.settings = clone(st); write('settings', mem.settings); },
      async persistAll(ts, st) { mem.templates = clone(ts); mem.settings = clone(st); write('templates', mem.templates); write('settings', mem.settings); },
      stop() { }
    });
  }

  function dbPrefs(db, uid) {
    const base = `data/users/${uid}`;
    const sRef = db.doc(`${base}/settings`);
    const lists = db.doc(`${base}/lists`);
    const col = kind => lists.collection(kind);
    const chains = new Map();
    const chain = (key, fn) => {
      const p = (chains.get(key) || Promise.resolve()).catch(() => { }).then(fn);
      chains.set(key, p);
      return p;
    };
    const subs = [];
    return withAliases({
      kind: 'db',
      synced: true,
      start(cb) {
        const data = { templates: null, weekplans: null, goals: null, settings: null };
        const ok = { templates: false, weekplans: false, goals: false, settings: false };
        const all = () => Object.values(ok).every(Boolean);
        const emit = () => cb({ ...data, confirmed: all() });
        const timer = setTimeout(() => { if (!all()) cb({ slow: true }); }, 10000);
        KINDS.forEach(kind => {
          subs.push(col(kind).onSnapshot(snap => {
            data[kind] = snap.docs.map(d => ({ ...clone(d.data() || {}), id: d.id }));
            if (!snap.metadata.fromCache) ok[kind] = true;
            if (all()) clearTimeout(timer);
            emit();
          }, err => { clearTimeout(timer); cb({ error: err, kind }); }));
        });
        subs.push(sRef.onSnapshot(snap => {
          data.settings = snap.exists ? clone(snap.data() || {}) : null;
          if (!snap.metadata.fromCache) ok.settings = true;
          if (all()) clearTimeout(timer);
          emit();
        }, err => { clearTimeout(timer); cb({ error: err, kind: 'settings' }); }));
      },
      saveItem: (kind, it) => chain(kind + ':' + it.id, () => col(kind).doc(it.id).set(clone(it))),
      deleteItem: (kind, id) => chain(kind + ':' + id, () => col(kind).doc(id).delete()),
      saveSettings: st => chain('settings', () => sRef.set(clone(st))),
      async persistAll(ts, st) {
        for (const t of ts) await chain('templates:' + t.id, () => col('templates').doc(t.id).set(clone(t)));
        await chain('settings', () => sRef.set(clone(st)));
      },
      stop() { subs.splice(0).forEach(u => { try { u(); } catch { } }); }
    });
  }

  function drivePrefs(api) {
    const FILE = 'modular-data.json';
    let fileId = null, timer = null, saving = Promise.resolve();
    let data = { templates: [], weekplans: [], goals: [], settings: null };
    const flush = () => {
      saving = saving.catch(() => { }).then(async () => {
        const json = JSON.stringify({ v: 2, ...data });
        if (!fileId) {
          const boundary = 'modular' + Math.random().toString(36).slice(2);
          const meta = JSON.stringify({ name: FILE, parents: ['appDataFolder'], mimeType: 'application/json' });
          const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${json}\r\n--${boundary}--`;
          const r = await api('POST', 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', body, { raw: true, contentType: 'multipart/related; boundary=' + boundary });
          fileId = r && r.id;
        } else {
          await api('PATCH', `https://www.googleapis.com/upload/drive/v3/files/${fileId}?uploadType=media`, json, { raw: true, contentType: 'application/json' });
        }
      });
      return saving;
    };
    const later = () => new Promise(res => { clearTimeout(timer); timer = setTimeout(() => res(flush()), 600); });
    return withAliases({
      kind: 'drive',
      synced: true,
      async start(cb) {
        try {
          const q = encodeURIComponent(`name='${FILE}'`);
          const r = await api('GET', `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name)&q=${q}`);
          fileId = r && r.files && r.files[0] ? r.files[0].id : null;
          if (fileId) {
            const d = await api('GET', `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`) || {};
            data = { templates: d.templates || [], weekplans: d.weekplans || [], goals: d.goals || [], settings: d.settings || null };
          }
          cb({ ...clone(data), confirmed: true });
        } catch (e) { cb({ error: e }); }
      },
      saveItem(kind, it) { data[kind] = (data[kind] || []).filter(x => x.id !== it.id).concat([clone(it)]); return later(); },
      deleteItem(kind, id) { data[kind] = (data[kind] || []).filter(x => x.id !== id); return later(); },
      saveSettings(st) { data.settings = clone(st); return later(); },
      persistAll(ts, st) { data.templates = clone(ts); data.settings = clone(st); return later(); },
      stop() { }
    });
  }

  return { TZ, localISO, BackendError, claudeCalendar, googleAuth, googleCalendar, localCalendar, localPrefs, dbPrefs, drivePrefs };
})();
