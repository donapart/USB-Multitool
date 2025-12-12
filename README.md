# 🔌 USB Multitool v2.1 - Power-User Control Panel

**Ein VS Code Power-Panel für USB-Operationen: Enhanced Flash Wizard, Safety Guards, Profiles, History, QEMU Test-Boot, Ventoy Management, macOS Support, Health Checks, Remote SSH.**

![Version](https://img.shields.io/badge/version-2.1.0-blue)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux%20%7C%20macOS-green)

---

## ✨ Was ist neu in v2.1?

### 🍎 macOS Support
- **Vollständiger macOS Support**: `diskutil` Parsing für Device Discovery
- **macOS Flash Operations**: `diskutil unmountDisk` + `dd` Integration
- **macOS Safety Checks**: System-Disk-Erkennung (disk0, /System, /Library)

### 📊 Progress Parsing
- **Echter Fortschrittsbalken**: Parsing von `dd status=progress` Output
- **Geschwindigkeitsanzeige**: Live MB/s Anzeige während des Flashens
- **ETA-Berechnung**: Geschätzte verbleibende Zeit

### 📋 Profile Templates
- **4 Vordefinierte Templates**: Ubuntu, Debian, Proxmox, Windows 11
- **Template Gallery**: Übersichtliche Kategorisierung (Linux, Windows, Virtualization, Rescue)
- **One-Click Profile Creation**: Profile aus Templates erstellen

### 🌐 Remote SSH Support
- **Automatische Erkennung**: SSH, WSL, Container Workspaces
- **Angepasstes Privilege-Handling**: Sudo-Prompts für Remote-Hosts
- **USB Passthrough Hinweise**: Warnung bei Remote-Workspaces

### 🏥 Health Check
- **Quick Health Check**: Read-Test auf ersten/letzten Sektoren
- **Full Badblocks Check**: Vollständiger Read-Test (langsam, aber gründlich)
- **I/O Error Detection**: System-Log-Analyse für Fehler
- **Windows PowerShell Checks**: Health Status via Get-Disk

### 📦 ISO Catalog Auto-Update
- **Hintergrund-Updates**: Automatische Aktualisierung bei Extension-Start
- **Update-Benachrichtigungen**: Info bei neuen/aktualisierten ISOs
- **Event-System**: Katalog-Updates werden geloggt

### ⌨️ Keyboard Shortcuts
- **Ctrl+Shift+U**: Scan Devices
- **Ctrl+Shift+F**: Flash Wizard öffnen
- **Ctrl+Shift+L**: Output Logs anzeigen

### 🧪 Integration Tests
- **E2E Tests**: Flash Wizard Integration Tests
- **Virtual Disk Support**: VHD/VHDX/loopback Test-Skelette

---

## ✨ Was war neu in v2.0?

### 🛡️ Kompromisslose Safety
- **Enhanced Safety Guard**: Blockiert System-Disks mit mehrschichtigen Heuristiken
- **Typed Confirmation**: 2-Step-Bestätigung mit Code-Eingabe vor destruktiven Operationen
- **Execution Plan Preview**: Detaillierte Vorschau aller Schritte vor dem Flashen
- **Dry-Run Modus**: Simuliert Operationen ohne Schreibzugriff
- **Audit-Log**: Strukturierte JSON-Lines Logs + Output Channel

### 🧙 Enhanced Flash Wizard
- **5-Step Wizard UI**: Modernes Webview mit Schritt-für-Schritt Führung
- **Live Progress**: Echtzeit-Fortschritt mit Cancel-Option
- **Operation Logs**: Live-Protokoll im Wizard sichtbar
- **Device Validation**: Inline-Prüfung während der Auswahl

### 📋 Profile System
- **CRUD für Profiles**: Erstellen, Bearbeiten, Duplizieren, Löschen
- **JSON/YAML Support**: Flexible Profilformate
- **Apply Profile**: One-Click Anwendung von Bootkit-Rezepten
- **TreeView Integration**: Profiles direkt in der Sidebar

### 🏗️ Core Architecture
- **Job System**: Status-Tracking (queued/running/succeeded/failed/canceled)
- **Operation Executor**: Zentrale Orchestrierung mit Safety-Flow
- **Structured Logging**: JSON-Lines + VS Code Output Channel
- **Elevation Detection**: Windows Admin-Erkennung mit hilfreichen Hinweisen

---

## 📦 Installation

```bash
# Via VSIX
code --install-extension usb-multitool-2.1.0.vsix
```

Oder in VS Code: `Extensions: Install from VSIX...`

---

## 🚀 Features

### 1. Device Discovery
- Erkennt alle USB-Geräte mit Details (Model, Serial, Size, Bus)
- Automatischer System-Disk-Schutz
- Refresh-Button in der Sidebar

### 2. Flash Wizard (GUI)
```
Command: USB: Flash Wizard (GUI)
```
- Step 1: Image auswählen (ISO/IMG)
- Step 2: Ziel-Device auswählen
- Step 3: Optionen (Verify, Eject, Dry-Run)
- Step 4: Execution Plan + Typed Confirmation
- Step 5: Progress + Live Logs + Cancel

### 3. Safety Guards
```typescript
// Automatische Blockierung von:
- System-Disks (/dev/sda, PHYSICALDRIVE0, disk0)
- Kritische Mountpoints (/, /boot, C:, /home)
- Non-USB Devices bei destruktiven Operationen
- Zu kleine (<2GB) oder verdächtig große Devices
```

### 4. Profiles & Templates
```
Commands:
- USB: Create Profile
- USB: Create Profile from Template
- USB: Show Template Gallery
```

**Vordefinierte Templates:**
- Ubuntu Desktop 24.04 LTS
- Debian 12 Netinst
- Proxmox VE 8.2
- Windows 11 Installation Media

Profile-Struktur (JSON):
```json
{
  "name": "Ubuntu 24.04 Desktop",
  "source": {
    "type": "download",
    "url": "https://...",
    "checksum": "sha256:..."
  },
  "target": {
    "minSizeGB": 8,
    "preferredFS": "fat32"
  },
  "steps": [
    { "action": "download" },
    { "action": "flash" }
  ],
  "verify": true
}
```

### 5. Ventoy Management
```
Commands:
- USB: Install Ventoy
- USB: Copy ISO to Ventoy
```

### 6. QEMU Test-Boot
```
Command: USB: Test Boot (QEMU)
```
Testet USB-Stick in VM ohne Reboot.

### 7. Config Generators
```
Command: USB: Generate Config
```
- Cloud-Init (user-data) für Linux/Proxmox
- Autounattend.xml für Windows
- answer.toml für Proxmox Automated Install

### 8. Backup & Restore
```
Commands:
- USB: Backup Device to Image
- USB: Restore Image to Device
```

### 9. Health Check
```
Commands:
- USB: Health Check (Quick)
- USB: Health Check (Full - Slow)
```
Quick Check: Read-Test auf ersten/letzten Sektoren (schnell)
Full Check: Badblocks Read-Test auf allen Sektoren (langsam, gründlich)

### 10. Remote SSH Support
Automatische Erkennung von Remote-Workspaces (SSH, WSL, Container).
Angepasstes Privilege-Handling mit hilfreichen Hinweisen.

---

## ⚙️ Settings

| Setting | Default | Beschreibung |
|---------|---------|--------------|
| `usbMultitool.verifyAfterFlash` | `false` | Automatische Verifikation nach Flash |
| `usbMultitool.ejectAfterFlash` | `true` | Device nach Flash sicher auswerfen |
| `usbMultitool.showExecutionPlan` | `true` | Execution Plan vor destruktiven Ops zeigen |
| `usbMultitool.confirmationMode` | `typed` | `typed`, `dialog`, oder `both` |
| `usbMultitool.downloadDirectory` | `""` | Standard-Download-Verzeichnis |
| `usbMultitool.ventoyPath` | `""` | Pfad zu Ventoy2Disk |
| `usbMultitool.qemuPath` | `""` | Pfad zu qemu-system-x86_64 |
| `usbMultitool.logLevel` | `info` | `debug`, `info`, `warn`, `error` |

---

## 🔐 Privilege Handling

### Windows
Die Extension erkennt fehlende Admin-Rechte und zeigt:
- Warnung mit Erklärung
- Anleitung: "VS Code als Administrator starten"
- Retry-Option nach Elevation

### Linux
- `sudo` Prefix automatisch für dd-Commands
- Terminal zeigt Passwort-Prompt
- `pkexec` als Fallback für GUI-basierte Elevation

---

## 📜 Audit Log

Alle Operationen werden geloggt:
```
[2025-12-12T10:30:15.123Z] ℹ️ [Flash] Started: flash
[2025-12-12T10:30:15.234Z] ℹ️ [Safety] Check passed for /dev/sdb
[2025-12-12T10:35:22.456Z] ✅ [Flash] Completed: flash (307234ms)
```

**Log-Dateien:**
- Session-Logs im Output Channel
- Persistente Logs in `.usb-multitool/logs/audit-YYYY-MM-DD.jsonl`

---

## 🧪 Development

```bash
# Dependencies
npm install

# Compile
npm run compile

# Watch
npm run watch

# Package
npx vsce package --no-dependencies
```

---

## 📁 Project Structure

```
usb-multitool/
├── src/
│   ├── core/                  # Core Architecture
│   │   ├── types.ts           # Job, Plan, Safety Types
│   │   ├── job-manager.ts     # Job Queue Management
│   │   ├── logging/           # Structured Logger
│   │   ├── safety/            # Guards, Confirmation, Plan Builder
│   │   └── operations/        # Flash, Backup Handlers
│   ├── providers/             # TreeView Providers
│   ├── engines/               # OS-specific Engines
│   ├── generators/            # Config Generators
│   ├── webview/               # Enhanced Flash Wizard
│   └── extension.ts           # Main Entry Point
├── profiles/                  # Example Profiles
├── scripts/                   # Companion Scripts
└── package.json
```

---

## ⚠️ Disclaimer

**WARNUNG**: Diese Extension schreibt direkt auf Speichergeräte. Falsche Auswahl kann zu Datenverlust führen!

Die Safety Guards sind keine Garantie. Immer:
1. Device ID doppelt prüfen
2. Wichtige Daten vorher sichern
3. Im Zweifel Dry-Run nutzen

---

## 📝 License

MIT License - siehe [LICENSE](LICENSE)

---

## 🤝 Contributing

Pull Requests willkommen! Bitte beachten:
- TypeScript strict mode
- Tests für Safety Guards
- Keine Breaking Changes ohne Major Version
