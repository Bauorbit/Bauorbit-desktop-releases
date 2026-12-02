/* Baucockpit – Brücke zu Bauorbit (Export in eine Richtung)
 * Nur aktiv, wenn das Baucockpit innerhalb von Bauorbit (iframe) läuft.
 * Liest NIE Bauorbit-Daten. Schickt auf ausdrücklichen Klick die Projektdaten an Bauorbit,
 * dort öffnet sich „Neues Projekt eröffnen“ vorausgefüllt. */
(function () {
  if (window.parent === window) return; // eigenständig geöffnet → nichts tun
  const zahl = (x, d) => (x == null || isNaN(x)) ? null : Number(Number(x).toFixed(d));
  const zoneText = z => !z ? '' : typeof z === 'string' ? z : (z.name || z.code || z.label || z.key || '');

  function daten() {
    const A = window.App, p = A && A.project;
    if (!p) return null;
    const meta = p.meta || {}, par = p.parcel || {};
    const v = (p.variants || []).find(x => x.id === p.activeVariant);
    const m = (v && v.metrics) || null;
    let kosten = null;
    try {
      const c = v && window.Engine && Engine.estimateCosts(p, A.catalogMap);
      if (c) kosten = {
        total: Math.round(c.total), von: Math.round(c.range[0]), bis: Math.round(c.range[1]),
        chfM3: zahl(c.rate, 0), land: Math.round(c.land || 0),
        nutzung: (p.typology && p.typology.use) || 'efh', standard: c.params.standard, reservePct: Number(c.params.reservePct) || 0,
        umgebungsflaeche: zahl(c.umgFl, 0), preisstand: Engine.BPI_LAST,
        zeilen: c.lines.map(l => ({ bkp: l.bkp, text: l.text, chf: l.chf }))
      };
    } catch (e) { console.warn('Baucockpit: Kostenschätzung nicht verfügbar', e); }
    // Grobtermine aus Schritt 7 (nur mit gesetztem Projektstart)
    let termine = [], phasen = [];
    try {
      if (p.schedule && p.schedule.start) {
        const rows = Engine.schedule(p).rows, iso = d => d.toISOString().slice(0, 10); // Datum liegt auf 12 Uhr, darum ohne Tagesversatz
        termine = rows.map(r => ({ datum: r.bis.toLocaleDateString('de-CH'), text: `Ende Phase ${r.no} ${r.name}` }));
        phasen = rows.filter(r => r.months > 0).map(r => ({ nr: r.no, name: r.name, von: iso(r.von), bis: iso(r.bis) }));
      }
    } catch (e) { console.warn('Baucockpit: Termine nicht verfügbar', e); }
    return {
      quelle: 'baucockpit', version: 1, exportiert: new Date().toISOString(),
      name: p.name || '', nummer: meta.projNr || '', bauherr: meta.client || '', adresse: meta.address || '', notizen: meta.notes || '',
      parzelle: { nummer: par.number || '', egrid: par.egrid || '', gemeinde: par.gemeinde || '', kanton: par.canton || '', flaeche: zahl(par.area, 0), zone: zoneText(par.zone) },
      variante: v ? v.name || '' : '',
      kennwerte: m ? {
        parzelle: zahl(m.parcelArea, 0), gebaeudeflaeche: zahl(m.footprintArea, 1), gf: zahl(m.gf, 1), agf: zahl(m.aGF, 1),
        gv: zahl(m.gv, 0), hnf: zahl(m.hnfEst, 1), geschosse: m.floors || null,
        az: zahl(m.az, 2), uez: zahl(m.uez, 3), gesamthoehe: zahl(m.gh, 2)
      } : null,
      kosten,
      termine,
      phasen
    };
  }

  // Bauorbit schliesst das Werkzeug gleich: offene Änderungen jetzt sichern
  window.addEventListener('message', ev => { if (ev.source === window.parent && ev.data && ev.data.typ === 'bauorbit-werkzeug-schliessen' && window.App && App.dirty) App.saveNow(); });

  function senden() {
    const d = daten();
    if (!d) { window.App && App.toast && App.toast('Zuerst ein Projekt öffnen'); return; }
    if (window.App && App.saveNow) { try { App.saveNow(); } catch (e) { /* egal */ } }
    window.parent.postMessage({ typ: 'bauorbit-werkzeug-export', werkzeug: 'baucockpit', daten: d }, '*');
  }

  window.addEventListener('DOMContentLoaded', () => {
    const ziel = document.querySelector('header.top');
    if (!ziel) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn sm primary'; b.id = 'bv-export';
    b.textContent = 'Als neues Bauorbit-Projekt anlegen';
    b.title = 'Übernimmt Adresse, Parzelle, Bauherr, Kennwerte, Kostenschätzung und Grobtermine in ein neues Bauorbit-Projekt';
    b.onclick = senden;
    ziel.appendChild(b);
  });
})();
