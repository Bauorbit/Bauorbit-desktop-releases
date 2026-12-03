/* Zeiterfassung – Erfassen: Tag, Woche, Monat, Jahr, Absenzen, Stoppuhr */
'use strict';

/* ========== Tag ========== */
/* Tagesmassstab: die erfassten Blöcke auf einer Stundenskala mit Viertelteilung, Marke = Soll */
function massstab(l, soll) {
  const tot = l.reduce((s, e) => s + Number(e.stunden), 0), max = Math.max(Math.ceil(soll), Math.ceil(tot), 8) + 1, B = 1000, x = h => h / max * B; let p = 0, o = '';
  for (let q = 0; q <= max * 4; q++) { const voll = q % 4 === 0; o += `<line x1="${x(q / 4)}" x2="${x(q / 4)}" y1="${voll ? 46 : 51}" y2="57" class="${voll ? 'v' : ''}"/>`; }
  const bl = l.map(e => { const b = x(Number(e.stunden)), r = `<a data-a="eintrag" data-id="${esc(e.id)}" tabindex="-1"><rect x="${p + 1}" y="6" width="${Math.max(1, b - 2)}" height="36" rx="2" fill="${e.art === 'absenz' ? 'url(#schraff)' : farbe(e.data.projekt)}"><title>${esc(eText(e))}, ${fh(e.stunden)} Std.</title></rect></a>`; p += b; return r; }).join('');
  let zahlen = ''; for (let i = 0; i <= max; i++) zahlen += `<span style="left:${i / max * 100}%">${i}</span>`;
  return `<div class="massstab" role="img" aria-label="${fh(tot)} von ${fh(soll)} Stunden erfasst"><svg viewBox="0 0 ${B} 58" preserveAspectRatio="none"><defs><pattern id="schraff" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#e9e3d8"/><line x1="0" y1="0" x2="0" y2="7" stroke="#9a958b" stroke-width="3"/></pattern></defs>${o}${bl}${soll ? `<line x1="${x(soll)}" x2="${x(soll)}" y1="0" y2="57" class="soll"/>` : ''}</svg><div class="zahlen">${zahlen}</div></div>`;
}
const datumNav = (a, titel, jetzt) => `<div class="datumnav"><button class="btn" type="button" data-a="${a}" data-n="-1" aria-label="Zurück">‹</button><h1>${titel}</h1><button class="btn" type="button" data-a="${a}" data-n="1" aria-label="Weiter">›</button>${jetzt ? `<button class="btn ghost" type="button" data-a="${a}" data-n="0">${jetzt}</button>` : ''}</div>`;
const sperreText = (pid, d) => { const t = gesperrt(pid, d); return t ? `<div class="note warn">${esc(t)}.${D.verwaltung ? ' Unter Team wieder öffnen.' : ' Zum Ändern Verwaltung fragen oder unter Monat zurückziehen.'}</div>` : ''; };

ANSICHT.tag = () => {
  const p = person(), z = zett(), d = S.datum, l = z.von(p.id).filter(e => e.datum === d), s = summe(p, d, d), t = R.tagSoll(z.E, p, d), fr = R.frei(z.E, d), rest = R.r2(s.soll + s.vorhol - s.arbeit - s.absenz - s.kompensation);
  const hin = R.hinweise(z.E, z.von(p.id), d), zu = gesperrt(p.id, d), fe = ferien(p, +d.slice(0, 4)), sa = saldo(p, gestern());
  return `<div class="page tagseite">
    <div class="row between">${datumNav('tagWeiter', fdl(d), d === R.heute() ? '' : 'Heute')}<input type="date" class="datumwahl" data-c="datum" value="${d}" aria-label="Datum wählen"></div>
    <p class="lead">${fr ? esc(fr.name) + (fr.anteil < 1 ? ' (halber Tag frei). ' : '. ') : ''}${t.soll || s.verbucht ? `${fh(s.verbucht)} Std. erfasst, Soll ${fh(s.soll + s.vorhol)} Std.${rest > 0 ? ` Es fehlen ${fh(rest)}.` : ''}` : 'Kein Arbeitstag.'}</p>
    ${massstab(l.filter(e => e.art !== 'korrektur'), s.soll + s.vorhol)}
    ${sperreText(p.id, d)}
    ${zu ? '' : `<form class="schnell" data-s="schnell"><input type="text" id="schnell" data-k="schnell" data-i="schnell" autocomplete="off" placeholder="z. B. 3.5 691 Ausschreibung Fenster" aria-label="Schnelleingabe" aria-describedby="schnell-info"><button class="btn primary" type="submit">Eintragen</button><button class="btn" type="button" data-a="neuEintrag">Formular</button></form>
    <p class="small muted" id="schnell-info">Stunden oder 8-11:30, Projektnummer oder Name, dann was du gemacht hast. Auch «gestern» oder «krank» geht.</p>`}
    <div class="tagraster"><div>
      ${l.length ? `<table class="t eintraege"><thead><tr><th>Projekt</th><th>Arbeit</th><th class="nurbreit">Zeit</th><th class="r">Std.</th><th></th></tr></thead><tbody>${l.map(e => zeileEintrag(e)).join('')}
        <tr class="sum"><td colspan="2">Total</td><td class="nurbreit"></td><td class="r">${fh(s.verbucht)}</td><td></td></tr></tbody></table>` : `<div class="empty">Noch nichts erfasst.${zu ? '' : ' Oben eintippen, Stoppuhr starten oder rechts eine häufige Arbeit wählen.'}</div>`}
      ${hin.length ? `<ul class="hinweise">${hin.map(h => `<li>${esc(h)}</li>`).join('')}</ul>` : ''}
    </div><aside>
      ${zu ? '' : haeufig(p, rest)}
      <section><h2>Konten</h2><dl class="konto"><dt>Überstunden per ${fdk(gestern())}</dt><dd class="${vz(sa)}">${fvz(sa)}</dd><dt>Ferien übrig ${d.slice(0, 4)}</dt><dd class="${vz(fe.rest)}">${fe.tagStd ? fh(fe.rest / fe.tagStd) + ' Tage' : fh(fe.rest) + ' Std.'}</dd></dl></section>
    </aside></div></div>`;
};
function zeileEintrag(e, mitDatum) {
  const D_ = e.data, zu = gesperrt(e.person_id, e.datum, e), m = [e.art === 'arbeit' && D_.projekt && D_.kostenart ? kaName(D_.kostenart) : '', D_.phase ? 'Phase ' + D_.phase : ''].filter(Boolean).join(', ');
  return `<tr>${mitDatum ? `<td>${fdk(e.datum)}</td>` : ''}<td><button type="button" class="link" data-a="eintrag" data-id="${esc(e.id)}"><i class="punkt" style="background:${e.art === 'absenz' ? '#9a958b' : farbe(D_.projekt)}"></i>${esc(eText(e))}</button>${m ? `<div class="small muted">${esc(m)}</div>` : ''}</td>
    <td>${esc(D_.text || '')}${D_.angeordnet ? ' <span class="chip warn">angeordnet</span>' : ''}${e.abrechnung_id ? ' <span class="chip ok">abgerechnet</span>' : e.art === 'arbeit' && D_.projekt && !D_.verrechenbar ? ' <span class="chip grau">nicht verrechenbar</span>' : ''}</td>
    <td class="nurbreit nowrap">${D_.von ? esc(D_.von + '–' + D_.bis) : ''}</td><td class="r">${fh(e.stunden)}</td><td class="r nowrap">${zu ? `<span class="small muted" title="${esc(zu)}">gesperrt</span>` : `<button type="button" class="btn sm ghost" data-a="loeschEintrag" data-id="${esc(e.id)}" aria-label="Eintrag löschen">Löschen</button>`}</td></tr>`;
}
function haeufig(p, rest) {
  const z = zett(), ab = R.plus(S.datum, -45), g = {}; z.von(p.id).forEach(e => { if (e.art !== 'arbeit' || e.datum < ab || e.datum > S.datum) return; if (e.data.projekt && (!z.projekte.has(e.data.projekt) || z.projekte.get(e.data.projekt).data.status === 'abgeschlossen')) return; const k = [e.data.projekt, e.data.kostenart, e.data.phase].join('|'); (g[k] = g[k] || { n: 0, e }).n++; g[k].e = e; });
  const l = Object.values(g).sort((a, b) => b.n - a.n).slice(0, 6); if (!l.length) return '';
  return `<section><h2>Häufig</h2><div class="haeufig">${l.map(({ e }) => `<button type="button" data-a="vorlage" data-id="${esc(e.id)}" data-h="${rest > 0 ? rest : ''}"><i class="punkt" style="background:${farbe(e.data.projekt)}"></i><span>${esc(e.data.projekt ? projName(e.data.projekt) : kaName(e.data.kostenart))}${e.data.projekt && e.data.kostenart ? `<small>${esc(kaName(e.data.kostenart))}</small>` : ''}</span></button>`).join('')}</div></section>`;
}
AKTION.tagWeiter = el => { const n = +el.dataset.n; S.datum = n ? R.plus(S.datum, n) : R.heute(); zeichne(); };
AKTION.zuTag = el => { S.datum = el.dataset.d; S.view = 'tag'; zeichne(); $('#main').scrollTop = 0; };

