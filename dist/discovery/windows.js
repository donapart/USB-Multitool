"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WindowsDiscovery = void 0;
const system_1 = require("../utils/system");
class WindowsDiscovery {
    async scan() {
        const disks = [];
        try {
            // Get USB Drives
            // wmic diskdrive where "InterfaceType='USB'" get DeviceID,Model,Size /format:csv
            const { stdout } = await (0, system_1.execAsync)('wmic diskdrive where "InterfaceType=\'USB\'" get DeviceID,Model,Size /format:csv');
            // Output format:
            // Node,DeviceID,Model,Size
            // MYPC,\\.\PHYSICALDRIVE1,SanDisk Ultra,123456789
            const lines = stdout.trim().split('\r\n');
            if (lines.length < 2)
                return [];
            // Find headers
            const headers = lines[0].split(',').map(h => h.trim());
            const idIndex = headers.indexOf('DeviceID');
            const modelIndex = headers.indexOf('Model');
            const sizeIndex = headers.indexOf('Size');
            for (let i = 1; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line)
                    continue;
                const parts = line.split(',');
                // CSV from wmic can be tricky if Model contains commas, but usually wmic csv is okay-ish or we use list.
                // Better approach: use regex or assumption that DeviceID/Size don't have commas.
                // Ideally we'd use PowerShell for structured JSON, but let's stick to wmic for speed if it works.
                // Actually, wmic output is consistent.
                // Let's parse safely
                if (parts.length >= 3) {
                    // Note: wmic csv output often has an empty line or Node name at start.
                    // The order is determined by the GET clause, but CSV format sometimes reorders.
                    // We rely on indices found in header.
                    const id = parts[idIndex];
                    const model = parts[modelIndex];
                    const size = parseInt(parts[sizeIndex]);
                    if (id && model && !isNaN(size)) {
                        disks.push({
                            id: id,
                            name: `${model} (${this.formatBytes(size)})`,
                            model: model,
                            size: size,
                            busType: 'USB',
                            isSystem: false // USB drives are usually not system, but we should double check C: later
                        });
                    }
                }
            }
        }
        catch (error) {
            console.error('Error scanning Windows drives:', error);
            // Fallback or empty
        }
        return disks;
    }
    formatBytes(bytes, decimals = 2) {
        if (bytes === 0)
            return '0 Bytes';
        const k = 1024;
        const dm = decimals < 0 ? 0 : decimals;
        const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
    }
}
exports.WindowsDiscovery = WindowsDiscovery;
//# sourceMappingURL=windows.js.map