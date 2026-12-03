/* Zeiterfassung – Daten: lokale Kopie (IndexedDB) und Abgleich mit der Bauorbit-Cloud.
 * Das Werkzeug kennt weder Zugangsdaten noch Anmeldung: alle Cloud-Aufrufe laufen per postMessage über Bauorbit
 * (web/app.js, _zeitAnfrage). Wer was sieht, entscheidet die Datenbank (supabase/zeiterfassung.sql).
 * Änderungen gelten sofort lokal und liegen im Ausgang, bis die Cloud sie bestätigt (offline-fähig). */
(function () {
  'use strict';
  const TAB = ['personen', 'stamm', 'eintraege', 'monate'];
  const leer = () => ({ personen: {}, stamm: {}, eintraege: {}, monate: {} });
  const eingebettet = window.parent !== window;

  /* ---------- Brücke zu Bauorbit ---------- */
  const warten = new Map(); let nr = 0;
  window.addEventListener('message', ev => {
    const m = ev.data;
    if (ev.source !== window.parent || !m || m.typ !== 'bauorbit-zeit-antwort') return;
    const w = warten.get(m.id); if (!w) return; warten.delete(m.id); clearTimeout(w.t);
    if (m.ok) w.ok(m.daten); else { const e = new Error(m.fehler || 'Unbekannter Fehler'); e.netz = !!m.netz; w.nein(e); }
  });
  function anfrage(op, arg) {
    return new Promise((ok, nein) => {
      const id = ++nr, t = setTimeout(() => { warten.delete(id); const e = new Error('Keine Antwort von Bauorbit'); e.netz = true; nein(e); }, 30000);
      warten.set(id, { ok, nein, t });
      window.parent.postMessage({ typ: 'bauorbit-zeit', id, op, arg }, '*');
    });
  }

  /* ---------- Lokaler Speicher ---------- */
  let _db;
  const db = () => _db || (_db = new Promise((ok, nein) => { const r = indexedDB.open('bauorbit-zeit', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); }));
  const kvLesen = async k => { const d = await db(); return new Promise((ok, nein) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => nein(r.error); }); };
  const kvSchreiben = async (k, v) => { const d = await db(); return new Promise((ok, nein) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = t.onabort = () => nein(t.error); }); };

  const D = {
    modus: 'lokal', nutzer: null, verwaltung: true, personId: null, konten: [], projekte: [], fehlt: false, netz: true, logo: null,
    t: leer(), ausgang: [], cursor: {}, sicht: '', schluessel: 'lokal', fehler: '',
    beiAenderung: () => {}, beiStatus: () => {}, beiFehler: () => {}
  };
  let sichernLauf = Promise.resolve();
  const sichern = () => (sichernLauf = sichernLauf.then(() => kvSchreiben(D.schluessel, { t: D.t, ausgang: D.ausgang, cursor: D.cursor, sicht: D.sicht, personId: D.personId, verwaltung: D.verwaltung }))
    .catch(e => { D.fehler = 'Lokaler Speicher: ' + (e && e.message); D.beiStatus(); }));

  async function anmelden() {
    const i = await anfrage('init');
    Object.assign(D, { modus: i.modus, nutzer: i.nutzer, konten: i.konten || [], projekte: i.projekte || [], fehlt: !!i.fehlt, netz: i.netz !== false, logo: i.logo || null });
    return i;
  }

  D.start = async () => {
    let i = null;
    if (eingebettet) i = await anmelden();
    D.schluessel = D.modus === 'cloud' ? 'cloud:' + D.nutzer.id : 'lokal';
    const s = await kvLesen(D.schluessel).catch(() => null);
    if (s) Object.assign(D, { t: Object.assign(leer(), s.t), ausgang: s.ausgang || [], cursor: s.cursor || {}, sicht: s.sicht || '' });
    if (D.modus === 'lokal') { D.verwaltung = true; return; }
    if (i.netz === false) { D.verwaltung = !!(s && s.verwaltung); D.personId = (s && s.personId) || null; return; } // offline: letzter bekannter Stand
    if (D.fehlt) return;
    rechteSetzen(i);
    await D.abgleich();
  };
  // Andere Rechte als beim letzten Mal → lokale Kopie verwerfen und neu laden (Ausgang bleibt)
  function rechteSetzen(i) {
    D.verwaltung = !!i.verwaltung; D.personId = i.personId || null;
    const sicht = D.personId + '|' + D.verwaltung;
    if (sicht !== D.sicht) { D.t = leer(); D.cursor = {}; D.sicht = sicht; }
  }

  /* ---------- Schreiben ---------- */
  const spalten = { personen: ['id', 'user_id', 'rolle', 'data', 'geloescht'], stamm: ['id', 'art', 'data', 'geloescht'], eintraege: ['id', 'person_id', 'datum', 'art', 'stunden', 'abrechnung_id', 'data', 'geloescht'], monate: ['id', 'person_id', 'monat', 'status', 'data', 'geloescht'] };
  D.schreib = (tab, zeilen) => {
    for (const z of [].concat(zeilen)) {
      const neu = {}; spalten[tab].forEach(k => { neu[k] = z[k] === undefined ? (k === 'geloescht' ? false : k === 'data' ? {} : null) : z[k]; });
      const alt = D.t[tab][z.id];
      D.t[tab][z.id] = Object.assign({}, alt, JSON.parse(JSON.stringify(neu)), alt ? {} : { erstellt_von: D.nutzer && D.nutzer.id });
      if (D.modus === 'cloud') D.ausgang.push({ tab, zeile: JSON.parse(JSON.stringify(neu)) });
    }
    D.beiStatus(); sichern(); if (D.modus === 'cloud') senden();
  };
  D.loesche = (tab, zeilen) => D.schreib(tab, [].concat(zeilen).map(z => Object.assign({}, z, { geloescht: true })));
  D.id = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 12));

  let sendetGerade = null;
  function senden() { return sendetGerade || (sendetGerade = _senden().finally(() => { sendetGerade = null; D.beiStatus(); })); }
  async function _senden() {
    let abgelehnt = [];
    while (D.ausgang.length) {
      // Reihenfolge bleibt: aufeinanderfolgende Zeilen derselben Tabelle gebündelt, keine doppelte id im Bündel
      const tab = D.ausgang[0].tab, ids = new Set(), bund = [];
      for (const a of D.ausgang) { if (a.tab !== tab || ids.has(a.zeile.id) || bund.length >= 200) break; ids.add(a.zeile.id); bund.push(a); }
      try { await anfrage('schreiben', { tabelle: tab, zeilen: bund.map(a => a.zeile) }); D.netz = true; D.ausgang.splice(0, bund.length); }
      catch (e) {
        if (e.netz) { D.netz = false; break; }
        // Bündel abgelehnt: einzeln versuchen, damit eine gesperrte Zeile die übrigen nicht aufhält
        let unterbruch = false;
        for (const a of bund) {
          try { await anfrage('schreiben', { tabelle: tab, zeilen: [a.zeile] }); }
          catch (f) { if (f.netz) { D.netz = false; unterbruch = true; break; } abgelehnt.push(f.message); D.cursor[tab] = null; }
          D.ausgang.shift();
        }
        if (unterbruch) break;
      }
      await sichern();
    }
    if (abgelehnt.length) {
      D.beiFehler(`${abgelehnt.length} Änderung${abgelehnt.length > 1 ? 'en' : ''} abgelehnt: ${abgelehnt[0].replace(/^ZEIT:\s*/, '')}`);
      setTimeout(() => D.abgleich(), 0); // Stand der Cloud wiederherstellen
    }
  }

  /* ---------- Abgleich ---------- */
  let laeuft = null;
  D.abgleich = () => laeuft || (laeuft = _abgleich().finally(() => { laeuft = null; D.beiStatus(); }));
  async function _abgleich() {
    if (D.modus !== 'cloud' || D.fehlt) return;
    await senden();
    let geaendert = false;
    try {
      for (const tab of TAB) {
        const ganz = !D.cursor[tab], neu = {}; let max = D.cursor[tab] || '', ab = 0;
        // 2 Minuten Überlappung: gleichzeitig laufende Schreibvorgänge gehen so nicht verloren
        const seit = ganz ? null : new Date(Date.parse(D.cursor[tab]) - 12e4).toISOString();
        for (;;) {
          const z = await anfrage('lesen', { tabelle: tab, seit, ab });
          for (const r of z) { neu[r.id] = r; if (r.updated_at > max) max = r.updated_at; }
          if (z.length < 1000) break; ab += z.length;
        }
        const offen = new Set(D.ausgang.filter(a => a.tab === tab).map(a => a.zeile.id));
        if (ganz) { for (const id of offen) if (D.t[tab][id]) neu[id] = D.t[tab][id]; D.t[tab] = neu; geaendert = true; }
        else for (const id in neu) { const alt = D.t[tab][id]; if (offen.has(id) || (alt && alt.updated_at === neu[id].updated_at)) continue; D.t[tab][id] = neu[id]; geaendert = true; }
        if (max) D.cursor[tab] = max;
      }
      D.netz = true; D.fehler = '';
      if (geaendert) { await sichern(); D.beiAenderung(); }
    } catch (e) { if (e.netz) D.netz = false; else D.fehler = e.message; }
  }
  // Rechte und Bauorbit-Projekte neu holen (nach Personen-Änderung, beim Zurückkehren)
  D.neuAnmelden = async () => {
    if (!eingebettet) return;
    try { const i = await anmelden(); if (D.modus === 'cloud' && i.netz !== false && !D.fehlt) { rechteSetzen(i); await D.abgleich(); } } catch (e) { D.netz = false; }
  };
  D.anfrage = anfrage; D.eingebettet = eingebettet;
  D.sicherung = () => ({ programm: 'Bauorbit Zeiterfassung', stand: new Date().toISOString(), tabellen: D.t });

  setInterval(() => { if (!document.hidden) D.abgleich(); }, 60000);
  window.addEventListener('online', () => D.abgleich());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) D.abgleich(); });
  window.D = D;
})();