/* ---------- Schnelleingabe ---------- */
function schnellLesen(t) {
  const z = zett(), r = R.lesen(t, { datum: S.datum, heute: R.heute(), projekte: [...z.projekte.values()].filter(p => p.data.status !== 'abgeschlossen'), kostenarten: [...z.kostenarten.values()], absenzarten: [...z.absenzarten.values()] });
  if (r.art === 'absenz' && r.stunden == null) r.stunden = R.tagSoll(z.E, person(), r.datum).soll;
  return r;
}
function schnellInfo(el) {
  const i = $('#schnell-info'); if (!el.value.trim()) { i.textContent = 'Stunden oder 8-11:30, Projektnummer oder Name, dann was du gemacht hast. Auch «gestern» oder «krank» geht.'; return; }
  const r = schnellLesen(el.value);
  i.innerHTML = `<b>${fdk(r.datum)}</b>, ${r.stunden ? `<b>${fh(r.art === 'absenz' ? r.stunden : R.runde(r.stunden, zett().E.raster, zett().E.runden))} Std.</b>` : '<span class="neg">Stunden fehlen</span>'}, ${r.art === 'absenz' ? esc(absName(r.absenzart)) : r.projekt ? esc(projName(r.projekt)) : r.kostenart ? esc(kaName(r.kostenart)) + ' ohne Projekt' : '<span class="neg">Projekt nicht erkannt</span>'}${r.kostenart && r.projekt ? ', ' + esc(kaName(r.kostenart)) : ''}${r.phase ? ', Phase ' + esc(r.phase) : ''}${r.angeordnet ? ', angeordnet' : ''}${r.text ? `: ${esc(r.text)}` : ''}`;
}
const SENDEN = {
  schnell() {
    const el = $('#schnell'), r = schnellLesen(el.value); if (!el.value.trim()) { eintragDialog(null, {}); return; }
    const e = neuerEintrag(person(), r), fehler = eintragFehler(e);
    if (fehler) { if (r.art === 'arbeit' && !gesperrt(e.person_id, e.datum)) eintragDialog(null, r, fehler); else melde(fehler); return; }
    D.schreib('eintraege', e); el.value = ''; S.datum = r.datum; nachAenderung(); melde(`${fh(e.stunden)} Std. eingetragen`);
  }
};

