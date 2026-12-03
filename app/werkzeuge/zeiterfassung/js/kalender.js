/* Zeiterfassung – Wochenkalender: Zeit aufziehen, Einträge verschieben und verlängern */
'use strict';
const PXH = 40; // Höhe einer Stunde
const minVon = t => { const m = /^(\d{1,2}):(\d{2})/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
const uhrVon = m => { m = ((Math.round(m) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
const endeVon = (von, h) => minVon(von) == null || !(h > 0) ? '' : uhrVon(minVon(von) + h * 60);
const fang = () => Math.max(5, Math.round((Number(zett().E.raster) || 0.25) * 60));
let zieh = null, klickSchlucken = false;

/* Kopf für Kalender und Blatt: Woche, Saldi, Schnelleingabe */
function wochenKopf(p, mo) {
  const g = summe(p, mo, R.plus(mo, 6)), sa = saldo(p, gestern()), fe = ferien(p, +S.datum.slice(0, 4)), soll = g.soll + g.vorhol, so = R.plus(mo, 6), zu = R.tageVon(mo, so).every(d => gesperrt(p.id, d)); // Woche über zwei Monate: offen bleibt offen
  return `<div class="row between wkopf">${datumNav('wocheWeiter', `${+mo.slice(8)}. ${MON[+mo.slice(5, 7) - 1].slice(0, 3)} bis ${+so.slice(8)}. ${MON[+so.slice(5, 7) - 1].slice(0, 3)}`, R.montag(R.heute()) === mo ? '' : 'Diese Woche')}
    <dl class="saldi"><div><dt>Woche ${R.kw(mo).kw}</dt><dd>${fh(g.verbucht)} <small>von ${fh(soll)}</small></dd></div><div><dt>Überstunden</dt><dd class="${vz(sa)}">${fvz(sa)}</dd></div><div><dt>Ferien übrig</dt><dd class="${fe.rest < 0 ? 'neg' : ''}">${fe.tagStd ? fh(fe.rest / fe.tagStd) + ' <small>Tage</small>' : fh(fe.rest) + ' <small>Std.</small>'}</dd></div></dl></div>
    ${sperreText(p.id, S.datum)}${uhrLeiste()}
    ${zu ? '' : `<form class="schnell" data-s="schnell"><input type="text" id="schnell" data-k="schnell" data-i="schnell" autocomplete="off" placeholder="Projekt und Arbeit, zum Nachtragen mit Stunden: 3.5 691 Ausschreibung Fenster" aria-label="Schnelleingabe" aria-describedby="schnell-info">${S.person === uhrPerson() ? `<button class="btn start" type="button" data-a="uhrStart">${PLAY}${(timerLesen() || {}).start ? 'Wechseln' : 'Start'}</button>` : ''}<button class="btn" type="button" data-a="neuEintrag">Eintragen</button></form><p class="small" id="schnell-info"></p>${uhrWahl(p)}`}`;
}

/* Überlappende Einträge nebeneinander legen */
function spuren(l) {
  const aus = []; let gr = [], ende = -1; const fertig = () => { const n = Math.max(0, ...gr.map(x => x.spur + 1)); gr.forEach(x => { x.n = n; aus.push(x); }); gr = []; };
  l.map(e => { const a = minVon(e.data.von), b = minVon(e.data.bis); return { e, a, b: b > a ? b : 1440 }; }).sort((x, y) => x.a - y.a || y.b - x.b).forEach(x => {
    if (x.a >= ende) { fertig(); ende = -1; }
    let s = 0; while (gr.some(y => y.spur === s && y.b > x.a)) s++; x.spur = s; gr.push(x); ende = Math.max(ende, x.b);
  }); fertig(); return aus;
}
const tagKl = (p, d) => [d === S.datum ? 'gewaehlt' : '', d === R.heute() ? 'heute' : '', R.tagSoll(zett().E, p, d).soll > 0 ? '' : 'frei', gesperrt(p.id, d) ? 'zu' : ''].join(' ');
function tagKopf(p, d, i) {
  const s = summe(p, d, d), soll = s.soll + s.vorhol, fr = R.frei(zett().E, d), vorbei = d < R.heute() && d >= R.startTag(p);
  return `<button type="button" class="kt ${tagKl(p, d)}" data-a="zuTag" data-d="${d}" aria-pressed="${d === S.datum}" title="${esc(fdl(d) + (fr ? ', ' + fr.name : ''))}"><small>${TAG[i]}</small><b class="ring ${soll ? '' : 'ohne'}" style="--p:${soll ? Math.min(100, s.verbucht / soll * 100) : 0}">${+d.slice(8)}</b><span>${fr && !s.verbucht ? esc(fr.name) : soll || s.verbucht ? fh(s.verbucht) : ''}</span>${vorbei && (soll || s.verbucht) && R.r2(s.diff) ? `<em class="${vz(s.diff)}">${fvz(s.diff)}</em>` : ''}</button>`;
}
ANSICHT.kalender = () => {
  const p = person(), z = zett(), mo = R.montag(S.datum), tage = R.tageVon(mo, R.plus(mo, 6)), l = z.von(p.id).filter(e => e.datum >= mo && e.datum <= tage[6] && e.art !== 'korrektur');
  const mitZeit = e => e.art === 'arbeit' && minVon(e.data.von) != null && minVon(e.data.bis) != null, t = l.filter(mitZeit); let a = 6, b = 20;
  t.forEach(e => { const v = minVon(e.data.von), n = minVon(e.data.bis); a = Math.min(a, Math.floor(v / 60)); b = Math.max(b, n > v ? Math.ceil(n / 60) : 24); });
  const lf = S.person === uhrPerson() && timerLesen(), la = lf && lf.start ? laeuftLage(lf) : null, ld = la && isoVon(lf.start); if (la && tage.includes(ld)) { a = Math.min(a, Math.floor(la.a / 60)); b = Math.max(b, Math.min(24, Math.ceil((la.b + 1) / 60))); }
  const jetzt = new Date(), jm = jetzt.getHours() * 60 + jetzt.getMinutes(), y = m => (m / 60 - a) * PXH, kl = d => tagKl(p, d);
  const chip = e => `<button type="button" class="kchip ${e.art === 'absenz' ? (e.data.absenzart === 'ferien' ? 'ferien' : 'absenz') : ''}" style="--f:${farbe(e.data.projekt)}" data-a="eintrag" data-id="${esc(e.id)}" title="${esc([eText(e), e.data.text].filter(Boolean).join(': '))}"><span>${esc(eText(e))}</span><b>${fh(e.stunden)}</b></button>`;
  const block = x => { const e = x.e, h = y(x.b) - y(x.a), fest = !!gesperrt(p.id, e.datum, e), ka = e.data.projekt ? kaName(e.data.kostenart) : ''; return `<button type="button" class="kblock ${fest ? 'fest' : ''} ${h < 34 ? 'klein' : ''}" style="--f:${farbe(e.data.projekt)};top:${y(x.a)}px;height:${Math.max(14, h)}px;left:${x.spur / x.n * 100}%;width:${100 / x.n}%" data-a="eintrag" data-id="${esc(e.id)}" title="${esc([e.data.von + '–' + e.data.bis, eText(e), ka, e.data.text].filter(Boolean).join(', '))}"><b>${esc(eText(e))}</b>${ka ? `<span>${esc(ka)}</span>` : ''}${e.data.text ? `<span>${esc(e.data.text)}</span>` : ''}<small>${esc(e.data.von + '–' + e.data.bis)}</small>${fest ? '' : '<i class="kgriff"></i>'}</button>`; };
  const hin = tage.flatMap(d => R.hinweise(z.E, z.von(p.id), d).map(h => [d, h])).filter((x, i, al) => al.findIndex(q => q[1] === x[1]) === i || !/Woche/.test(x[1]));
  let std = ''; for (let h = a; h < b; h++) std += `<span style="top:${(h - a) * PXH}px">${String(h).padStart(2, '0')}</span>`;
  return `<div class="page breit">${wochenKopf(p, mo)}
    <div class="kalw" style="--h:${PXH}px"><div class="kreihe kkopf"><div></div>${tage.map((d, i) => tagKopf(p, d, i)).join('')}</div>
      <div class="kreihe koben"><div class="kleer">ohne Uhrzeit</div>${tage.map(d => `<div class="kzelle ${kl(d)}">${l.filter(e => e.datum === d && !mitZeit(e)).map(chip).join('')}</div>`).join('')}</div>
      <div class="kreihe kstunden" data-ab="${a}" data-bis="${b}"><div class="kzeit" style="height:${(b - a) * PXH}px">${std}</div>${tage.map(d => `<div class="ktag ${kl(d)}" data-d="${d}">${spuren(t.filter(e => e.datum === d)).map(block).join('')}${la && ld === d ? `<div class="klaeuft" style="top:${y(la.a)}px;height:${la.h}px"><b>${esc(uhrName(lf))}</b><small>${hmVon(lf.start)}–jetzt</small></div>` : ''}${d === R.heute() && jm > a * 60 && jm < b * 60 ? `<i class="kjetzt" style="top:${y(jm)}px"></i>` : ''}</div>`).join('')}</div></div>
    ${hin.length ? `<ul class="hinweise">${hin.map(([d, h]) => `<li>${TAG[R.wtag(d)]} ${fdk(d)} ${esc(h)}</li>`).join('')}</ul>` : ''}
    <p class="small muted">Mit der Maus eine Zeit aufziehen. Einträge lassen sich verschieben und am unteren Rand verlängern.</p>${letzterTagKnopf(p)}${verteilung(l)}</div>`;
};
AKTION.zuTag = el => { S.datum = el.dataset.d; if (S.view !== 'tag') S.view = 'kalender'; zeichne(); };

/* ---------- Ziehen mit Maus oder Stift. Finger: antippen, damit Scrollen frei bleibt ---------- */
function minutenBei(sp, y) { const r = sp.parentElement, f_ = fang(), ab = +r.dataset.ab * 60, bis = +r.dataset.bis * 60; return Math.min(bis, Math.max(ab, Math.floor((ab + (y - sp.getBoundingClientRect().top) / PXH * 60) / f_) * f_)); }
function neuBei(d, a, b) { S.datum = d; eintragDialog(null, { datum: d, von: uhrVon(a), bis: uhrVon(b), stunden: R.runde((b - a) / 60, zett().E.raster, zett().E.runden) }); }
function ziehZeigen() {
  const q = zieh, s = document.querySelector(`.ktag[data-d="${q.d}"]`), ab = +s.parentElement.dataset.ab * 60; if (!q.el) { q.el = document.createElement('div'); q.el.className = 'kneu'; }
  if (q.el.parentElement !== s) s.appendChild(q.el); q.el.style.top = (q.a - ab) / 60 * PXH + 'px'; q.el.style.height = (q.b - q.a) / 60 * PXH + 'px'; q.el.textContent = `${uhrVon(q.a)}–${uhrVon(q.b)}, ${fh((q.b - q.a) / 60)}`;
}
const ziehEnde = () => { if (zieh && zieh.el) zieh.el.remove(); if (zieh && zieh.quelle) zieh.quelle.classList.remove('zieht'); zieh = null; };
document.addEventListener('pointerdown', ev => {
  klickSchlucken = false; const sp = ev.target.closest && ev.target.closest('.ktag'); if (!sp || ev.button !== 0 || ev.pointerType === 'touch') return;
  const bl = ev.target.closest('.kblock'), m = minutenBei(sp, ev.clientY);
  if (!bl) { const zu = gesperrt(S.person, sp.dataset.d); if (zu) return melde(zu); ev.preventDefault(); zieh = { art: 'neu', d: sp.dataset.d, start: m, a: m, b: m + fang(), y: ev.clientY }; return; }
  const e = D.t.eintraege[bl.dataset.id]; if (!e || gesperrt(e.person_id, e.datum, e)) return;
  const a = minVon(e.data.von), b = minVon(e.data.bis); if (!(b > a)) return; // über Mitternacht nur im Formular
  zieh = { art: ev.target.closest('.kgriff') ? 'lang' : 'schieb', e, quelle: bl, d: e.datum, a, b, a0: a, b0: b, griff: m, x: ev.clientX, y: ev.clientY };
});
document.addEventListener('pointermove', ev => {
  const q = zieh; if (!q) return; if (!q.aktiv && Math.abs(ev.clientY - q.y) < 4 && Math.abs(ev.clientX - (q.x == null ? ev.clientX : q.x)) < 4) return;
  q.aktiv = true; ev.preventDefault(); const f_ = fang(); let sp = document.querySelector(`.ktag[data-d="${q.d}"]`);
  if (q.art === 'neu') { const m = minutenBei(sp, ev.clientY), ende = +sp.parentElement.dataset.bis * 60; q.a = Math.min(q.start, m); q.b = Math.min(ende, Math.max(q.start, m) + f_); }
  else if (q.art === 'lang') q.b = Math.max(q.a + f_, Math.min(+sp.parentElement.dataset.bis * 60, minutenBei(sp, ev.clientY) + f_));
  else {
    const ziel = [...document.querySelectorAll('.ktag')].find(s => { const r = s.getBoundingClientRect(); return r.width && ev.clientX >= r.left && ev.clientX < r.right; }); if (ziel) { sp = ziel; q.d = ziel.dataset.d; }
    const ab = +sp.parentElement.dataset.ab * 60, bis = +sp.parentElement.dataset.bis * 60, dau = q.b0 - q.a0; q.a = Math.max(ab, Math.min(bis - dau, q.a0 + minutenBei(sp, ev.clientY) - q.griff)); q.b = q.a + dau;
  }
  if (q.quelle) q.quelle.classList.add('zieht'); ziehZeigen();
});
document.addEventListener('pointerup', () => {
  const q = zieh; if (!q) return; ziehEnde(); setTimeout(() => { klickSchlucken = false; }, 60); // der Klick nach dem Loslassen kommt sofort; Enter im Formular darf nicht verloren gehen
  if (q.art === 'neu') { klickSchlucken = true; return neuBei(q.d, q.a, q.aktiv ? q.b : Math.min(q.a + 60, 1440)); }
  if (!q.aktiv) return; klickSchlucken = true;
  if (q.d === q.e.datum && q.a === q.a0 && q.b === q.b0) return;
  const E = zett().E, x = Object.assign({}, q.e, { datum: q.d, data: Object.assign({}, q.e.data, { von: uhrVon(q.a), bis: uhrVon(q.b) }) }); if (q.art === 'lang') x.stunden = R.runde((q.b - q.a) / 60, E.raster, E.runden);
  const t = gesperrt(x.person_id, x.datum, x); if (t) return melde(t);
  S.datum = q.d; D.schreib('eintraege', x); nachAenderung(); melde(`${TAG[R.wtag(q.d)]} ${x.data.von}–${x.data.bis}, ${fh(x.stunden)} Std.`);
});
document.addEventListener('pointercancel', ziehEnde);
document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && zieh) { klickSchlucken = true; ziehEnde(); } });
document.addEventListener('click', ev => {
  if (klickSchlucken) { klickSchlucken = false; ev.stopImmediatePropagation(); ev.preventDefault(); return; }
  const sp = ev.target.closest && ev.target.closest('.ktag'); if (!sp || ev.target.closest('.kblock') || ev.pointerType !== 'touch') return;
  const zu = gesperrt(S.person, sp.dataset.d); if (zu) return melde(zu); const m = minutenBei(sp, ev.clientY); neuBei(sp.dataset.d, m, Math.min(m + 60, 1440));
}, true);
