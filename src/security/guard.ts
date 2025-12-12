import { DiskInfo } from '../utils/system';

export class SafetyGuard {
    constructor() {}

    public isSafeToFlash(disk: DiskInfo): { safe: boolean; reason?: string } {
        // 1. Check if explicitly marked as system
        if (disk.isSystem) {
            return { safe: false, reason: 'Detected as System Drive' };
        }

        // 2. Check Bus Type (Strictly allow USB only for now)
        if (disk.busType && disk.busType.toLowerCase() !== 'usb') {
             return { safe: false, reason: 'Not a USB Device (Bus Type mismatch)' };
        }

        // 3. Check Critical Mountpoints (if known)
        if (disk.mountpoint && this.isCriticalMount(disk.mountpoint)) {
            return { safe: false, reason: `Contains system partition (${disk.mountpoint})` };
        }

        // 4. Blocklist for common system drives
        const id = disk.id.toLowerCase();
        if (id.includes('disk0') || id === '/dev/sda' || id === '/dev/nvme0n1') {
             // This is a heuristic fallback
             return { safe: false, reason: 'Blocklisted device ID (e.g. disk0, sda)' };
        }

        // 5. Size Plausibility
        if (!this.validateTargetSize(disk.size)) {
            return { safe: false, reason: 'Size out of plausible range (2GB - 2TB)' };
        }

        return { safe: true };
    }

    private isCriticalMount(mountpoint: string): boolean {
        const critical = ['/', '/boot', '/home', 'c:', 'windows'];
        const mp = mountpoint.toLowerCase();
        return critical.some(c => mp.startsWith(c) || mp === c);
    }

    public validateTargetSize(sizeBytes: number): boolean {
        // Min 2GB, Max 2TB
        const min = 2 * 1024 * 1024 * 1024;
        const max = 2048 * 1024 * 1024 * 1024; // 2TB
        return sizeBytes >= min && sizeBytes <= max;
    }
}