/* ---------- Formular Eintrag ---------- */
function eintragDialog(e, o, fehler) {
  const z = zett(), p = person(), v = e ? Object.assign({ datum: e.datum, stunden: e.stunden }, e.data) : Object.assign({ datum: S.datum, stunden: '', projekt: '', kostenart: '', phase: '', text: '', von: '', bis: '', angeordnet: false, qualifikation: p.data.qualifikation, kostenstelle: p.data.kostenstelle }, o);
  if (e && e.art !== 'arbeit') return absenzEintragDialog(e);
  const zu = e ? gesperrt(e.person_id, e.datum, e) : '', vb = e ? !!v.verrechenbar : v.verrechenbar != null ? v.verrechenbar : verrechenbarStandard(z.projekte.get(v.projekt), z.kostenarten.get(v.kostenart));
  dialog(e ? 'Eintrag bearbeiten' : 'Neuer Eintrag', `${fehler || zu ? `<div class="note warn">${esc(fehler || zu)}</div>` : ''}<fieldset ${zu ? 'disabled' : ''}>
    ${f('Projekt', `<select name="projekt" data-c="dlgProjekt" ${v.projekt ? '' : 'autofocus'}>${optProjekte(v.projekt)}</select>`)}
    <div class="fields">${f('Kostenart', `<select name="kostenart" data-c="dlgProjekt">${optMap(z.kostenarten, v.kostenart, 'Keine')}</select>`)}${f('Phase SIA', `<select name="phase">${opt('', 'Keine', v.phase)}${Object.entries(PHASEN).map(([k, t]) => opt(k, k + ' ' + t, v.phase)).join('')}</select>`)}</div>
    ${f('Ausgeführte Arbeit', `<textarea name="text" rows="2">${esc(v.text || '')}</textarea>`)}
    <div class="fields">${f('Datum', inpD('datum', v.datum, 'required'))}
      ${f('Stunden', `<span class="schritt"><button type="button" class="btn" data-a="stdSchritt" data-n="-1" aria-label="Weniger">−</button>${inp('stunden', v.stunden ? fh(v.stunden) : '', `inputmode="decimal" autocomplete="off" ${v.projekt ? 'autofocus' : ''}`)}<button type="button" class="btn" data-a="stdSchritt" data-n="1" aria-label="Mehr">+</button></span>`)}
      ${f('Beginn', `<input type="time" name="von" value="${esc(v.von || '')}" data-c="dlgZeit">`)}${f('Ende', `<input type="time" name="bis" value="${esc(v.bis || '')}" data-c="dlgZeit">`)}</div>
    <div class="row">${haken('verrechenbar', 'Verrechenbar', vb)}${haken('angeordnet', 'Angeordnete Überstunden', v.angeordnet)}</div>
    <details ${v.qualifikation !== p.data.qualifikation || v.kostenstelle !== p.data.kostenstelle ? 'open' : ''}><summary>Qualifikation und Kostenstelle</summary><div class="fields">${f('Qualifikation', `<select name="qualifikation">${optMap(z.quali, v.qualifikation, 'Keine')}</select>`)}${f('Leistende Kostenstelle', `<select name="kostenstelle" data-c="dlgProjekt">${optMap(z.kostenstellen, v.kostenstelle, 'Keine')}</select>`)}</div></details>
    <div id="ks-hinweis"></div></fieldset>`,
    { ok: zu ? '' : e ? 'Speichern' : 'Eintragen', links: zu || !e ? '' : `<button type="button" class="btn ghost" data-a="kopieren" data-id="${esc(e.id)}">Auf heute kopieren</button>` }, () => {
      const h = R.stundenText(feld('stunden')) || R.dauer(feld('von'), feld('bis'));
      const n = neuerEintrag(p, { datum: feld('datum'), stunden: h || 0, projekt: feld('projekt'), kostenart: feld('kostenart'), phase: feld('phase'), text: feld('text').trim(), von: feld('von'), bis: feld('bis'), angeordnet: feld('angeordnet'), verrechenbar: feld('verrechenbar') });
      n.data.qualifikation = feld('qualifikation'); n.data.kostenstelle = feld('kostenstelle');
      const x = e ? Object.assign({}, e, { datum: n.datum, stunden: n.stunden, data: Object.assign({}, e.data, n.data, { neu: e.data.neu }) }) : n, fehl = eintragFehler(x) || (e ? gesperrt(e.person_id, e.datum, e) : '');
      if (fehl) { melde(fehl); return false; }
      D.schreib('eintraege', x); if (S.view === 'tag') S.datum = x.datum; nachAenderung(); melde(`${fh(x.stunden)} Std. ${e ? 'gespeichert' : 'eingetragen'}`); return true;
    });
  ksHinweis();
}
/* Hinweis: leistende Kostenstelle ≠ Kostenstelle des Projekts → interne Verrechnung */
function ksHinweis() {
  const z = zett(), x = $('#ks-hinweis'); if (!x) return; const pr = z.projekte.get(feld('projekt')), a = feld('kostenstelle'), b = pr && pr.data.kostenstelle;
  x.innerHTML = a && b && a !== b ? `<div class="note">${esc(ksName(a))} leistet für ${esc(ksName(b))}. Die Stunden erscheinen in der internen Verrechnung.</div>` : '';
}
const WECHSEL = {
  person: el => { S.person = el.value; S.extraZeilen = {}; zeichne(); },
  datum: el => { if (el.value) { S.datum = el.value; zeichne(); } },
  dlgProjekt: el => { if (el.name !== 'kostenstelle') { const z = zett(), k = $('#dlg-form').elements.verrechenbar; if (k) k.checked = verrechenbarStandard(z.projekte.get(feld('projekt')), z.kostenarten.get(feld('kostenart'))); } ksHinweis(); },
  dlgZeit: () => { const h = R.dauer(feld('von'), feld('bis')); if (h) $('#dlg-form').elements.stunden.value = fh(R.runde(h, zett().E.raster, zett().E.runden)); }
};
AKTION.stdSchritt = el => { const i = $('#dlg-form').elements.stunden, r = Number(zett().E.raster) || 0.25, h = Math.max(0, R.runde((R.stundenText(i.value) || 0) + r * el.dataset.n, r)); i.value = fh(h); ['von', 'bis'].forEach(n => { const x = $('#dlg-form').elements[n]; if (x) x.value = ''; }); };
AKTION.neuEintrag = () => { const r = $('#schnell') && $('#schnell').value.trim() ? schnellLesen($('#schnell').value) : {}; eintragDialog(null, r.art === 'absenz' ? {} : r); };
AKTION.eintrag = el => { const e = D.t.eintraege[el.dataset.id]; if (e) eintragDialog(e); };
AKTION.vorlage = el => { const e = D.t.eintraege[el.dataset.id]; eintragDialog(null, { projekt: e.data.projekt, kostenart: e.data.kostenart, phase: e.data.phase, stunden: el.dataset.h ? R.runde(+el.dataset.h, zett().E.raster) : '' }); };
AKTION.kopieren = el => { const e = D.t.eintraege[el.dataset.id], n = Object.assign({}, e, { id: D.id(), datum: R.heute(), abrechnung_id: null, data: Object.assign({}, e.data, { von: '', bis: '', neu: new Date().toISOString() }) }), t = eintragFehler(n); if (t) return melde(t); D.schreib('eintraege', n); dlgZu(); nachAenderung(); melde('Auf heute kopiert'); };
AKTION.loeschEintrag = el => { const e = D.t.eintraege[el.dataset.id], t = gesperrt(e.person_id, e.datum, e); if (t) return melde(t); frage(`${eText(e)}, ${fh(e.stunden)} Std. vom ${fd(e.datum)} löschen?`, 'Löschen', () => { D.loesche('eintraege', e); nachAenderung(); }); };
function absenzEintragDialog(e) {
  const z = zett(), zu = gesperrt(e.person_id, e.datum, e), k = e.art === 'korrektur';
  dialog(k ? 'Korrektur' : 'Absenz', `${zu ? `<div class="note warn">${esc(zu)}</div>` : ''}<fieldset ${zu ? 'disabled' : ''}>${k ? `<p>${esc(eText(e))} vom ${fd(e.datum)}</p>` : f('Art', `<select name="absenzart">${optMap(z.absenzarten, e.data.absenzart)}</select>`)}
    <div class="fields">${f('Datum', inpD('datum', e.datum, 'required'))}${f('Stunden', inp('stunden', R.r2(e.stunden), 'inputmode="decimal"'))}</div>${f('Bemerkung', inp('text', e.data.text || ''))}</fieldset>`,
    { ok: zu ? '' : 'Speichern', links: zu ? '' : `<button type="button" class="btn ghost" data-a="loeschEintrag" data-id="${esc(e.id)}">Löschen</button>` }, () => {
      const h = zahl(feld('stunden')), x = Object.assign({}, e, { datum: feld('datum'), stunden: h, data: Object.assign({}, e.data, { text: feld('text') }, k ? {} : { absenzart: feld('absenzart') }) }), t = k ? (h ? gesperrt(x.person_id, x.datum, x) : 'Stunden fehlen') : eintragFehler(x);
      if (t) { melde(t); return false; } D.schreib('eintraege', x); nachAenderung(); return true;
    });
}

