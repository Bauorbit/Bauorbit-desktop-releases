/* Zeiterfassung – Uhr (Start, Pause, Stopp, Wechsel) und Tagesliste.
 * Die laufende Uhr liegt als eigene Zeile je Person in zeit_eintraege (R.uhrZeile): als gelöscht markiert, also in keiner
 * Summe, aber auf allen Geräten gleich. Gebucht wird erst beim Stoppen. */
'use strict';
const uhrPerson = () => D.modus === 'cloud' ? D.personId : S.person; // jede Person stoppt nur die eigene Uhr
const uhrVonPerson = id => { const d = (D.t.eintraege['laeuft:' + id] || { data: {} }).data; return d.start || d.pause ? d : null; };
const timerLesen = () => uhrPerson() ? uhrVonPerson(uhrPerson()) : null;
const uhrSetzen = x => D.schreib('eintraege', R.uhrZeile(uhrPerson(), x || {}));
const hmVon = t => { const d = new Date(t); return uhrVon(d.getHours() * 60 + d.getMinutes()); };
const isoVon = t => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const uhrText = t => { const s = Math.max(0, Math.floor((Date.now() - Date.parse(t.start || t.pause)) / 1000)); return `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const uhrName = t => t.projekt ? projName(t.projekt) : kaName(t.kostenart) || 'Ohne Projekt';
const uhrZusatz = t => [t.projekt ? kaName(t.kostenart) : '', t.phase ? 'Phase ' + t.phase : ''].filter(Boolean).join(', ');
const PLAY = '<i class="play" aria-hidden="true"></i>', HALT = '<i class="halt" aria-hidden="true"></i>';

/* Stand der letzten Version (nur auf diesem Gerät) einmalig übernehmen */
function uhrUebernehmen() {
  const k = 'zeit-stoppuhr:' + D.schluessel + ':' + uhrPerson(); let a = null; try { a = JSON.parse(localStorage.getItem(k)); } catch (e) { return; }
  if (!a || !uhrPerson()) return; if (a.start && !timerLesen()) uhrSetzen(uhrNeu({ start: new Date(a.start).toISOString() })); localStorage.removeItem(k);
}

/* ---------- Buchen: direkt, wenn alles da ist, sonst über das Formular ---------- */
function uhrBuchen(danach) {
  const t = timerLesen(), z = zett(); if (!t || !t.start) { uhrSetzen(danach); nachAenderung(); return; }
  const b = R.uhrBuchung(z.E, t.start, Date.now()); if (!b) { uhrSetzen(danach); nachAenderung(); melde('Unter einer Minute, nicht gebucht'); return; }
  if (S.person !== uhrPerson()) { S.person = uhrPerson(); zeichne(); }
  // gleiche id auf allen Geräten: zweimal stoppen bucht nur einmal
  const o = { id: t.id, datum: b.datum, von: b.von, bis: b.bis, stunden: b.stunden, projekt: t.projekt, kostenart: t.kostenart, phase: t.phase, text: t.text };
  const e = neuerEintrag(person(), o), fehler = b.lang ? 'Die Uhr lief über 14 Stunden. Bitte Ende eintragen.' : eintragFehler(e);
  if (!fehler) { D.schreib('eintraege', e); uhrSetzen(danach); nachAenderung(); melde(`${fh(e.stunden)} Std. gebucht: ${eText(e)}`); return; }
  eintragDialog(null, b.lang ? Object.assign(o, { bis: '', stunden: '' }) : o, fehler);
  const ok = dlgOk; dlgOk = () => { const r = ok(); if (r) uhrSetzen(danach); return r; };
  $('#dlg-f').insertAdjacentHTML('afterbegin', '<button type="button" class="btn ghost" data-a="timerWeg">Zeit verwerfen</button>');
}
const uhrNeu = x => Object.assign({ id: D.id(), start: new Date().toISOString(), projekt: '', kostenart: '', phase: '', text: '' }, x);
const uhrStarten = x => uhrBuchen(uhrNeu(x)); // läuft schon etwas, wird es zuerst gebucht

AKTION.timerStart = () => uhrStarten({});
AKTION.timerStop = () => uhrBuchen(null);
AKTION.timerWeg = () => { uhrSetzen(null); dlgZu(); nachAenderung(); };
AKTION.uhrPause = () => { const t = timerLesen(); if (t) uhrBuchen({ pause: new Date().toISOString(), projekt: t.projekt, kostenart: t.kostenart, phase: t.phase, text: t.text }); };
AKTION.uhrWeiter = () => { const t = timerLesen(); if (t) uhrStarten({ projekt: t.projekt, kostenart: t.kostenart, phase: t.phase, text: t.text }); };
AKTION.uhrEnde = () => { uhrSetzen(null); nachAenderung(); };
AKTION.uhrStart = el => { // Knopf mit bekannter Arbeit oder die getippte Zeile
  if (el.dataset.q != null) { const [projekt, kostenart, phase] = el.dataset.q.split('|'), e = D.t.eintraege[el.dataset.id]; return uhrStarten({ projekt, kostenart, phase, text: e ? e.data.text || '' : '' }); }
  const i = $('#schnell'), r = i && i.value.trim() ? schnellLesen(i.value) : {}; if (r.art === 'absenz') return melde('Eine Absenz hat keine Uhr. Mit «Eintragen» speichern.');
  if (i) i.value = ''; uhrStarten({ projekt: r.projekt || '', kostenart: r.kostenart || '', phase: r.phase || '', text: r.text || '' });
};
WECHSEL.uhrText = el => { const t = timerLesen(); if (t && t.start) uhrSetzen(Object.assign({}, t, { text: el.value.trim() })); }; // ohne neu zu zeichnen, sonst geht der Klick auf Stopp verloren
AKTION.uhrWas = () => {
  const t = timerLesen(), z = zett(); if (!t || !t.start) return;
  dialog('Laufende Arbeit', `${f('Projekt', `<select name="projekt" autofocus>${optProjekte(t.projekt)}</select>`)}<div class="fields">${f('Kostenart', `<select name="kostenart">${optMap(z.kostenarten, t.kostenart, 'Keine')}</select>`)}${f('Phase SIA', `<select name="phase">${opt('', 'Keine', t.phase)}${Object.entries(PHASEN).map(([k, n]) => opt(k, k + ' ' + n, t.phase)).join('')}</select>`)}${f('Beginn', `<input type="time" name="von" value="${hmVon(t.start)}" required>`)}</div>${f('Ausgeführte Arbeit', `<textarea name="text" rows="2">${esc(t.text || '')}</textarea>`)}`,
    { ok: 'Speichern', links: '<button type="button" class="btn ghost" data-a="timerWeg">Zeit verwerfen</button>' }, () => {
      const akt = timerLesen(); if (!akt || akt.id !== t.id) { melde('Die Uhr wurde inzwischen gestoppt'); return true; }
      const s = new Date(t.start); if (feld('von') !== hmVon(t.start)) { const m = minVon(feld('von')); s.setHours(Math.floor(m / 60), m % 60, 0, 0); } if (s > new Date()) { melde('Der Beginn liegt in der Zukunft'); return false; }
      uhrSetzen(Object.assign({}, t, { start: s.toISOString(), projekt: feld('projekt'), kostenart: feld('kostenart'), phase: feld('phase'), text: feld('text').trim() })); nachAenderung(); return true;
    });
};

/* ---------- Darstellung ---------- */
function uhrLeiste() { // grosse Leiste in Tag, Woche und Blatt
  const t = S.person === uhrPerson() && timerLesen(); if (!t) return '';
  if (t.pause) return `<div class="uhr pause"><b class="uz" data-uhr>${uhrText(t)}</b><span class="uwas"><strong>Pause</strong><small>seit ${hmVon(t.pause)}, vorher ${esc(uhrName(t))}</small></span><span class="luft"></span><button type="button" class="btn start" data-a="uhrWeiter">${PLAY}Weiter</button><button type="button" class="btn" data-a="uhrEnde">Beenden</button></div>`;
  return `<div class="uhr an"><b class="uz" data-uhr>${uhrText(t)}</b><button type="button" class="uwas" data-a="uhrWas" title="Projekt, Kostenart oder Beginn ändern"><strong>${t.projekt || t.kostenart ? esc(uhrName(t)) : 'Projekt wählen'}</strong><small>${esc([uhrZusatz(t), 'seit ' + (isoVon(t.start) === R.heute() ? '' : fdk(isoVon(t.start)) + ' ') + hmVon(t.start)].filter(Boolean).join(', '))}</small></button><input type="text" data-c="uhrText" data-k="uhrText" value="${esc(t.text || '')}" placeholder="Woran arbeitest du?" aria-label="Ausgeführte Arbeit"><button type="button" class="btn" data-a="uhrPause">Pause</button><button type="button" class="btn stopp" data-a="timerStop">${HALT}Stopp</button></div>`;
}
/* Ein Klick startet die Uhr oder wechselt die Arbeit */
function uhrWahl(p) {
  if (S.person !== uhrPerson()) return ''; const t = timerLesen(), an = t && t.start ? zKey({ data: t }) : null, l = haeufigListe(p, 5).filter(q => q !== an).slice(0, 4); if (!l.length) return '';
  return `<div class="wahl"><span class="small muted">${an != null ? 'Wechseln zu' : 'Starten mit'}</span>${l.map(q => { const [projekt, kostenart, phase] = q.split('|'), x = { projekt, kostenart, phase }, zu = uhrZusatz(x); return `<button type="button" data-a="uhrStart" data-q="${esc(q)}" title="${esc([uhrName(x), zu].filter(Boolean).join(', '))}">${PLAY}<span>${esc(uhrName(x))}${zu ? ` <small>${esc(zu)}</small>` : ''}</span></button>`; }).join('')}</div>`;
}
function timerZeichnen() { // Kopfzeile: nur, wenn die grosse Leiste nicht zu sehen ist
  const x = $('#timer'), t = timerLesen(); if (!uhrPerson() || !D.t.personen[uhrPerson()] || D.fehlt || !zett().eingerichtet || $('.uhr') || (!t && $('.schnell .start'))) { x.innerHTML = ''; return; }
  x.innerHTML = !t ? `<button type="button" class="btn sm" data-a="timerStart">${PLAY}Uhr starten</button>` : `<span class="small">${t.pause ? 'Pause' : esc(uhrName(t))}</span><b data-uhr>${uhrText(t)}</b>${t.pause ? `<button type="button" class="btn sm start" data-a="uhrWeiter">${PLAY}Weiter</button>` : `<button type="button" class="btn sm stopp" data-a="timerStop">${HALT}Stopp</button>`}`;
}
/* Laufender Block im Kalender: Minuten am Starttag, höchstens bis Mitternacht */
function laeuftLage(t) { const a = minVon(hmVon(t.start)), b = Math.max(a, isoVon(t.start) === R.heute() ? minVon(hmVon(Date.now())) : 1440); return { a, b, h: Math.max(16, (b - a) / 60 * PXH) }; }
setInterval(() => {
  if (document.hidden) return; const t = timerLesen(); if (!t) return; document.querySelectorAll('[data-uhr]').forEach(x => { x.textContent = uhrText(t); });
  const k = $('.klaeuft'); if (k && t.start) k.style.height = laeuftLage(t).h + 'px';
}, 1000);

/* Letzter Arbeitstag als Vorlage für einen leeren Tag */
function letzterTagKnopf(p) {
  const z = zett(), d = S.datum, l = z.von(p.id); if (gesperrt(p.id, d) || !(R.tagSoll(z.E, p, d).soll > 0) || l.some(e => e.datum === d && e.art !== 'korrektur')) return '';
  let t = ''; l.forEach(e => { if (e.art === 'arbeit' && e.datum < d && e.datum >= R.plus(d, -14) && e.datum > t) t = e.datum; });
  return t ? `<button type="button" class="btn" data-a="tagWie" data-d="${t}">Stunden vom ${TAG[R.wtag(t)]} ${fdk(t)} auf ${TAG[R.wtag(d)]} ${fdk(d)} kopieren</button>` : '';
}
AKTION.tagWie = el => {
  const p = person(), z = zett(), l = z.von(p.id).filter(e => e.art === 'arbeit' && e.datum === el.dataset.d && (!e.data.projekt || (z.projekte.get(e.data.projekt) || { data: { status: 'abgeschlossen' } }).data.status !== 'abgeschlossen')); if (!l.length) return melde('Keine laufenden Projekte an diesem Tag');
  D.schreib('eintraege', l.map(e => neuerEintrag(p, { datum: S.datum, stunden: e.stunden, projekt: e.data.projekt, kostenart: e.data.kostenart, phase: e.data.phase, von: e.data.von, bis: e.data.bis, verrechenbar: e.data.verrechenbar }))); nachAenderung(); melde(`${l.length} ${l.length > 1 ? 'Einträge' : 'Eintrag'} kopiert. Bitte prüfen und beschreiben.`);
};

/* Woche nach Projekten: ein Balken, darunter die Namen */
function verteilung(l) {
  const g = {}; let s = 0; l.forEach(e => { if (e.art !== 'arbeit') return; const k = e.data.projekt || ''; g[k] = (g[k] || 0) + Number(e.stunden); s += Number(e.stunden); }); const k = Object.keys(g).sort((a, b) => g[b] - g[a]); if (!k.length || !s) return '';
  return `<section class="vert"><div class="vbar" aria-hidden="true">${k.map(x => `<i style="width:${g[x] / s * 100}%;background:${farbe(x)}"></i>`).join('')}</div><ul>${k.map(x => `<li><i class="punkt" style="background:${farbe(x)}"></i>${esc(x ? projName(x) : 'Ohne Projekt')} <b>${fh(g[x])}</b> <span class="muted">${Math.round(g[x] / s * 100)} %</span></li>`).join('')}</ul></section>`;
}

/* ========== Tagesliste: Einträge der Reihe nach, Lücken als Pause, laufende Arbeit zuunterst ========== */
ANSICHT.tag = () => {
  const p = person(), z = zett(), d = S.datum, mo = R.montag(d), l = z.von(p.id).filter(e => e.datum === d), s = summe(p, d, d), soll = s.soll + s.vorhol, fr = R.frei(z.E, d), eigen = S.person === uhrPerson(), t = eigen && timerLesen();
  const zeile = e => {
    const fest = !!gesperrt(p.id, d, e), sub = [e.art === 'arbeit' && e.data.projekt ? kaName(e.data.kostenart) : '', e.data.phase ? 'Phase ' + e.data.phase : '', e.data.text].filter(Boolean).join(', ');
    return `<li class="tz"><span class="zz">${e.data.von ? esc(e.data.von + '–' + e.data.bis) : ''}</span><i class="punkt" style="background:${farbe(e.data.projekt)}"></i><button type="button" class="tw" data-a="eintrag" data-id="${esc(e.id)}"><strong>${esc(eText(e))}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}</button>${e.data.antrag === 'offen' ? '<span class="chip warn">beantragt</span>' : ''}${fest ? '<span class="small muted">gesperrt</span>' : ''}<b>${fh(e.stunden)}</b>${eigen && e.art === 'arbeit' ? `<button type="button" class="weiter" data-a="uhrStart" data-q="${esc(zKey(e))}" data-id="${esc(e.id)}" title="Damit weiterarbeiten" aria-label="Uhr starten mit ${esc(eText(e))}">${PLAY}</button>` : '<span class="weiter"></span>'}</li>`;
  };
  let ende = null, html = ''; const pause = a => ende != null && a > ende ? `<li class="tz tpause"><span class="zz">${uhrVon(ende)}–${uhrVon(a)}</span><i class="punkt"></i><span class="tw">Pause</span><b>${fh((a - ende) / 60)}</b><span class="weiter"></span></li>` : '';
  l.filter(e => minVon(e.data.von) == null).forEach(e => { html += zeile(e); });
  l.filter(e => minVon(e.data.von) != null).forEach(e => { const a = minVon(e.data.von), b = minVon(e.data.bis); html += pause(a) + zeile(e); ende = Math.max(ende || 0, b == null ? a : b > a ? b : 1440); });
  if (t && t.start && isoVon(t.start) === d) html += pause(minVon(hmVon(t.start))) + `<li class="tz tan"><span class="zz">${hmVon(t.start)}–jetzt</span><i class="punkt"></i><button type="button" class="tw" data-a="uhrWas"><strong>${esc(uhrName(t))}</strong><small>${esc([uhrZusatz(t), t.text].filter(Boolean).join(', '))}</small></button><b data-uhr>${uhrText(t)}</b><span class="weiter"></span></li>`;
  const h = R.hinweise(z.E, z.von(p.id), d), kop = letzterTagKnopf(p);
  return `<div class="page breit">${wochenKopf(p, mo)}<div class="kalw tagw"><div class="kkopf streifen">${R.tageVon(mo, R.plus(mo, 6)).map((x, i) => tagKopf(p, x, i)).join('')}</div>
    <div class="row between tkopf"><h2>${fdl(d)}${fr ? `, ${esc(fr.name)}` : ''}</h2><span>${soll || s.verbucht ? `<b>${fh(s.verbucht)}</b> von ${fh(soll)} Std.` : 'Kein Arbeitstag'}</span></div>
    ${html ? `<ul class="tliste">${html}</ul>` : '<p class="muted tleer">Noch nichts erfasst.</p>'}${kop ? `<div class="tfuss">${kop}</div>` : ''}</div>
    ${h.length ? `<ul class="hinweise tagw">${h.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${verteilung(z.von(p.id).filter(e => e.datum >= mo && e.datum <= R.plus(mo, 6)))}</div>`;
};
