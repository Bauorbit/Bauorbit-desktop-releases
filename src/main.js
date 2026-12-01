// Bauorbit Desktop – Electron-Hauptprozess (Etappe 1)
// Verpackt die bestehende Web-App unverändert als installierbares Windows-Programm.
// Noch OHNE Plan-Ordner-Anbindung (kommt in Etappe 2) - Ziel dieser Etappe ist ausschliesslich,
// dass Installation, Start und automatische Updates zuverlässig funktionieren.
//
// App-Kennung (package.json > build): "appId" ist frei wählbar, aber "nsis.guid" NIE ändern –
// sie ist die Installations-Identität in Windows (Registry, Deinstallation, Update-Pfad) und
// entspricht der GUID der ersten Installationen. Bewusst KEIN app.setAppUserModelId(): die
// Kennung für Taskleiste/Benachrichtigungen kommt aus der Verknüpfung, mit der Bauorbit
// gestartet wurde – so funktionieren alte (alte ID) und neue Verknüpfungen gleichermassen.
//
// Name: Die App heisst seit 01.12.2026 "Bauorbit". Benutzerdatenordner ist %APPDATA%\Bauorbit
// (Anmeldung, Offline-Cache, lokale Datenbank). Beim ersten Start nach dem Update wird der alte
// Ordner einmalig umbenannt – siehe _datenordnerUmziehen() unten. NIE entfernen.

const { app, BrowserWindow, Menu, shell, ipcMain, dialog, Notification, safeStorage, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

// Muss vor allem anderen stehen (auch vor requestSingleInstanceLock, der am Datenordner hängt).
// Alter Ordner %APPDATA%\BauView wird einmalig zu %APPDATA%\Bauorbit umbenannt. Klappt das nicht
// (z.B. weil eine alte Version noch läuft), wird für diesen Start der alte Ordner weiter benutzt
// und beim nächsten Start erneut versucht – so geht nie etwas verloren.
(function _datenordnerUmziehen() {
  try {
    const appData = app.getPath('appData');
    const neu = path.join(appData, 'Bauorbit');
    const alt = path.join(appData, 'BauView');
    const neuHatDaten = fs.existsSync(path.join(neu, 'Local State')) || fs.existsSync(path.join(neu, 'IndexedDB'));
    if (fs.existsSync(alt) && !neuHatDaten) {
      try {
        if (fs.existsSync(neu)) fs.rmSync(neu, { recursive: true, force: true });  // leerer Ordner aus einem Fehlstart
        fs.renameSync(alt, neu);
      } catch (e) {
        app.setPath('userData', alt);
        return;
      }
    }
    app.setPath('userData', neu);
  } catch (e) {}
})();

let mainWindow = null;

// Verhindert, dass mehrmaliges Starten (z.B. Doppelklick auf das Icon, waehrend die App noch
// laedt und "gefuehlt" nichts passiert) mehrere Electron-Prozesse gleichzeitig oeffnet. Mehrere
// Instanzen hielten bisher alle dieselbe lokale Datenbank (IndexedDB) gleichzeitig offen und
// blockierten sich gegenseitig - Ursache der gemeldeten durchgehenden Haenger/langen Ladezeiten
// ("Datenbank reagiert nicht"), reproduziert und bestaetigt im Task-Manager (zwei parallele
// Bauorbit-Prozessgruppen). Ein zweiter Startversuch holt jetzt nur noch das bestehende Fenster
// in den Vordergrund, statt eine zweite Instanz zu starten.
const _gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!_gotSingleInstanceLock) {
  // Sofort abbrechen - alles danach (app.whenReady()-Kette, Fenstererstellung) darf in dieser
  // zweiten, abgewiesenen Instanz nicht mehr laufen, sonst koennte trotz quit() kurz ein zweites
  // Fenster aufgebaut werden, bevor der Prozess wirklich beendet ist.
  app.quit();
  return;
}
app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 900,
    minHeight: 600,
    title: 'Bauorbit',
    icon: path.join(__dirname, '..', 'build', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true, // Preload nutzt nur contextBridge/ipcRenderer/webUtils - geht auch in der Sandbox
    },
    autoHideMenuBar: true, // Menüleiste standardmässig ausgeblendet (Alt zeigt sie kurz) - schlankere Optik
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'app', 'index.html'));

  // Diagnose: Fehler aus der geladenen Web-Oberfläche selbst (app.js) im Terminal sichtbar machen -
  // hilft beim Testen, ob die eingebettete App fehlerfrei lädt, nicht nur die Electron-Hülle selbst.
  // Angaben stehen im Event-Objekt (Electron ab 35; level als Text 'warning'/'error').
  mainWindow.webContents.on('console-message', (event) => {
    const art = event.level === 'error' ? 'ERROR' : event.level === 'warning' ? 'WARN' : null;
    if (art) console.log(`[Renderer ${art}] ${event.message} (${event.sourceId}:${event.lineNumber})`);
  });
  mainWindow.webContents.on('did-fail-load', (event, code, desc) => {
    console.error('[Renderer] Laden fehlgeschlagen:', code, desc);
  });

  // Links, die sich normalerweise in einem neuen Browser-Tab öffnen würden (z.B. "In SharePoint
  // öffnen"), im STANDARD-Browser des Systems öffnen statt in einem neuen App-Fenster.
  // Sicherheit: nur http(s) und mailto nach aussen geben - andere Protokolle (file:, ms-…, search-ms: usw.)
  // könnten sonst Programme oder Systemdialoge starten.
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    _openExternalSafe(url);
    return { action: 'deny' };
  });
  // Das Hauptfenster darf die App nie verlassen (fremde Seite hätte sonst Zugriff auf electronAPI).
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (_isAppUrl(url)) return;
    event.preventDefault();
    _openExternalSafe(url);
  });

  mainWindow.on('closed', () => { mainWindow = null; });
}