/* ========== Stoppuhr ========== */
const tKey = () => 'zeit-stoppuhr:' + D.schluessel + ':' + S.person;
const timerLesen = () => { try { return JSON.parse(localStorage.getItem(tKey())); } catch (e) { return null; } };
function timerZeichnen() {
  const x = $('#timer'); if (!S.person || D.fehlt || !zett().eingerichtet) { x.innerHTML = ''; return; } const t = timerLesen();
  if (!t) { x.innerHTML = `<button type="button" class="btn sm" data-a="timerStart">Stoppuhr starten</button>`; return; }
  const s = Math.max(0, Math.floor((Date.now() - t.start) / 1000)), txt = `${Math.floor(s / 3600)}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`, u = x.querySelector('b');
  if (u) u.textContent = txt; else x.innerHTML = `<b>${txt}</b><button type="button" class="btn sm primary" data-a="timerStop">Stoppen</button>`;
}
setInterval(() => { if (!document.hidden && $('#timer b')) timerZeichnen(); }, 1000);
AKTION.timerStart = () => { localStorage.setItem(tKey(), JSON.stringify({ start: Date.now() })); timerZeichnen(); };
AKTION.timerStop = () => {
  const t = timerLesen(), a = new Date(t.start), b = new Date(), E = zett().E, hm = d => String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), iso = a.getFullYear() + '-' + String(a.getMonth() + 1).padStart(2, '0') + '-' + String(a.getDate()).padStart(2, '0'), h = (b - a) / 36e5;
  const lang = h > 14 ? 'Die Stoppuhr lief über 14 Stunden. Bitte Zeiten prüfen.' : '';
  eintragDialog(null, { datum: iso, von: hm(a), bis: lang ? '' : hm(b), stunden: lang ? '' : Math.max(R.runde(h, E.raster, E.runden), Number(E.raster)) }, lang);
  const ok = dlgOk; dlgOk = () => { const r = ok(); if (r) { localStorage.removeItem(tKey()); $('#timer').innerHTML = ''; timerZeichnen(); } return r; };
  $('#dlg-f').insertAdjacentHTML('afterbegin', '<button type="button" class="btn ghost" data-a="timerWeg">Zeit verwerfen</button>');
};
AKTION.timerWeg = () => { localStorage.removeItem(tKey()); $('#timer').innerHTML = ''; timerZeichnen(); dlgZu(); };

