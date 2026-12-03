/* Zeiterfassung – gemeinsame Helfer: Zustand, Verzeichnisse, Darstellung, Dialog, Export */
'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const TAG = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], TAGL = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'];
const PHASEN = { 11: 'Bedürfnisformulierung', 21: 'Vorstudien', 22: 'Auswahlverfahren', 31: 'Vorprojekt', 32: 'Bauprojekt', 33: 'Bewilligungsverfahren', 41: 'Ausschreibung, Vergabe', 51: 'Ausführungsprojekt', 52: 'Ausführung', 53: 'Inbetriebnahme, Abschluss', 61: 'Betrieb', 62: 'Erhaltung' };
const FARBEN = ['#007aff', '#ff9500', '#af52de', '#00a3b4', '#ff2d55', '#a2845e', '#5856d6', '#e0b000', '#ff6b4a']; // ohne Grün: das steht für Ferien und laufende Uhr

const fd = d => d ? d.slice(8) + '.' + d.slice(5, 7) + '.' + d.slice(0, 4) : '';
const fdk = d => d.slice(8) + '.' + d.slice(5, 7) + '.';
const fdl = d => `${TAGL[R.wtag(d)]}, ${+d.slice(8)}. ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
const fm = m => MON[+m.slice(5, 7) - 1] + ' ' + m.slice(0, 4);
const fh = (h, leer) => leer && !h ? '' : R.r2(Number(h) || 0).toFixed(2).replace('-0.00', '0.00').replace('-', '−');
const fvz = h => (R.r2(h) > 0 ? '+' : '') + fh(h);
const chf = x => (Math.round((Number(x) || 0) * 100) / 100).toLocaleString('de-CH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const vz = h => R.r2(h) < 0 ? 'neg' : R.r2(h) > 0 ? 'pos' : '';

/* ---------- Zustand ---------- */
const S = { view: 'kalender', zuletzt: {}, person: null, datum: R.heute(), jahr: +R.heute().slice(0, 4), monat: R.heute().slice(0, 7), extraZeilen: {}, aktZelle: null, filter: {} };
const ANSICHT = {}, AKTION = {}; // ANSICHT[name]() → HTML; AKTION[name](element, event)

/* ---------- Verzeichnisse (nach jeder Änderung neu aufgebaut) ---------- */
let Z = null;
function zett() {
  if (Z) return Z;
  const st = Object.values(D.t.stamm).filter(x => !x.geloescht), art = a => { const l = st.filter(x => x.art === a); l.sort((x, y) => String(x.data.code || x.data.nr || '').localeCompare(String(y.data.code || y.data.nr || ''), 'de', { numeric: true }) || String(x.data.name || '').localeCompare(String(y.data.name || ''), 'de')); return new Map(l.map(x => [x.id, x])); };
  const alleStamm = a => new Map(Object.values(D.t.stamm).filter(x => x.art === a).map(x => [x.id, x])); // auch Gelöschte, damit alte Einträge lesbar bleiben
  const e = Object.values(D.t.eintraege).filter(x => !x.geloescht).sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : String(a.data.von || '').localeCompare(String(b.data.von || '')) || String(a.data.neu || '').localeCompare(String(b.data.neu || '')));
  const vonP = new Map(); e.forEach(x => { let l = vonP.get(x.person_id); if (!l) vonP.set(x.person_id, l = []); l.push(x); });
  Z = {
    E: R.einst((D.t.stamm.einstellung || {}).data), eingerichtet: !!D.t.stamm.einstellung,
    projekte: art('projekt'), kostenarten: art('kostenart'), kostenstellen: art('kostenstelle'), quali: art('qualifikation'), absenzarten: art('absenzart'), ansaetze: art('ansatz'), finanz: art('finanz'), abrechnungen: art('abrechnung'),
    alleProjekte: alleStamm('projekt'), alleKostenarten: alleStamm('kostenart'), alleAbsenzarten: alleStamm('absenzart'), alleKostenstellen: alleStamm('kostenstelle'), alleQuali: alleStamm('qualifikation'),
    personen: Object.values(D.t.personen).filter(x => !x.geloescht).sort((a, b) => String(a.data.name).localeCompare(String(b.data.name), 'de')),
    eintraege: e, von: pid => vonP.get(pid) || []
  };
  return Z;
}
const person = () => D.t.personen[S.person];
const pname = id => (D.t.personen[id] || { data: {} }).data.name || 'Unbekannt';
const nm = (map, id) => { const x = map.get(id); return x ? [x.data.code || x.data.nr, x.data.name].filter(Boolean).join(' ') : ''; };
const projName = id => nm(zett().alleProjekte, id), kaName = id => nm(zett().alleKostenarten, id), absName = id => (zett().alleAbsenzarten.get(id) || { data: {} }).data.name || 'Absenz';
const ksName = id => nm(zett().alleKostenstellen, id), quName = id => (zett().alleQuali.get(id) || { data: {} }).data.name || '';
const farbe = id => { if (!id) return '#8e8e93'; const z = zett(); if (!z.farben) z.farben = new Map([...z.alleProjekte.values()].sort((a, b) => String(a.data.nr || '').localeCompare(String(b.data.nr || ''), 'de', { numeric: true }) || (a.id < b.id ? -1 : 1)).map((x, i) => [x.id, FARBEN[i % FARBEN.length]])); return z.farben.get(id) || '#8e8e93'; }; // der Reihe nach, damit benachbarte Projekte nie gleich aussehen
const eText = e => e.art === 'absenz' ? absName(e.data.absenzart) : e.art === 'korrektur' ? 'Korrektur ' + (e.data.konto === 'ferien' ? 'Ferien' : 'Überstunden') : e.data.projekt ? projName(e.data.projekt) : (kaName(e.data.kostenart) || 'Ohne Projekt');
/* Vor dem Stichtag (Übertrag aus altem System) wird nicht gerechnet, sonst gäbe es dort nur Minusstunden */
const summe = (p, von, bis) => { const z = zett(), st = R.startTag(p); return R.summe(z.E, p, z.von(p.id), z.alleAbsenzarten, von < st ? st : von, bis, z.alleKostenarten, z.alleProjekte); };
const saldo = (p, bis) => { const z = zett(); return R.saldo(z.E, p, z.von(p.id), z.alleAbsenzarten, bis); };
const ferien = (p, jahr, stich) => { const z = zett(); return R.ferien(z.E, p, z.von(p.id), z.alleAbsenzarten, jahr, stich || R.heute()); };
const gestern = () => R.plus(R.heute(), -1);

/* ---------- Sperren ---------- */
const monatStatus = (pid, monat) => { const m = D.t.monate[pid + '_' + monat]; return m && !m.geloescht ? m.status : 'offen'; };
function gesperrt(pid, datum, e) {
  if (e && e.abrechnung_id) return 'Eintrag ist abgerechnet';
  const s = monatStatus(pid, datum.slice(0, 7));
  if (s === 'genehmigt') return fm(datum) + ' ist genehmigt';
  if (s === 'eingereicht' && !D.verwaltung) return fm(datum) + ' ist eingereicht';
  if (e && e.art === 'korrektur' && !D.verwaltung) return 'Korrekturen bucht die Verwaltung';
  return '';
}

/* ---------- Eintrag anlegen ---------- */
function neuerEintrag(p, o) {
  const z = zett(), pr = z.projekte.get(o.projekt), ka = z.kostenarten.get(o.kostenart);
  if (o.art === 'absenz') return { id: D.id(), person_id: p.id, datum: o.datum, art: 'absenz', stunden: R.r4(o.stunden), data: Object.assign({ absenzart: o.absenzart, text: o.text || '', neu: new Date().toISOString() }, antragNoetig(o.absenzart) ? { antrag: 'offen', antragId: o.antragId || D.id() } : {}) };
  return {
    id: o.id || D.id(), person_id: p.id, datum: o.datum, art: 'arbeit', stunden: R.runde(o.stunden, z.E.raster, z.E.runden), abrechnung_id: null,
    data: {
      projekt: o.projekt || '', kostenart: o.kostenart || '', phase: o.phase || '', text: o.text || '', von: o.von || '', bis: o.bis || '', angeordnet: !!o.angeordnet,
      verrechenbar: o.verrechenbar != null ? !!o.verrechenbar : verrechenbarStandard(pr, ka),
      qualifikation: o.qualifikation || p.data.qualifikation || '', kostenstelle: o.kostenstelle || p.data.kostenstelle || '', neu: new Date().toISOString()
    }
  };
}
const antragNoetig = art => !D.verwaltung && R.brauchtAntrag(zett().E, (zett().absenzarten.get(art) || {}).data);
const verrechenbarStandard = (pr, ka) => !!pr && pr.data.produktiv !== false && pr.data.verrechenbar !== false && !(ka && ka.data.verrechenbar === false);
/* Pflichtangaben prüfen → Fehlertext oder '' */
function eintragFehler(e) {
  const E = zett().E;
  if (!(Number(e.stunden) > 0)) return 'Stunden fehlen';
  if (Number(e.stunden) > 24) return 'Mehr als 24 Stunden an einem Tag';
  if (e.art === 'arbeit') {
    if (!e.data.projekt && !e.data.kostenart) return 'Projekt oder Kostenart wählen';
    if (E.kommentarPflicht && !e.data.text.trim()) return 'Beschreibung der Arbeit fehlt';
    if (E.erfassung === 'vonbis' && !(e.data.von && e.data.bis)) return 'Beginn und Ende angeben';
  } else if (e.art === 'absenz' && !e.data.absenzart) return 'Art der Absenz wählen';
  return gesperrt(e.person_id, e.datum);
}

/* ---------- Zeichnen ---------- */
/* Vier Bereiche; mehrere Ansichten eines Bereichs stehen in der zweiten Zeile */
const NAV = [
  ['zeit', 'Zeit', [['tag', 'Tag'], ['kalender', 'Woche'], ['woche', 'Blatt'], ['monat', 'Monat'], ['jahr', 'Jahr']]],
  ['abwesenheit', 'Abwesenheit', [['absenzen', 'Abwesenheit']]],
  ['projekte', 'Projekte', [['projekte', 'Projekte']]],
  ['verwaltung', 'Verwaltung', [['team', 'Team'], ['auswertung', 'Auswertung'], ['abrechnung', 'Abrechnung'], ['buchhaltung', 'Lohn und Buchhaltung'], ['personen', 'Personen'], ['einstellungen', 'Einstellungen']]]
];
const SYMBOL = { // nur am Handy sichtbar, in der Leiste unten
  zeit: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>', abwesenheit: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  projekte: '<path d="M3 7.5A1.5 1.5 0 0 1 4.500 6H9l2 2.500h8.500A1.500 1.500 0 0 1 21 10v7.500a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 17.500z"/>', verwaltung: '<circle cx="9" cy="8.500" r="3.500"/><path d="M3 19c0-3.300 2.700-5.500 6-5.500s6 2.200 6 5.500M16 5.500a3.200 3.200 0 0 1 0 6M17.500 14c2.200.600 3.500 2.500 3.500 5"/>'
};
const bereich = v => NAV.find(g => g[2].some(x => x[0] === v)) || NAV[0];
function nachAenderung() { Z = null; setTimeout(zeichne, 0); } // erst nach dem Fokuswechsel, sonst springt die Tab-Taste
function zeichne() {
  Z = null; const z = zett(), m = $('#main'), akt = document.activeElement, k = akt && akt.dataset && akt.dataset.k, top = m.scrollTop, scr = {};
  m.querySelectorAll('[data-scroll]').forEach(x => { scr[x.dataset.scroll] = x.scrollLeft; });
  if (!person() || person().geloescht) S.person = (D.personId && D.t.personen[D.personId] && D.personId) || (D.verwaltung && z.personen[0] && z.personen[0].id) || null;
  const bereit = z.eingerichtet && (S.person || D.verwaltung);
  if (bereit && !S.person && !['personen', 'einstellungen', 'projekte'].includes(S.view)) S.view = 'personen';
  const ber = bereich(S.view); S.zuletzt[ber[0]] = S.view;
  $('#nav').innerHTML = !bereit ? '' : NAV.filter(g => g[0] !== 'verwaltung' || D.verwaltung).map(g => `<button type="button" data-a="bereich" data-b="${g[0]}" class="${g === ber ? 'on' : ''}" ${g === ber ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SYMBOL[g[0]]}</svg>${g[1]}${g[0] === 'verwaltung' ? zaehlerTeam() : ''}</button>`).join('');
  $('#sub').innerHTML = !bereit || ber[2].length < 2 ? '' : ber[2].map(([id, t]) => `<button type="button" data-a="zeige" data-v="${id}" class="${S.view === id ? 'on' : ''}" ${S.view === id ? 'aria-current="page"' : ''}>${t}${id === 'team' ? zaehlerTeam() : ''}</button>`).join('');
  const pw = $('#person-wahl');
  pw.innerHTML = !bereit || !S.person ? '' : D.verwaltung && z.personen.length > 1
    ? `<select data-c="person" aria-label="Person">${z.personen.map(p => `<option value="${esc(p.id)}" ${p.id === S.person ? 'selected' : ''}>${esc(p.data.name)}</option>`).join('')}</select>`
    : `<span class="name">${esc(person().data.name)}</span>`;
  m.innerHTML = D.fehlt ? ansichtFehlt() : !z.eingerichtet ? ansichtEinrichten() : !S.person && !D.verwaltung ? `<div class="page"><div class="empty">Dein Konto ist noch nicht in der Zeiterfassung aufgenommen. Die Verwaltung erledigt das unter Personen.</div></div>` : (ANSICHT[S.view] || ANSICHT.kalender)();
  m.scrollTop = top; m.querySelectorAll('[data-scroll]').forEach(x => { x.scrollLeft = scr[x.dataset.scroll] || 0; });
  if (k) { const n = document.querySelector(`[data-k="${CSS.escape(k)}"]`); if (n) { n.focus({ preventScroll: true }); if (n.select && n.type === 'text') n.select(); } }
  statusZeigen(); if (window.timerZeichnen) timerZeichnen();
}
const zaehlerTeam = () => { const n = Object.values(D.t.monate).filter(m => !m.geloescht && m.status === 'eingereicht').length + antraege().length; return n ? ` <span class="chip warn" title="Eingereichte Monate und Anträge">${n}</span>` : ''; };
function statusZeigen() {
  const b = $('#save-state'), n = D.ausgang.length; b.classList.toggle('dirty', !!(n || D.fehler || !D.netz));
  b.querySelector('span').textContent = D.modus === 'lokal' ? 'nur auf diesem Gerät' : D.fehler ? D.fehler : !D.netz ? `offline${n ? `, ${n} Änderung${n > 1 ? 'en' : ''} warten` : ''}` : n ? 'speichert' : 'gespeichert';
}
let _tt; function melde(t) { const x = $('#toast'); x.textContent = t; x.classList.add('show'); clearTimeout(_tt); _tt = setTimeout(() => x.classList.remove('show'), 3800); }

/* ---------- Dialog ---------- */
let dlgOk = null;
function dialog(titel, html, knoepfe, ok, breit) {
  const d = $('#dlg'); d.classList.toggle('breit', !!breit); $('#dlg-h').textContent = titel; $('#dlg-b').innerHTML = html;
  $('#dlg-f').innerHTML = (knoepfe.links || '') + `<span class="luft"></span><button type="button" class="btn" data-a="zu">Abbrechen</button>` + (knoepfe.ok ? `<button type="submit" class="btn primary">${esc(knoepfe.ok)}</button>` : '');
  dlgOk = ok; if (!d.open) d.showModal();
}
const dlgZu = () => $('#dlg').open && $('#dlg').close();
const feld = n => { const x = $('#dlg-form').elements[n]; return x ? (x.type === 'checkbox' ? x.checked : x.value) : undefined; };
const frage = (text, knopf, ok) => dialog(knopf, `<p>${esc(text)}</p>`, { ok: knopf }, () => { ok(); return true; });

/* ---------- Formularteile ---------- */
const opt = (v, t, s) => `<option value="${esc(v)}" ${String(v) === String(s == null ? '' : s) ? 'selected' : ''}>${esc(t)}</option>`;
const optMap = (map, sel, leer) => (leer != null ? opt('', leer, sel) : '') + [...map.values()].map(x => opt(x.id, [x.data.code || x.data.nr, x.data.name].filter(Boolean).join(' '), sel)).join('');
const f = (t, innen, kl) => `<label class="f ${kl || ''}"><span>${t}</span>${innen}</label>`;
const inp = (n, v, x) => `<input type="text" name="${n}" value="${esc(v)}" ${x || ''}>`;
const inpD = (n, v, x) => `<input type="date" name="${n}" value="${esc(v)}" ${x || ''}>`;
const haken = (n, t, an, x) => `<label class="haken"><input type="checkbox" name="${n}" ${an ? 'checked' : ''} ${x || ''}><span>${t}</span></label>`;
const zahl = v => { const t = String(v == null ? '' : v).replace(/['’\s]/g, '').replace(',', '.').replace('−', '-'); return t === '' || isNaN(t) ? null : Number(t); };
/* Projektliste für Auswahl: laufende, zuletzt benutzte zuerst */
function optProjekte(sel) {
  const z = zett(), letzt = [], l = z.von(S.person); for (let i = l.length - 1; i >= 0 && letzt.length < 5; i--) { const p = l[i].data.projekt; if (p && !letzt.includes(p) && z.projekte.has(p) && z.projekte.get(p).data.status !== 'abgeschlossen') letzt.push(p); }
  const o = p => opt(p.id, [p.data.nr, p.data.name].filter(Boolean).join(' ') + (p.data.kunde ? ` (${p.data.kunde})` : ''), sel), akt = [...z.projekte.values()].filter(p => p.data.status !== 'abgeschlossen' || p.id === sel);
  return opt('', 'Ohne Projekt', sel) + (letzt.length ? `<optgroup label="Zuletzt">${letzt.filter(x => x !== sel).map(i => o(z.projekte.get(i))).join('')}</optgroup>` : '') + `<optgroup label="Alle">${akt.filter(p => p.id === sel || !letzt.includes(p.id)).map(o).join('')}</optgroup>`;
}

/* ---------- Export ---------- */
function ladeHerunter(name, inhalt, typ) { const a = document.createElement('a'); a.href = URL.createObjectURL(inhalt instanceof Blob ? inhalt : new Blob([inhalt], { type: typ })); a.download = name.replace(/[\\/:*?"<>|]/g, '_'); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
/* CSV für Excel Schweiz: Strichpunkt, Dezimalpunkt, BOM. Text mit = + - @ am Anfang wird entschärft (Formel-Einschleusung). */
function csv(name, kopf, zeilen) {
  const c = v => { if (typeof v === 'number') return String(R.r4(v)); let t = String(v == null ? '' : v).replace(/\r?\n/g, ' '); if (/^[=+\-@\t]/.test(t)) t = "'" + t; return /[;"]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  ladeHerunter(name + '.csv', '﻿' + [kopf].concat(zeilen).map(z => z.map(c).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
/* PDF: A4 mit Kopf, Tabelle mit Seitenumbruch und Seitenzahlen. spalten: [{t, b (mm), r (rechts)}] */
function pdf(titel, unter, quer) {
  const doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4', orientation: quer ? 'landscape' : 'portrait' }), B = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), L = 15; let y = 18;
  const sauber = t => String(t == null ? '' : t).replace(/−/g, '-').replace(/[→]/g, '>').replace(/[^\x09\x0a\x20-\xff–—‘’“”„…€]/g, '?');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(15); doc.text(sauber(titel), L, y);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(90);
  const firma = zett().E.firma; if (firma) doc.text(sauber(firma), B - L, y, { align: 'right' });
  y += 6; (unter || []).filter(Boolean).forEach(t => { doc.text(sauber(t), L, y); y += 4.4; }); doc.setTextColor(0); y += 3;
  const platz = h => { if (y + h > H - 16) { doc.addPage(); y = 18; return true; } return false; };
  const P = {
    doc, text(t, o) { o = o || {}; doc.setFont('helvetica', o.fett ? 'bold' : 'normal'); doc.setFontSize(o.g || 9); doc.splitTextToSize(sauber(t), B - 2 * L).forEach(z => { platz(5); doc.text(z, L, y); y += 4.6; }); y += o.luft == null ? 2 : o.luft; },
    tabelle(sp, zeilen, g) {
      g = g || 8.5; const ganz = sp.reduce((s, x) => s + x.b, 0), fak = (B - 2 * L) / ganz, zh = g * 0.46;
      const kopf = () => { doc.setFont('helvetica', 'bold'); doc.setFontSize(g); let x = L; sp.forEach(c => { const b = c.b * fak; doc.text(sauber(c.t), c.r ? x + b - 1 : x, y, c.r ? { align: 'right' } : {}); x += b; }); y += 1.6; doc.setDrawColor(60); doc.setLineWidth(0.3); doc.line(L, y, B - L, y); y += zh + 0.8; };
      platz(16); kopf();
      zeilen.forEach(z => {
        const fett = z.fett, w = (z.z || z); doc.setFont('helvetica', fett ? 'bold' : 'normal'); doc.setFontSize(g);
        const t = sp.map((c, i) => doc.splitTextToSize(sauber(w[i]), c.b * fak - 2)), n = Math.max(1, ...t.map(a => a.length)), h = n * zh + 1.6;
        if (platz(h)) { kopf(); doc.setFont('helvetica', fett ? 'bold' : 'normal'); }
        if (fett) { doc.setDrawColor(60); doc.setLineWidth(0.2); doc.line(L, y - zh, B - L, y - zh); y += 0.4; }
        let x = L; sp.forEach((c, i) => { const b = c.b * fak; t[i].forEach((q, j) => doc.text(q, c.r ? x + b - 1 : x, y + j * zh, c.r ? { align: 'right' } : {})); x += b; });
        y += h; doc.setDrawColor(225); doc.setLineWidth(0.1); doc.line(L, y - zh, B - L, y - zh);
      }); y += 4;
    },
    linien(texte) { platz(22); y += 12; const b = (B - 2 * L - 10) / texte.length; texte.forEach((t, i) => { const x = L + i * (b + 10); doc.setDrawColor(60); doc.setLineWidth(0.2); doc.line(x, y, x + b - 5, y); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.text(sauber(t), x, y + 4); }); y += 8; },
    speichern(name) { const n = doc.getNumberOfPages(); for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(120); doc.text(`Seite ${i} von ${n}`, B - L, H - 8, { align: 'right' }); doc.text('Stand ' + fd(R.heute()), L, H - 8); } ladeHerunter(name + '.pdf', doc.output('blob')); }
  };
  return P;
}
