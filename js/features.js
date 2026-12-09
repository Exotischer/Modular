/* Modular: Ziele mit Vorschlägen, Wochenvorlagen, Statistik und Texteingabe (mit Claude oder lokal). */
window.ModularFeatures = function (A) {
  'use strict';
  const { state, C, $, $$, esc, hex, ICON, toast, notice, clearNotice, openSheet, closeSheet, refreshOpenSheet, head, fetchRange,
    tplById, placeItems, saveListItem, deleteListItem, fmtDay, fmtTime, isoWeek, isPhone, optList, MAIN_DUR } = A;
  const { addDays, addMin, dayKey, fromKey, hhmm, fmtDur, fmtHours, weekStart, wd, WD_SHORT, WD_LONG, minsOf, toMin, at, rid, sumMin, layout } = C;

  const weekOf = d => weekStart(d);
  const weekLoaded = w => !!(state.range && state.range.from <= w && state.range.to >= addDays(w, 7));
  const weekLabel = w => { const e = addDays(w, 6); return `KW ${isoWeek(w)} · ${w.getDate()}.${w.getMonth() === e.getMonth() ? '' : ' ' + w.toLocaleDateString('de-DE', { month: 'short' })} bis ${e.getDate()}. ${e.toLocaleDateString('de-DE', { month: 'long' })}`; };
  const shortDay = d => `${WD_SHORT[wd(d)]} ${d.getDate()}.${d.getMonth() + 1}.`;

  /* ======================= Ziele ======================= */
  const PREFER = [['any', 'Egal'], ['morning', 'Vormittags'], ['midday', 'Mittags'], ['evening', 'Abends']];
  const goalOfTpl = id => state.goals.find(g => g.tplId === id);
  function progress(goal, w) {
    if (!weekLoaded(w)) return null;
    return C.goalProgress(goal, state.events, w, addDays(w, 7));
  }
  const progText = (goal, p) => goal.kind === 'hours' ? `${fmtHours(p.done)} von ${goal.target} h` : `${p.done} von ${p.target}`;

  function tplBadge(t) {
    const g = goalOfTpl(t.id);
    if (!g) return null;
    const p = progress(g, A.viewWeek());
    if (!p) return null;
    const text = g.kind === 'hours' ? `${fmtHours(p.done).replace(' h', '')}/${g.target} h` : `${p.done}/${p.target}`;
    return { text, met: p.met, title: `Ziel diese Woche: ${progText(g, p)}` };
  }

  /* ---------- Vorschläge ---------- */
  let sug = { items: [], goalIds: [], exclude: new Set(), week: null, busy: false };
  function clearSuggestions() { sug = { items: [], goalIds: [], exclude: new Set(), week: null, busy: false }; clearNotice('sug'); A.render(); }

  async function suggestFor(goalIds, keepExclude) {
    const w = A.viewWeek();
    if (!keepExclude) sug.exclude = new Set();
    sug.busy = true;
    let events;
    try { events = await fetchRange(addDays(w, -1), addDays(w, 8)); }
    catch (e) { sug.busy = false; toast((e && e.message) || 'Termine konnten nicht geladen werden.', { warn: true }); return; }
    const items = [], extra = [], reasons = [];
    for (const id of goalIds) {
      const g = state.goals.find(x => x.id === id);
      const tpl = g && tplById(g.tplId);
      if (!tpl) continue;
      const r = C.suggestSlots(g, tpl, events.concat(extra), w, new Date(), { homeMin: Number(state.settings.homeMin) || 60, smart: state.settings.smart !== false, exclude: sug.exclude });
      if (r.progress && r.progress.met) reasons.push(`${tpl.name}: Ziel schon erreicht`);
      else if (!r.items.length) reasons.push(`${tpl.name}: keine passende freie Zeit`);
      r.items.forEach(it => {
        items.push({ ...it, tpl, goal: g });
        extra.push({ key: 'sug-' + it.key, start: it.spanStart, end: it.spanEnd, allDay: false, free: false, meta: null });
      });
    }
    sug = { items, goalIds, exclude: sug.exclude, week: w, busy: false };
    showSugNotice(reasons);
    A.render();
    if (items.length && isPhone() && state.fc.view.type !== 'timeGridWeek') {
      const first = items[0].start;
      const v = state.fc.view;
      if (first < v.activeStart || first >= v.activeEnd) state.fc.gotoDate(first);
    }
  }

  function showSugNotice(reasons = []) {
    if (!sug.items.length) {
      clearNotice('sug');
      toast(reasons.length ? reasons.join('. ') + '.' : 'Keine Vorschläge gefunden.', { warn: !reasons.every(r => /erreicht/.test(r)) });
      return;
    }
    const names = Array.from(new Set(sug.items.map(i => i.tpl.name)));
    const list = sug.items.map(i => `${names.length > 1 ? i.tpl.name + ' ' : ''}${WD_SHORT[wd(i.start)]} ${fmtTime(i.start)}`).join(', ');
    const n = sug.items.length;
    notice('sug', `${n === 1 ? 'Vorschlag' : n + ' Vorschläge'}${names.length === 1 ? ' für ' + names[0] : ''}: ${list}. Tippe einen an oder übernimm alle.${reasons.length ? ' ' + reasons.join('. ') + '.' : ''}`, [
      { label: n === 1 ? 'Übernehmen' : 'Alle übernehmen', primary: true, fn: acceptAll },
      { label: 'Andere Zeiten', fn: () => { sug.items.forEach(i => sug.exclude.add(i.key)); suggestFor(sug.goalIds, true); } }
    ]);
  }

  async function acceptAll() {
    const items = sug.items.slice();
    if (!items.length) return;
    clearNotice('sug');
    sug.items = [];
    A.render();
    const ok = await placeItems(items.map(i => ({ tpl: i.tpl, start: i.start, minutes: i.tpl.minutes })), items.length === 1 ? `${items[0].tpl.name} eingetragen` : `${items.length} Vorschläge eingetragen`);
    if (!ok) { sug.items = items; showSugNotice(); A.render(); }
  }

  function ghostEvents() {
    const out = [];
    sug.items.forEach((it, i) => {
      const c = hex(it.tpl.colorId);
      const pieces = layout(it.start, it.tpl.minutes, it.tpl.before, it.tpl.after);
      pieces.forEach((p, k) => {
        if (p.role === 'before' && it.spanStart >= it.start) return;
        if (p.role === 'after' && it.spanEnd <= it.end) return;
        out.push({ id: `sug:${i}:${k}`, title: p.role === 'main' ? it.tpl.name : p.title, start: p.start, end: p.end, editable: false,
          classNames: ['sug', p.role === 'main' ? 'sug-main' : 'sug-buf'], extendedProps: { sug: it.key, role: p.role, c, t: '#15120f' } });
      });
    });
    return out;
  }

  function onGhostClick(key) {
    const it = sug.items.find(i => i.key === key);
    if (!it) return;
    const p = progress(it.goal, sug.week || A.viewWeek());
    const span = it.spanStart < it.start || it.spanEnd > it.end ? ` · mit Fahrt ${fmtTime(it.spanStart)} bis ${fmtTime(it.spanEnd)}` : '';
    openSheet('sug', () => `${head(`${it.tpl.name} · Vorschlag`, `${fmtDay(it.start)} · ${fmtTime(it.start)} bis ${fmtTime(it.end)}${span}`)}
      <div class="callout soft"><p>Warum hier: ${esc(it.reason)}.${p ? ` Dein Ziel diese Woche: ${esc(progText(it.goal, p))}.` : ''}</p></div>
      <div class="foot"><button class="btn ghost" type="button" id="drop">Verwerfen</button><span class="spacer"></span>
        <button class="btn ghost" type="button" id="other">Andere Zeit</button><button class="btn accent" type="button" id="take">Übernehmen</button></div>`, s => {
      $('#take', s).onclick = async () => {
        closeSheet();
        sug.items = sug.items.filter(i => i !== it);
        sug.items.length ? showSugNotice() : clearNotice('sug');
        A.render();
        const ok = await placeItems([{ tpl: it.tpl, start: it.start, minutes: it.tpl.minutes }], `${it.tpl.name} eingetragen`);
        if (!ok) { sug.items.push(it); sug.items.sort(C.byStart); showSugNotice(); A.render(); }
      };
      $('#drop', s).onclick = () => { closeSheet(); sug.exclude.add(it.key); sug.items = sug.items.filter(i => i !== it); sug.items.length ? showSugNotice() : clearNotice('sug'); A.render(); };
      $('#other', s).onclick = () => { closeSheet(); sug.exclude.add(it.key); suggestFor(sug.goalIds, true); };
    });
  }

  /* Vorschläge verwerfen, die inzwischen mit etwas kollidieren */
  function pruneSuggestions() {
    if (!sug.items.length) return false;
    const busy = C.busyIntervals(state.events, addDays(sug.week, -1), addDays(sug.week, 8));
    const before = sug.items.length;
    sug.items = sug.items.filter(i => C.isFree(busy, i.spanStart, i.spanEnd));
    if (sug.items.length !== before) { sug.items.length ? showSugNotice() : clearNotice('sug'); return true; }
    return false;
  }

  function openGoals() {
    const w = A.viewWeek();
    openSheet('goals', () => {
      const rows = state.goals.map(g => {
        const t = tplById(g.tplId);
        const p = progress(g, w);
        const pct = p ? Math.min(100, Math.round(p.done / Math.max(1, p.target) * 100)) : 0;
        return `<div class="goalrow">
          <div class="goal-top"><i class="sw" style="--c:${t ? hex(t.colorId) : '#999'}"></i><b>${esc(t ? t.name : 'Baustein fehlt')}</b>
            <span class="t">${g.kind === 'hours' ? `${g.target} h pro Woche` : `${g.target} Mal pro Woche`}</span></div>
          <div class="meter${p && p.met ? ' met' : ''}" role="img" aria-label="${p ? esc(progText(g, p)) : ''}"><i style="width:${pct}%;--c:${t ? hex(t.colorId) : '#999'}"></i></div>
          <div class="goal-foot"><span class="t">${p ? `Diese Woche ${esc(progText(g, p))}${p.met ? ', geschafft' : ''}` : ''}</span>
            <span class="spacer"></span><button class="btn small ghost" type="button" data-edit-goal="${esc(g.id)}">Bearbeiten</button>
            ${t && !(p && p.met) ? `<button class="btn small" type="button" data-sug="${esc(g.id)}">Vorschläge</button>` : ''}</div></div>`;
      }).join('');
      return `${head('Ziele', weekLabel(w))}
        ${state.goals.length ? `<div class="goals">${rows}</div>` : `<p class="note" style="margin-top:0">Leg fest, wie oft oder wie lange du etwas pro Woche machen willst, zum Beispiel 3 Mal Gym. Modular sucht dir dann passende freie Zeiten in deinem Kalender.</p>`}
        <div class="foot">${state.goals.length > 1 ? '<button class="btn ghost" type="button" id="sugAll">Vorschläge für alle</button>' : ''}<span class="spacer"></span>
          <button class="btn accent" type="button" id="newGoal">Neues Ziel</button></div>`;
    }, s => {
      $('#newGoal', s).onclick = () => openGoalEditor(null);
      const sa = $('#sugAll', s); if (sa) sa.onclick = () => { closeSheet(); suggestFor(state.goals.map(g => g.id)); };
      $$('[data-edit-goal]', s).forEach(b => b.onclick = () => openGoalEditor(state.goals.find(g => g.id === b.dataset.editGoal)));
      $$('[data-sug]', s).forEach(b => b.onclick = () => { closeSheet(); suggestFor([b.dataset.sug]); });
    });
  }

  function openGoalEditor(src) {
    const isNew = !src;
    if (!state.templates.length) { toast('Leg zuerst einen Baustein an.', { warn: true }); return; }
    const used = new Set(state.goals.filter(g => !src || g.id !== src.id).map(g => g.tplId));
    const freeTpl = state.templates.find(t => !used.has(t.id)) || state.templates[0];
    const w = A.clone(src || { id: 'g' + rid(7), tplId: freeTpl.id, kind: 'count', target: 3, days: [0, 1, 2, 3, 4, 5, 6], from: '07:00', to: '21:00', prefer: 'any', spread: true });
    let confirmDel = false;
    openSheet('goal', () => `${head(isNew ? 'Neues Ziel' : 'Ziel bearbeiten')}
      <section>
        <div class="field"><label for="gTpl">Baustein</label><select id="gTpl">${state.templates.map(t => `<option value="${esc(t.id)}"${t.id === w.tplId ? ' selected' : ''}>${esc(t.name)} (${fmtDur(t.minutes)})${used.has(t.id) ? ', hat schon ein Ziel' : ''}</option>`).join('')}</select></div>
        <div class="grid2">
          <div class="field"><label for="gTarget">Ziel pro Woche</label><input id="gTarget" type="number" inputmode="numeric" min="1" max="${w.kind === 'hours' ? 80 : 14}" step="1" value="${w.target}"></div>
          <div class="field"><label for="gKind">Einheit</label><select id="gKind"><option value="count"${w.kind !== 'hours' ? ' selected' : ''}>Mal</option><option value="hours"${w.kind === 'hours' ? ' selected' : ''}>Stunden</option></select></div>
        </div>
        <div class="field"><span class="lbl">An diesen Tagen</span>
          <div class="days" role="group" aria-label="Wochentage">${WD_SHORT.map((d, i) => `<label><input type="checkbox" data-day="${i}"${w.days.includes(i) ? ' checked' : ''}><span>${d}</span></label>`).join('')}</div></div>
        <div class="grid3">
          <div class="field"><label for="gFrom">Frühestens</label><input id="gFrom" type="time" step="900" value="${esc(w.from)}"></div>
          <div class="field"><label for="gTo">Spätestens bis</label><input id="gTo" type="time" step="900" value="${esc(w.to)}"></div>
          <div class="field"><label for="gPref">Am liebsten</label><select id="gPref">${PREFER.map(([v, l]) => `<option value="${v}"${v === w.prefer ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
        </div>
        <label class="switch"><input type="checkbox" id="gSpread"${w.spread !== false ? ' checked' : ''}><span>Möglichst nicht an zwei Tagen hintereinander</span></label>
      </section>
      <div class="foot">${isNew ? '' : '<button class="btn danger" type="button" id="del">Löschen</button>'}<span class="spacer"></span>
        <button class="btn ghost" type="button" data-close>Abbrechen</button><button class="btn accent" type="button" id="save">Speichern</button></div>`, s => {
      const del = $('#del', s);
      if (del) del.onclick = () => {
        if (!confirmDel) { confirmDel = true; del.textContent = 'Wirklich löschen?'; return; }
        closeSheet(); deleteListItem('goals', w.id); toast('Ziel gelöscht'); A.render();
      };
      $('#gKind', s).onchange = () => { $('#gTarget', s).max = $('#gKind', s).value === 'hours' ? 80 : 14; };
      $('#save', s).onclick = () => {
        const tpl = tplById($('#gTpl', s).value);
        const target = Math.round(Number($('#gTarget', s).value));
        const kind = $('#gKind', s).value === 'hours' ? 'hours' : 'count';
        const days = $$('[data-day]', s).filter(c => c.checked).map(c => Number(c.dataset.day));
        const from = $('#gFrom', s).value || '07:00', to = $('#gTo', s).value || '21:00';
        if (!tpl) { toast('Wähle einen Baustein.', { warn: true }); return; }
        if (!(target >= 1 && target <= (kind === 'hours' ? 80 : 14))) { toast(kind === 'hours' ? 'Gib zwischen 1 und 80 Stunden an.' : 'Gib zwischen 1 und 14 Mal an.', { warn: true }); return; }
        if (!days.length) { toast('Wähle mindestens einen Tag.', { warn: true }); return; }
        if ((toMin(to) - toMin(from)) < tpl.minutes) { toast(`Das Zeitfenster ist kürzer als ${tpl.name} (${fmtDur(tpl.minutes)}).`, { warn: true }); return; }
        const goal = { id: w.id, tplId: tpl.id, kind, target, days, from, to, prefer: $('#gPref', s).value, spread: $('#gSpread', s).checked };
        closeSheet();
        saveListItem('goals', goal);
        A.render();
        toast(isNew ? `Ziel für ${tpl.name} angelegt` : 'Ziel gespeichert');
      };
    });
  }

  /* ======================= Wochenvorlagen ======================= */
  const planItemsSorted = p => (p.items || []).slice().sort((a, b) => a.wd - b.wd || toMin(a.start) - toMin(b.start));
  function planSummary(p) {
    const byTpl = new Map();
    (p.items || []).forEach(it => { const t = tplById(it.tplId); const n = t ? t.name : (it.title || 'Termin'); byTpl.set(n, (byTpl.get(n) || 0) + 1); });
    return Array.from(byTpl.entries()).map(([n, c]) => `${c}× ${n}`).join(', ');
  }

  function captureWeek(w) {
    const to = addDays(w, 7);
    const mains = state.events.filter(e => e.meta && e.meta.role === 'main' && !e.pending && !e.allDay && e.start >= w && e.start < to).sort(C.byStart);
    return mains.map(e => {
      const t = tplById(e.meta.tpl);
      const it = { tplId: t ? t.id : '', wd: wd(e.start), start: hhmm(e.start), minutes: minsOf(e.start, e.end) };
      if (!t || e.title !== t.name) it.title = e.title;
      return it;
    });
  }

  function openPlans() {
    const w = A.viewWeek();
    let naming = false;
    openSheet('plans', () => `${head('Wochenvorlagen', 'Typische Woche einmal bauen und mit einem Klick einfügen')}
      ${state.weekplans.length ? `<div class="mlist">${state.weekplans.map(p => `<div class="planrow"><div><b>${esc(p.name)}</b><small>${esc(planSummary(p) || 'leer')}</small></div>
        <button class="btn small ghost" type="button" data-edit-plan="${esc(p.id)}">Bearbeiten</button><button class="btn small" type="button" data-apply="${esc(p.id)}">Einfügen</button></div>`).join('')}</div>`
        : '<p class="note" style="margin-top:0">Noch keine Wochenvorlage. Plane eine Woche mit Bausteinen und speichere sie hier. Danach fügst du sie in jede neue Woche mit einem Klick ein.</p>'}
      <section><h4>Aus dem Kalender</h4>
        <div id="nameRow" class="inline"${naming ? '' : ' hidden'}><input id="pName" maxlength="60" placeholder="Name, z. B. Semesterwoche" aria-label="Name der Vorlage"><button class="btn small accent" type="button" id="pSave">Speichern</button></div>
        <button class="btn small ghost" type="button" id="capture">${esc(weekLabel(w))} als Vorlage speichern</button></section>
      <div class="foot"><span class="spacer"></span><button class="btn ghost" type="button" id="empty">Leere Vorlage</button><button class="btn" type="button" data-close>Fertig</button></div>`, s => {
      $$('[data-edit-plan]', s).forEach(b => b.onclick = () => openPlanEditor(state.weekplans.find(p => p.id === b.dataset.editPlan)));
      $$('[data-apply]', s).forEach(b => b.onclick = () => openApply(state.weekplans.find(p => p.id === b.dataset.apply)));
      $('#empty', s).onclick = () => openPlanEditor(null);
      $('#capture', s).onclick = () => {
        if (!weekLoaded(w)) { toast('Die Woche lädt noch. Versuch es gleich nochmal.'); return; }
        const items = captureWeek(w);
        if (!items.length) { toast('In dieser Woche sind noch keine Bausteine eingetragen.', { warn: true }); return; }
        $('#nameRow', s).hidden = false; naming = true;
        const inp = $('#pName', s); inp.value = state.weekplans.length ? '' : 'Meine Woche'; inp.focus(); inp.select();
        const save = () => {
          const name = inp.value.trim() || 'Woche ' + isoWeek(w);
          saveListItem('weekplans', { id: 'w' + rid(7), name, items });
          toast(`Vorlage „${name}“ mit ${items.length} Bausteinen gespeichert`);
          refreshOpenSheet();
        };
        $('#pSave', s).onclick = save;
        inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); save(); } };
      };
    });
  }

  function openPlanEditor(src) {
    const isNew = !src;
    const w = A.clone(src || { id: 'w' + rid(7), name: '', items: [] });
    w.items = planItemsSorted(w);
    let confirmDel = false;
    const tplOpts = val => `<option value="">Eigener Termin</option>` + state.templates.map(t => `<option value="${esc(t.id)}"${t.id === val ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
    const row = (it, i) => `<div class="prow" data-i="${i}">
      <select data-f="wd" aria-label="Wochentag">${WD_SHORT.map((d, k) => `<option value="${k}"${k === it.wd ? ' selected' : ''}>${d}</option>`).join('')}</select>
      <input type="time" step="300" data-f="start" value="${esc(it.start)}" aria-label="Beginn">
      <select data-f="tplId" aria-label="Baustein">${tplOpts(it.tplId)}</select>
      <select data-f="minutes" aria-label="Dauer">${optList(MAIN_DUR, it.minutes, fmtDur)}</select>
      <button class="icon" type="button" data-rm="${i}" aria-label="Eintrag entfernen">${ICON.minus}</button>
      ${it.tplId ? '' : `<input class="ptitle" data-f="title" value="${esc(it.title || '')}" maxlength="80" placeholder="Titel" aria-label="Titel">`}</div>`;
    openSheet('plan', () => `${head(isNew ? 'Neue Wochenvorlage' : 'Wochenvorlage bearbeiten')}
      <div class="field"><label for="wName">Name</label><input id="wName" value="${esc(w.name)}" maxlength="60" placeholder="z. B. Semesterwoche"${isNew ? ' autofocus' : ''}></div>
      <section><h4>Einträge</h4><div class="prows">${w.items.map(row).join('') || '<p class="note">Noch leer.</p>'}</div>
        <button class="btn small ghost addrow" type="button" id="add">Eintrag hinzufügen</button></section>
      <div class="foot">${isNew ? '' : '<button class="btn danger" type="button" id="del">Löschen</button>'}<span class="spacer"></span>
        <button class="btn ghost" type="button" data-close>Abbrechen</button><button class="btn accent" type="button" id="save">Speichern</button></div>`, s => {
      const sync = () => {
        w.name = $('#wName', s).value;
        $$('.prow', s).forEach(r => {
          const it = w.items[+r.dataset.i];
          $$('[data-f]', r).forEach(f => { const k = f.dataset.f; it[k] = k === 'wd' || k === 'minutes' ? Number(f.value) : f.value; });
        });
      };
      s.onchange = e => {
        const f = e.target.closest('[data-f]');
        sync();
        if (f && f.dataset.f === 'tplId') { const it = w.items[+f.closest('.prow').dataset.i]; const t = tplById(it.tplId); if (t) { it.minutes = t.minutes; delete it.title; } refreshOpenSheet(); }
      };
      $('#add', s).onclick = () => {
        sync();
        const last = w.items[w.items.length - 1];
        const t = state.templates[0];
        w.items.push({ wd: last ? Math.min(6, last.wd + 1) : 0, start: last ? last.start : '09:00', tplId: last ? last.tplId : (t ? t.id : ''), minutes: last ? last.minutes : (t ? t.minutes : 60), title: last && !last.tplId ? last.title : undefined });
        refreshOpenSheet();
      };
      $$('[data-rm]', s).forEach(b => b.onclick = () => { sync(); w.items.splice(+b.dataset.rm, 1); refreshOpenSheet(); });
      const del = $('#del', s);
      if (del) del.onclick = () => {
        if (!confirmDel) { confirmDel = true; del.textContent = 'Wirklich löschen?'; return; }
        closeSheet(); deleteListItem('weekplans', w.id); toast('Wochenvorlage gelöscht');
      };
      $('#save', s).onclick = () => {
        sync();
        const name = w.name.trim();
        if (!name) { $('#wName', s).focus(); toast('Gib der Vorlage einen Namen.', { warn: true }); return; }
        const items = w.items.filter(it => toMin(it.start) != null && (it.tplId || (it.title || '').trim())).map(it => {
          const o = { tplId: it.tplId || '', wd: Number(it.wd), start: it.start, minutes: Number(it.minutes) || 60 };
          if (!it.tplId) o.title = it.title.trim();
          return o;
        });
        closeSheet();
        saveListItem('weekplans', { id: w.id, name, items });
        toast(`Vorlage „${name}“ gespeichert`);
      };
    });
  }

  async function openApply(plan, week) {
    const now = new Date();
    let w = week || A.viewWeek();
    if (!week && addDays(w, 7) <= now) w = weekOf(now);
    let events = null;
    const load = async () => {
      try { events = await fetchRange(addDays(w, -1), addDays(w, 8)); }
      catch (e) { toast((e && e.message) || 'Termine konnten nicht geladen werden.', { warn: true }); events = []; }
    };
    await load();
    const rows = () => planItemsSorted(plan).map(it => {
      const day = addDays(w, it.wd);
      const start = at(day, it.start);
      const tpl = it.tplId ? tplById(it.tplId) : null;
      const name = it.title || (tpl ? tpl.name : 'Termin');
      const pieces = layout(start, it.minutes, tpl ? tpl.before : [], tpl ? tpl.after : []);
      const s0 = pieces[0].start, s1 = pieces[pieces.length - 1].end;
      let status = '', check = true;
      if (it.tplId && !tpl) { status = 'Baustein gibt es nicht mehr'; check = false; }
      else if (events.some(e => e.meta && e.meta.role === 'main' && +e.start === +start && (it.tplId ? e.meta.tpl === it.tplId : e.title === name))) { status = 'schon eingetragen'; check = false; }
      else if (start < now) { status = 'liegt in der Vergangenheit'; check = false; }
      else {
        const c = events.find(e => !e.allDay && !e.free && e.start < s1 && s0 < e.end);
        if (c) status = `überschneidet sich mit „${c.title}“`;
      }
      return { it, tpl, name, start, status, check, disabled: !!(it.tplId && !tpl) };
    });
    let list = rows();
    openSheet('apply', () => {
      const n = list.filter(r => r.check).length;
      return `${head(`„${plan.name}“ einfügen`)}
        <div class="weeknav"><button class="icon" type="button" id="wPrev" aria-label="Woche davor">${ICON.left}</button><b>${esc(weekLabel(w))}</b><button class="icon" type="button" id="wNext" aria-label="Woche danach">${ICON.right}</button></div>
        <ul class="applylist">${list.map((r, i) => `<li class="${r.status ? 'has-status' : ''}"><label><input type="checkbox" data-i="${i}"${r.check ? ' checked' : ''}${r.disabled ? ' disabled' : ''}>
          <span class="when">${WD_SHORT[wd(r.start)]} ${fmtTime(r.start)}</span><span class="what"><i class="sw" style="--c:${r.tpl ? hex(r.tpl.colorId) : hex('9')}"></i>${esc(r.name)} <small>${fmtDur(r.it.minutes)}</small></span></label>
          ${r.status ? `<span class="status-tag${/überschneidet/.test(r.status) ? ' warn' : ''}">${esc(r.status)}</span>` : ''}</li>`).join('')}</ul>
        <p class="note">Fahrten kommen automatisch dazu. Liegen zwei Bausteine am selben Ort dicht hintereinander, gibt es nur eine Hin- und eine Rückfahrt.</p>
        <div class="foot"><span class="spacer"></span><button class="btn ghost" type="button" data-close>Abbrechen</button>
          <button class="btn accent" type="button" id="go"${n ? '' : ' disabled'}>${n === 1 ? '1 Baustein eintragen' : `${n} Bausteine eintragen`}</button></div>`;
    }, s => {
      s.onchange = e => { const i = e.target.dataset.i; if (i != null) { list[+i].check = e.target.checked; refreshOpenSheet(); } };
      const nav = async d => { w = addDays(w, d * 7); await load(); list = rows(); refreshOpenSheet(); };
      $('#wPrev', s).onclick = () => nav(-1);
      $('#wNext', s).onclick = () => nav(1);
      $('#go', s).onclick = async () => {
        const chosen = list.filter(r => r.check && !r.disabled);
        if (!chosen.length) return;
        closeSheet();
        const v = state.fc.view;
        if (w < v.activeStart || w >= v.activeEnd) state.fc.gotoDate(w);
        await placeItems(chosen.map(r => ({ tpl: r.tpl, title: r.it.title, start: r.start, minutes: r.it.minutes })), `${chosen.length} Bausteine aus „${plan.name}“ eingetragen`, { progressLabel: 'Trage Woche ein' });
      };
    });
  }

  /* ======================= Statistik ======================= */
  let statsWeek = null;
  async function openStats(week) {
    statsWeek = week || A.viewWeek();
    const w = statsWeek;
    openSheet('stats', () => `${head('Statistik', weekLabel(w))}<p class="note">Lädt die Woche und die Woche davor …</p>`, null, { wide: true });
    let events;
    try { events = await fetchRange(addDays(w, -7), addDays(w, 7)); }
    catch (e) { if (state.sheetKind === 'stats') refreshOpenSheet(); toast((e && e.message) || 'Termine konnten nicht geladen werden.', { warn: true }); return; }
    if (state.sheetKind !== 'stats' || statsWeek !== w) return;
    const T = A.templatesMap();
    const cur = C.computeStats(events, w, addDays(w, 7), { templates: T });
    const prev = C.computeStats(events, addDays(w, -7), w, { templates: T });
    const prevBy = new Map(prev.byTemplate.map(x => [x.key, x]));
    const delta = (a, b) => { const d = Math.round((a - b) / 30) * 30; return d === 0 ? 'gleich wie Vorwoche' : `${d > 0 ? '+' : '−'}${fmtHours(Math.abs(d))} zur Vorwoche`; };
    const tile = (label, val, sub) => `<div class="tile"><span class="tl">${label}</span><b class="tv">${val}</b><span class="td">${sub}</span></div>`;
    const share = Math.round(cur.travelShare * 100);
    let lead;
    if (!cur.planned && !cur.travel) lead = 'In dieser Woche sind noch keine Bausteine eingetragen.';
    else {
      const top = cur.byTemplate[0];
      lead = cur.travel
        ? `Du bist diese Woche ${fmtHours(cur.travel)} unterwegs. Das sind ${share} % deiner geplanten Zeit.`
        : 'Diese Woche ohne Fahrtzeit.';
      if (top) lead += ` Am meisten Zeit geht in ${top.name} (${fmtHours(top.minutes)}).`;
    }
    const maxT = Math.max(1, ...cur.byTemplate.map(x => x.minutes));
    const bars = cur.byTemplate.map(x => {
      const p = prevBy.get(x.key);
      const tip = `${x.name}: ${fmtHours(x.minutes)} in ${x.count} ${x.count === 1 ? 'Termin' : 'Terminen'}, Vorwoche ${fmtHours(p ? p.minutes : 0)}`;
      return `<div class="hb" tabindex="0" data-tip="${esc(tip)}"><span class="hb-l"><i class="sw" style="--c:${hex(x.colorId)}"></i>${esc(x.name)}<small>${x.count}×</small></span>
        <span class="hb-t"><i style="width:${(x.minutes / maxT * 100).toFixed(1)}%;--c:${hex(x.colorId)}"></i></span><span class="hb-v">${fmtHours(x.minutes)}</span></div>`;
    }).join('');
    const maxD = Math.max(60, ...cur.perDay.map(d => d.planned + d.travel + d.other));
    const cols = cur.perDay.map(d => {
      const tot = d.planned + d.travel + d.other;
      const seg = (k, m, label) => m ? `<i class="sg ${k}" style="flex:${m} 1 0" tabindex="0" data-tip="${esc(`${WD_LONG[wd(d.date)]}: ${label} ${fmtHours(m)}`)}"></i>` : '';
      return `<div class="col"><div class="colin">${tot ? `<span class="cap">${fmtHours(tot)}</span>` : ''}
          <div class="stack" style="height:${(tot / maxD * 86).toFixed(2)}%" aria-label="${esc(`${WD_LONG[wd(d.date)]}: ${fmtHours(tot)} belegt`)}">${seg('other', d.other, 'Andere Termine')}${seg('travel', d.travel, 'Fahrt')}${seg('planned', d.planned, 'Bausteine')}</div></div>
        <span class="day${dayKey(d.date) === dayKey(new Date()) ? ' today' : ''}">${WD_SHORT[wd(d.date)]}</span></div>`;
    }).join('');
    const goals = state.goals.map(g => {
      const t = tplById(g.tplId); if (!t) return '';
      const p = C.goalProgress(g, events, w, addDays(w, 7));
      const pct = Math.min(100, Math.round(p.done / Math.max(1, p.target) * 100));
      return `<div class="hb" tabindex="0" data-tip="${esc(`${t.name}: ${progText(g, p)}`)}"><span class="hb-l"><i class="sw" style="--c:${hex(t.colorId)}"></i>${esc(t.name)}</span>
        <span class="hb-t goal"><i style="width:${pct}%;--c:${hex(t.colorId)}"></i></span><span class="hb-v">${esc(g.kind === 'hours' ? `${fmtHours(p.done)}/${g.target} h` : `${p.done}/${p.target}`)}</span></div>`;
    }).join('');
    const table = `<table><thead><tr><th>Baustein</th><th class="n">Termine</th><th class="n">Diese Woche</th><th class="n">Vorwoche</th></tr></thead><tbody>${cur.byTemplate.map(x => `<tr><td>${esc(x.name)}</td><td class="n">${x.count}</td><td class="n">${fmtHours(x.minutes)}</td><td class="n">${fmtHours(prevBy.get(x.key) ? prevBy.get(x.key).minutes : 0)}</td></tr>`).join('')}</tbody></table>
      <table><thead><tr><th>Tag</th><th class="n">Bausteine</th><th class="n">Fahrt</th><th class="n">Andere</th><th class="n">Frei</th></tr></thead><tbody>${cur.perDay.map(d => `<tr><td>${WD_SHORT[wd(d.date)]} ${d.date.getDate()}.</td><td class="n">${fmtHours(d.planned)}</td><td class="n">${fmtHours(d.travel)}</td><td class="n">${fmtHours(d.other)}</td><td class="n">${fmtHours(d.free)}</td></tr>`).join('')}</tbody></table>`;
    openSheet('stats', () => `${head('Statistik', weekLabel(w))}
      <div class="weeknav left"><button class="icon" type="button" id="sPrev" aria-label="Woche davor">${ICON.left}</button><button class="btn small ghost" type="button" id="sNow">Diese Woche</button><button class="icon" type="button" id="sNext" aria-label="Woche danach">${ICON.right}</button></div>
      <p class="lead">${esc(lead)}</p>
      <div class="tiles">
        ${tile('Bausteine', fmtHours(cur.planned), delta(cur.planned, prev.planned))}
        ${tile('Unterwegs', fmtHours(cur.travel), cur.travel ? `${share} % der geplanten Zeit` : delta(cur.travel, prev.travel))}
        ${tile('Andere Termine', fmtHours(cur.other), delta(cur.other, prev.other))}
        ${tile('Freie Zeit', fmtHours(cur.free), `von ${fmtHours(cur.awake)} zwischen 7 und 23 Uhr`)}
      </div>
      ${cur.byTemplate.length ? `<section><h4>Zeit pro Baustein</h4><div class="hbars">${bars}</div></section>` : ''}
      <section><h4>Belegte Zeit pro Tag</h4>
        <div class="legend"><span><i class="lg planned"></i>Bausteine</span><span><i class="lg travel"></i>Fahrt</span><span><i class="lg other"></i>Andere Termine</span></div>
        <div class="cols">${cols}</div></section>
      ${goals ? `<section><h4>Ziele</h4><div class="hbars">${goals}</div></section>` : ''}
      <details class="tablev"><summary>Als Tabelle</summary>${table}</details>
      <div class="tip" id="tip" hidden></div>`, s => {
      $('#sPrev', s).onclick = () => openStats(addDays(w, -7));
      $('#sNext', s).onclick = () => openStats(addDays(w, 7));
      $('#sNow', s).onclick = () => openStats(weekOf(new Date()));
      const tip = $('#tip', s);
      const show = (el, x, y) => {
        tip.textContent = el.dataset.tip; tip.hidden = false;
        const r = s.getBoundingClientRect(), tw = tip.offsetWidth;
        tip.style.left = Math.max(8, Math.min(r.width - tw - 8, x - r.left - tw / 2)) + 'px';
        tip.style.top = (y - r.top + s.scrollTop - 44) + 'px';
      };
      s.onpointermove = e => { const el = e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); else tip.hidden = true; };
      s.onpointerleave = () => { tip.hidden = true; };
      s.addEventListener('focusin', e => { const el = e.target.closest('[data-tip]'); if (el) { const b = el.getBoundingClientRect(); show(el, b.left + b.width / 2, b.top); } });
      s.addEventListener('focusout', () => { tip.hidden = true; });
    }, { wide: true });
  }

  /* ======================= Texteingabe ======================= */
  let aiBlocked = false, dictBound = false, dictTarget = null, dictBase = '';
  const aiOn = () => !!(state.sample && state.settings.ai !== false && !aiBlocked);
  const SAMPLE_MSG = {
    not_granted: 'Claude darf hier nicht mitlesen. Modular versteht den Satz selbst.',
    sampling_disabled: 'Claude ist für dieses Konto hier nicht verfügbar. Modular versteht den Satz selbst.',
    rate_limited: 'Claude ist gerade ausgelastet. Modular versteht den Satz selbst.',
    invalid_json: 'Claudes Antwort war unklar. Modular versteht den Satz selbst.',
    refused: 'Claude wollte das nicht auswerten. Modular versteht den Satz selbst.'
  };

  async function understand(text, busyEl) {
    text = String(text || '').trim();
    if (!text) return false;
    const ctx = { now: new Date(), templates: state.templates };
    let res = null, note = '';
    if (aiOn()) {
      setBusy(busyEl, true);
      try {
        const data = await state.sample.json(C.buildPrompt(text, ctx), { modelTier: 'quick' });
        res = C.normalizeAI(data, ctx);
        if (!res.items.length) res = null;
      } catch (e) {
        const code = (e && e.code) || 'upstream_error';
        if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) aiBlocked = true;
        if (code !== 'cancelled') note = SAMPLE_MSG[code] || 'Claude war gerade nicht erreichbar. Modular versteht den Satz selbst.';
      } finally { setBusy(busyEl, false); }
    }
    const source = res ? 'ki' : 'local';
    if (!res) res = C.parseText(text, ctx);
    if (!res.items.length) {
      toast((note ? note + ' ' : '') + 'Daraus konnte ich keinen Termin lesen. Beispiel: „Morgen Uni 10 bis 14, danach Gym“', { warn: true });
      return false;
    }
    openPreview(res, source, note, text);
    return true;
  }

  function setBusy(el, on) {
    if (!el) return;
    el.disabled = on;
    el.classList.toggle('busy', on);
    if (on) { el.dataset.label = el.textContent; el.textContent = 'Claude liest …'; }
    else if (el.dataset.label) el.textContent = el.dataset.label;
  }

  function openPreview(res, source, note, text) {
    const now = new Date();
    const rows = res.items.map(it => ({ tplId: it.tplId || '', title: it.title || '', date: it.date, start: it.start || '', minutes: it.minutes, on: true, allDay: !!it.allDay, endDate: it.endDate || '', repeat: it.repeat || null }));
    const FREQ = [['', 'Einmal'], ['daily', 'Täglich'], ['weekly', 'Wöchentlich'], ['biweekly', 'Alle 2 Wochen'], ['monthly', 'Monatlich'], ['yearly', 'Jährlich']];
    const freqOf = r => !r.repeat ? '' : r.repeat.freq === 'weekly' && r.repeat.interval === 2 ? 'biweekly' : r.repeat.freq;
    const spanOf = r => {
      const t = r.tplId ? tplById(r.tplId) : null;
      if (!r.date || !r.start || r.allDay) return null;
      const st = at(fromKey(r.date), r.start);
      const pcs = layout(st, r.minutes, t ? t.before : [], t ? t.after : []);
      return { st, s0: pcs[0].start, s1: pcs[pcs.length - 1].end };
    };
    const warnOf = (r, i) => {
      if (!r.tplId && !r.title.trim()) return 'Titel fehlt';
      if (r.allDay) return !r.date ? 'Datum fehlt' : fromKey(r.date) < C.startOfDay(now) ? 'liegt in der Vergangenheit' : '';
      if (!r.start) return 'Uhrzeit fehlt';
      const sp = spanOf(r);
      if (!sp) return 'Datum fehlt';
      if (sp.st < now) return 'liegt in der Vergangenheit';
      const c = state.events.find(e => !e.allDay && !e.free && e.start < sp.s1 && sp.s0 < e.end);
      if (c) return `überschneidet sich mit „${c.title}“`;
      const o = rows.find((x, k) => k !== i && x.on && (() => { const q = spanOf(x); return q && q.s0 < sp.s1 && sp.s0 < q.s1; })());
      if (o) return `überschneidet sich mit ${o.tplId ? (tplById(o.tplId) || {}).name : o.title}`;
      return '';
    };
    const tplOpts = val => `<option value="">Eigener Termin</option>` + state.templates.map(t => `<option value="${esc(t.id)}"${t.id === val ? ' selected' : ''}>${esc(t.name)}</option>`).join('');
    openSheet('preview', () => {
      const n = rows.filter(r => r.on).length;
      return `${head('So würde ich es eintragen', source === 'ki' ? 'Von Claude verstanden, bitte kurz prüfen' : 'Selbst verstanden, bitte kurz prüfen')}
        <p class="quote">„${esc(text)}“</p>
        ${note ? `<div class="callout soft"><p>${esc(note)}</p></div>` : ''}
        <div class="pv">${rows.map((r, i) => {
          const w = r.on ? warnOf(r, i) : '';
          const t = r.tplId ? tplById(r.tplId) : null;
          return `<div class="pvrow${r.on ? '' : ' off'}" data-i="${i}">
            <label class="pvon"><input type="checkbox" data-f="on"${r.on ? ' checked' : ''} aria-label="Eintragen"></label>
            <div class="pvbody">
              <div class="pvline"><i class="sw" style="--c:${hex(t ? t.colorId : '9')}"></i><select data-f="tplId" aria-label="Baustein">${tplOpts(r.tplId)}</select>
                ${r.allDay ? '' : `<select data-f="minutes" aria-label="Dauer">${optList(MAIN_DUR, r.minutes, fmtDur)}</select>`}</div>
              ${r.tplId ? '' : `<div class="pvline"><input data-f="title" value="${esc(r.title)}" maxlength="80" placeholder="Titel" aria-label="Titel"></div>`}
              <div class="pvline">
                <input type="date" data-f="date" value="${esc(r.date || '')}" aria-label="Datum">
                ${r.allDay ? (r.endDate ? `<span class="t">bis</span><input type="date" data-f="endDate" value="${esc(r.endDate)}" min="${esc(r.date || '')}" aria-label="Letzter Tag">` : '') : `<input type="time" step="300" data-f="start" value="${esc(r.start)}" aria-label="Beginn">`}</div>
              <div class="pvline">
                <select data-f="freq" aria-label="Wiederholen">${FREQ.map(([v, l]) => `<option value="${v}"${v === freqOf(r) ? ' selected' : ''}>${l}</option>`).join('')}</select>
                <label class="pvchk"><input type="checkbox" data-f="allDay"${r.allDay ? ' checked' : ''}><span>ganztags</span></label></div>
              ${r.repeat && r.date ? `<span class="t">${esc(C.describeRule(r.repeat, fromKey(r.date)))}</span>` : ''}
              ${t && !r.allDay && (t.before.length || t.after.length) ? `<span class="t">plus Fahrt ${fmtDur(sumMin(t.before))} davor und ${fmtDur(sumMin(t.after))} danach</span>` : ''}
              ${w ? `<span class="status-tag${/Vergangenheit|fehlt/.test(w) ? ' bad' : ' warn'}">${esc(w)}</span>` : ''}
            </div></div>`;
        }).join('')}</div>
        ${res.unclear && res.unclear.length ? `<p class="note">Nicht verstanden: ${esc(res.unclear.join(', '))}</p>` : ''}
        <div class="foot"><button class="btn ghost" type="button" id="back">Ändern</button><span class="spacer"></span>
          <button class="btn accent" type="button" id="go"${n ? '' : ' disabled'}>${n === 1 ? 'Eintragen' : `${n} Einträge eintragen`}</button></div>`;
    }, s => {
      s.onchange = e => {
        const f = e.target.closest('[data-f]');
        if (!f) return;
        const r = rows[+f.closest('.pvrow').dataset.i];
        const k = f.dataset.f;
        if (k === 'on') r.on = f.checked;
        else if (k === 'allDay') { r.allDay = f.checked; if (!r.allDay) r.endDate = ''; if (!r.allDay && !r.start) r.start = '09:00'; }
        else if (k === 'freq') {
          const v = f.value, d = r.date ? fromKey(r.date) : new Date();
          const keep = r.repeat && r.repeat.freq === 'weekly' && r.repeat.days.length ? r.repeat.days : [wd(d)];
          r.repeat = v ? C.normRule({ freq: v === 'biweekly' ? 'weekly' : v, interval: v === 'biweekly' ? 2 : 1, days: v === 'weekly' || v === 'biweekly' ? keep : [], until: r.repeat && r.repeat.until, count: r.repeat && r.repeat.count }, d) : null;
        }
        else if (k === 'minutes') r.minutes = Number(f.value);
        else r[k] = f.value;
        if (k === 'tplId') { const t = tplById(r.tplId); if (t) { r.minutes = t.minutes; r.title = t.name; if (t.allDay) r.allDay = true; } }
        if (k === 'date' && r.repeat && r.repeat.freq === 'weekly' && r.repeat.days.length === 1 && r.date) r.repeat.days = [wd(fromKey(r.date))];
        refreshOpenSheet();
      };
      s.oninput = e => { const f = e.target.closest('[data-f=title]'); if (f) rows[+f.closest('.pvrow').dataset.i].title = f.value; };
      $('#back', s).onclick = () => openType(text);
      $('#go', s).onclick = async () => {
        const chosen = rows.filter(r => r.on);
        const bad = chosen.find(r => (!r.allDay && !r.start) || !r.date || (!r.tplId && !r.title.trim()));
        if (bad) { toast('Bei einem Eintrag fehlt noch Uhrzeit, Datum oder Titel.', { warn: true }); return; }
        const specs = chosen.map(r => {
          const t = r.tplId ? tplById(r.tplId) : null;
          const days = r.allDay && r.endDate && r.endDate > r.date ? Math.round((fromKey(r.endDate) - fromKey(r.date)) / 864e5) + 1 : undefined;
          return { tpl: t, title: t ? undefined : r.title.trim(), start: r.allDay ? fromKey(r.date) : at(fromKey(r.date), r.start), minutes: r.minutes, allDay: r.allDay, days, repeat: r.repeat };
        });
        closeSheet();
        const first = specs[0].start, v = state.fc.view;
        if (first < v.activeStart || first >= v.activeEnd) state.fc.gotoDate(first);
        const ok = await placeItems(specs, specs.length === 1 ? `${specs[0].tpl ? specs[0].tpl.name : specs[0].title} eingetragen` : `${specs.length} Einträge eingetragen`);
        if (ok) { const ci = $('#cmdInput'); if (ci) ci.value = ''; }
      };
    });
  }

  function openType(prefill) {
    const examples = ['Morgen Uni 10 bis 14, danach Gym', 'Jeden Montag Gym 18 Uhr', 'Urlaub 24.12. bis 31.12.', 'Samstag vormittags 2 Stunden lernen'];
    openSheet('type', () => `${head('Eintippen', aiOn() ? 'Claude versteht, was du meinst' : 'Schreib einfach, was ansteht')}
      <div class="typebox"><textarea id="tText" rows="3" maxlength="1000" placeholder="z. B. Morgen Uni 10 bis 14, danach Gym" autofocus>${esc(prefill || '')}</textarea>
        ${state.dictation ? `<button class="icon mic" type="button" id="tMic" aria-label="Diktieren">${ICON.mic}</button>` : ''}</div>
      <div class="chips">${examples.map(x => `<button type="button" class="chip" data-ex="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <div class="foot"><span class="spacer"></span><button class="btn ghost" type="button" data-close>Abbrechen</button><button class="btn accent" type="button" id="tGo">Verstehen</button></div>`, s => {
      const ta = $('#tText', s);
      $$('[data-ex]', s).forEach(b => b.onclick = () => { ta.value = b.dataset.ex; ta.focus(); });
      $('#tGo', s).onclick = () => understand(ta.value, $('#tGo', s));
      ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); understand(ta.value, $('#tGo', s)); } };
      const mic = $('#tMic', s); if (mic) mic.onclick = () => toggleDictation(ta, mic);
    });
  }

  /* Spracheingabe: start() muss direkt im Klick laufen */
  function toggleDictation(target, btn) {
    const d = state.dictation;
    if (!d) return;
    if (btn.classList.contains('rec')) { d.stop().catch(() => { }); return; }
    dictTarget = target; dictBase = target.value ? target.value.replace(/\s*$/, ' ') : '';
    if (!dictBound) {
      dictBound = true;
      d.onPartial(({ text }) => { if (dictTarget) dictTarget.value = dictBase + text; });
      d.onFinal(({ text }) => { if (dictTarget) { dictBase += text + ' '; dictTarget.value = dictBase; } });
      d.onState(({ state: st }) => { $$('.mic').forEach(b => b.classList.toggle('rec', st === 'listening')); });
    }
    d.start().catch(e => {
      if (e && e.code === 'not_granted') { state.dictation = null; onCapabilities(); toast('Spracheingabe ist nicht erlaubt. Tippen geht natürlich weiter.'); }
      else if (!(e && e.code === 'dismissed')) toast('Spracheingabe hat nicht geklappt.', { warn: true });
    });
  }

  function onCapabilities() {
    const mic = $('#cmdMic');
    if (mic) mic.hidden = !state.dictation;
    const inp = $('#cmdInput');
    if (inp) inp.placeholder = aiOn() ? 'Eintippen, Claude versteht es: Morgen Uni 10 bis 14, danach Gym' : 'Eintippen: Morgen Uni 10 bis 14, danach Gym';
  }

  function bindCmd() {
    const form = $('#cmd');
    if (!form) return;
    form.onsubmit = e => { e.preventDefault(); understand($('#cmdInput').value, $('#cmdGo')); };
    $('#cmdMic').onclick = () => toggleDictation($('#cmdInput'), $('#cmdMic'));
  }

  /* ======================= Seitenleiste ======================= */
  function renderSide() {
    const gBox = $('#sideGoals'), pBox = $('#sidePlans');
    if (!gBox || !pBox) return;
    const w = A.viewWeek();
    const goals = state.goals.map(g => {
      const t = tplById(g.tplId);
      if (!t) return '';
      const p = progress(g, w);
      const pct = p ? Math.min(100, Math.round(p.done / Math.max(1, p.target) * 100)) : 0;
      return `<div class="sgoal${p && p.met ? ' met' : ''}"><div class="goal-top"><span class="name">${esc(t.name)}</span><span class="val">${p ? esc(progText(g, p)) + (p.met ? ' geschafft' : '') : ''}</span></div>
        <div class="meter${p && p.met ? ' met' : ''}"><i style="width:${pct}%;--c:${hex(t.colorId)}"></i></div>
        ${p && !p.met ? `<button class="linkbtn" type="button" data-sug="${esc(g.id)}">Freie Zeiten vorschlagen</button>` : ''}</div>`;
    }).join('');
    A.setHtml(gBox, `<div class="side-head"><h2>Ziele</h2><button class="btn small ghost" type="button" data-act="goals">${state.goals.length ? 'Alle' : 'Neu'}</button></div>
      ${goals || '<p class="hint">Leg fest, wie oft du etwas pro Woche machen willst. Modular schlägt dir dann freie Zeiten vor.</p>'}`);
    A.setHtml(pBox, `<div class="side-head"><h2>Wochenvorlagen</h2><button class="btn small ghost" type="button" data-act="plans">${state.weekplans.length ? 'Alle' : 'Neu'}</button></div>
      ${state.weekplans.map(p => `<div class="splan"><span>${esc(p.name)}</span><button class="btn small" type="button" data-apply="${esc(p.id)}">Einfügen</button></div>`).join('')
        || '<p class="hint">Speichere eine typische Woche und füge sie später mit einem Klick ein.</p>'}`);
    $$('[data-act]', gBox.parentNode).forEach(b => b.onclick = () => open(b.dataset.act));
    $$('[data-sug]', gBox).forEach(b => b.onclick = () => suggestFor([b.dataset.sug]));
    $$('[data-apply]', pBox).forEach(b => b.onclick = () => openApply(state.weekplans.find(p => p.id === b.dataset.apply)));
  }

  function open(k) {
    if (k === 'type') return isPhone() || !$('#cmd') || getComputedStyle($('#cmd')).display === 'none' ? openType() : $('#cmdInput').focus();
    if (k === 'goals') return openGoals();
    if (k === 'plans') return openPlans();
    if (k === 'stats') return openStats();
  }

  bindCmd();
  return {
    renderSide, tplBadge, ghostEvents, onGhostClick, clearSuggestions, open, onCapabilities,
    onEventsLoaded() { if (pruneSuggestions()) A.render(); },
    onCommitted() { if (pruneSuggestions()) A.render(); },
    onSheetClosed() { }
  };
};