/* ========== Woche ========== */
const zKey = e => [e.data.projekt || '', e.data.kostenart || '', e.data.phase || ''].join('|');
ANSICHT.woche = () => {
  const p = person(), z = zett(), mo = R.montag(S.datum), tage = R.tageVon(mo, R.plus(mo, 6)), k = R.kw(mo), l = z.von(p.id).filter(e => e.datum >= mo && e.datum <= tage[6] && e.art !== 'korrektur');
  const keys = []; l.filter(e => e.art === 'arbeit').forEach(e => { const q = zKey(e); if (!keys.includes(q)) keys.push(q); }); (S.extraZeilen[mo] || []).forEach(q => { if (!keys.includes(q)) keys.push(q); });
  const abs = []; l.filter(e => e.art === 'absenz').forEach(e => { if (!abs.includes(e.data.absenzart)) abs.push(e.data.absenzart); });
  const s = tage.map(d => summe(p, d, d)), g = summe(p, mo, tage[6]), a = S.aktZelle && S.aktZelle.mo === mo ? S.aktZelle : null, vor = z.von(p.id).some(e => e.art === 'arbeit' && e.datum >= R.plus(mo, -7) && e.datum < mo);
  const zelle = (q, d) => { const x = l.filter(e => e.art === 'arbeit' && e.datum === d && zKey(e) === q), h = x.reduce((n, e) => n + Number(e.stunden), 0), zu = gesperrt(p.id, d, x.find(e => e.abrechnung_id)); const id = q + '@' + d;
    return `<td class="zelle ${R.wtag(d) > 4 || R.frei(z.E, d) ? 'frei' : ''} ${x.some(e => e.data.text) ? 'mitText' : ''}">${x.length > 1 ? `<button type="button" data-a="zuTag" data-d="${d}" title="${x.length} Einträge, im Tag bearbeiten">${fh(h)}</button>` : `<input type="text" inputmode="decimal" autocomplete="off" data-c="zelle" data-fo="zelle" data-q="${esc(q)}" data-d="${d}" data-k="${esc(id)}" value="${h ? fh(h) : ''}" ${zu ? `disabled title="${esc(zu)}"` : ''} aria-label="${esc(zeilenName(q))}, ${fdk(d)}">`}</td>`; };
  const sz = (t, fn, gv, kl) => `<tr class="${kl || ''}"><td>${t}</td>${s.map(x => `<td class="r">${fn(x)}</td>`).join('')}<td class="r">${gv}</td></tr>`;
  return `<div class="page"><div class="row between">${datumNav('wocheWeiter', `Woche ${k.kw}`, R.montag(R.heute()) === mo ? '' : 'Diese Woche')}<span class="muted">${fd(mo)} bis ${fd(tage[6])}</span></div>
    ${sperreText(p.id, mo)}
    <div class="scroll" data-scroll="woche"><table class="t raster woche"><thead><tr><th>Projekt, Kostenart</th>${tage.map((d, i) => `<th class="r ${d === R.heute() ? 'heute' : ''}"><button type="button" class="link" data-a="zuTag" data-d="${d}">${TAG[i]} ${fdk(d)}</button></th>`).join('')}<th class="r">Total</th></tr></thead><tbody>
    ${keys.map(q => `<tr><td><i class="punkt" style="background:${farbe(q.split('|')[0])}"></i>${esc(zeilenName(q))}</td>${tage.map(d => zelle(q, d)).join('')}<td class="r">${fh(l.filter(e => e.art === 'arbeit' && zKey(e) === q).reduce((n, e) => n + Number(e.stunden), 0), 1)}</td></tr>`).join('')}
    ${abs.map(i => `<tr class="abs"><td>${esc(absName(i))}</td>${tage.map(d => `<td class="r">${fh(l.filter(e => e.art === 'absenz' && e.datum === d && e.data.absenzart === i).reduce((n, e) => n + Number(e.stunden), 0), 1)}</td>`).join('')}<td class="r">${fh(l.filter(e => e.data.absenzart === i).reduce((n, e) => n + Number(e.stunden), 0))}</td></tr>`).join('')}
    ${!keys.length && !abs.length ? `<tr><td colspan="9" class="muted">Noch keine Zeilen in dieser Woche.</td></tr>` : ''}
    </tbody><tfoot>${sz('Verbucht', x => fh(x.verbucht, 1), fh(g.verbucht), 'sum')}${sz('Soll', x => fh(x.soll + x.vorhol, 1), fh(g.soll + g.vorhol))}${sz('Differenz', x => x.soll || x.verbucht ? `<span class="${vz(x.diff)}">${fvz(x.diff)}</span>` : '', `<span class="${vz(g.diff)}">${fvz(g.diff)}</span>`)}</tfoot></table></div>
    ${a ? kommentarZeile(p, a) : ''}
    <div class="row" style="margin-top:12px"><button type="button" class="btn" data-a="zeileNeu">Zeile hinzufügen</button>${vor ? `<button type="button" class="btn" data-a="vorwoche" data-m="zeilen">Zeilen der Vorwoche</button><button type="button" class="btn" data-a="vorwoche" data-m="stunden">Stunden der Vorwoche übernehmen</button>` : ''}</div>
    <p class="small muted">Stunden direkt eintippen: 3.5, 3:30 oder 45m. Leeren löscht den Eintrag. Das Feld unter der Tabelle nimmt die Beschreibung zur gewählten Zelle auf.</p></div>`;
};
const zeilenName = q => { const [p, k, ph] = q.split('|'); return [p ? projName(p) : '', k ? kaName(k) : '', ph ? 'Phase ' + ph : ''].filter(Boolean).join(', ') || 'Ohne Projekt'; };
function zellenEintrag(a) { return zett().von(S.person).find(e => e.art === 'arbeit' && e.datum === a.d && zKey(e) === a.q); }
function kommentarZeile(p, a) { const e = zellenEintrag(a), zu = e && gesperrt(p.id, a.d, e); return `<div class="kommentar" id="kommentar">${f(`${TAGL[R.wtag(a.d)]}, ${esc(zeilenName(a.q))}: ausgeführte Arbeit`, `<input type="text" data-c="zText" data-k="zText" value="${esc(e ? e.data.text : '')}" ${!e || zu ? 'disabled' : ''} placeholder="${e ? '' : 'Zuerst Stunden eintragen'}">`)}</div>`; }
const FOKUS = { zelle: el => { const a = { mo: R.montag(S.datum), q: el.dataset.q, d: el.dataset.d }; S.aktZelle = a; const html = kommentarZeile(person(), a), k = $('#kommentar'); if (k) k.outerHTML = html; else $('.woche').closest('.scroll').insertAdjacentHTML('afterend', html); } };
WECHSEL.zText = el => { const e = S.aktZelle && zellenEintrag(S.aktZelle); if (e) { D.schreib('eintraege', Object.assign({}, e, { data: Object.assign({}, e.data, { text: el.value.trim() }) })); nachAenderung(); } };
WECHSEL.zelle = el => {
  const { q, d } = el.dataset, p = person(), e = zellenEintrag({ q, d }), leer = !el.value.trim(), h = leer ? 0 : R.stundenText(el.value), E = zett().E;
  if (h == null || h > 24) { melde('Stunden nicht verstanden. Beispiele: 3.5, 3:30, 45m'); nachAenderung(); return; }
  const [projekt, kostenart, phase] = q.split('|');
  if (e && !h) D.loesche('eintraege', e);
  else if (e) D.schreib('eintraege', Object.assign({}, e, { stunden: R.runde(h, E.raster, E.runden), data: Object.assign({}, e.data, { von: '', bis: '' }) }));
  else if (h) D.schreib('eintraege', neuerEintrag(p, { datum: d, stunden: h, projekt, kostenart, phase }));
  const x = S.extraZeilen[R.montag(d)] = S.extraZeilen[R.montag(d)] || []; if (!x.includes(q)) x.push(q); // Zeile bleibt stehen, auch wenn leer
  if (h && E.kommentarPflicht && !(e && e.data.text)) melde('Beschreibung der Arbeit unten ergänzen');
  nachAenderung();
};
AKTION.wocheWeiter = el => { const n = +el.dataset.n; S.datum = n ? R.plus(S.datum, 7 * n) : R.heute(); zeichne(); };
AKTION.zeileNeu = () => dialog('Zeile hinzufügen', `${f('Projekt', `<select name="projekt" autofocus>${optProjekte('')}</select>`)}<div class="fields">${f('Kostenart', `<select name="kostenart">${optMap(zett().kostenarten, '', 'Keine')}</select>`)}${f('Phase SIA', `<select name="phase">${opt('', 'Keine', '')}${Object.entries(PHASEN).map(([k, t]) => opt(k, k + ' ' + t, '')).join('')}</select>`)}</div>`, { ok: 'Hinzufügen' }, () => {
  if (!feld('projekt') && !feld('kostenart')) { melde('Projekt oder Kostenart wählen'); return false; }
  const mo = R.montag(S.datum); (S.extraZeilen[mo] = S.extraZeilen[mo] || []).push([feld('projekt'), feld('kostenart'), feld('phase')].join('|')); nachAenderung(); return true;
});
AKTION.vorwoche = el => {
  const z = zett(), p = person(), mo = R.montag(S.datum), l = z.von(p.id).filter(e => e.art === 'arbeit' && e.datum >= R.plus(mo, -7) && e.datum < mo);
  if (el.dataset.m === 'zeilen') { const x = S.extraZeilen[mo] = S.extraZeilen[mo] || []; l.forEach(e => { if (!x.includes(zKey(e))) x.push(zKey(e)); }); return zeichne(); }
  // nur leere, offene Arbeitstage; ohne Beschreibung und Uhrzeit
  const voll = new Set(z.von(p.id).filter(e => e.datum >= mo && e.datum <= R.plus(mo, 6)).map(e => e.datum)), neu = l.filter(e => { const d = R.plus(e.datum, 7); return !voll.has(d) && !gesperrt(p.id, d) && R.tagSoll(z.E, p, d).soll > 0; }).map(e => neuerEintrag(p, { datum: R.plus(e.datum, 7), stunden: e.stunden, projekt: e.data.projekt, kostenart: e.data.kostenart, phase: e.data.phase, verrechenbar: e.data.verrechenbar }));
  if (!neu.length) return melde('Keine leeren Arbeitstage zum Füllen'); D.schreib('eintraege', neu); nachAenderung(); melde(`${neu.length} Einträge übernommen. Bitte prüfen und beschreiben.`);
};

