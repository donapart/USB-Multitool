# Changelog

Alle wichtigen Änderungen an diesem Projekt werden hier dokumentiert.

## [0.0.1] - 2024-12-12

### Hinzugefügt

#### Core Features
- **Device Discovery**: Automatische Erkennung von USB-Geräten
  - Windows: via `wmic diskdrive`
  - Linux: via `lsblk -J`
- **Safety Guardrails**: Schutz vor versehentlichem Löschen von System-Disks
- **Flash Engine**: 
  - Linux: `dd` mit Progress im Terminal
  - Windows: PowerShell-basiert mit Diskpart + Robocopy

#### Advanced Features
- **QEMU Test-Drive**: USB-Stick in VM testen ohne Neustart
- **Ventoy Integration**: Install und ISO-Copy Support
- **ISO Downloader**: Integrierter Katalog mit Checksum-Verify
- **Backup/Restore**: USB-Sticks als Image sichern/wiederherstellen

#### Config Generatoren
- **Cloud-Init**: `user-data` für Linux
- **Autounattend.xml**: Unattended Windows Installation
- **Proxmox answer.toml**: Automated Proxmox VE 8+ Install

#### UX
- **Webview Flash Wizard**: Modernes GUI für Flash-Operationen
- **Dry-Run Modus**: Testen ohne zu schreiben
- **Verify**: Hash-Prüfung nach dem Flashen
- **Sidebar Views**: Devices, Profiles, History
- **Audit Logging**: Vollständiges Log aller Aktionen

#### Windows Spezial
- **WIM > 4GB Support**: Automatische NTFS Dual-Partition für große Windows ISOs

### Bekannte Einschränkungen
- macOS Device Discovery nicht implementiert
- Ventoy erfordert externes Tool
