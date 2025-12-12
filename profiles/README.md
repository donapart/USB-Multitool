# Profile Dokumentation

Profile sind JSON-Dateien, die "Rezepte" für USB-Sticks definieren. Sie ermöglichen reproduzierbare Boot-Stick-Erstellung.

---

## Struktur

```json
{
  "name": "Anzeigename",
  "source": {
    "type": "download|local",
    "url": "https://... (wenn type=download)",
    "path": "/path/to/iso (wenn type=local)",
    "checksum": "sha256:abc123...",
    "checksumType": "sha256|md5"
  },
  "target": {
    "min_size_gb": 4,
    "preferred_filesystem": "fat32|ntfs|hidden"
  },
  "steps": [
    { "action": "flash", "tool": "dd|windows" },
    { "action": "inject", "type": "cloud-init", "files": [...] }
  ],
  "verify": true,
  "notes": "Beschreibung/Hinweise"
}
```

---

## Felder

### `name` (required)
Anzeigename des Profils in der Sidebar.

### `source` (required)
Quelle des Images.

| Feld | Beschreibung |
|------|--------------|
| `type` | `download` (URL) oder `local` (Dateipfad) |
| `url` | Download-URL (wenn type=download) |
| `path` | Lokaler Pfad (wenn type=local) |
| `checksum` | Checksumme für Verifikation |
| `checksumType` | `sha256`, `sha512`, `md5` |

### `target` (optional)
Anforderungen an das Zielgerät.

| Feld | Beschreibung |
|------|--------------|
| `min_size_gb` | Minimale Größe in GB |
| `preferred_filesystem` | `fat32`, `ntfs`, `exfat`, `hidden` |

### `steps` (optional)
Liste von Aktionen nach dem Flashen.

| Action | Beschreibung |
|--------|--------------|
| `flash` | Image schreiben |
| `inject` | Dateien hinzufügen (z.B. Cloud-Init) |

### `verify` (optional)
`true` = Hash nach dem Flashen prüfen.

### `notes` (optional)
Beschreibung, Warnungen oder Hinweise.

---

## Beispiele

### Proxmox VE
```json
{
  "name": "Proxmox VE 8.2",
  "source": {
    "type": "download",
    "url": "https://enterprise.proxmox.com/iso/proxmox-ve-8.2-1.iso",
    "checksum": "sha256:..."
  },
  "target": {
    "min_size_gb": 4
  },
  "verify": true,
  "notes": "Standard Proxmox Installer"
}
```

### Debian mit Cloud-Init
```json
{
  "name": "Debian 12 Auto-Install",
  "source": {
    "type": "download",
    "url": "https://cdimage.debian.org/debian-cd/current/amd64/iso-cd/debian-12.5.0-amd64-netinst.iso"
  },
  "steps": [
    { "action": "flash", "tool": "dd" },
    { 
      "action": "inject", 
      "type": "cloud-init",
      "files": [
        { "src": "./configs/user-data", "dest": "/user-data" }
      ]
    }
  ],
  "notes": "Debian mit vordefinierten SSH-Keys"
}
```

### Windows 11
```json
{
  "name": "Windows 11 Unattended",
  "source": {
    "type": "local",
    "path": "D:\\ISOs\\Win11_23H2.iso"
  },
  "target": {
    "min_size_gb": 8,
    "preferred_filesystem": "ntfs"
  },
  "steps": [
    { "action": "flash", "tool": "windows" },
    {
      "action": "inject",
      "type": "file",
      "files": [
        { "src": "./configs/autounattend.xml", "dest": "/autounattend.xml" }
      ]
    }
  ],
  "notes": "Windows 11 mit Auto-Setup"
}
```

---

## Eigene Profile erstellen

1. Erstelle eine `.json` Datei im `profiles/` Ordner
2. Folge der Struktur oben
3. Das Profil erscheint automatisch in der Sidebar
4. Klicke auf das Profil, um Details zu sehen
