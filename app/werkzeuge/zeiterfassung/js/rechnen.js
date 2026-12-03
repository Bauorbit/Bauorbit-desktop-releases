/* Zeiterfassung – Rechenkern. Reine Funktionen ohne Oberfläche und ohne Speicher.
 * Test: node werkzeuge-apps/zeiterfassung/test.js */
(function (root) {
  'use strict';
  const r2 = x => Math.round((x + Number.EPSILON * Math.sign(x)) * 100) / 100;
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const r5 = x => Math.round(r2(x) * 20) / 20; // 5 Rappen

  /* ---------- Datum: ISO-Text JJJJ-MM-TT, gerechnet in UTC-Tagen (keine Sommerzeit-Fehler) ---------- */
  const tag = iso => { const [y, m, d] = iso.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, d) / 864e5); };
  const iso = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const plus = (d, n) => iso(tag(d) + n);
  const wtag = d => (tag(d) + 3) % 7; // 0 = Montag … 6 = Sonntag
  const montag = d => plus(d, -wtag(d));
  const monatsEnde = m => { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo, 0)).toISOString().slice(0, 10); };
  const kw = d => { const don = plus(montag(d), 3), j = don.slice(0, 4); return { jahr: +j, kw: 1 + Math.floor((tag(don) - tag(j + '-01-01')) / 7) }; };
  const tageVon = (von, bis) => { const a = []; for (let n = tag(von), e = tag(bis); n <= e; n++) a.push(iso(n)); return a; };
  const heute = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const jahrTage = y => tag((y + 1) + '-01-01') - tag(y + '-01-01');

  /* ---------- Feiertage je Kanton (gleiche Grundlage wie Terminplan in web/app.js) ---------- */
  const KANTONE = { AG: 'Aargau', AI: 'Appenzell Innerrhoden', AR: 'Appenzell Ausserrhoden', BE: 'Bern', BL: 'Basel-Landschaft', BS: 'Basel-Stadt', FR: 'Freiburg', GE: 'Genf', GL: 'Glarus', GR: 'Graubünden', JU: 'Jura', LU: 'Luzern', NE: 'Neuenburg', NW: 'Nidwalden', OW: 'Obwalden', SG: 'St. Gallen', SH: 'Schaffhausen', SO: 'Solothurn', SZ: 'Schwyz', TG: 'Thurgau', TI: 'Tessin', UR: 'Uri', VD: 'Waadt', VS: 'Wallis', ZG: 'Zug', ZH: 'Zürich' };
  const KT = {
    ZH: 'NJ BT KF OM MA AF PM BF WE ST', BE: 'NJ BT KF OM AF PM BF WE ST', LU: 'NJ BT KF OM AF PM FL BF MH AH ME WE ST', UR: 'NJ HK JO KF OM AF PM FL BF MH AH ME WE ST',
    SZ: 'NJ HK JO KF OM AF PM FL BF MH AH ME WE ST', OW: 'NJ BT KF OM AF PM FL BF MH BK AH ME WE ST', NW: 'NJ JO KF OM AF PM FL BF MH AH ME WE ST', GL: 'NJ BT NF KF OM AF PM BF AH WE ST',
    ZG: 'NJ BT KF OM AF PM FL BF MH AH ME WE ST', FR: 'NJ BT KF OM AF PM FL BF MH AH ME WE ST', SO: 'NJ BT KF OM MA AF PM FL BF MH AH WE ST', BS: 'NJ KF OM MA AF PM BF WE ST',
    BL: 'NJ KF OM MA AF PM BF WE ST', SH: 'NJ BT KF OM MA AF PM BF WE ST', AR: 'NJ KF OM AF PM BF WE ST', AI: 'NJ KF OM AF PM FL BF MH AH ME WE ST',
    SG: 'NJ BT KF OM AF PM BF AH WE ST', GR: 'NJ KF OM AF PM BF WE ST', AG: 'NJ BT KF OM AF PM FL BF MH AH ME WE ST', TG: 'NJ BT KF OM MA AF PM BF WE ST',
    TI: 'NJ HK JO OM MA AF PM FL PP BF MH AH ME WE ST', VD: 'NJ BT KF OM AF PM BF LJ WE', VS: 'NJ JO AF FL BF MH AH ME WE', NE: 'NJ RN KF OM MA AF PM BF LJ WE',
    GE: 'NJ KF OM AF PM BF JG WE RE', JU: 'NJ BT KF OM MA AF PM FL JU BF MH AH WE'
  };
  function ostern(y) {
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return Math.round(Date.UTC(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1) / 864e5);
  }
  const _ft = {};
  function feiertage(kt, y) {
    const key = kt + y; if (_ft[key]) return _ft[key];
    const D = (m, d) => Math.round(Date.UTC(y, m - 1, d) / 864e5), E = ostern(y), wd = n => (n + 3) % 7;
    const so = (m, k) => { let n = D(m, 1); while (wd(n) !== 6) n++; return n + 7 * (k - 1); };
    let nf = D(4, 1); while (wd(nf) !== 3) nf++;
    const M = {
      NJ: [D(1, 1), 'Neujahr'], BT: [D(1, 2), 'Berchtoldstag'], HK: [D(1, 6), 'Heilige Drei Könige'], RN: [D(3, 1), 'Republikfeier'], JO: [D(3, 19), 'Josefstag'], NF: [nf, 'Näfelser Fahrt'],
      KF: [E - 2, 'Karfreitag'], OM: [E + 1, 'Ostermontag'], MA: [D(5, 1), 'Tag der Arbeit'], AF: [E + 39, 'Auffahrt'], PM: [E + 50, 'Pfingstmontag'], FL: [E + 60, 'Fronleichnam'], JU: [D(6, 23), 'Unabhängigkeitstag Jura'],
      PP: [D(6, 29), 'Peter und Paul'], BF: [D(8, 1), 'Bundesfeier'], MH: [D(8, 15), 'Mariä Himmelfahrt'], JG: [so(9, 1) + 4, 'Genfer Bettag'], LJ: [so(9, 3) + 1, 'Bettagsmontag'], BK: [D(9, 25), 'Bruder Klaus'],
      AH: [D(11, 1), 'Allerheiligen'], ME: [D(12, 8), 'Mariä Empfängnis'], WE: [D(12, 25), 'Weihnachten'], ST: [D(12, 26), 'Stephanstag'], RE: [D(12, 31), 'Restauration']
    };
    const o = {}; (KT[kt] || KT.SG).split(' ').forEach(k => { o[iso(M[k][0])] = M[k][1]; });
    return (_ft[key] = o);
  }

  /* ---------- Einstellungen ---------- */
  const STANDARD = {
    firma: '', kanton: 'SG',
    wochenstunden: [{ ab: '2000-01-01', stunden: 42 }],
    ferientage: 25,
    vorholzeit: {},              // { '2026': Minuten pro Arbeitstag bei 100 % }
    freieTage: [],               // { datum, name, anteil: 0.5|1 }
    ohneFeiertage: [],           // abgewählte kantonale Feiertage (Name)
    raster: 0.25, runden: 'nah', // nah | auf
    erfassung: 'dauer',          // dauer | vonbis (Pflicht von/bis, ArGV 1 Art. 73)
    kommentarPflicht: false,
    ferienAntrag: true,          // Ferien, Kompensation, unbezahlter Urlaub brauchen eine Genehmigung
    angeordnetFaktor: 1,         // 1.25 = Zeitzuschlag 25 %
    hoechstarbeitszeit: 45, ueberzeitJahr: 170,
    mwst: 8.1
  };
  const einst = s => Object.assign({}, STANDARD, s || {});
  const gueltig = (liste, d) => { let t = null; (liste || []).forEach(x => { if (x.ab <= d && (!t || x.ab >= t.ab)) t = x; }); return t; };

  /* Frei an diesem Tag? → { name, anteil, feiertag } oder null */
  function frei(E, d) {
    const ft = feiertage(E.kanton, +d.slice(0, 4))[d];
    if (ft && !(E.ohneFeiertage || []).includes(ft)) return { name: ft, anteil: 1, feiertag: true };
    const f = (E.freieTage || []).find(x => x.datum === d);
    return f ? { name: f.name || 'Frei', anteil: Number(f.anteil) || 1, feiertag: false } : null;
  }

  /* ---------- Sollzeit ---------- */
  function pensum(p, d) {
    const D = p.data || {};
    if ((D.eintritt && d < D.eintritt) || (D.austritt && d > D.austritt)) return null;
    return gueltig(D.pensen, d);
  }
  const wochenSoll = (E, d, pe) => (gueltig(E.wochenstunden, d) || { stunden: 42 }).stunden * pe.prozent / 100;
  /* Soll eines Tages: {soll, vorhol, normal}. normal = ohne Feiertag */
  function tagSoll(E, p, d) {
    const pe = pensum(p, d); if (!pe) return { soll: 0, vorhol: 0, normal: 0 };
    const v = pe.verteilung && pe.verteilung.some(x => x > 0) ? pe.verteilung : [1, 1, 1, 1, 1, 0, 0];
    const normal = wochenSoll(E, d, pe) * v[wtag(d)] / v.reduce((a, b) => a + b, 0);
    if (!normal) return { soll: 0, vorhol: 0, normal: 0 };
    const f = frei(E, d), rest = f ? 1 - f.anteil : 1;
    return { soll: r4(normal * rest), vorhol: r4((Number((E.vorholzeit || {})[d.slice(0, 4)]) || 0) / 60 * pe.prozent / 100 * rest), normal: r4(normal) };
  }
  /* Ein Ferientag in Stunden (5-Tage-Woche, Pensum) */
  const ferienTagStd = (E, p, d) => { const pe = pensum(p, d); return pe ? wochenSoll(E, d, pe) / 5 : 0; };
  /* Ferienanspruch in Stunden, taggenau anteilig (Eintritt, Austritt, Pensumwechsel) */
  function ferienAnspruch(E, p, von, bis) {
    let s = 0;
    for (let n = tag(von), e = tag(bis); n <= e; n++) {
      const d = iso(n), pe = pensum(p, d); if (!pe) continue;
      const t = pe.ferientage != null && pe.ferientage !== '' ? Number(pe.ferientage) : Number(E.ferientage);
      s += t / jahrTage(+d.slice(0, 4)) * wochenSoll(E, d, pe) / 5;
    }
    return r2(s);
  }

  /* ---------- Auswertung eines Zeitraums ----------
   * eintraege: alle gültigen Einträge der Person; absenzarten/kostenarten/projekte: Map id → {data} */
  function istProduktiv(e, kostenarten, projekte) {
    const pr = projekte && projekte.get(e.data.projekt); if (!pr || pr.data.produktiv === false) return false;
    const k = kostenarten && kostenarten.get(e.data.kostenart); return !(k && k.data.produktiv === false);
  }
  function summe(E, p, eintraege, absenzarten, von, bis, kostenarten, projekte) {
    const s = { soll: 0, vorhol: 0, arbeit: 0, produktiv: 0, unproduktiv: 0, verrechenbar: 0, absenz: 0, kompensation: 0, verbucht: 0, angeordnet: 0, zuschlag: 0, diff: 0, ferien: 0, korrUeber: 0, korrFerien: 0, absenzen: {} };
    const absTag = {};
    for (const e of eintraege) {
      if (e.datum < von || e.datum > bis) continue;
      const h = Number(e.stunden) || 0, D = e.data || {};
      if (e.art === 'korrektur') { if (D.konto === 'ferien') s.korrFerien += h; else s.korrUeber += h; continue; }
      if (e.art === 'absenz') {
        const a = (absenzarten.get(D.absenzart) || {}).data || { gutschrift: true };
        s.absenzen[D.absenzart] = r4((s.absenzen[D.absenzart] || 0) + h);
        if (a.gutschrift === false) s.kompensation += h;
        else { s.absenz += h; absTag[e.datum] = (absTag[e.datum] || 0) + h; }
        if (a.konto === 'ferien') s.ferien += h;
        continue;
      }
      s.arbeit += h;
      if (istProduktiv(e, kostenarten, projekte)) s.produktiv += h; else s.unproduktiv += h;
      if (D.verrechenbar) s.verrechenbar += h;
      if (D.angeordnet) { s.angeordnet += h; s.zuschlag += h * ((Number(E.angeordnetFaktor) || 1) - 1); }
    }
    for (let n = tag(von), e = tag(bis); n <= e; n++) {
      const d = iso(n), t = tagSoll(E, p, d); s.soll += t.soll;
      // Vorholzeit fällt für bezahlte Absenzen weg, sonst würde ein Krankheitstag Minus geben
      if (t.vorhol) s.vorhol += t.vorhol * Math.max(0, 1 - (t.soll ? (absTag[d] || 0) / t.soll : 0));
    }
    s.verbucht = s.arbeit + s.absenz + s.kompensation;
    s.diff = s.arbeit + s.absenz + s.zuschlag - s.soll - s.vorhol;
    for (const k in s) if (typeof s[k] === 'number') s[k] = r2(s[k]);
    return s;
  }
  /* Ab wann wird gerechnet: spätestes von Startdatum, Eintritt, erstem Pensum */
  const startTag = p => { const D = p.data; return [(D.start && D.start.datum) || '', D.eintritt || '', ((D.pensen || [])[0] || {}).ab || ''].sort().pop() || heute(); };

  /* Überstundensaldo per Datum (inklusive) */
  function saldo(E, p, eintraege, absenzarten, bis) {
    const st = startTag(p), anfang = Number((p.data.start || {}).ueber) || 0;
    if (bis < st) return r2(anfang);
    const s = summe(E, p, eintraege, absenzarten, st, bis);
    return r2(anfang + s.diff + s.korrUeber);
  }
  /* Ferienkonto eines Jahres in Stunden */
  function ferien(E, p, eintraege, absenzarten, jahr, stichtag) {
    const st = startTag(p), y0 = jahr + '-01-01', y1 = jahr + '-12-31';
    const sum = (a, b) => a > b ? { ferien: 0, korrFerien: 0 } : summe(E, p, eintraege, absenzarten, a, b);
    if (y1 < st) return { uebertrag: 0, anspruch: 0, korrektur: 0, bezogen: 0, geplant: 0, rest: 0, tagStd: 0 };
    let uebertrag = Number((p.data.start || {}).ferien) || 0;
    if (st < y0) { const v = plus(y0, -1), s = sum(st, v); uebertrag += ferienAnspruch(E, p, st, v) - s.ferien + s.korrFerien; }
    const a = st > y0 ? st : y0, s = sum(a, y1), bez = sum(a, stichtag < y1 ? stichtag : y1);
    const anspruch = ferienAnspruch(E, p, a, y1), ref = stichtag > y1 ? y1 : stichtag < a ? a : stichtag;
    return { uebertrag: r2(uebertrag), anspruch, korrektur: s.korrFerien, bezogen: bez.ferien, geplant: r2(s.ferien - bez.ferien), rest: r2(uebertrag + anspruch + s.korrFerien - s.ferien), tagStd: ferienTagStd(E, p, ref) || ferienTagStd(E, p, p.data.austritt || y1) };
  }
  /* Überzeit nach ArG Art. 9/12: Arbeitsstunden über der Höchstarbeitszeit je Woche (Woche zählt zum Jahr ihres Donnerstags) */
  function ueberzeit(E, eintraege, jahr) {
    const w = {};
    for (const e of eintraege) if (e.art === 'arbeit') { const m = montag(e.datum); if (kw(m).jahr === jahr) w[m] = (w[m] || 0) + Number(e.stunden); }
    const wochen = Object.entries(w).map(([m, h]) => ({ montag: m, kw: kw(m).kw, stunden: r2(h), ueber: r2(Math.max(0, h - E.hoechstarbeitszeit)) })).filter(x => x.ueber > 0).sort((a, b) => a.montag < b.montag ? -1 : 1);
    return { total: r2(wochen.reduce((s, x) => s + x.ueber, 0)), wochen };
  }

  /* ---------- Zeiten ---------- */
  function runde(h, raster, art) { raster = Number(raster) || 0.25; const q = h / raster; return r4((art === 'auf' ? Math.ceil(q - 1e-6) : Math.round(q + 1e-9)) * raster); }
  const minuten = t => { const m = /^(\d{1,2})[:.](\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const uhr = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
  const dauer = (von, bis) => { const a = minuten(von), b = minuten(bis); return a == null || b == null || a === b ? null : r4(((b > a ? b : b + 1440) - a) / 60); };
  /* Stunden aus Eingabe: 3.5 oder 3,5 oder 3:30 oder 2h30 oder 45m */
  function stundenText(t) {
    t = String(t == null ? '' : t).trim().toLowerCase().replace(',', '.'); let m;
    if ((m = /^(\d{1,2}):(\d{2})$/.exec(t)) && +m[2] < 60) return r4(+m[1] + m[2] / 60);
    if ((m = /^(\d{1,2})h(\d{1,2})$/.exec(t)) && +m[2] < 60) return r4(+m[1] + m[2] / 60);
    if ((m = /^(\d{1,3})\s*(m|min)$/.exec(t))) return r4(m[1] / 60);
    if ((m = /^(\d{0,2}(?:\.\d+)?)\s*(h|std)?$/.exec(t)) && m[1]) return Number(m[1]);
    return null;
  }

  /* ---------- Laufende Uhr ----------
   * Eine Zeile je Person, als gelöscht markiert (zählt nirgends), festes Datum (nie in einem gesperrten Monat). data leer = Uhr steht. */
  const uhrZeile = (pid, data) => ({ id: 'laeuft:' + pid, person_id: pid, datum: '2000-01-01', art: 'arbeit', stunden: 0, abrechnung_id: null, geloescht: true, data });
  function uhrBuchung(E, start, jetzt) { // null = unter einer Minute
    const a = new Date(start), b = new Date(jetzt), h = (b - a) / 36e5; if (!(h >= 1 / 60)) return null;
    const hm = d => uhr(d.getHours() * 60 + d.getMinutes()), z = n => String(n).padStart(2, '0');
    return { datum: a.getFullYear() + '-' + z(a.getMonth() + 1) + '-' + z(a.getDate()), von: hm(a), bis: hm(b), stunden: Math.max(runde(h, E.raster, E.runden), Number(E.raster) || 0.25), lang: h > 14 };
  }
  /* Absenzen, die man beantragt: Ferien, Kompensation, unbezahlter Urlaub. Krankheit, Militär usw. nicht. */
  const brauchtAntrag = (E, art) => E.ferienAntrag !== false && !!art && (art.konto === 'ferien' || art.gutschrift === false || art.lohn === 'unbezahlt');

  /* ---------- Schnelleingabe: «gestern 8-11:30 691 Ausschreibung Fenster» ---------- */
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function lesen(text, ctx) {
    const aus = { datum: ctx.datum, art: 'arbeit', stunden: null, von: '', bis: '', projekt: '', kostenart: '', absenzart: '', phase: '', angeordnet: false, text: '' };
    const teile = String(text || '').trim().split(/\s+/).filter(Boolean), rest = [];
    const TAGE = ['mo', 'di', 'mi', 'do', 'fr', 'sa', 'so'];
    // genauer Code/Nummer, sonst eindeutiger Wortanfang (ab 3 Zeichen)
    const treffer = (liste, w, felder) => {
      const n = norm(w), genau = liste.filter(x => norm(x.data.nr || x.data.code) === n); if (genau.length === 1) return genau[0];
      if (n.length < 3) return null;
      const vorn = liste.filter(x => felder.some(f => norm(x.data[f]).startsWith(n))); if (vorn.length === 1) return vorn[0]; // «krank» meint Krankheit, nicht «Betreuung schwer krankes Kind»
      const wort = liste.filter(x => felder.some(f => norm(x.data[f]).split(/[\s,/()-]+/).some(y => y.startsWith(n)))); return wort.length === 1 ? wort[0] : null;
    };
    let datumGelesen = false;
    teile.forEach((w, i) => {
      const n = norm(w); let m;
      if (!datumGelesen && i < 2) {
        const rel = { heute: 0, gestern: -1, vorgestern: -2 }[n];
        if (rel != null) { aus.datum = plus(ctx.heute, rel); datumGelesen = true; return; }
        const wt = TAGE.indexOf(n); if (wt >= 0) { aus.datum = plus(ctx.heute, -((wtag(ctx.heute) - wt + 7) % 7)); datumGelesen = true; return; }
        if ((m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})?$/.exec(w))) {
          const y = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : ctx.heute.slice(0, 4), d = y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
          if (iso(tag(d)) === d) { aus.datum = d; datumGelesen = true; return; }
        }
      }
      if (aus.stunden == null) {
        if ((m = /^(\d{1,2})(?:[:.](\d{2}))?[-–](\d{1,2})(?:[:.](\d{2}))?$/.exec(w)) && +m[1] < 24 && +m[3] < 24 && +(m[2] || 0) < 60 && +(m[4] || 0) < 60) {
          aus.von = uhr(+m[1] * 60 + +(m[2] || 0)); aus.bis = uhr(+m[3] * 60 + +(m[4] || 0)); aus.stunden = dauer(aus.von, aus.bis); return;
        }
        const h = stundenText(w); if (h != null && h > 0 && h <= 24) { aus.stunden = h; return; }
      }
      if (w === '!' || n === 'angeordnet') { aus.angeordnet = true; return; }
      if ((m = /^ph?(\d{2})$/.exec(n))) { aus.phase = m[1]; return; }
      if (!aus.projekt) { const p = treffer(ctx.projekte, w, ['nr', 'name', 'kunde']); if (p) { aus.projekt = p.id; return; } }
      if (!aus.absenzart && n.length >= 4 && !aus.projekt) { const a = treffer(ctx.absenzarten, w, ['name']); if (a) { aus.absenzart = a.id; aus.art = 'absenz'; return; } }
      if (!aus.kostenart) { const k = treffer(ctx.kostenarten, w, ['name']); if (k) { aus.kostenart = k.id; if (!norm(k.data.name).split(/[\s,/()-]+/).includes(n)) return; } } // Abkürzung und Code nicht in die Beschreibung
      rest.push(w);
    });
    if (aus.projekt && aus.absenzart) { aus.absenzart = ''; aus.art = 'arbeit'; }
    aus.text = rest.join(' ');
    return aus;
  }

  /* ---------- Hinweise zum Arbeitsgesetz für einen Tag ---------- */
  function hinweise(E, eintraege, d) {
    const h = [], des = x => eintraege.filter(e => e.art === 'arbeit' && e.datum === x), t = des(d); if (!t.length) return h;
    const std = t.reduce((s, e) => s + Number(e.stunden), 0);
    const spanne = l => { // Minuten ab Mitternacht, über Mitternacht weitergezählt
      if (!l.length || l.some(e => !e.data.von || !e.data.bis)) return null;
      const z = l.map(e => { const a = minuten(e.data.von), b = minuten(e.data.bis); return [a, b > a ? b : b + 1440]; }).sort((a, b) => a[0] - b[0]);
      let pause = 0, doppelt = false, ende = z[0][1];
      for (let i = 1; i < z.length; i++) { if (z[i][0] < ende) doppelt = true; else pause += z[i][0] - ende; ende = Math.max(ende, z[i][1]); }
      return { von: z[0][0], bis: ende, pause, doppelt, nacht: z.some(([a, b]) => b > 23 * 60 || a < 6 * 60) };
    };
    const s = spanne(t);
    if (s) {
      const soll = std > 9 ? 60 : std > 7 ? 30 : std > 5.5 ? 15 : 0;
      if (s.doppelt) h.push('Zeiten überschneiden sich.');
      if (s.pause < soll) h.push(`Pause ${s.pause} Min., vorgeschrieben sind ${soll} Min. (ArG Art. 15).`);
      if (s.bis - s.von > 14 * 60) h.push('Arbeitstag mit Pausen über 14 Stunden (ArG Art. 10).');
      const g = spanne(des(plus(d, -1))); if (g && s.von + 1440 - g.bis < 11 * 60) h.push('Weniger als 11 Stunden Ruhezeit seit dem Vortag (ArG Art. 15a).');
      if (s.nacht) h.push('Nachtarbeit (23 bis 6 Uhr) braucht eine Bewilligung (ArG Art. 16).');
    }
    const f = frei(E, d);
    if (wtag(d) === 6) h.push('Sonntagsarbeit braucht eine Bewilligung (ArG Art. 18).');
    else if (f && f.feiertag) h.push(`Feiertag (${f.name}): Arbeit kann bewilligungspflichtig sein (ArG Art. 20a).`);
    const mo = montag(d), wo = eintraege.filter(e => e.art === 'arbeit' && e.datum >= mo && e.datum <= plus(mo, 6)).reduce((a, e) => a + Number(e.stunden), 0);
    if (wo > E.hoechstarbeitszeit) h.push(`Woche mit ${r2(wo)} Std. über der Höchstarbeitszeit von ${E.hoechstarbeitszeit} Std. (ArG Art. 9).`);
    return h;
  }

  /* ---------- Abrechnung ----------
   * finanz: {modus: aufwand|kostendach|pauschal, dach, ansaetze:{qual:chf}, rabatt, nebenkosten} */
  function ansatzVon(e, finanz, ansaetze) {
    const q = e.data.qualifikation || '', eigen = ((finanz || {}).ansaetze || {})[q];
    if (eigen != null && eigen !== '') return Number(eigen);
    const a = ansaetze.get('ansatz:' + q); return a && a.data.chf !== '' && a.data.chf != null ? Number(a.data.chf) : null;
  }
  function abrechnung(eintraege, finanz, ansaetze, opt) {
    const f = finanz || {}, g = new Map(); let stunden = 0, ohneAnsatz = 0;
    for (const e of eintraege) {
      const a = ansatzVon(e, f, ansaetze), h = Number(e.stunden), gr = opt.gruppe(e) || ''; stunden += h; if (a == null) ohneAnsatz += h;
      const key = gr + '\u0001' + (a == null ? '' : a), z = g.get(key) || { gruppe: gr, ansatz: a, stunden: 0 };
      z.stunden += h; g.set(key, z);
    }
    const zeilen = [...g.values()].map(z => ({ ...z, stunden: r2(z.stunden), betrag: r2(z.stunden * (z.ansatz || 0)) })).sort((a, b) => a.gruppe.localeCompare(b.gruppe, 'de') || (b.ansatz || 0) - (a.ansatz || 0));
    const aufwand = r2(zeilen.reduce((s, z) => s + z.betrag, 0)), honorar = f.modus === 'pauschal' ? r2(Number(opt.pauschale) || 0) : aufwand;
    const rabatt = r2(honorar * (Number(f.rabatt) || 0) / 100);
    let netto = r2(honorar - rabatt), gekuerzt = 0;
    if (f.modus === 'kostendach' && Number(f.dach) > 0) { const offen = Math.max(0, r2(Number(f.dach) - (Number(opt.bisher) || 0))); if (netto > offen) { gekuerzt = r2(netto - offen); netto = offen; } }
    const neben = r2(netto * (Number(f.nebenkosten) || 0) / 100), zwischen = r2(netto + neben), mwst = r2(zwischen * (Number(opt.mwst) || 0) / 100);
    return { zeilen, stunden: r2(stunden), ohneAnsatz: r2(ohneAnsatz), aufwand, honorar, rabatt, gekuerzt, netto, neben, zwischen, mwst, total: r5(zwischen + mwst) };
  }

  const R = { r2, r4, r5, tag, iso, plus, wtag, montag, monatsEnde, kw, tageVon, heute, KANTONE, feiertage, STANDARD, einst, gueltig, frei, pensum, tagSoll, ferienTagStd, ferienAnspruch, summe, istProduktiv, startTag, saldo, ferien, ueberzeit, runde, minuten, uhr, dauer, stundenText, uhrZeile, uhrBuchung, brauchtAntrag, norm, lesen, hinweise, ansatzVon, abrechnung };
  if (typeof module !== 'undefined' && module.exports) module.exports = R; else root.R = R;
})(typeof self !== 'undefined' ? self : this);
