/* Zeiterfassung – Einrichten, Ereignisse, Start */
'use strict';
const VORGABE = {
  absenzart: [
    ['ferien', 'Ferien', { konto: 'ferien' }], ['krankheit', 'Krankheit', { lohn: 'versicherung' }], ['berufsunfall', 'Berufsunfall', { lohn: 'versicherung' }], ['nichtberufsunfall', 'Nichtberufsunfall', { lohn: 'versicherung' }],
    ['militaer', 'Militärdienst', { lohn: 'eo' }], ['zivilschutz', 'Zivilschutz', { lohn: 'eo' }], ['zivildienst', 'Zivildienst', { lohn: 'eo' }], ['jugendsport', 'Jugend und Sport, Leiterkurs', { lohn: 'eo' }],
    // Kürzungsverbot nach OR 329b Abs. 3
    ['mutterschaft', 'Mutterschaftsurlaub', { lohn: 'eo', keineKuerzung: true }], ['elternteil', 'Urlaub des andern Elternteils', { lohn: 'eo', keineKuerzung: true }], ['adoption', 'Adoptionsurlaub', { lohn: 'eo', keineKuerzung: true }], ['betreuungkind', 'Betreuung schwer krankes Kind', { lohn: 'eo', keineKuerzung: true }],
    ['betreuung', 'Betreuung Angehörige', { lohn: 'bezahlt' }], ['arzt', 'Arztbesuch', {}], ['familie', 'Familienereignis, Umzug', {}], ['feuerwehr', 'Feuerwehr', {}], ['amt', 'Öffentliches Amt', {}], ['weiterbildung', 'Weiterbildung extern', {}], ['schule', 'Berufsschule, ÜK', {}],
    ['jugendurlaub', 'Jugendurlaub', { lohn: 'unbezahlt', keineKuerzung: true }], ['unbezahlt', 'Unbezahlter Urlaub', { lohn: 'unbezahlt' }], ['kurzarbeit', 'Kurzarbeit', { lohn: 'versicherung', keineKuerzung: true }], ['kompensation', 'Kompensation Überstunden', { gutschrift: false }]
  ].map(([id, name, x]) => ({ id, data: Object.assign({ name, gutschrift: true, lohn: 'bezahlt' }, x) })),
  kostenart: [['10', 'Projektleitung'], ['20', 'Entwurf, Projektierung'], ['30', 'Ausführungsplanung'], ['40', 'Ausschreibung, Vergabe'], ['50', 'Bauleitung'], ['60', 'Kosten, Termine'], ['70', 'Sitzung, Besprechung'], ['80', 'Reisezeit'], ['90', 'Zusatzleistung, Regie'], ['900', 'Administration', 1], ['910', 'Akquisition, Wettbewerb', 1], ['920', 'Bürositzung', 1], ['930', 'Weiterbildung intern', 1], ['940', 'Informatik', 1]].map(([code, name, u]) => ({ id: 'ka' + code, data: { code, name, produktiv: !u, verrechenbar: !u } })),
  kostenstelle: [['100', 'Planung'], ['200', 'Bauleitung'], ['900', 'Administration']].map(([code, name]) => ({ id: 'ks' + code, data: { code, name } })),
  qualifikation: ['Geschäftsleitung', 'Projektleitung', 'Architektur', 'Bauleitung', 'Zeichnen', 'In Ausbildung', 'Administration'].map((name, i) => ({ id: 'qu' + (i + 1), data: { code: String(i + 1), name } }))
};
const ansichtFehlt = () => `<div class="page"><h1>Noch nicht freigeschaltet</h1><p class="lead">In der Cloud fehlen die Tabellen der Zeiterfassung. Der Admin führt einmal die Datei supabase/zeiterfassung.sql aus. Danach hier neu laden.</p><button type="button" class="btn primary" data-a="neuLaden">Neu laden</button></div>`;
function ansichtEinrichten() {
  if (!D.verwaltung) return `<div class="page"><div class="empty">Die Zeiterfassung ist noch nicht eingerichtet oder dein Konto noch nicht aufgenommen. Das erledigt die Verwaltung.</div></div>`;
  if (!D.netz && D.modus === 'cloud') return `<div class="page"><div class="empty">Keine Verbindung. Zum ersten Öffnen braucht es Internet.</div></div>`;
  const E = R.STANDARD; return `<div class="page einrichten"><h1>Zeiterfassung einrichten</h1><p class="lead">Fünf Angaben genügen. Kostenarten, Absenzen und Qualifikationen werden vorbereitet und sind später änderbar.</p>
    <form data-s="einrichten" class="stack">${f('Firma', inp('firma', ''))}${f('Dein Name', inp('name', (D.nutzer && D.nutzer.name) || '', 'required'))}<div class="fields">${f('Kanton', `<select name="kanton">${Object.entries(R.KANTONE).sort((a, b) => a[1].localeCompare(b[1])).map(([k, t]) => opt(k, t, E.kanton)).join('')}</select>`)}${f('Wochenstunden bei 100 %', inp('ws', 42, 'inputmode="decimal"'))}${f('Ferientage pro Jahr', inp('ft', 25, 'inputmode="decimal"'))}${f('Dein Pensum in %', inp('pz', 100, 'inputmode="decimal"'))}</div><div><button type="submit" class="btn primary">Einrichten</button></div></form></div>`;
}
SENDEN.einrichten = form => {
  const g = n => form.elements[n].value, ws = zahl(g('ws')), ft = zahl(g('ft')), pz = zahl(g('pz')), y = R.heute().slice(0, 4); if (!g('name').trim() || !(ws > 0 && ws <= 60) || !(ft >= 0) || !(pz >= 0 && pz <= 100)) return melde('Bitte die Angaben prüfen');
  const id = D.id(); if (!Object.values(D.t.personen).some(p => !p.geloescht && D.nutzer && p.user_id === D.nutzer.id)) { D.schreib('personen', { id, user_id: D.modus === 'cloud' ? D.nutzer.id : null, rolle: 'verwaltung', data: { name: g('name').trim(), eintritt: y + '-01-01', pensen: [{ ab: y + '-01-01', prozent: pz, verteilung: [1, 1, 1, 1, 1, 0, 0] }], start: { datum: R.heute().slice(0, 7) + '-01', ueber: '', ferien: '' } } }); D.personId = id; S.person = id; }
  D.schreib('stamm', Object.entries(VORGABE).flatMap(([art, l]) => l.map(x => ({ id: x.id, art, data: x.data }))).concat({ id: 'einstellung', art: 'einstellung', data: Object.assign({}, R.STANDARD, { firma: g('firma').trim(), kanton: g('kanton'), ferientage: ft, wochenstunden: [{ ab: '2000-01-01', stunden: ws }] }) }));
  S.view = 'personen'; nachAenderung(); melde('Eingerichtet. Übertrag und Team unter Personen ergänzen.');
};