/* ========== Monat: Projekte × Tage, darunter die Kontozeilen ========== */
function kontoZeilen(p, spalten, gesamt) {
  // spalten: [{von, bis}]; Saldi laufen mit, Zukunft bleibt leer
  const g = gestern(), st = R.startTag(p), vor = R.plus(spalten[0].von, -1), s = spalten.map(c => summe(p, c.von, c.bis)), G = summe(p, gesamt.von, gesamt.bis);
  const y = +spalten[0].von.slice(0, 4), f0 = ferien(p, y, gesamt.bis), ueb0 = saldo(p, vor < g ? vor : g);
  // Ferien: Jahresanspruch voll, abzüglich Bezug bis Spaltenende
  const z = zett(), fs = f0.uebertrag + f0.anspruch, bez = bis => { const q = y + '-01-01' > st ? y + '-01-01' : st; if (bis < q) return 0; const x = R.summe(z.E, p, z.von(p.id), z.alleAbsenzarten, q, bis); return x.ferien - x.korrFerien; };
  const fv = fs - bez(vor), sal = spalten.map(c => c.von > g ? null : saldo(p, c.bis < g ? c.bis : g)), fer = spalten.map(c => c.bis < st ? null : fs - bez(c.bis));
  const zl = [
    ['Produktive Stunden', s.map(x => x.produktiv), G.produktiv], ['Unproduktive Stunden', s.map(x => x.unproduktiv), G.unproduktiv], ['Absenzen und Kompensationen', s.map(x => x.absenz + x.kompensation), G.absenz + G.kompensation],
    ['Verbuchte Stunden', s.map(x => x.verbucht), G.verbucht, 'sum'], ['Soll-Arbeitszeit', s.map(x => x.soll), G.soll]
  ];
  if (G.vorhol) zl.push(['Soll-Vorholzeit', s.map(x => x.vorhol), G.vorhol]);
  zl.push(['Angeordnete Überstunden', s.map(x => x.angeordnet), G.angeordnet], ['Differenz zum Soll', s.map((x, i) => spalten[i].von > g ? null : x.diff), gesamt.von > g ? null : summe(p, gesamt.von, gesamt.bis < g ? gesamt.bis : g).diff, 'vz']);
  if (G.korrUeber) zl.push(['Korrekturen, Auszahlungen', s.map(x => x.korrUeber), G.korrUeber, 'vz']);
  const letzt = a => { const b = a.filter(x => x != null); return b.length ? b[b.length - 1] : null; };
  zl.push([`Saldo Überstunden, Übertrag ${fh(ueb0)}`, sal, letzt(sal), 'saldo'], [`Feriensaldo, Übertrag ${fh(fv)}`, fer, letzt(fer), 'saldo']);
  return zl;
}
const kontoHtml = (zl, kl) => zl.map(([t, w, tot, art]) => `<tr class="${art || ''}"><td>${t}</td>${w.map((x, i) => `<td class="r ${kl ? kl(i) : ''} ${art === 'vz' || art === 'saldo' ? vz(x || 0) : ''}">${x == null ? '' : art === 'saldo' ? fh(x) : fh(x, 1)}</td>`).join('')}<td class="r tot ${art === 'vz' || art === 'saldo' ? vz(tot || 0) : ''}">${tot == null ? '' : fh(tot)}</td></tr>`).join('');
ANSICHT.monat = () => {
  const p = person(), z = zett(), m = S.monat, von = m + '-01', bis = R.monatsEnde(m), tage = R.tageVon(von, bis), l = z.von(p.id).filter(e => e.datum >= von && e.datum <= bis && e.art !== 'korrektur'), st = monatStatus(p.id, m);
  const zl = new Map(); l.forEach(e => { const k = (e.art === 'absenz' ? 'z|' : 'a|') + (e.art === 'absenz' ? e.data.absenzart : (e.data.projekt || '') + '|' + (e.data.kostenart || '')); if (!zl.has(k)) zl.set(k, { t: e.art === 'absenz' ? absName(e.data.absenzart) : zeilenName((e.data.projekt || '') + '|' + (e.data.kostenart || '') + '|'), f: e.art === 'absenz' ? '#9a958b' : farbe(e.data.projekt), w: {}, s: 0 }); const x = zl.get(k); x.w[e.datum] = (x.w[e.datum] || 0) + Number(e.stunden); x.s += Number(e.stunden); });
  const kl = i => (R.wtag(tage[i]) > 4 || (R.frei(z.E, tage[i]) || {}).anteil === 1 ? 'frei' : '') + (tage[i] === R.heute() ? ' heute' : '');
  return `<div class="page breit"><div class="row between">${datumNav('monatWeiter', fm(m), m === R.heute().slice(0, 7) ? '' : 'Aktueller Monat')}
      <div class="row"><span class="chip ${st === 'genehmigt' ? 'ok' : st === 'eingereicht' ? 'warn' : 'grau'}">${st}</span>
      ${st === 'offen' ? `<button type="button" class="btn primary" data-a="monatStatus" data-s="eingereicht">Monat einreichen</button>` : st === 'eingereicht' ? `<button type="button" class="btn" data-a="monatStatus" data-s="offen">Zurückziehen</button>` : ''}
      ${D.verwaltung && st !== 'genehmigt' ? `<button type="button" class="btn" data-a="monatStatus" data-s="genehmigt">Genehmigen</button>` : ''}${D.verwaltung && st === 'genehmigt' ? `<button type="button" class="btn" data-a="monatStatus" data-s="offen">Wieder öffnen</button>` : ''}
      <button type="button" class="btn" data-a="rapportPdf">Rapport PDF</button></div></div>
    <div class="scroll" data-scroll="monat"><table class="t raster monat"><thead><tr><th>Projekt, Kostenart</th>${tage.map((d, i) => { const fr = R.frei(z.E, d); return `<th class="r ${kl(i)}" ${fr ? `title="${esc(fr.name)}"` : ''}><button type="button" class="link" data-a="zuTag" data-d="${d}"><small>${TAG[R.wtag(d)]}</small>${+d.slice(8)}</button></th>`; }).join('')}<th class="r">Total</th></tr></thead>
    <tbody>${[...zl.values()].map(x => `<tr><td><i class="punkt" style="background:${x.f}"></i>${esc(x.t)}</td>${tage.map((d, i) => `<td class="r ${kl(i)}">${fh(x.w[d], 1)}</td>`).join('')}<td class="r tot">${fh(x.s)}</td></tr>`).join('') || `<tr><td colspan="${tage.length + 2}" class="muted">Keine Einträge in diesem Monat.</td></tr>`}</tbody>
    <tbody class="konten">${kontoHtml(kontoZeilen(p, tage.map(d => ({ von: d, bis: d })), { von, bis }), kl)}</tbody></table></div>
    <p class="small muted">Differenz und Überstundensaldo rechnen bis gestern. Der Feriensaldo enthält den ganzen Jahresanspruch. Klick auf einen Tag öffnet ihn.</p></div>`;
};
AKTION.monatWeiter = el => { const n = +el.dataset.n, [y, m] = S.monat.split('-').map(Number); S.monat = n ? new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7) : R.heute().slice(0, 7); S.jahr = +S.monat.slice(0, 4); zeichne(); };
AKTION.monatStatus = el => {
  const p = person(), s = el.dataset.s, setzen = () => { setzeMonat(p.id, S.monat, s); nachAenderung(); melde(`${fm(S.monat)}: ${s}`); }; if (s !== 'eingereicht') return setzen();
  const leer = leereTage(p, S.monat); if (S.monat >= R.heute().slice(0, 7) || leer.length) frage(`${leer.length ? `${leer.length} Arbeitstage ohne Eintrag: ${leer.slice(0, 6).map(fdk).join(', ')}${leer.length > 6 ? ' …' : ''} ` : ''}${S.monat >= R.heute().slice(0, 7) ? 'Der Monat ist noch nicht zu Ende. ' : ''}Trotzdem einreichen?`, 'Einreichen', setzen); else setzen();
};
const setzeMonat = (pid, monat, status) => D.schreib('monate', { id: pid + '_' + monat, person_id: pid, monat, status, data: { am: new Date().toISOString(), von: (D.nutzer && D.nutzer.name) || '' } });
function leereTage(p, m) { const z = zett(), d = new Set(z.von(p.id).map(e => e.datum)), st = R.startTag(p); return R.tageVon(m + '-01', R.monatsEnde(m)).filter(x => x >= st && x < R.heute() && !d.has(x) && R.tagSoll(z.E, p, x).soll > 0); }
AKTION.rapportPdf = () => {
  const p = person(), m = S.monat, von = m + '-01', bis = R.monatsEnde(m), l = zett().von(p.id).filter(e => e.datum >= von && e.datum <= bis), s = summe(p, von, bis), P = pdf('Monatsrapport ' + fm(m), [p.data.name + (p.data.qualifikation ? ', ' + quName(p.data.qualifikation) : ''), `Pensum ${(R.pensum(p, bis) || R.pensum(p, von) || { prozent: '–' }).prozent} %, Status ${monatStatus(p.id, m)}`]);
  P.tabelle([{ t: 'Datum', b: 20 }, { t: 'Projekt / Absenz', b: 50 }, { t: 'Kostenart', b: 34 }, { t: 'Arbeit', b: 56 }, { t: 'Zeit', b: 20 }, { t: 'Std.', b: 14, r: 1 }], l.map(e => [TAG[R.wtag(e.datum)] + ' ' + fdk(e.datum), eText(e), e.art === 'arbeit' && e.data.projekt ? kaName(e.data.kostenart) : '', e.data.text, e.data.von ? e.data.von + '–' + e.data.bis : '', fh(e.stunden)]).concat([{ fett: 1, z: ['', 'Verbucht', '', '', '', fh(s.verbucht)] }]), 8);
  P.tabelle([{ t: 'Zusammenfassung', b: 130 }, { t: 'Stunden', b: 30, r: 1 }], kontoZeilen(p, [{ von, bis }], { von, bis }).map(([t, w]) => [t, w[0] == null ? '' : fh(w[0])]));
  P.linien(['Datum, Unterschrift Mitarbeitende', 'Datum, Unterschrift Vorgesetzte']); P.speichern(`Rapport ${m} ${p.data.name}`);
};

