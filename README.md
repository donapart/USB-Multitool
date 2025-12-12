# USB Multitool - VS Code Extension

Das ultimative Schweizer Taschenmesser für USB-Operationen direkt in VS Code. Entwickelt für Homelab-Enthusiasten, DevOps-Engineers und System-Admins.

![Version](https://img.shields.io/badge/version-0.0.1-blue)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-lightgrey)

---

## 🎯 Features

### 🔍 Device Discovery
- **Automatische Erkennung** aller USB-Laufwerke
- Zeigt **Größe, Modell, Mountpoint** und Bus-Typ
- **Safety Guardrails**: System-Disks (C:, /, /boot) sind automatisch geblockt
- Unterstützt **Windows** (wmic) und **Linux** (lsblk)

### ⚡ Flashing & Imaging
- **Linux/macOS**: Native `dd` Integration im Terminal
- **Windows**: PowerShell-basiertes Imaging (Diskpart + Robocopy)
- **WIM > 4GB Support**: Automatische NTFS Dual-Partition für große Windows ISOs
- **Dry-Run Modus**: Zeigt was passieren würde, ohne zu schreiben
- **Verify**: Hash-Verifikation nach dem Schreiben

### 🚀 QEMU Test-Drive
- **Teste Boot-Sticks ohne Neustart**
- Startet den physischen USB-Stick direkt in QEMU
- Perfekt zum Testen von Grub, Ventoy oder Windows Installer

### 📦 Ventoy Integration
- **Ventoy installieren** (erfordert externes Ventoy-Tool)
- **ISOs kopieren** mit Fortschrittsanzeige
- Unterstützt Multi-Boot Sticks

### ⬇️ ISO Downloader
- **Integrierter Katalog** mit beliebten Distros:
  - Proxmox VE
  - Debian
  - Ubuntu
  - SystemRescue
  - Memtest86+
- **Automatische Checksummen-Prüfung**
- **Katalog-Update** von Remote-Quelle

### 🔧 Config Generatoren
- **Cloud-Init (user-data)**: Für automatisierte Linux-Installationen
- **Windows Autounattend.xml**: Skip OOBE, Auto-Login, Admin-User
- **Proxmox answer.toml**: Automated Installer für Proxmox VE 8+

### 💾 Backup & Restore
- **Backup**: USB-Stick als Image sichern (dd dump)
- **Restore**: Image auf Stick zurückschreiben
- Perfekt zum Klonen von Rescue-Sticks

### 📝 Audit & History
- **Vollständiges Logging** aller Operationen
- **History-View** in der Sidebar
- Audit-Log in `logs/audit.log`

### 🎨 Webview Flash Wizard
- **Modernes GUI** statt Command-Line
- Step-by-Step Wizard
- Device-Auswahl, Image-Browser, Optionen

---

## 📋 Alle Commands

Öffne die Command Palette (`Ctrl+Shift+P`) und tippe "USB":

| Command | Beschreibung |
|---------|--------------|
| `USB: Scan Devices` | USB-Geräte erkennen und auflisten |
| `USB: Flash Image` | Image auf USB schreiben (CLI-Style) |
| `USB: Flash Wizard (GUI)` | Webview-basierter Flash-Assistent |
| `USB: Test Boot (QEMU)` | USB-Stick in QEMU starten |
| `USB: Backup Device to Image` | USB als .img sichern |
| `USB: Restore Image to Device` | Image auf USB wiederherstellen |
| `USB: Install Ventoy` | Ventoy auf USB installieren |
| `USB: Copy ISO to Ventoy` | ISO auf Ventoy-Stick kopieren |
| `USB: Download ISO` | ISO aus Katalog herunterladen |
| `USB: Update ISO Catalog` | Katalog aktualisieren |
| `USB: Generate Config` | Cloud-Init / Autounattend / Proxmox |

---

## 🖥️ Sidebar Views

Nach der Installation erscheint ein USB-Icon in der Activity Bar mit drei Views:

1. **Devices**: Liste aller erkannten USB-Geräte
2. **Profiles**: Boot-Kit Profile (JSON-Dateien in `profiles/`)
3. **History**: Log aller Aktionen in dieser Session

---

## ⚙️ Einstellungen

Öffne die VS Code Settings (`Ctrl+,`) und suche nach "USB Multitool":

| Setting | Beschreibung |
|---------|--------------|
| `usbMultitool.ventoyPath` | Pfad zu Ventoy2Disk.exe oder Ventoy2Disk.sh |

---

## 🔒 Sicherheit

Das Tool implementiert mehrere Sicherheitsebenen:

1. **System-Disk Schutz**: `C:`, `/`, `/boot`, `disk0` sind geblockt
2. **USB-Only Filter**: Nur Geräte mit BusType=USB werden angezeigt
3. **Size Validation**: Nur Geräte zwischen 2GB und 2TB
4. **Confirmation Dialogs**: Modal-Dialoge vor destruktiven Operationen
5. **Dry-Run Modus**: Testen ohne zu schreiben

---

## 📁 Projekt-Struktur

```
usb-multitool/
├── src/
│   ├── extension.ts          # Haupt-Entry-Point
│   ├── discovery/
│   │   ├── windows.ts        # Windows Device Discovery (wmic)
│   │   └── linux.ts          # Linux Device Discovery (lsblk)
│   ├── engines/
│   │   ├── interface.ts      # Flash Engine Interface
│   │   ├── linux.dd.ts       # Linux dd Engine
│   │   ├── windows.ts        # Windows PowerShell Engine
│   │   ├── qemu.ts           # QEMU Test-Drive Engine
│   │   └── ventoy/
│   │       └── ventoy.ts     # Ventoy Management
│   ├── generators/
│   │   ├── cloud-init.ts     # Cloud-Init Generator
│   │   ├── autounattend.ts   # Windows Autounattend Generator
│   │   └── proxmox-answer.ts # Proxmox Answer File Generator
│   ├── net/
│   │   ├── downloader.ts     # ISO Downloader mit Progress
│   │   └── catalog-updater.ts# Katalog Auto-Update
│   ├── providers/
│   │   ├── devices.ts        # TreeView: Devices
│   │   ├── profiles.ts       # TreeView: Profiles
│   │   └── history.ts        # TreeView: History
│   ├── security/
│   │   └── guard.ts          # Safety Checks
│   ├── logging/
│   │   └── logger.ts         # Audit Logger
│   ├── utils/
│   │   ├── system.ts         # System Utilities
│   │   └── hash-verifier.ts  # Hash Verification
│   ├── webview/
│   │   └── flash-wizard.ts   # Webview Flash Wizard
│   └── data/
│       └── iso-catalog.json  # ISO Katalog
├── scripts/
│   ├── linux/
│   │   └── flash-dd.sh       # Linux Flash Script
│   └── windows/
│       └── create-bootable.ps1 # Windows Flash Script
├── profiles/
│   └── proxmox.json          # Beispiel-Profil
├── resources/
│   └── usb-icon.svg          # Extension Icon
├── package.json
├── tsconfig.json
└── README.md
```

---

## 🚀 Entwicklung

### Voraussetzungen
- Node.js 18+
- VS Code 1.90+

### Setup
```bash
# Dependencies installieren
npm install

# Kompilieren
npm run compile

# Extension starten (F5 in VS Code)
```

### VSIX Packen
```bash
npx @vscode/vsce package
```

---

## 🔧 Systemanforderungen

### Windows
- PowerShell 5.1+
- Administrator-Rechte für Disk-Operationen
- Optional: QEMU für Test-Drive

### Linux
- `lsblk`, `dd` (Standard auf allen Distros)
- `sudo` für Disk-Operationen
- Optional: `qemu-system-x86_64` für Test-Drive

---

## 📄 Profile (Boot-Kits)

Profile sind JSON-Dateien, die reproduzierbare USB-Stick-Rezepte definieren:

```json
{
  "name": "Proxmox VE 8.2",
  "source": {
    "type": "download",
    "url": "https://...",
    "checksum": "sha256:..."
  },
  "target": {
    "min_size_gb": 4
  },
  "steps": [
    { "action": "flash", "tool": "dd" }
  ],
  "verify": true,
  "notes": "Standard Proxmox Installer"
}
```

Lege Profile in `profiles/` ab, sie erscheinen automatisch in der Sidebar.

---

## 🐛 Bekannte Einschränkungen

- **macOS**: Device Discovery noch nicht implementiert
- **Windows Raw Write**: Nutzt File-Copy statt Raw-Write (wie Rufus)
- **Ventoy**: Erfordert externes Ventoy-Tool im PATH oder konfiguriert

---

## 📜 Changelog

### v0.0.1 (Initial Release)
- Device Discovery (Windows/Linux)
- Flash Engine mit Dry-Run und Verify
- QEMU Test-Drive
- Ventoy Integration
- ISO Downloader mit Katalog
- Config Generatoren (Cloud-Init, Autounattend, Proxmox)
- Backup/Restore
- Webview Flash Wizard
- Audit Logging

---

## 📝 Lizenz

MIT License

---

## 🙏 Credits

Entwickelt für das Homelab. Inspiriert von Rufus, Etcher und Ventoy.