/* Akzentfarbe aus dem Erscheinungsbild der Haupt-App. Ohne Zugriff (Datei, eigenes Fenster) bleibt das Blau aus apple.css */
try { const c = parent !== window && parent.getComputedStyle(parent.document.documentElement).getPropertyValue('--ui-acc').trim(); if (c) document.documentElement.style.setProperty('--accent', c); } catch (e) { /* andere Herkunft */ }

/* ---------- Ereignisse ---------- */
const MERKEN = ['tag', 'kalender', 'woche']; // zuletzt benutzte Ansicht öffnet beim nächsten Mal
AKTION.zeige = el => { S.view = el.dataset.v; if (MERKEN.includes(S.view)) localStorage.setItem('zeit-ansicht', S.view); zeichne(); $('#main').scrollTop = 0; };
AKTION.bereich = el => { const g = NAV.find(x => x[0] === el.dataset.b); S.view = S.zuletzt[g[0]] || g[2][0][0]; zeichne(); $('#main').scrollTop = 0; };
AKTION.zu = dlgZu;
AKTION.abgleich = async () => { await D.neuAnmelden(); zeichne(); melde(D.modus === 'lokal' ? 'Daten liegen nur auf diesem Gerät' : D.netz ? 'Abgeglichen' : 'Keine Verbindung'); };
AKTION.neuLaden = () => location.reload();
document.addEventListener('click', ev => { const el = ev.target.closest('[data-a]'); if (el && AKTION[el.dataset.a]) { ev.preventDefault(); AKTION[el.dataset.a](el, ev); } });
document.addEventListener('change', ev => { const c = ev.target.dataset && ev.target.dataset.c; if (c && WECHSEL[c]) WECHSEL[c](ev.target, ev); });
document.addEventListener('input', ev => { const c = ev.target.dataset && ev.target.dataset.i; if (c && EINGABE[c]) EINGABE[c](ev.target, ev); });
document.addEventListener('focusin', ev => { const c = ev.target.dataset && ev.target.dataset.fo; if (c && FOKUS[c]) FOKUS[c](ev.target, ev); });
document.addEventListener('submit', ev => { ev.preventDefault(); if (ev.target.id === 'dlg-form') { const ok = dlgOk; if (ok && ok() && dlgOk === ok) dlgZu(); return; } const s = ev.target.dataset.s; if (SENDEN[s]) SENDEN[s](ev.target); });
/* Wochentabelle: Pfeiltasten und Enter wie in Excel */
document.addEventListener('keydown', ev => {
  const el = ev.target; if (!el.dataset || el.dataset.c !== 'zelle' || !['ArrowUp', 'ArrowDown', 'Enter'].includes(ev.key)) return; ev.preventDefault();
  const td = el.closest('td'), tr = td.parentElement, z = ev.key === 'ArrowUp' ? tr.previousElementSibling : tr.nextElementSibling, i = z && z.children[td.cellIndex] && z.children[td.cellIndex].querySelector('input'); if (i) i.focus(); else el.blur();
});

D.beiStatus = statusZeigen; D.beiFehler = melde;
/* Änderungen aus der Cloud: nicht neu zeichnen, während jemand tippt */
D.beiAenderung = () => { Z = null; verknuepfungenNachfuehren(); const a = document.activeElement; if (zieh || $('#dlg').open || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.closest('#main'))) return; zeichne(); };
(async () => {
  $('#main').innerHTML = '<div class="page muted">Wird geladen</div>';
  try { const v = localStorage.getItem('zeit-ansicht'); if (MERKEN.includes(v)) S.view = v; await D.start(); verknuepfungenNachfuehren(); zeichne(); uhrUebernehmen(); zeichne(); }
  catch (e) { $('#main').innerHTML = `<div class="page"><h1>Zeiterfassung konnte nicht starten</h1><p class="lead">${esc(e.message)}</p><button type="button" class="btn primary" data-a="neuLaden">Neu laden</button></div>`; console.error(e); }
})();
