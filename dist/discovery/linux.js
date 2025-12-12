"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LinuxDiscovery = void 0;
const system_1 = require("../utils/system");
class LinuxDiscovery {
    async scan() {
        const disks = [];
        try {
            // lsblk -J -b -o NAME,SIZE,RO,TYPE,MOUNTPOINT,MODEL,TRAN,SERIAL
            // -J: JSON output
            // -b: Bytes
            const { stdout } = await (0, system_1.execAsync)('lsblk -J -b -o NAME,SIZE,RO,TYPE,MOUNTPOINT,MODEL,TRAN,SERIAL');
            const result = JSON.parse(stdout);
            if (result && result.blockdevices) {
                for (const dev of result.blockdevices) {
                    // Filter for USB
                    if (dev.tran === 'usb') {
                        disks.push({
                            id: `/dev/${dev.name}`,
                            name: `${dev.model || 'Unknown'} (${this.formatBytes(dev.size)})`,
                            model: dev.model || 'Unknown',
                            size: Number(dev.size),
                            mountpoint: dev.mountpoint,
                            busType: 'USB',
                            isSystem: false // Naive check, improved later
                        });
                    }
                }
            }
        }
        catch (error) {
            console.error('Error scanning Linux drives:', error);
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
exports.LinuxDiscovery = LinuxDiscovery;
//# sourceMappingURL=linux.js.map