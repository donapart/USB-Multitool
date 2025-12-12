# Scripts Dokumentation

Diese Scripts können auch **standalone** (ohne VS Code Extension) verwendet werden.

---

## Linux Scripts

### `flash-dd.sh`

Schreibt ein ISO/IMG auf ein Blockgerät.

**Verwendung:**
```bash
sudo ./scripts/linux/flash-dd.sh <iso-path> <device>
```

**Beispiel:**
```bash
sudo ./scripts/linux/flash-dd.sh ~/Downloads/proxmox-ve-8.2.iso /dev/sdb
```

**Hinweis:** Das Script führt keine Safety-Checks durch. Diese werden von der Extension übernommen.

---

## Windows Scripts

### `create-bootable.ps1`

Erstellt einen bootfähigen USB-Stick aus einer ISO.

**Verwendung:**
```powershell
.\scripts\windows\create-bootable.ps1 -IsoPath "C:\path\to\iso" -TargetDiskId "\\.\PHYSICALDRIVE1" [-Verify]
```

**Parameter:**
| Parameter | Beschreibung |
|-----------|--------------|
| `-IsoPath` | Pfad zur ISO-Datei |
| `-TargetDiskId` | Disk-ID (z.B. `\\.\PHYSICALDRIVE1`) |
| `-Verify` | Optional: Prüft nach dem Schreiben ob bootmgr existiert |

**Features:**
- Erkennt automatisch große WIM-Dateien (> 4GB)
- Erstellt bei Bedarf Dual-Partition Layout (EFI + NTFS)
- 5 Sekunden Countdown vor destruktiven Operationen

**Beispiel:**
```powershell
# Als Administrator ausführen!
.\scripts\windows\create-bootable.ps1 -IsoPath "D:\ISOs\Win11.iso" -TargetDiskId "\\.\PHYSICALDRIVE2" -Verify
```

---

## Disk-ID finden

### Windows
```powershell
wmic diskdrive list brief
# Oder:
Get-Disk | Format-Table Number, FriendlyName, Size, BusType
```

### Linux
```bash
lsblk -d -o NAME,SIZE,MODEL,TRAN
# Oder:
sudo fdisk -l
```