/* ========== Jahr ========== */
ANSICHT.jahr = () => {
  const p = person(), z = zett(), y = S.jahr, sp = MON.map((_, i) => { const m = y + '-' + String(i + 1).padStart(2, '0'); return { m, von: m + '-01', bis: R.monatsEnde(m) }; }), l = z.von(p.id).filter(e => e.datum.slice(0, 4) === String(y)), uz = R.ueberzeit(z.E, z.von(p.id), y), tg = {}; l.forEach(e => { if (e.art === 'korrektur') return; const t = tg[e.datum] = tg[e.datum] || { a: 0, z: 0, n: [] }; if (e.art === 'absenz') { t.z += Number(e.stunden); t.n.push(absName(e.data.absenzart)); t.k = e.data.absenzart; } else t.a += Number(e.stunden); });
  const kl = d => { const t = tg[d], fr = R.frei(z.E, d), s = R.tagSoll(z.E, p, d).soll; if (t && t.z > 0 && t.z >= t.a) return t.k === 'ferien' ? 'k-fer' : 'k-abs'; if (t && t.a) return t.a >= 9.5 ? 'k-a3' : t.a >= 6 ? 'k-a2' : 'k-a1'; if (fr && fr.anteil === 1) return 'k-ft'; if (!s) return 'k-we'; return d < R.heute() && d >= R.startTag(p) ? 'k-leer' : ''; };
  return `<div class="page breit"><div class="row between">${datumNav('jahrWeiter', String(y), y === +R.heute().slice(0, 4) ? '' : 'Aktuelles Jahr')}<button type="button" class="btn" data-a="jahrCsv">Excel (CSV)</button></div>
    <div class="scroll" data-scroll="jahr"><table class="t raster jahr"><thead><tr><th>Stunden</th>${sp.map((c, i) => `<th class="r"><button type="button" class="link" data-a="zuMonat" data-m="${c.m}">${MON[i].slice(0, 3)}</button></th>`).join('')}<th class="r">Jahr</th></tr></thead><tbody class="konten">${kontoHtml(kontoZeilen(p, sp, { von: y + '-01-01', bis: y + '-12-31' }))}</tbody></table></div>
    <h2>Jahreskalender</h2><div class="scroll" data-scroll="kal"><table class="kal"><tbody>${sp.map((c, i) => `<tr><th>${MON[i].slice(0, 3)}</th>${R.tageVon(c.von, c.bis).map(d => { const t = tg[d], fr = R.frei(z.E, d); return `<td class="${kl(d)}"><button type="button" data-a="zuTag" data-d="${d}" title="${esc(fdl(d) + (fr ? ', ' + fr.name : '') + (t ? `, ${fh(t.a + t.z)} Std.${t.n.length ? ' ' + t.n.join(', ') : ''}` : ''))}" tabindex="-1">${+d.slice(8)}</button></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
    <div class="legende">${[['k-a1', 'unter 6 Std.'], ['k-a2', 'bis 9.5 Std.'], ['k-a3', 'darüber'], ['k-fer', 'Ferien'], ['k-abs', 'andere Absenz'], ['k-ft', 'Feiertag'], ['k-leer', 'Arbeitstag ohne Eintrag']].map(([k, t]) => `<span><i class="${k}"></i>${t}</span>`).join('')}</div>
    ${uz.total ? `<div class="note ${uz.total > z.E.ueberzeitJahr ? 'warn' : ''}" style="margin-top:14px">Überzeit nach Arbeitsgesetz: ${fh(uz.total)} von höchstens ${z.E.ueberzeitJahr} Std. (Wochen ${uz.wochen.map(w => w.kw).join(', ')}). Büropersonal: Lohnzuschlag von 25 % ab der 61. Stunde, sofern nicht durch Freizeit ausgeglichen (ArG Art. 13).</div>` : ''}</div>`;
};
AKTION.jahrWeiter = el => { const n = +el.dataset.n; S.jahr = n ? S.jahr + n : +R.heute().slice(0, 4); zeichne(); };
AKTION.zuMonat = el => { S.monat = el.dataset.m; S.view = 'monat'; if (el.dataset.p) S.person = el.dataset.p; zeichne(); $('#main').scrollTop = 0; };
AKTION.jahrCsv = () => { const p = person(), y = S.jahr, sp = MON.map((_, i) => { const m = y + '-' + String(i + 1).padStart(2, '0'); return { von: m + '-01', bis: R.monatsEnde(m) }; }); csv(`Jahr ${y} ${p.data.name}`, ['Stunden'].concat(MON, 'Jahr'), kontoZeilen(p, sp, { von: y + '-01-01', bis: y + '-12-31' }).map(([t, w, tot]) => [t].concat(w.map(x => x == null ? '' : R.r2(x)), tot == null ? '' : R.r2(tot)))); };

/* ========== Ferien und Absenzen ========== */
ANSICHT.absenzen = () => {
  const p = person(), z = zett(), y = S.jahr, F = ferien(p, y), l = z.von(p.id).filter(e => e.art === 'absenz' && e.datum.slice(0, 4) === String(y)), tg = h => F.tagStd ? fh(h / F.tagStd) : '';
  // zusammenhängende Einträge gleicher Art zu Zeiträumen fassen
  const bl = []; l.slice().sort((a, b) => a.data.absenzart.localeCompare(b.data.absenzart) || (a.datum < b.datum ? -1 : 1)).forEach(e => { const b = bl[bl.length - 1]; const nah = b && b.art === e.data.absenzart && b.text === (e.data.text || '') && !R.tageVon(R.plus(b.bis, 1), e.datum).slice(0, -1).some(d => R.tagSoll(z.E, p, d).soll > 0); if (nah) { b.bis = e.datum; b.h += Number(e.stunden); b.ids.push(e.id); } else bl.push({ art: e.data.absenzart, von: e.datum, bis: e.datum, h: Number(e.stunden), text: e.data.text || '', ids: [e.id] }); });
  bl.sort((a, b) => a.von < b.von ? 1 : -1); const sum = {}; l.forEach(e => { sum[e.data.absenzart] = (sum[e.data.absenzart] || 0) + Number(e.stunden); });
  return `<div class="page"><div class="row between">${datumNav('jahrWeiter', 'Ferien und Absenzen ' + y, y === +R.heute().slice(0, 4) ? '' : 'Aktuelles Jahr')}<button type="button" class="btn primary" data-a="absenzNeu">Absenz eintragen</button></div>
    <div class="grid g2 abstand"><section><h2>Ferienkonto</h2><table class="t"><thead><tr><th></th><th class="r">Tage</th><th class="r">Std.</th></tr></thead><tbody>
      ${[['Übertrag', F.uebertrag], ['Anspruch ' + y, F.anspruch], ...(F.korrektur ? [['Korrekturen', F.korrektur]] : []), ['Bezogen', -F.bezogen], ['Geplant', -F.geplant]].map(([t, h]) => `<tr><td>${t}</td><td class="r">${tg(h)}</td><td class="r">${fh(h)}</td></tr>`).join('')}<tr class="sum"><td>Noch offen</td><td class="r ${vz(F.rest)}">${tg(F.rest)}</td><td class="r ${vz(F.rest)}">${fh(F.rest)}</td></tr></tbody></table><p class="small muted">Ein Ferientag entspricht ${fh(F.tagStd)} Std. (Wochensoll geteilt durch 5).</p></section>
      <section><h2>Absenzen nach Art</h2>${Object.keys(sum).length ? `<table class="t"><thead><tr><th>Art</th><th class="r">Tage</th><th class="r">Std.</th></tr></thead><tbody>${Object.entries(sum).map(([k, h]) => `<tr><td>${esc(absName(k))}</td><td class="r">${tg(h)}</td><td class="r">${fh(h)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Keine Absenzen in diesem Jahr.</div>'}</section></div>
    ${bl.length ? `<h2>Zeiträume</h2><div class="scroll"><table class="t"><thead><tr><th>Zeitraum</th><th>Art</th><th>Bemerkung</th><th class="r">Std.</th><th></th></tr></thead><tbody>${bl.map(b => `<tr><td class="nowrap">${fd(b.von)}${b.bis !== b.von ? ' bis ' + fd(b.bis) : ''}</td><td>${esc(absName(b.art))}${b.von > R.heute() ? ' <span class="chip info">geplant</span>' : ''}</td><td>${esc(b.text)}</td><td class="r">${fh(b.h)}</td><td class="r"><button type="button" class="btn sm ghost" data-a="absenzWeg" data-ids="${esc(b.ids.join(','))}">Löschen</button></td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
};
function absenzPlan() { // Tage und Stunden aus dem offenen Dialog
  const z = zett(), p = person(), von = feld('von'), bis = feld('bis') || von, um = feld('umfang'); if (!von || bis < von || R.tag(bis) - R.tag(von) > 400) return [];
  if (um === 'stunden') { const h = R.stundenText(feld('stunden')); return h > 0 ? [{ d: von, h }] : []; }
  return R.tageVon(von, bis).map(d => ({ d, h: R.r4(R.tagSoll(z.E, p, d).soll * (um === 'halb' ? 0.5 : 1)) })).filter(x => x.h > 0);
}
WECHSEL.absenz = () => { const l = absenzPlan(), p = person(), n = l.reduce((s, x) => s + x.h, 0), z = zett(), alt = z.von(p.id).filter(e => l.some(x => x.d === e.datum) && e.art !== 'korrektur'), el = $('#dlg-form').elements; el.stunden.closest('label').hidden = feld('umfang') !== 'stunden'; el.bis.closest('label').hidden = feld('umfang') === 'stunden'; $('#abs-info').innerHTML = l.length ? `${l.length} Arbeitstag${l.length > 1 ? 'e' : ''}, ${fh(n)} Std. Wochenenden, Feiertage und freie Tage zählen nicht.${alt.length ? ` <span class="neg">An ${new Set(alt.map(e => e.datum)).size} Tag(en) ist schon etwas erfasst.</span>` : ''}` : 'Kein Arbeitstag im Zeitraum.'; };
AKTION.absenzNeu = () => {
  const z = zett(); dialog('Absenz eintragen', `${f('Art', `<select name="art" autofocus>${optMap(z.absenzarten, 'ferien')}</select>`)}<div class="fields">${f('Von', inpD('von', S.datum, 'required data-c="absenz"'))}${f('Bis', inpD('bis', S.datum, 'data-c="absenz"'))}${f('Umfang', `<select name="umfang" data-c="absenz">${opt('ganz', 'Ganze Tage')}${opt('halb', 'Halbe Tage')}${opt('stunden', 'Stunden an einem Tag')}</select>`)}${f('Stunden', inp('stunden', '', 'inputmode="decimal" data-c="absenz"'))}</div>${f('Bemerkung', inp('text', ''))}<p class="small" id="abs-info"></p>`, { ok: 'Eintragen' }, () => {
    const l = absenzPlan(), p = person(); if (!l.length) { melde('Kein Arbeitstag im Zeitraum'); return false; }
    const zu = l.map(x => gesperrt(p.id, x.d)).find(Boolean); if (zu) { melde(zu); return false; }
    D.schreib('eintraege', l.map(x => neuerEintrag(p, { art: 'absenz', datum: x.d, stunden: x.h, absenzart: feld('art'), text: feld('text').trim() }))); S.jahr = +l[0].d.slice(0, 4); nachAenderung(); melde(`${absName(feld('art'))}: ${l.length} Tag${l.length > 1 ? 'e' : ''} eingetragen`); return true;
  }); WECHSEL.absenz();
};
AKTION.absenzWeg = el => { const l = el.dataset.ids.split(',').map(i => D.t.eintraege[i]), zu = l.map(e => gesperrt(e.person_id, e.datum, e)).find(Boolean); if (zu) return melde(zu); frage(`${absName(l[0].data.absenzart)} (${l.length} Tag${l.length > 1 ? 'e' : ''}) löschen?`, 'Löschen', () => { D.loesche('eintraege', l); nachAenderung(); }); };
