// Bauorbit Desktop – Preload-Skript
// Läuft in einem eigenen, isolierten Kontext zwischen dem Electron-Hauptprozess und der Web-Seite.
// Stellt der Web-App (app.js) NUR gezielt freigegebene Funktionen zur Verfügung - kein direkter,
// unkontrollierter Zugriff auf Node.js/Dateisystem aus dem Web-Inhalt heraus (Sicherheitsprinzip
// von Electron: "Context Isolation").

const { contextBridge, ipcRenderer, webUtils } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getAppVersion: () => ipcRenderer.invoke('bauorbit:getAppVersion'),
  // Zugangsdaten merken (verschlüsselt per safeStorage im Hauptprozess)
  credSave: (email, pass) => ipcRenderer.invoke('bauorbit:credSave', email, pass),
  credLoad: () => ipcRenderer.invoke('bauorbit:credLoad'),
  credClear: () => ipcRenderer.invoke('bauorbit:credClear'),
  // Etappe 2: Plan-Ordner-Anbindung
  chooseFolder: () => ipcRenderer.invoke('bauorbit:chooseFolder'),
  writeLocalFile: (rootFolder, relPath, base64Data) => ipcRenderer.invoke('bauorbit:writeLocalFile', rootFolder, relPath, base64Data),
  readLocalFile: (absPath) => ipcRenderer.invoke('bauorbit:readLocalFile', absPath),
  // Server-Ordner-Beobachtung (neu): meldet erkannte neue/geaenderte PDF-Dateien im Plan-Ordner
  watchPlanFolder: (rootFolder) => ipcRenderer.invoke('bauorbit:watchPlanFolder', rootFolder),
  unwatchPlanFolder: () => ipcRenderer.invoke('bauorbit:unwatchPlanFolder'),
  onPlanFileDetected: (callback) => {
    const handler = (event, payload) => callback(payload);
    ipcRenderer.on('bauorbit:planFileDetected', handler);
    return () => ipcRenderer.removeListener('bauorbit:planFileDetected', handler);
  },
  // Quellabgleich: Pfad einer gewählten Datei + Ablagedatum der Quelldateien prüfen
  getPathForFile: (file) => { try { return webUtils.getPathForFile(file) || null; } catch (e) { return null; } },
  statFiles: (paths) => ipcRenderer.invoke('bauorbit:statFiles', paths),
  // Offline-Dokumentenspeicher (neu): rein lokaler Cache, unabhängig vom Plan-Ordner
  cacheWriteFile: (relPath, dataUrlOrBase64) => ipcRenderer.invoke('bauorbit:cacheWriteFile', relPath, dataUrlOrBase64),
  cacheReadFile: (relPath) => ipcRenderer.invoke('bauorbit:cacheReadFile', relPath),
  cacheDeleteFile: (relPath) => ipcRenderer.invoke('bauorbit:cacheDeleteFile', relPath),
  notify: (title, body) => ipcRenderer.invoke('bauorbit:notify', title, body),
  // Automatische Updates (neu)
  checkForUpdates: () => ipcRenderer.invoke('bauorbit:checkForUpdates'),
  installUpdate: () => ipcRenderer.invoke('bauorbit:installUpdate'),
  getUpdateStatus: () => ipcRenderer.invoke('bauorbit:getUpdateStatus'),
  onUpdateStatus: (callback) => {
    const handler = (event, payload) => callback(payload);
    ipcRenderer.on('bauorbit:updateStatus', handler);
    return () => ipcRenderer.removeListener('bauorbit:updateStatus', handler);
  },
});