const _APP_DIR = path.join(__dirname, '..', 'app');
function _isAppUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'file:') return false;
    const p = path.resolve(decodeURIComponent(u.pathname.replace(/^\/([A-Za-z]:)/, '$1')));
    const rel = path.relative(path.resolve(_APP_DIR), p);
    return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  } catch (e) { return false; }
}
function _openExternalSafe(url) {
  try {
    const u = new URL(url);
    if (['http:', 'https:', 'mailto:'].includes(u.protocol)) shell.openExternal(u.href);
    else console.warn('[Sicherheit] Link nicht geöffnet (Protokoll ' + u.protocol + ')');
  } catch (e) { /* ungültige Adresse */ }
}

// Schlanke Menüleiste (die Standard-Electron-Menüs enthalten viele für diese App irrelevante
// Einträge wie "Node DevTools" etc. - hier bewusst reduziert auf das Nötigste).
function buildMenu() {
  const template = [
    {
      label: 'Bauorbit',
      submenu: [
        { role: 'reload', label: 'Neu laden' },
        { role: 'toggledevtools', label: 'Entwicklertools (Diagnose)' },
        { type: 'separator' },
        { role: 'quit', label: 'Beenden' },
      ],
    },
    {
      label: 'Ansicht',
      submenu: [
        { role: 'zoomIn', label: 'Vergrössern' },
        { role: 'zoomOut', label: 'Verkleinern' },
        { role: 'resetZoom', label: 'Normale Grösse' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Vollbild' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();

  // Automatische Update-Prüfung: kurz nach dem Start, danach alle 30 Minuten im laufenden Betrieb,
  // zusätzlich nach Standby/Entsperren und wenn das Fenster wieder in den Vordergrund kommt
  // (höchstens alle 10 Min.). Ergebnis geht an die Web-Oberfläche (Hinweis unten rechts).
  setTimeout(() => { _checkForUpdates(); }, 5000);
  setInterval(() => { _checkForUpdates(); }, 30 * 60 * 1000);
  const _checkSoon = () => { if (Date.now() - _lastUpdateCheckAt > 10 * 60 * 1000) _checkForUpdates(); };
  powerMonitor.on('resume', () => setTimeout(_checkSoon, 15000));
  powerMonitor.on('unlock-screen', () => setTimeout(_checkSoon, 5000));
  app.on('browser-window-focus', _checkSoon);

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Einfache IPC-Handler für Phase 1 - liefert Versionsinformationen an die Web-Oberfläche,
// damit sie z.B. in den Einstellungen "Desktop-App vX.X" anzeigen kann.
ipcMain.handle('bauorbit:getAppVersion', () => app.getVersion());
ipcMain.handle('bauorbit:isElectron', () => true);

// --- Zugangsdaten merken (Anmeldung) ---
// Electron hat keinen eingebauten Passwort-Manager. E-Mail + Passwort werden darum mit
// safeStorage (Windows: DPAPI, an das Windows-Konto gebunden) verschlüsselt im Benutzerordner
// abgelegt. Klartext wird nie geschrieben; ohne Verschlüsselung wird nichts gespeichert.
const _credFile = () => path.join(app.getPath('userData'), 'zugang.bin');
ipcMain.handle('bauorbit:credSave', (event, email, pass) => {
  try {
    if (!safeStorage.isEncryptionAvailable()) return false;
    const buf = safeStorage.encryptString(JSON.stringify({ email: String(email || ''), pass: String(pass || '') }));
    fs.writeFileSync(_credFile(), buf);
    return true;
  } catch (e) { console.warn('credSave:', e.message); return false; }
});
ipcMain.handle('bauorbit:credLoad', () => {
  try {
    if (!safeStorage.isEncryptionAvailable() || !fs.existsSync(_credFile())) return null;
    const o = JSON.parse(safeStorage.decryptString(fs.readFileSync(_credFile())));
    return (o && o.email) ? { email: o.email, pass: o.pass || '' } : null;
  } catch (e) { console.warn('credLoad:', e.message); return null; }
});
ipcMain.handle('bauorbit:credClear', () => {
  try { if (fs.existsSync(_credFile())) fs.unlinkSync(_credFile()); return true; } catch (e) { return false; }
});

// --- Etappe 2: Plan-Ordner-Anbindung ---
// Entfernt Zeichen, die in Windows-Dateipfaden nicht erlaubt sind bzw. Ausbrüche aus dem
// gewählten Ordner ermöglichen würden ("..", führende Slashes). Angewendet auf JEDES Segment
// eines vom Renderer übergebenen relativen Pfads - der Renderer schickt Projekt-/Plannamen,
// die frei vom Nutzer vergeben wurden und daher nicht vertrauenswürdig sind.
function _sanitizeRelPath(relPath) {
  return relPath
    .split(/[\\/]+/)
    .filter(seg => seg && seg !== '.' && seg !== '..')
    .map(seg => seg.replace(/[<>:"|?*\x00-\x1f]/g, '_'))
    .join(path.sep);
}

// Sicherheit: Schreiben nur in Ordner, die der Nutzer selbst im Dialog gewählt hat. Die Liste liegt
// im Benutzerordner (nicht in der Web-Oberfläche). Umstieg: fehlt die Liste noch, gilt der erste
// Ordner, den die Oberfläche beim Start meldet (bisher gewählter Plan-Ordner), als gewählt.
const _rootsFile = () => path.join(app.getPath('userData'), 'plan-ordner.json');
function _loadRoots() {
  try { const a = JSON.parse(fs.readFileSync(_rootsFile(), 'utf8')); return Array.isArray(a) ? a : null; } catch (e) { return null; }
}
function _addRoot(root) {
  const list = _loadRoots() || [];
  const norm = path.resolve(root).toLowerCase();
  if (!list.some(r => path.resolve(r).toLowerCase() === norm)) list.push(path.resolve(root));
  try { fs.writeFileSync(_rootsFile(), JSON.stringify(list.slice(-20))); } catch (e) { console.warn('plan-ordner.json:', e.message); }
}
function _isAllowedRoot(root) {
  if (typeof root !== 'string' || !path.isAbsolute(root)) return false;
  const list = _loadRoots();
  if (list === null) { _addRoot(root); return true; } // einmaliger Umstieg (siehe oben)
  const norm = path.resolve(root).toLowerCase();
  return list.some(r => path.resolve(r).toLowerCase() === norm);
}
// Liest höchstens die ersten Bytes, um echte PDFs zu erkennen
async function _isPdfFile(absPath) {
  let fh;
  try {
    fh = await fs.promises.open(absPath, 'r');
    const buf = Buffer.alloc(5);
    await fh.read(buf, 0, 5, 0);
    return buf.toString('latin1') === '%PDF-';
  } catch (e) { return false; } finally { if (fh) await fh.close().catch(() => {}); }
}

// Öffnet den nativen "Ordner wählen"-Dialog. Gibt den gewählten Pfad zurück, oder null bei Abbruch.
ipcMain.handle('bauorbit:chooseFolder', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory', 'createDirectory'],
    title: 'Plan-Ordner wählen',
  });
  if (res.canceled || !res.filePaths.length) return null;
  _addRoot(res.filePaths[0]);
  return res.filePaths[0];
});

// Legt eine Plan-PDF im gewählten Ordner ab (zusätzlich zur Cloud-Kopie). "rootFolder" kommt vom
// Renderer (aus den lokalen App-Einstellungen), "relPath" ist ein rein logischer Unterpfad
// (z.B. "Projektname/Planname_v2.pdf") und wird hier sanitisiert, bevor er mit dem Root verbunden
// wird - so kann relPath den gewählten Ordner nie verlassen.
ipcMain.handle('bauorbit:writeLocalFile', async (event, rootFolder, relPath, base64Data) => {
  if (!rootFolder || !relPath) throw new Error('Ordner oder Pfad fehlt');
  if (!_isAllowedRoot(rootFolder)) throw new Error('Plan-Ordner nicht freigegeben - bitte in den Einstellungen neu wählen');
  const safeRel = _sanitizeRelPath(relPath);
  if (!safeRel) throw new Error('Ungültiger Dateiname');
  if (!/\.pdf$/i.test(safeRel)) throw new Error('Nur PDF-Dateien erlaubt');
  const fullPath = path.join(rootFolder, safeRel);
  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
  const buffer = Buffer.from(base64Data.includes(',') ? base64Data.split(',')[1] : base64Data, 'base64');
  await fs.promises.writeFile(fullPath, buffer);
  _markSelfWrite(fullPath); // Server-Ordner-Beobachtung: eigene ausgehende Kopie nicht als "von aussen erkannt" melden
  return fullPath;
});

// Liest eine zuvor lokal abgelegte Plan-PDF zurück (für die Anzeige im Plan-Editor). Gibt bei
// fehlender/verschobener Datei null zurück (kein Fehler) - die Web-Oberfläche fällt dann selbst
// auf die Cloud-Kopie zurück.
// Sicherheit: nur echte PDF-Dateien (Endung + Dateikopf) - sonst könnte die Oberfläche beliebige
// Dateien des Rechners lesen.
ipcMain.handle('bauorbit:readLocalFile', async (event, absPath) => {
  try {
    if (typeof absPath !== 'string' || !path.isAbsolute(absPath) || !/\.pdf$/i.test(absPath)) return null;
    if (!(await _isPdfFile(absPath))) return null;
    const buffer = await fs.promises.readFile(absPath);
    return buffer.toString('base64');
  } catch (e) {
    return null;
  }
});

// --- Server-Ordner-Beobachtung (neu) ---
// Erkennt, wenn im Plan-Ordner (z.B. direkt vom SharePoint/OneDrive-Server oder aus einer
// CAD-Software exportiert) eine neue oder geaenderte PDF-Datei abgelegt wird - unabhaengig davon,
// ob das ueber Bauorbits eigenen Upload-Dialog oder von aussen (Kollege/CAD-Export direkt in den
// synchronisierten Ordner) geschieht. Meldet erkannte, STABILE Dateien per IPC an die Web-
// Oberflaeche (app.js), die die eigentliche Namens-Zuordnung zu einem bestehenden Plan sowie die
// Bestaetigung/Uebernahme durch den Nutzer uebernimmt - hier in main.js passiert nur die reine
// Dateisystem-Beobachtung.
let _planWatcher = null;
let _watchedPlanRoot = null;
// Pfade, die Bauorbit selbst gerade geschrieben hat (_saveLocalPlanCopy -> writeLocalFile oben) -
// werden fuer kurze Zeit ignoriert, damit der Watcher nicht auf die eigenen ausgehenden Kopien aus
// Etappe 2 anspringt (sonst wuerde jeder normale manuelle Upload sich selbst als "vom Server
// erkannt" melden).
const _recentSelfWrites = new Map(); // absPath (lowercase) -> Zeitstempel
const _SELF_WRITE_IGNORE_MS = 20000;
function _markSelfWrite(absPath) {
  _recentSelfWrites.set(absPath.toLowerCase(), Date.now());
}
function _isRecentSelfWrite(absPath) {
  const t = _recentSelfWrites.get(absPath.toLowerCase());
  if (!t) return false;
  if (Date.now() - t > _SELF_WRITE_IGNORE_MS) { _recentSelfWrites.delete(absPath.toLowerCase()); return false; }
  return true;
}

// Generationszaehler pro Pfad statt reinem Timer-Handle: ein Timer-Handle allein reicht NICHT,
// um ein bereits laufendes Stabilitaets-Pruefungspaar (erster stat() -> 1.2s warten -> zweiter
// stat()) sauber abzubrechen, wenn WAEHREND dieser Wartezeit ein weiteres fs.watch-Ereignis fuer
// denselben Pfad eintrifft (typisch bei mehrschuebigem OneDrive-Sync) - der schon gefeuerte
// aeussere Timer laesst sich nicht mehr per clearTimeout stoppen. Jede _awaitStableFile()-
// Anfrage erhoeht die Generation fuer den Pfad; jeder Zwischenschritt prueft vor dem Weitermachen,
// ob seine Generation noch die aktuelle ist - sonst wurde er von einem neueren Ereignis ueberholt
// und bricht still ab, ohne selbst noch zu melden. So kann fuer eine Datei nie mehr als eine
// Meldung aus zwei sich ueberschneidenden Pruefketten entstehen (gefunden und behoben beim Testen,
// siehe test_server_watch.js, Szenario C).
const _stabilityGeneration = new Map(); // absPath -> aktuelle Generation (Zahl)

function _runStabilityCheck(absPath, cb, myGen, attempt) {
  if (_stabilityGeneration.get(absPath) !== myGen) return; // ueberholt - abbrechen
  if (attempt > 30) { _stabilityGeneration.delete(absPath); return; } // aendert sich dauerhaft - naechstes echtes Ereignis stoesst neu an
  setTimeout(() => {
    if (_stabilityGeneration.get(absPath) !== myGen) return;
    fs.stat(absPath, (err, st1) => {
      if (_stabilityGeneration.get(absPath) !== myGen) return;
      if (err) { _stabilityGeneration.delete(absPath); return; } // geloescht/umbenannt - kein Fehler
      setTimeout(() => {
        if (_stabilityGeneration.get(absPath) !== myGen) return;
        fs.stat(absPath, (err2, st2) => {
          if (_stabilityGeneration.get(absPath) !== myGen) return;
          if (err2) { _stabilityGeneration.delete(absPath); return; }
          if (st1.size === st2.size && st1.mtimeMs === st2.mtimeMs && st1.size > 0) {
            _stabilityGeneration.delete(absPath);
            cb(st2);
          } else {
            _runStabilityCheck(absPath, cb, myGen, attempt + 1); // aendert sich noch - erneut warten
          }
        });
      }, 1200);
    });
  }, attempt === 0 ? 1500 : 1200);
}

// Wartet, bis sich eine Datei nicht mehr aendert (Dateigroesse UND Aenderungszeit ueber zwei
// Messungen im Abstand von ca. 1.2s identisch) - wichtig, weil OneDrive/SharePoint eine Datei
// haeufig in mehreren Schueben synchronisiert (Platzhalter -> Teildownload -> vollstaendig).
// Ohne diese Pruefung wuerde der Watcher eine noch unvollstaendige Datei melden. Jeder Aufruf
// startet eine frische Generation fuer den Pfad (siehe oben) - ein noch laufender aelterer Check
// fuer denselben Pfad wird dadurch automatisch entwertet, egal in welcher Phase er gerade ist.
function _awaitStableFile(absPath, cb) {
  const myGen = (_stabilityGeneration.get(absPath) || 0) + 1;
  _stabilityGeneration.set(absPath, myGen);
  _runStabilityCheck(absPath, cb, myGen, 0);
}

function _stopPlanFolderWatch() {
  if (_planWatcher) { try { _planWatcher.close(); } catch (e) { /* bereits geschlossen */ } _planWatcher = null; }
  _watchedPlanRoot = null;
  _stabilityGeneration.clear();
}

function _startPlanFolderWatch(rootFolder) {
  if (!rootFolder) { _stopPlanFolderWatch(); return; }
  if (_watchedPlanRoot === rootFolder && _planWatcher) return; // schon aktiv fuer denselben Ordner
  _stopPlanFolderWatch();
  try {
    _planWatcher = fs.watch(rootFolder, { recursive: true }, (eventType, filename) => {
      if (!filename) return;
      if (!/\.pdf$/i.test(filename)) return;
      const base = path.basename(filename);
      if (base.startsWith('~$') || base.startsWith('.')) return; // Office-/OneDrive-Temporaerdateien
      const absPath = path.join(rootFolder, filename);
      if (_isRecentSelfWrite(absPath)) return;
      _awaitStableFile(absPath, (st) => {
        if (_isRecentSelfWrite(absPath)) return; // koennte inzwischen selbst geschrieben worden sein
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('bauorbit:planFileDetected', {
            fullPath: absPath,
            relPath: path.relative(rootFolder, absPath),
            size: st.size,
            mtimeMs: st.mtimeMs,
          });
        }
      });
    });
    _watchedPlanRoot = rootFolder;
    console.log('[Server-Ordner-Beobachtung] aktiv fuer', rootFolder);
  } catch (e) {
    console.error('[Server-Ordner-Beobachtung] konnte Ordner nicht beobachten:', e.message);
    _planWatcher = null; _watchedPlanRoot = null;
  }
}

// Von der Web-Oberflaeche aufgerufen, sobald der Plan-Ordner (Etappe 2, Einstellungen ->
// Desktop-App) bekannt/geaendert ist - typischerweise direkt nach Login sowie beim Waehlen/
// Entfernen des Ordners. Erneuter Aufruf mit demselben Ordner ist ein no-op (kein Neustart noetig).
ipcMain.handle('bauorbit:watchPlanFolder', async (event, rootFolder) => {
  if (rootFolder && !_isAllowedRoot(rootFolder)) { console.warn('[Server-Ordner-Beobachtung] Ordner nicht freigegeben:', rootFolder); return false; }
  _startPlanFolderWatch(rootFolder);
  return true;
});
ipcMain.handle('bauorbit:unwatchPlanFolder', async () => {
  _stopPlanFolderWatch();
  return true;
});

// --- Quellabgleich ---
// Liefert Ablagedatum + Grösse der Quelldateien hochgeladener Pläne (nur PDF, nur absolute Pfade).
// Nicht erreichbare Pfade -> null.
ipcMain.handle('bauorbit:statFiles', async (event, paths) => {
  if (!Array.isArray(paths)) return [];
  return Promise.all(paths.slice(0, 5000).map(async (p) => {
    try {
      if (typeof p !== 'string' || !path.isAbsolute(p) || !/\.pdf$/i.test(p)) return null;
      const st = await fs.promises.stat(p);
      return st.isFile() ? { mtimeMs: st.mtimeMs, size: st.size } : null;
    } catch (e) { return null; }
  }));
});

// --- Offline-Dokumentenspeicher (neu) ---
// Rein lokaler Cache für Fotos, Unterschriften, Planausschnitte und weitere aus Supabase Storage
// geladene Dateien - UNABHÄNGIG vom oben gewählten Plan-Ordner (der ist für den SharePoint/
// OneDrive-Abgleich gedacht). Liegt im Electron-eigenen Nutzerdaten-Verzeichnis, erfordert keine
// Ordnerauswahl durch den Nutzer. Zweck: auch Dateien, die dieses Gerät nur aus der Cloud
// übernommen (nicht selbst erstellt/hochgeladen) hat, sollen offline verfügbar sein.
const CACHE_ROOT = path.join(app.getPath('userData'), 'OfflineCache');
function _ensureCacheRoot() {
  try { fs.mkdirSync(CACHE_ROOT, { recursive: true }); } catch (e) { /* existiert bereits */ }
}

ipcMain.handle('bauorbit:cacheWriteFile', async (event, relPath, dataUrlOrBase64) => {
  if (!relPath) throw new Error('Pfad fehlt');
  const safeRel = _sanitizeRelPath(relPath);
  if (!safeRel) throw new Error('Ungültiger Pfad');
  _ensureCacheRoot();
  const fullPath = path.join(CACHE_ROOT, safeRel);
  await fs.promises.mkdir(path.dirname(fullPath), { recursive: true });
  const buffer = Buffer.from(dataUrlOrBase64.includes(',') ? dataUrlOrBase64.split(',')[1] : dataUrlOrBase64, 'base64');
  await fs.promises.writeFile(fullPath, buffer);
  return true;
});

ipcMain.handle('bauorbit:cacheReadFile', async (event, relPath) => {
  try {
    const safeRel = _sanitizeRelPath(relPath);
    const buffer = await fs.promises.readFile(path.join(CACHE_ROOT, safeRel));
    return buffer.toString('base64');
  } catch (e) {
    return null; // nicht (mehr) im Cache - Aufrufer fällt auf Netzwerk/Cloud zurück
  }
});

ipcMain.handle('bauorbit:cacheDeleteFile', async (event, relPath) => {
  try {
    const safeRel = _sanitizeRelPath(relPath);
    await fs.promises.unlink(path.join(CACHE_ROOT, safeRel));
  } catch (e) { /* war ohnehin nicht vorhanden */ }
  return true;
});

// Kurze System-Benachrichtigung nach einer automatischen Hintergrund-Synchronisierung (z.B. beim
// Wiederherstellen der Internetverbindung). Schlägt lautlos fehl, falls der Nutzer System-
// Benachrichtigungen deaktiviert hat - kein Fehler in der App.
ipcMain.handle('bauorbit:notify', async (event, title, body) => {
  try {
    if (Notification.isSupported()) new Notification({ title, body }).show();
  } catch (e) { /* keine Benachrichtigungen verfügbar - kein Problem */ }
  return true;
});

// --- Automatische Updates ---
// Update-Dateien liegen im öffentlichen Supabase-Storage-Bucket "files" (derselbe Cloud-Speicher,
// den Bauorbit ohnehin für Fotos/Plan-PDFs nutzt), im Unterordner "app-updates/" - siehe
// package.json > build.publish. electron-updater lädt dort bei jeder Prüfung "latest.yml", und bei
// verfügbarer neuer Version die passende .exe + .blockmap automatisch herunter (generic-Provider,
// reines HTTPS GET, keine Zugangsdaten nötig).
autoUpdater.autoDownload = true;       // neue Version im Hintergrund automatisch herunterladen
autoUpdater.autoInstallOnAppQuit = false; // nur per Klick installieren (Serdar, 04.11.2026) – nie still beim Beenden

let _updateCheckInFlight = false;

// Letzter Update-Stand: die Oberfläche fragt ihn beim Start ab (sie hört erst nach Anmeldung/Sync zu
// und verpasste sonst die Meldungen der ersten Prüfung - Ursache für fehlende Update-Hinweise bis 1.7.1).
let _lastUpdateStatus = null;
// Kleines Protokoll im Benutzerordner (%APPDATA%\Bauorbit\update-log.txt) zur Fehlersuche.
function _updLog(line) {
  try { fs.appendFileSync(path.join(app.getPath('userData'), 'update-log.txt'), new Date().toISOString() + ' ' + line + '\n'); } catch (e) {}
}
function _sendUpdateStatus(payload) {
  if (payload.state !== 'downloading') _updLog(`[${app.getVersion()}] ${payload.state}${payload.version ? ' ' + payload.version : ''}${payload.message ? ' ' + payload.message : ''}`);
  if (payload.state !== 'checking' || !_lastUpdateStatus || _lastUpdateStatus.state !== 'downloaded') _lastUpdateStatus = payload;
  if (payload.state === 'downloaded') {
    try { if (Notification.isSupported()) new Notification({ title: 'Bauorbit-Update bereit', body: `Version ${payload.version || ''} ist geladen. Zum Installieren in Bauorbit "Jetzt installieren & neu starten" klicken.` }).show(); } catch (e) {}
  }
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('bauorbit:updateStatus', payload);
  }
}
ipcMain.handle('bauorbit:getUpdateStatus', () => _lastUpdateStatus);

let _lastUpdateCheckAt = 0;
function _checkForUpdates() {
  // Sperre gegen Doppelprüfung – aber nie dauerhaft: eine hängende oder ereignislose Prüfung
  // (z.B. Netz weg im Standby) blockierte sonst alle weiteren Prüfungen bis zum Neustart.
  if (_updateCheckInFlight && Date.now() - _lastUpdateCheckAt < 3 * 60 * 1000) return;
  // Bereits geladenes Update: nicht erneut prüfen, Hinweis bleibt stehen.
  if (_lastUpdateStatus && _lastUpdateStatus.state === 'downloaded') return;
  _updateCheckInFlight = true;
  _lastUpdateCheckAt = Date.now();
  autoUpdater.checkForUpdates().then(r => { if (!r) _updateCheckInFlight = false; }).catch(err => {
    _updateCheckInFlight = false;
    // Kein Internet, Update-Speicher nicht erreichbar o.ä. - kein Absturz, einfach normal
    // weiterarbeiten. Wird trotzdem an die Oberfläche gemeldet, damit "Nach Updates suchen"
    // (manueller Button) dem Nutzer eine Rückmeldung geben kann statt endlos zu laden.
    _sendUpdateStatus({ state: 'error', message: String(err && err.message || err) });
  });
}

autoUpdater.on('checking-for-update', () => {
  _sendUpdateStatus({ state: 'checking' });
});
autoUpdater.on('update-available', (info) => {
  _updateCheckInFlight = false;
  _sendUpdateStatus({ state: 'available', version: info.version });
});
autoUpdater.on('update-not-available', () => {
  _updateCheckInFlight = false;
  _sendUpdateStatus({ state: 'not-available' });
});
autoUpdater.on('download-progress', (progress) => {
  _sendUpdateStatus({
    state: 'downloading',
    percent: Math.round(progress.percent || 0),
    bytesPerSecond: progress.bytesPerSecond,
    transferred: progress.transferred,
    total: progress.total,
  });
});
autoUpdater.on('update-downloaded', (info) => {
  _updateCheckInFlight = false;
  _sendUpdateStatus({ state: 'downloaded', version: info.version });
});
autoUpdater.on('error', (err) => {
  _updateCheckInFlight = false;
  _sendUpdateStatus({ state: 'error', message: String(err && err.message || err) });
});

// Manuelle Prüfung (Button "Nach Updates suchen" in den Einstellungen).
ipcMain.handle('bauorbit:checkForUpdates', async () => {
  _checkForUpdates();
  return true;
});

// "Jetzt installieren & neu starten" - nur sinnvoll aufrufbar, nachdem 'update-downloaded'
// gemeldet wurde. Beendet die App, installiert still im bisherigen Ordner (kein Installations-
// Assistent) und startet Bauorbit danach neu. Download ist differenziell (blockmap).
ipcMain.handle('bauorbit:installUpdate', async () => {
  setImmediate(() => autoUpdater.quitAndInstall(true, true));
  return true;
});
